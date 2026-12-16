process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test";
process.env.SESSION_SECRET = "synthetic-test-secret-with-32-characters";
process.env.IMAGE_STORAGE = "local";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");

function stub(path, exports) {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}

test("production configuration rejects a short secret without loading local credentials", () => {
  const configPath = require.resolve("../config");
  const dotenvPath = require.resolve("dotenv");
  const oldConfig = require.cache[configPath];
  const oldDotenv = require.cache[dotenvPath];
  const oldMode = process.env.NODE_ENV;
  const oldSecret = process.env.SESSION_SECRET;
  try {
    stub("dotenv", { config() {} });
    delete require.cache[configPath];
    process.env.NODE_ENV = "production";
    process.env.SESSION_SECRET = "short";
    assert.throws(() => require("../config"), /SESSION_SECRET/);
    process.env.SESSION_SECRET = "x".repeat(32);
    assert.doesNotThrow(() => require("../config"));
  } finally {
    process.env.NODE_ENV = oldMode;
    process.env.SESSION_SECRET = oldSecret;
    if (oldConfig) require.cache[configPath] = oldConfig;
    else delete require.cache[configPath];
    if (oldDotenv) require.cache[dotenvPath] = oldDotenv;
    else delete require.cache[dotenvPath];
  }
});

test("image cleanup does not hold a PostgreSQL pool connection after commit", async (t) => {
  const events = [];
  const id = "00000000-0000-4000-8000-000000000001";
  const client = {
    async query(sql) {
      if (sql === "BEGIN" || sql === "COMMIT") { events.push(sql); return {}; }
      if (sql.includes("SELECT image_key")) return { rowCount: 1, rows: [{ image_key: "old" }] };
      if (sql.includes("UPDATE")) return { rowCount: 1, rows: [{ id }] };
      throw new Error("Unexpected query");
    },
    release() { events.push("release"); },
  };
  stub("../db", {
    async query(sql) {
      if (sql.includes("FROM sessions s")) return { rowCount: 1, rows: [{ id, email: "test@example.test", needs_touch: false }] };
      throw new Error("Unexpected query");
    },
    async connect() { return client; },
  });
  stub("../imageStorage", {
    async deleteImage() {
      events.push("delete");
      assert.deepEqual(events.slice(-3), ["COMMIT", "release", "delete"]);
    },
  });
  const app = express();
  app.use(express.json());
  app.use("/topics", require("../routes/topics"));
  app.use("/quizzes", require("../routes/quizzes"));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  for (const resource of ["topics", "quizzes"]) {
    events.length = 0;
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${resource}/${id}/icon`, {
      method: "PATCH",
      headers: { cookie: `mymemo_session=${"a".repeat(64)}`, "content-type": "application/json" },
      body: JSON.stringify({ icon: "https://example.test/icon.png" }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(events, ["BEGIN", "COMMIT", "release", "delete"]);
  }
});
