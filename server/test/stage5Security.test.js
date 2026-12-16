process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test";
process.env.SESSION_SECRET = "synthetic-test-secret-with-32-characters";
process.env.WEB_ORIGIN = "https://app.example.test";
process.env.EMAIL_PROVIDER = "not-configured";
process.env.IMAGE_STORAGE = "local";
process.env.GLOBAL_RATE_LIMIT_ENABLED = "false";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");

function stub(path, exports) {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}

let valid = true;
const user = { id: "00000000-0000-4000-8000-000000000001", email: "test@example.test",
  email_verified_at: true, needs_touch: false, password_hash: "synthetic" };
const otherUser = { ...user, id: "00000000-0000-4000-8000-000000000002" };
const otherHash = crypto.createHash("sha256").update("b".repeat(64)).digest("hex");
stub("../db", {
  async query(sql, values = []) {
    if (sql.includes("FROM sessions s")) return {
      rowCount: valid ? 1 : 0, rows: valid ? [values[0] === otherHash ? otherUser : user] : [],
    };
    if (sql.includes("FROM users") && sql.includes("password_hash")) return { rowCount: 1, rows: [user] };
    if (sql.includes("INSERT INTO sessions") || sql.includes("DELETE FROM sessions")) return { rowCount: 1 };
    if (sql.trim().startsWith("SELECT image_key") && sql.includes("FROM topics")) {
      return { rowCount: 1, rows: [{ image_key: "test" }] };
    }
    if (sql.includes("FROM topics")) return {
      rowCount: 1, rows: [{ id: values[0], name: values[0] === otherUser.id ? "Other" : "Synthetic" }],
    };
    throw new Error("Unexpected query");
  },
});
stub("argon2", { verify: async (_hash, password) => password !== "incorrect" });
stub("../imageStorage", { readImage: async () => ({ mimeType: "image/png", buffer: Buffer.from("synthetic") }) });
const app = require("../index");

test("API cache, session cookie and origin protections on the actual app", async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookie = `mymemo_session=${"a".repeat(64)}`;
  const post = (path, origin = process.env.WEB_ORIGIN) => fetch(base + path, {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email: user.email, password: "synthetic-password" }),
  });
  const login = await post("/api/auth/signin");
  assert.equal(login.status, 200);
  const devCookie = login.headers.get("set-cookie");
  assert.match(devCookie, /HttpOnly/);
  assert.match(devCookie, /SameSite=Lax/);
  assert.match(devCookie, /Path=\//);
  assert.doesNotMatch(devCookie, /; Secure|Domain=/i);
  assert.match(login.headers.get("cache-control"), /private.*no-store/);

  // Configuration is loaded in test mode before checking production cookie flags.
  process.env.NODE_ENV = "production";
  try {
    const prod = await post("/api/auth/signin");
    const header = prod.headers.get("set-cookie");
    assert.match(header, /; Secure/);
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    assert.match(header, /Max-Age=604800/);
    assert.doesNotMatch(header, /Domain=/i);
    const logout = await fetch(base + "/api/auth/logout", {
      method: "POST", headers: { origin: process.env.WEB_ORIGIN, cookie },
    });
    const cleared = logout.headers.get("set-cookie");
    assert.match(cleared, /Path=\//);
    assert.match(cleared, /; Secure/);
    assert.match(cleared, /HttpOnly/);
    assert.match(cleared, /SameSite=Lax/);
    assert.match(cleared, /Expires=Thu, 01 Jan 1970/);
  } finally {
    process.env.NODE_ENV = "test";
  }

  const topics = await fetch(base + "/api/topics", { headers: { cookie } });
  assert.equal(topics.status, 200);
  assert.match(topics.headers.get("cache-control"), /private.*no-store/);
  const conditional = await fetch(base + "/api/topics", {
    headers: { cookie, "if-none-match": topics.headers.get("etag") },
  });
  assert.equal(conditional.status, 200);
  const switched = await fetch(base + "/api/topics", {
    headers: { cookie: `mymemo_session=${"b".repeat(64)}`, "if-none-match": topics.headers.get("etag") },
  });
  assert.equal(switched.status, 200);
  assert.equal((await switched.json()).topics[0].id, otherUser.id);
  const image = await fetch(base + `/api/topics/${user.id}/image`, { headers: { cookie } });
  assert.equal(image.status, 200);
  assert.match(image.headers.get("cache-control"), /private.*no-store/);
  assert.equal(image.headers.get("x-content-type-options"), "nosniff");
  const wrongPassword = await fetch(base + "/api/auth/change-email", {
    method: "POST",
    headers: { origin: process.env.WEB_ORIGIN, cookie, "content-type": "application/json" },
    body: JSON.stringify({ newEmail: "new@example.test", currentPassword: "incorrect" }),
  });
  assert.equal(wrongPassword.status, 401);
  assert.equal((await wrongPassword.json()).error.code, "INVALID_CURRENT_PASSWORD");
  assert.equal((await fetch(base + "/api/auth/me", { headers: { cookie } })).status, 200);
  valid = false;
  const revoked = await fetch(base + "/api/topics", { headers: { cookie } });
  assert.equal(revoked.status, 401);
  assert.equal((await revoked.json()).error.code, "NOT_SIGNED_IN");
  assert.match(revoked.headers.get("cache-control"), /private.*no-store/);
  const rejected = await post("/api/auth/signin", "https://attacker.example");
  assert.equal(rejected.status, 403);
  assert.match(rejected.headers.get("cache-control"), /private.*no-store/);
});

test("frontend session errors, concurrent expiry and stale bodies", async () => {
  const { createAccountSession } = await import("../../src/utils/accountSession.mjs");
  let expired = 0;
  let response = () => Promise.resolve(Response.json({ error: { code: "INVALID_CURRENT_PASSWORD" } }, { status: 401 }));
  const session = createAccountSession((...args) => response(...args), () => expired++);
  assert.equal((await session.request("/")).status, 401);
  response = () => Promise.resolve(Response.json({ error: { code: "FORBIDDEN" } }, { status: 403 }));
  await session.request("/");
  response = () => Promise.resolve(Response.json({}, { status: 500 }));
  await session.request("/");
  response = () => Promise.reject(new TypeError("offline"));
  await assert.rejects(session.request("/"), /offline/);
  assert.equal(expired, 0);

  response = () => Promise.resolve(Response.json({ error: { code: "NOT_SIGNED_IN" } }, { status: 401 }));
  const results = await Promise.allSettled([session.request("/"), session.request("/")]);
  assert.equal(expired, 1);
  assert.equal(results.filter((r) => r.status === "rejected").length, 1);
  response = () => Promise.resolve(Response.json({ private: "old account" }));
  const old = await session.request("/");
  session.advance();
  await assert.rejects(old.json(), { name: "AbortError" });
  let finish;
  response = () => new Promise((resolve) => { finish = resolve; });
  const pending = session.request("/");
  session.advance();
  finish(Response.json({ private: "old account" }));
  await assert.rejects(pending, { name: "AbortError" });
});
