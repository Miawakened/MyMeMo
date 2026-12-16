// Manual integration check for a freshly migrated, disposable local database.
// Never run against a deployed database. No email or storage routes are used.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

async function main() {
  const target = new URL(process.env.STAGE6_TEST_DATABASE_URL || "invalid:");
  if (!["postgres:", "postgresql:"].includes(target.protocol) ||
      target.hostname !== "127.0.0.1" ||
      target.pathname !== "/mymemo_stage6_test" || target.search || target.hash) {
    throw new Error("Only the dedicated loopback mymemo_stage6_test database is allowed.");
  }
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = target.toString();
  process.env.SESSION_SECRET = "synthetic-stage6-integration-secret-only";
  process.env.WEB_ORIGIN = "http://127.0.0.1";
  process.env.EMAIL_PROVIDER = "not-configured";
  process.env.IMAGE_STORAGE = "local";
  process.env.GLOBAL_RATE_LIMIT_ENABLED = "false";

  const pool = require("../db");
  const { reserveEmailRecipient, markEmailRecipientSent } = require("../emailCooldown");
  const { resetPasswordWithToken } = require("../passwordResetService");
  const { refreshSessionActivity } = require("../sessionActivity");
  let server;
  try {
    const identity = await pool.query(
      "SELECT current_database() AS db, host(inet_server_addr()) AS address"
    );
    assert.equal(identity.rows[0].db, "mymemo_stage6_test");
    assert.equal(identity.rows[0].address, "127.0.0.1");
    const empty = await pool.query(
      "SELECT (SELECT count(*) FROM users) + (SELECT count(*) FROM email_recipient_cooldowns) AS n"
    );
    assert.equal(Number(empty.rows[0].n), 0, "Use a freshly migrated empty database.");
    const migrations = await pool.query("SELECT count(*) AS n FROM pgmigrations");
    assert.equal(Number(migrations.rows[0].n), 8);

    const reservations = await Promise.all([
      reserveEmailRecipient(pool, "stage6@example.test"),
      reserveEmailRecipient(pool, "stage6@example.test"),
    ]);
    assert.equal(reservations.filter(Boolean).length, 1);
    await markEmailRecipientSent(pool, reservations.find(Boolean));
    assert.equal(await reserveEmailRecipient(pool, "stage6@example.test"), null);

    const userId = crypto.randomUUID();
    const rawSession = crypto.randomBytes(32).toString("hex");
    const sessionHash = crypto.createHash("sha256").update(rawSession).digest("hex");
    const resetHash = "a".repeat(64);
    await pool.query(
      "INSERT INTO users (id,email,email_normalized,password_hash,email_verified_at) VALUES ($1,$2,$2,$3,NOW())",
      [userId, "stage6@example.test", "original-synthetic-hash"]
    );
    await pool.query(
      "INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ($1,$2,NOW()+INTERVAL '7 days')",
      [sessionHash, userId]
    );
    await pool.query(
      "INSERT INTO password_reset_tokens (token_hash,user_id,expires_at) VALUES ($1,$2,NOW()+INTERVAL '1 hour')",
      [resetHash, userId]
    );
    const reset = (hashPassword) => resetPasswordWithToken({
      pool, tokenHash: resetHash, newPassword: "synthetic", hashPassword,
    });
    // A too-long hash forces a PostgreSQL error after token consumption.
    await assert.rejects(reset(async () => "x".repeat(256)));
    const rollback = await pool.query(
      "SELECT (SELECT count(*) FROM password_reset_tokens WHERE token_hash=$1) AS tokens, (SELECT count(*) FROM sessions WHERE token_hash=$2) AS sessions, (SELECT password_hash FROM users WHERE id=$3) AS hash",
      [resetHash, sessionHash, userId]
    );
    assert.equal(Number(rollback.rows[0].tokens), 1);
    assert.equal(Number(rollback.rows[0].sessions), 1);
    assert.equal(rollback.rows[0].hash, "original-synthetic-hash");
    const resets = await Promise.all([reset(async () => "new-hash"), reset(async () => "new-hash")]);
    assert.equal(resets.filter((result) => result.valid).length, 1);
    const revoked = await pool.query("SELECT count(*) AS n FROM sessions WHERE user_id=$1", [userId]);
    assert.equal(Number(revoked.rows[0].n), 0);
    const tokens = await pool.query("SELECT count(*) AS n FROM password_reset_tokens WHERE user_id=$1", [userId]);
    assert.equal(Number(tokens.rows[0].n), 0);

    await pool.query(
      "INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ($1,$2,NOW()+INTERVAL '7 days')",
      [sessionHash, userId]
    );
    const touches = await Promise.all([
      refreshSessionActivity(pool, sessionHash), refreshSessionActivity(pool, sessionHash),
    ]);
    assert.equal(touches.reduce((sum, result) => sum + result.rowCount, 0), 1);
    const expiry = await pool.query("SELECT expires_at > NOW() AS valid FROM sessions WHERE token_hash=$1", [sessionHash]);
    assert.equal(expiry.rows[0].valid, true);

    const first = await pool.connect();
    let second;
    try {
      second = await pool.connect();
      await first.query("BEGIN");
      await first.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [userId]);
      await second.query("BEGIN");
      await second.query("SET LOCAL lock_timeout='100ms'");
      await assert.rejects(
        second.query("UPDATE users SET updated_at=NOW() WHERE id=$1", [userId]),
        (error) => error.code === "55P03"
      );
      await second.query("ROLLBACK");
      await second.query("BEGIN");
      await second.query("SET LOCAL statement_timeout='100ms'");
      await assert.rejects(second.query("SELECT pg_sleep(1)"), (error) => error.code === "57014");
    } finally {
      if (second) await second.query("ROLLBACK").catch(() => {});
      await first.query("ROLLBACK").catch(() => {});
      if (second) second.release();
      first.release();
    }

    const app = require("../index");
    server = await new Promise((resolve) => {
      const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
    });
    const url = `http://127.0.0.1:${server.address().port}/api/auth/import-guest-data`;
    const post = (body) => fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", origin: process.env.WEB_ORIGIN,
        cookie: `mymemo_session=${rawSession}` },
      body: JSON.stringify(body),
    });
    const topicId = crypto.randomUUID();
    const quizId = crypto.randomUUID();
    const payload = {
      importId: crypto.randomUUID(),
      topics: [{ id: topicId, name: "Synthetic topic", icon: "https://example.test/icon" }],
      quizzes: [{ id: quizId, topicId, name: "Synthetic quiz", icon: "https://example.test/icon" }],
      cards: [{ id: crypto.randomUUID(), quizId, question: "Question", answer: "Answer", position: 1 }],
    };
    const imported = await Promise.all([post(payload), post(payload)]);
    assert.deepEqual(imported.map((response) => response.status).sort(), [200, 201]);
    const count = await pool.query("SELECT count(*) AS n FROM topics WHERE id=$1", [topicId]);
    assert.equal(Number(count.rows[0].n), 1);
    const badTopic = crypto.randomUUID();
    const badQuiz = crypto.randomUUID();
    const duplicateCard = { id: crypto.randomUUID(), quizId: badQuiz, question: "Q", answer: "A", position: 1 };
    const rejected = await post({
      importId: crypto.randomUUID(),
      topics: [{ id: badTopic, name: "Rollback topic", icon: "https://example.test/icon" }],
      quizzes: [{ id: badQuiz, topicId: badTopic, name: "Rollback quiz", icon: "https://example.test/icon" }],
      cards: [duplicateCard, duplicateCard],
    });
    assert.ok(rejected.status >= 400);
    const rolledBack = await pool.query("SELECT count(*) AS n FROM topics WHERE id=$1", [badTopic]);
    assert.equal(Number(rolledBack.rows[0].n), 0);
    assert.equal((await pool.query("SELECT 1 AS ok")).rows[0].ok, 1);
    console.log("Isolated PostgreSQL checks passed. Synthetic records remain in the disposable database.");
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
}

main().catch(() => {
  // Avoid printing connection details or database error payloads.
  console.error("Isolated PostgreSQL check failed. Review the script and local test database.");
  process.exitCode = 1;
});
