process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "synthetic-test-secret-with-32-characters";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test";
process.env.IMAGE_STORAGE = "local";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
let owned = false;
let saves = 0;
let failSave = false;
let deletes = 0;
let queries = [];
const pool = {
  async query(sql) {
    queries.push(sql);
    if (sql.includes("FROM sessions s")) return { rowCount: 1, rows: [{ id: "user", email: "test@example.test", needs_touch: false }] };
    if (sql.includes("SELECT image_key")) return { rowCount: owned ? 1 : 0, rows: owned ? [{ image_key: "old-image" }] : [] };
    if (sql.includes("UPDATE topics") || sql.includes("UPDATE quizzes")) return { rowCount: 1, rows: [{ id: "resource" }] };
    throw new Error("Unexpected query");
  },
};
function stub(path, exports) {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}
stub("../db", pool);
stub("../imageStorage", {
  async saveImage() { saves++; if (failSave) throw new Error("synthetic storage failure"); return { imageKey: "synthetic" }; },
  async deleteImage() { deletes++; },
  async readImage() { throw new Error("Unexpected read"); },
});
const topics = require("../routes/topics");
const quizzes = require("../routes/quizzes");
const { errorHandler } = require("../middleware");
const id = "00000000-0000-4000-8000-000000000001";

test("ownership precedes multipart processing for both resource types", async (t) => {
  const app = express();
  app.use("/topics", topics);
  app.use("/quizzes", quizzes);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  async function upload(path, size = 8) {
    const data = new FormData();
    data.append("image", new Blob([new Uint8Array(size)], { type: "image/png" }), "test.png");
    return fetch(`http://127.0.0.1:${server.address().port}/${path}/${id}/image`, {
      method: "POST", headers: { cookie: `mymemo_session=${"a".repeat(64)}` }, body: data,
    });
  }
  for (const path of ["topics", "quizzes"]) {
    owned = false; saves = 0; queries = [];
    assert.equal((await upload(path, 2 * 1024 * 1024 + 1)).status, 404);
    assert.equal(saves, 0);
    assert.equal(queries.filter((q) => q.includes("SELECT image_key")).length, 1);
    owned = true;
    assert.equal((await upload(path, 2 * 1024 * 1024 + 1)).status, 400);
    assert.equal(saves, 0);
    assert.equal((await upload(path)).status, 200);
    assert.equal(saves, 1);
    failSave = true; deletes = 0;
    assert.equal((await upload(path)).status, 500);
    assert.equal(deletes, 0);
    failSave = false;
  }
});
