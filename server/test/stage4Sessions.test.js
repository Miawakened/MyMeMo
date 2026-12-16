process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test";
process.env.SESSION_SECRET = "synthetic-test-secret-with-32-characters";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const filename = require.resolve("../db");
let needsTouch = false;
let valid = true;
let updates = 0;
const pool = {
  async query(sql) {
    if (sql.includes("FROM sessions s")) {
      assert.match(sql, /expires_at > NOW\(\)/);
      return { rowCount: valid ? 1 : 0, rows: valid ? [{ id: "user", email: "test@example.test", needs_touch: needsTouch }] : [] };
    }
    if (sql.includes("UPDATE sessions")) {
      assert.match(sql, /expires_at > clock_timestamp\(\)/);
      assert.match(sql, /last_used_at <= NOW\(\) - INTERVAL '5 minutes'/);
      assert.doesNotMatch(sql, /SET expires_at/);
      updates++;
      return { rowCount: 1 };
    }
    throw new Error("Unexpected query");
  },
};
require.cache[filename] = { id: filename, filename, loaded: true, exports: pool };
const { requireAuth } = require("../middleware");

test("session activity is refreshed only when due and invalid sessions stay invalid", async () => {
  const authenticate = () => new Promise((resolve) => requireAuth(
    { headers: { cookie: `mymemo_session=${"a".repeat(64)}` } }, {}, resolve
  ));
  assert.equal(await authenticate(), undefined);
  assert.equal(updates, 0);
  needsTouch = true;
  assert.equal(await authenticate(), undefined);
  assert.equal(updates, 1);
  valid = false;
  assert.equal((await authenticate()).statusCode, 401);
  assert.equal(updates, 1);
});

test("database pool receives server-side timeouts and bounded acquisition", () => {
  const pgPath = require.resolve("pg");
  let options;
  require.cache[pgPath] = { id: pgPath, filename: pgPath, loaded: true, exports: {
    Pool: class { constructor(o) { options = o; } on() {} },
  } };
  delete require.cache[filename];
  require("../db");
  assert.equal(options.connectionTimeoutMillis, 5000);
  assert.equal(options.idleTimeoutMillis, 30000);
  assert.equal(options.statement_timeout, 120000);
  assert.equal(options.lock_timeout, 5000);
  assert.equal(options.max, undefined);
});
