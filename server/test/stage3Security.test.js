// Synthetic, local-only tests. Never load a real database or email provider.
process.env.NODE_ENV = "test";
process.env.PORT = "0";
process.env.DATABASE_URL = "postgresql://audit_test:audit_test@127.0.0.1:1/audit_test";
process.env.SESSION_SECRET = "test-only-stage-3-secret-at-least-32-characters";
process.env.WEB_ORIGIN = "https://app.example.test";
process.env.EMAIL_PROVIDER = "not-configured";
process.env.EMAIL_API_KEY = "";
process.env.EMAIL_FROM = "";
process.env.IMAGE_STORAGE = "local";

const assert = require("node:assert/strict");
const http = require("node:http");
const { test } = require("node:test");
const express = require("express");
const { jsonBodyParser } = require("../jsonBodyParser");
const { errorHandler } = require("../middleware");
const authRouter = require("../routes/auth");
const {
  guestImportSchema, MAX_IMPORTED_TOPICS, MAX_IMPORTED_QUIZZES,
  MAX_IMPORTED_CARDS, MAX_IMPORTED_RECORDS,
} = require("../schemas/guestImport");
const { resetPasswordWithToken } = require("../passwordResetService");
const { resetPasswordSchema } = require("../schemas/auth");
const {
  recipientKey, reserveEmailRecipient, markEmailRecipientSent, releaseEmailRecipient,
} = require("../emailCooldown");

function id(n) {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

function library(topics = 1, quizzes = 1, cards = 1) {
  return {
    importId: id(90000),
    topics: Array.from({ length: topics }, (_, i) => ({
      id: id(i + 1), name: `Topic ${i}`, icon: "https://example.test/topic.png",
    })),
    quizzes: Array.from({ length: quizzes }, (_, i) => ({
      id: id(i + 10000), name: `Quiz ${i}`, topicId: id(1), icon: "https://example.test/quiz.png",
    })),
    cards: Array.from({ length: cards }, (_, i) => ({
      id: id(i + 20000), quizId: id(10000), question: "Question", answer: "Answer", position: i + 1,
    })),
  };
}

test("guest imports enforce per-type, total, field and relationship limits", () => {
  assert.equal(guestImportSchema.safeParse(library()).success, true);
  assert.equal(guestImportSchema.safeParse(library(MAX_IMPORTED_TOPICS + 1)).success, false);
  assert.equal(guestImportSchema.safeParse(library(1, MAX_IMPORTED_QUIZZES + 1)).success, false);
  assert.equal(guestImportSchema.safeParse(library(1, 1, MAX_IMPORTED_CARDS + 1)).success, false);
  assert.ok(MAX_IMPORTED_TOPICS + MAX_IMPORTED_QUIZZES + MAX_IMPORTED_CARDS > MAX_IMPORTED_RECORDS);
  const overTotal = guestImportSchema.safeParse(library(MAX_IMPORTED_TOPICS, MAX_IMPORTED_QUIZZES, MAX_IMPORTED_CARDS));
  assert.equal(overTotal.success, false);
  assert.ok(overTotal.error.issues.some((issue) => issue.message.includes("total topics")));
  const disconnected = library();
  disconnected.quizzes[0].topicId = id(999);
  disconnected.cards[0].quizId = id(998);
  assert.equal(guestImportSchema.safeParse(disconnected).success, false);
  const longCard = library();
  longCard.cards[0].question = "x".repeat(4001);
  assert.equal(guestImportSchema.safeParse(longCard).success, false);
});

function request(port, agent, path, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1", port, path, agent, method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json", "content-length": Buffer.byteLength(body) } : {},
    }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, data, connection: res.headers.connection, reusedSocket: req.reusedSocket }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

test("unauthenticated imports bypass parsing and close unread uploads safely", async (t) => {
  const app = express();
  app.use(jsonBodyParser);
  app.use("/api/auth", authRouter);
  app.get("/health", (_req, res) => res.send("ok"));
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  t.after(() => { agent.destroy(); server.close(); });
  const port = server.address().port;
  for (const path of ["/api/auth/import-guest-data", "/API/AUTH/IMPORT-GUEST-DATA/"]) {
    const result = await request(port, agent, path, "{" + "x".repeat(100_000));
    assert.equal(result.status, 401);
    assert.equal(JSON.parse(result.data).error.code, "NOT_SIGNED_IN");
    assert.equal(result.connection, "close");
    const health = await request(port, agent, "/health");
    assert.equal(health.status, 200);
    assert.equal(health.reusedSocket, false);
    assert.equal((await request(port, agent, "/health")).reusedSocket, true);
  }
});

function resetPool({ valid = true, failUpdate = false } = {}) {
  const state = { token: valid, sessions: true, password: "old", events: [] };
  const pool = {
    async query(sql) {
      state.events.push("precheck");
      assert.match(sql, /expires_at > NOW\(\)/);
      return { rowCount: state.token ? 1 : 0, rows: state.token ? [{ user_id: "user" }] : [] };
    },
    async connect() {
      let snapshot;
      let claimed = false;
      return {
        async query(sql) {
          if (sql === "BEGIN") { snapshot = { ...state }; return {}; }
          if (sql === "ROLLBACK") { if (claimed) Object.assign(state, snapshot); return {}; }
          if (sql === "COMMIT") return {};
          if (/SELECT email FROM users/.test(sql)) return { rowCount: 1, rows: [{ email: "user@example.test" }] };
          if (/DELETE FROM password_reset_tokens[\s\S]*RETURNING user_id/.test(sql)) {
            assert.match(sql, /expires_at > clock_timestamp\(\)/);
            const found = state.token;
            state.token = false;
            claimed = found;
            return { rowCount: found ? 1 : 0, rows: found ? [{ user_id: "user" }] : [] };
          }
          if (/UPDATE users/.test(sql)) {
            if (failUpdate) throw new Error("synthetic update failure");
            state.password = "new";
            return { rowCount: 1 };
          }
          if (/DELETE FROM password_reset_tokens/.test(sql)) return {};
          if (/DELETE FROM sessions/.test(sql)) { state.sessions = false; return {}; }
          throw new Error(`Unexpected mock query: ${sql}`);
        },
        release() {},
      };
    },
  };
  return { pool, state };
}

test("invalid reset tokens avoid hashing; successful resets consume tokens and revoke sessions", async () => {
  let hashes = 0;
  const hashPassword = async () => { hashes++; return "hash"; };
  const invalid = resetPool({ valid: false });
  assert.deepEqual(await resetPasswordWithToken({ pool: invalid.pool, tokenHash: "x", newPassword: "x", hashPassword }), { valid: false });
  assert.equal(hashes, 0);
  const valid = resetPool();
  assert.equal((await resetPasswordWithToken({ pool: valid.pool, tokenHash: "x", newPassword: "x", hashPassword })).valid, true);
  assert.equal(hashes, 1);
  assert.equal(valid.state.token, false);
  assert.equal(valid.state.sessions, false);
  assert.equal((await resetPasswordWithToken({ pool: valid.pool, tokenHash: "x", newPassword: "x", hashPassword })).valid, false);
  assert.equal(hashes, 1);
});

test("reset password validation preserves token and password requirements", () => {
  const token = "a".repeat(64);
  assert.equal(resetPasswordSchema.safeParse({ token, newPassword: "short" }).success, false);
  assert.equal(resetPasswordSchema.safeParse({ token: "invalid", newPassword: "a long enough password" }).success, false);
  assert.equal(resetPasswordSchema.safeParse({ token, newPassword: "a long enough password" }).success, true);
});

test("a failed password update rolls back token consumption", async () => {
  const { pool, state } = resetPool({ failUpdate: true });
  await assert.rejects(resetPasswordWithToken({ pool, tokenHash: "x", newPassword: "x", hashPassword: async () => "hash" }), /synthetic/);
  assert.equal(state.token, true);
  assert.equal(state.sessions, true);
  assert.equal(state.password, "old");
});

test("concurrent resets can claim a token only once in the simulated database", async () => {
  const { pool, state } = resetPool();
  let releaseHashes;
  const barrier = new Promise((resolve) => { releaseHashes = resolve; });
  let hashes = 0;
  const hashPassword = async () => { if (++hashes === 2) releaseHashes(); await barrier; return "hash"; };
  const args = { pool, tokenHash: "x", newPassword: "x", hashPassword };
  const results = await Promise.all([resetPasswordWithToken(args), resetPasswordWithToken(args)]);
  assert.equal(results.filter((result) => result.valid).length, 1);
  assert.equal(state.token, false);
});

function cooldownPool() {
  const rows = new Map();
  async function query(sql, values = []) {
    if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return {};
    if (/DELETE FROM email_recipient_cooldowns[\s\S]*last_sent_at IS NULL/.test(sql)) return { rowCount: 0 };
    const [key, reservationId] = values;
    const row = rows.get(key);
    if (/INSERT INTO email_recipient_cooldowns/.test(sql)) {
      if (row) return { rowCount: 0, rows: [] };
      rows.set(key, { reservationId, sent: false });
      return { rowCount: 1, rows: [{ recipient_key: key }] };
    }
    if (/UPDATE email_recipient_cooldowns/.test(sql)) {
      if (!row || row.reservationId !== reservationId) return { rowCount: 0 };
      row.sent = true;
      row.reservationId = null;
      return { rowCount: 1 };
    }
    if (/DELETE FROM email_recipient_cooldowns/.test(sql)) {
      if (!row || row.reservationId !== reservationId) return { rowCount: 0 };
      rows.delete(key);
      return { rowCount: 1 };
    }
    throw new Error(`Unexpected mock query: ${sql}`);
  }
  return { rows, query, async connect() { return { query, release() {} }; } };
}

test("recipient reservations normalize addresses, suppress repeats and release on failure", async () => {
  const pool = cooldownPool();
  assert.equal(recipientKey(" A@Example.test "), recipientKey("a@example.test"));
  assert.doesNotMatch(recipientKey("a@example.test"), /example/);
  const [first, second] = await Promise.all([
    reserveEmailRecipient(pool, " A@Example.test "),
    reserveEmailRecipient(pool, "a@example.test"),
  ]);
  assert.equal([first, second].filter(Boolean).length, 1);
  const reservation = first || second;
  assert.equal(await releaseEmailRecipient(pool, reservation), true);
  const retry = await reserveEmailRecipient(pool, "a@example.test");
  assert.ok(retry);
  assert.equal(await markEmailRecipientSent(pool, retry), true);
  assert.equal(await reserveEmailRecipient(pool, "a@example.test"), null);
  assert.ok(await reserveEmailRecipient(pool, "b@example.test"));
});
