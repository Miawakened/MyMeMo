// Route tests use only a synthetic database and a stub email service.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://audit_test:audit_test@127.0.0.1:1/audit_test";
process.env.SESSION_SECRET = "test-only-stage-3-routes-at-least-32-characters";
process.env.WEB_ORIGIN = "https://app.example.test";
process.env.EMAIL_PROVIDER = "resend";
process.env.EMAIL_API_KEY = "test-stub-key";
process.env.EMAIL_FROM = "Test <test@example.test>";
process.env.IMAGE_STORAGE = "local";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const crypto = require("node:crypto");
const http = require("node:http");
const express = require("express");

const verifiedId = "00000000-0000-4000-8000-000000000001";
const unverifiedId = "00000000-0000-4000-8000-000000000002";
function freshState() {
  return {
    users: new Map([
      ["verified@example.test", { id: verifiedId, email: "verified@example.test", verified: true }],
      ["unverified@example.test", { id: unverifiedId, email: "unverified@example.test", verified: false }],
    ]),
    cooldowns: new Map(), verification: new Map([["old-verify", unverifiedId]]),
    resets: new Map([["old-reset", verifiedId]]), receipts: new Map(),
    changeTokens: new Map(),
    topics: [], quizzes: [], cards: [], delivered: [], events: [],
    failDelivery: false, failCard: false, sessionWrites: 0,
  };
}
let state = freshState();
const result = (rows = []) => ({ rows, rowCount: rows.length });

async function execute(sql, values = []) {
  const q = sql.replace(/\s+/g, " ").trim();
  if (q.includes("FROM sessions s JOIN users u")) {
    return result([{ id: verifiedId, email: "verified@example.test" }]);
  }
  if (q.startsWith("UPDATE sessions")) { state.sessionWrites++; return { rowCount: 1 }; }
  if (q.startsWith("DELETE FROM email_recipient_cooldowns") && q.includes("last_sent_at IS NULL")) return { rowCount: 0 };
  if (q.startsWith("INSERT INTO email_recipient_cooldowns")) {
    const [key, reservationId] = values;
    if (state.cooldowns.has(key)) return result();
    state.cooldowns.set(key, { reservationId, sent: false });
    return result([{ recipient_key: key }]);
  }
  if (q.startsWith("UPDATE email_recipient_cooldowns")) {
    const row = state.cooldowns.get(values[0]);
    if (!row || row.reservationId !== values[1]) return { rowCount: 0 };
    row.sent = true; row.reservationId = null;
    return { rowCount: 1 };
  }
  if (q.startsWith("DELETE FROM email_recipient_cooldowns")) {
    const row = state.cooldowns.get(values[0]);
    if (!row || row.reservationId !== values[1]) return { rowCount: 0 };
    state.cooldowns.delete(values[0]);
    return { rowCount: 1 };
  }
  if (q.startsWith("SELECT id, email FROM users WHERE email_normalized")) {
    const user = state.users.get(values[0]);
    const wantsVerified = q.includes("email_verified_at IS NOT NULL");
    return result(user && user.verified === wantsVerified ? [user] : []);
  }
  if (q.startsWith("SELECT password_hash, email_normalized FROM users WHERE id")) {
    return result([{ password_hash: "synthetic-hash", email_normalized: "verified@example.test" }]);
  }
  if (q.startsWith("SELECT id FROM users WHERE email_normalized")) {
    const user = state.users.get(values[0]); return result(user ? [user] : []);
  }
  if (q.startsWith("DELETE FROM email_change_tokens WHERE expires_at")) return { rowCount: 0 };
  if (q.startsWith("SELECT new_email, new_email_normalized, token_hash, expires_at, created_at FROM email_change_tokens")) {
    const token = state.changeTokens.get(values[0]); return result(token ? [token] : []);
  }
  if (q.startsWith("INSERT INTO email_change_tokens")) {
    state.changeTokens.set(values[0], {
      new_email: values[1], new_email_normalized: values[2], token_hash: values[3],
      expires_at: "synthetic-expiry", created_at: "synthetic-created",
    });
    return { rowCount: 1 };
  }
  if (q.startsWith("UPDATE email_change_tokens SET")) {
    const token = state.changeTokens.get(values[0]);
    if (!token || token.token_hash !== values[1]) return { rowCount: 0 };
    state.changeTokens.set(values[0], {
      new_email: values[2], new_email_normalized: values[3], token_hash: values[4],
      expires_at: values[5], created_at: values[6],
    });
    return { rowCount: 1 };
  }
  if (q.startsWith("DELETE FROM email_change_tokens WHERE user_id")) {
    const token = state.changeTokens.get(values[0]);
    if (token?.token_hash === values[1]) state.changeTokens.delete(values[0]);
    return { rowCount: 1 };
  }
  if (q.startsWith("INSERT INTO users")) {
    const email = values[0];
    if (state.users.has(email)) { const error = new Error("duplicate"); error.code = "23505"; error.constraint = "users_email_normalized_unique"; throw error; }
    const user = { id: crypto.randomUUID(), email, verified: false };
    state.users.set(email, user);
    return result([user]);
  }
  for (const [table, collection] of [["verification_tokens", state.verification], ["password_reset_tokens", state.resets]]) {
    if (q.startsWith(`INSERT INTO ${table}`)) {
      collection.set(values[0], values[1]); return { rowCount: 1 };
    }
    if (q.startsWith(`DELETE FROM ${table} WHERE user_id`) && q.includes("token_hash")) {
      for (const [hash, userId] of collection) {
        if (userId === values[0] && (q.includes("<>") ? hash !== values[1] : hash === values[1])) collection.delete(hash);
      }
      return { rowCount: 1 };
    }
  }
  if (q.startsWith("INSERT INTO guest_import_receipts")) {
    const key = `${values[0]}:${values[1]}`;
    if (state.receipts.has(key)) return { rowCount: 0 };
    state.receipts.set(key, values[2]); return { rowCount: 1 };
  }
  if (q.startsWith("SELECT payload_hash FROM guest_import_receipts")) {
    const hash = state.receipts.get(`${values[0]}:${values[1]}`);
    return result(hash ? [{ payload_hash: hash }] : []);
  }
  for (const table of ["topics", "quizzes", "cards"]) {
    if (q.startsWith(`INSERT INTO ${table} `)) {
      if (table === "cards" && state.failCard) throw new Error("synthetic insert failure");
      state[table].push(values); return { rowCount: 1 };
    }
  }
  throw new Error(`Unexpected mock query: ${q}`);
}

const pool = {
  query: execute,
  async connect() {
    let snapshot;
    return {
      async query(sql, values) {
        if (sql === "BEGIN") { snapshot = structuredClone(state); return {}; }
        if (sql === "COMMIT") return {};
        if (sql === "ROLLBACK") { state = snapshot; return {}; }
        return execute(sql, values);
      },
      release() {},
    };
  },
};
function stub(path, exports) {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}
stub("../db", pool);
const send = async (kind, email) => {
  if (state.failDelivery) {
    const error = new Error("synthetic delivery failure");
    error.deliveryRejected = state.failDelivery !== "ambiguous";
    throw error;
  }
  state.delivered.push({ kind, email });
};
stub("../emailService", {
  sendVerificationEmail: (email) => send("verification", email),
  sendPasswordResetEmail: (email) => send("reset", email),
  sendPasswordChangedEmail: (email) => send("changed", email),
  sendEmailChangeVerification: (email) => send("change", email),
});

test("ambiguous email delivery retains the token and cooldown", async (t) => {
  const post = await serve(t);
  state.failDelivery = "ambiguous";
  assert.equal((await post("/request-password-reset", { email: "verified@example.test" }, "198.51.100.30")).status, 200);
  assert.equal(state.cooldowns.size, 1);
  assert.equal(state.resets.size, 2);
  state.failDelivery = false;
  await post("/request-password-reset", { email: "verified@example.test" }, "198.51.100.31");
  assert.equal(state.delivered.length, 0);
});
stub("argon2", { argon2id: 2, hash: async () => "synthetic-hash", verify: async () => true });
require("../requestLogging").logOperationalEvent = (event) => state.events.push(event);
const authRouter = require("../routes/auth");
const { jsonBodyParser } = require("../jsonBodyParser");
const { errorHandler } = require("../middleware");

async function serve(t) {
  state = freshState();
  const app = express();
  app.set("trust proxy", 1);
  app.use(jsonBodyParser);
  app.use("/api/auth", authRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return async (path, body, ip = "198.51.100.1", signedIn = false) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json", "x-forwarded-for": ip,
        ...(signedIn ? { cookie: `mymemo_session=${"a".repeat(64)}` } : {}),
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}

function library() {
  const topic = "00000000-0000-4000-8000-000000000010";
  const quiz = "00000000-0000-4000-8000-000000000011";
  return {
    importId: "00000000-0000-4000-8000-000000000012",
    topics: [{ id: topic, name: "Biology", icon: "https://example.test/icon" }],
    quizzes: [{ id: quiz, name: "Quiz", topicId: topic, icon: "https://example.test/icon" }],
    cards: [{ id: "00000000-0000-4000-8000-000000000013", quizId: quiz, question: "Q", answer: "A", position: 1 }],
  };
}

test("authenticated imports are atomic and idempotent; invalid requests write nothing", async (t) => {
  const post = await serve(t);
  const malformed = await post("/import-guest-data", "{", undefined, true);
  assert.equal(malformed.status, 400); assert.equal(malformed.body.error.code, "INVALID_GUEST_IMPORT_JSON");
  const oversized = await post("/import-guest-data", "x".repeat(10 * 1024 * 1024 + 1), undefined, true);
  assert.equal(oversized.status, 413); assert.equal(oversized.body.error.code, "GUEST_IMPORT_TOO_LARGE");
  assert.equal((await post("/signin", "x".repeat(11 * 1024))).status, 413);
  const invalid = library(); invalid.cards[0].quizId = verifiedId;
  assert.equal((await post("/import-guest-data", invalid, undefined, true)).status, 400);
  const tooMany = library(); tooMany.cards = Array(2501).fill({});
  assert.equal((await post("/import-guest-data", tooMany, undefined, true)).body.error.code, "GUEST_IMPORT_LIMIT_EXCEEDED");
  assert.equal(state.receipts.size, 0);
  assert.equal(state.sessionWrites, 0);
  state.failCard = true;
  assert.equal((await post("/import-guest-data", library(), undefined, true)).status, 500);
  assert.equal(state.receipts.size, 0);
  assert.equal(state.sessionWrites, 0);
  assert.equal(state.topics.length + state.quizzes.length + state.cards.length, 0);
  state.failCard = false;
  assert.equal((await post("/import-guest-data", library(), undefined, true)).status, 201);
  assert.equal((await post("/import-guest-data", library(), undefined, true)).body.alreadyImported, true);
  const changed = library(); changed.topics[0].name = "Changed";
  assert.equal((await post("/import-guest-data", changed, undefined, true)).status, 409);
  assert.equal(state.topics.length, 1); assert.equal(state.quizzes.length, 1); assert.equal(state.cards.length, 1);
});

test("public email routes share recipient cooldowns across IPs without invalidating old links", async (t) => {
  const post = await serve(t);
  const [first, second] = await Promise.all([
    post("/request-password-reset", { email: " VERIFIED@example.test " }, "198.51.100.2"),
    post("/request-password-reset", { email: "verified@example.test" }, "198.51.100.3"),
  ]);
  assert.deepEqual(first.body, second.body);
  assert.equal(state.delivered.filter((mail) => mail.kind === "reset").length, 1);
  assert.equal(state.resets.size, 1);
  const unknown = await post("/request-password-reset", { email: "missing@example.test" }, "198.51.100.4");
  assert.deepEqual(unknown.body, first.body);
  const resetTokens = [...state.resets.keys()];
  await post("/request-password-reset", { email: "verified@example.test" }, "198.51.100.14");
  assert.deepEqual([...state.resets.keys()], resetTokens);
  const verify = await post("/resend-verification", { email: "unverified@example.test" }, "198.51.100.5");
  const verificationTokens = [...state.verification.keys()];
  const repeat = await post("/resend-verification", { email: "unverified@example.test" }, "198.51.100.6");
  const missing = await post("/resend-verification", { email: "missing@example.test" }, "198.51.100.7");
  assert.deepEqual(verify.body, repeat.body); assert.deepEqual(verify.body, missing.body);
  assert.equal(state.delivered.filter((mail) => mail.kind === "verification").length, 1);
  assert.deepEqual([...state.verification.keys()], verificationTokens);
  assert.equal(state.verification.has("old-verify"), false);
  assert.equal(state.resets.has("old-reset"), false);
});

test("failed email delivery releases cooldown and preserves previous links for retry", async (t) => {
  const post = await serve(t);
  state.failDelivery = true;
  const failed = await post("/request-password-reset", { email: "verified@example.test" }, "198.51.100.8");
  assert.equal(failed.status, 200);
  assert.equal(state.resets.has("old-reset"), true);
  assert.equal(state.cooldowns.size, 0);
  assert.equal(state.resets.size, 1);
  assert.deepEqual(state.events, ["email_delivery_failed"]);
  assert.doesNotMatch(JSON.stringify(state.events), /verified@example\.test/);
  state.failDelivery = false;
  assert.deepEqual((await post("/request-password-reset", { email: "missing@example.test" }, "198.51.100.9")).body, failed.body);
  assert.equal((await post("/request-password-reset", { email: "verified@example.test" }, "198.51.100.10")).status, 200);
  assert.equal(state.delivered.length, 1);
});

test("registration email also reserves the recipient before a resend", async (t) => {
  const post = await serve(t);
  assert.equal((await post("/signup", { email: "new@example.test", password: "a sufficiently long password" }, "198.51.100.11")).status, 201);
  assert.equal((await post("/resend-verification", { email: "new@example.test" }, "198.51.100.12")).status, 200);
  assert.equal(state.delivered.length, 1);
  assert.equal(state.delivered[0].kind, "verification");
});

test("email changes cannot bypass cooldown and failed delivery restores the prior link", async (t) => {
  const post = await serve(t);
  const change = (email, ip) => post("/change-email", {
    newEmail: email, currentPassword: "synthetic-password",
  }, ip, true);
  assert.equal((await change("first@example.test", "198.51.100.20")).status, 200);
  const previous = structuredClone(state.changeTokens.get(verifiedId));
  assert.equal((await change("first@example.test", "198.51.100.21")).status, 429);
  assert.deepEqual(state.changeTokens.get(verifiedId), previous);
  state.failDelivery = true;
  assert.equal((await change("second@example.test", "198.51.100.22")).status, 500);
  assert.deepEqual(state.changeTokens.get(verifiedId), previous);
  state.failDelivery = false;
  assert.equal((await change("second@example.test", "198.51.100.23")).status, 200);
  assert.equal(state.delivered.length, 2);
});
