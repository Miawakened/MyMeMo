// Isolated synthetic HTTP tests. Set safe configuration before loading server
// modules so no test can connect to a real database or email/storage provider.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://audit_test:audit_test@127.0.0.1:1/audit_test";
process.env.SESSION_SECRET = "test-only-not-a-production-secret";
process.env.WEB_ORIGIN = "https://app.example.test";
process.env.EMAIL_PROVIDER = "not-configured";
process.env.EMAIL_FROM = "";
process.env.EMAIL_API_KEY = "";
process.env.SUPPORT_EMAIL = "";
process.env.IMAGE_STORAGE = "local";
process.env.R2_ACCOUNT_ID = "";
process.env.R2_BUCKET_NAME = "";
process.env.R2_ACCESS_KEY_ID = "";
process.env.R2_SECRET_ACCESS_KEY = "";
process.env.GLOBAL_RATE_LIMIT_ENABLED = "false";

const assert = require("node:assert/strict");
const http = require("node:http");
const { test } = require("node:test");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  createBoundedLogger,
  createRequestLogging,
  routeLabel,
  MAX_BUCKETS,
} = require("../requestLogging");
const { createGlobalRequestLimiter } = require("../globalRequestLimiter");
const { ApiError, notFoundHandler, errorHandler } = require("../middleware");

function createTestApp({ lines, limit = 100, includeParser = true } = {}) {
  const logger = createBoundedLogger({ write: (line) => lines.push(line) });
  const app = express();
  app.set("trust proxy", 1);
  app.use(createRequestLogging(logger));
  app.use(createGlobalRequestLimiter({ enabled: true, limit, windowMs: 60_000 }));
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.get("Origin") !== "https://app.example.test") {
      res.locals.requestLogEvent = "origin_rejected";
      return next(new ApiError(403, "INVALID_ORIGIN", "Origin rejected."));
    }
    next();
  });
  if (includeParser) app.use(express.json({ limit: "1kb" }));
  app.get("/api/ok", (_req, res) => res.status(200).json({ ok: true }));
  app.post("/api/ok", (_req, res) => res.status(200).json({ ok: true }));
  app.get("/api/auth/denied", (_req, res) => res.status(401).json({ error: "denied" }));
  app.get("/api/forbidden", (_req, res) => res.status(403).json({ error: "denied" }));
  app.get("/api/error", (_req, _res, next) => next(new Error("synthetic private failure")));
  const routeLimiter = rateLimit({
    windowMs: 60_000,
    limit: 1,
    standardHeaders: false,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Try later." } },
  });
  app.get("/api/auth/route-limited", routeLimiter, (_req, res) => res.json({ ok: true }));
  app.get("/api/slow", (_req, res) => setTimeout(() => res.end("later"), 500));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return { app, logger };
}

async function withServer(app, callback) {
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await callback(baseUrl, server);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

function parseLines(lines) {
  return lines.map((line) => JSON.parse(line));
}

test("successful request logs a structured record and server-generated ID", async () => {
  const lines = [];
  await withServer(createTestApp({ lines }).app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ok`);
    const id = response.headers.get("x-request-id");
    assert.match(id, /^[0-9a-f-]{36}$/i);
    assert.equal(response.status, 200);
  });
  const [record] = parseLines(lines);
  assert.equal(record.requestId.length, 36);
  assert.equal(record.method, "GET");
  assert.equal(record.route, "/api/unknown");
  assert.equal(record.status, 200);
  assert.equal(record.event, "request_completed");
  assert.equal(record.aborted, false);
  assert.equal(typeof record.durationMs, "number");
  assert.ok(Number.isFinite(Date.parse(record.timestamp)));
});

test("route status classes record 401, 403, 500 and 429 without calling them attacks", async () => {
  const lines = [];
  await withServer(createTestApp({ lines, limit: 1 }).app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/api/auth/denied`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/forbidden`)).status, 429);
    assert.equal((await fetch(`${baseUrl}/api/error`)).status, 429);
  });
  const records = parseLines(lines);
  assert.equal(records[0].event, "authentication_failure");
  assert.equal(records[1].event, "rate_limited");
  assert.equal(records[1].suppressedSincePrevious, 0);

  const errorLines = [];
  await withServer(createTestApp({ lines: errorLines, limit: 20 }).app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/api/forbidden`)).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/error`)).status, 500);
  });
  const errors = parseLines(errorLines);
  assert.equal(errors[0].event, "access_denied");
  assert.equal(errors[1].event, "server_error");
  assert.doesNotMatch(errorLines.join("\n"), /synthetic private failure/);
});

test("origin rejection, malformed JSON and oversized JSON are observable", async () => {
  const lines = [];
  await withServer(createTestApp({ lines, limit: 100 }).app, async (baseUrl) => {
    const rejected = await fetch(`${baseUrl}/api/ok`, {
      method: "POST", headers: { origin: "https://attacker.example" }, body: "{}",
    });
    assert.equal(rejected.status, 403);
    const malformed = await fetch(`${baseUrl}/api/ok`, {
      method: "POST", headers: { origin: "https://app.example.test", "content-type": "application/json" }, body: "{",
    });
    assert.equal(malformed.status, 400);
    const oversized = await fetch(`${baseUrl}/api/ok`, {
      method: "POST", headers: { origin: "https://app.example.test", "content-type": "application/json" }, body: JSON.stringify({ value: "x".repeat(2048) }),
    });
    assert.equal(oversized.status, 413);
  });
  const records = parseLines(lines);
  assert.deepEqual(records.map((entry) => entry.event), [
    "origin_rejected", "malformed_request", "request_too_large",
  ]);
});

test("route-specific rate-limit responses reach the request logger", async () => {
  const lines = [];
  await withServer(createTestApp({ lines, limit: 100 }).app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/api/auth/route-limited`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/auth/route-limited`)).status, 429);
  });
  const records = parseLines(lines);
  assert.equal(records.length, 2);
  assert.equal(records[1].event, "rate_limited");
});

test("generic 404 preserves API shape and does not reflect path or query values", async () => {
  const lines = [];
  await withServer(createTestApp({ lines }).app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/private/email@example.test?token=synthetic-reset-token`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), {
      error: { code: "NOT_FOUND", message: "No API route found." },
    });
  });
  assert.equal(parseLines(lines)[0].route, "non-api/unknown");
  assert.doesNotMatch(lines.join("\n"), /email@example\.test|synthetic-reset-token/);
});

test("unknown route classes retain common scanner signals without raw paths", () => {
  assert.equal(routeLabel("/.env"), "probe:env");
  assert.equal(routeLabel("/wp-login.php"), "probe:wordpress");
  assert.equal(routeLabel("/phpmyadmin/index.php"), "probe:phpmyadmin");
  assert.equal(routeLabel("/api/something/private-value"), "/api/unknown");
});

test("query strings, cookies, authorization, bodies and control-path data are never logged", async () => {
  const lines = [];
  await withServer(createTestApp({ lines }).app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/denied?token=synthetic-token&email=private@example.test`, {
      headers: {
        cookie: "mymemo_session=synthetic-cookie",
        authorization: "Bearer synthetic-bearer",
        "x-request-id": "caller-controlled-id",
        "x-forwarded-for": "203.0.113.77",
      },
    });
    assert.equal(response.status, 401);
    assert.notEqual(response.headers.get("x-request-id"), "caller-controlled-id");
    const injected = await fetch(`${baseUrl}/api/nope%0d%0a%7B%22forged%22%3Atrue%7D`);
    assert.equal(injected.status, 404);
    const resource = await fetch(`${baseUrl}/api/quizzes/private-quiz-id/cards/private-card-id`);
    assert.equal(resource.status, 404);
  });
  const output = lines.join("\n");
  for (const secret of ["synthetic-token", "private@example.test", "synthetic-cookie", "synthetic-bearer", "caller-controlled-id", "203.0.113.77", "forged"]) {
    assert.equal(output.includes(secret), false, `log contained ${secret}`);
  }
  assert.equal(parseLines(lines).length, 3);
  assert.equal(parseLines(lines)[2].route, "/api/quizzes/:quizId/cards/*");
  assert.doesNotMatch(output, /private-quiz-id|private-card-id/);
});

test("repetitive and unique unknown paths are sampled with bounded aggregation", () => {
  const lines = [];
  let now = 0;
  const logger = createBoundedLogger({ write: (line) => lines.push(line), now: () => now });
  for (let index = 0; index < 5_000; index += 1) {
    logger.logRequest({
      requestId: "00000000-0000-4000-8000-000000000001",
      method: "GET",
      route: `/api/unknown/${index}?token=${index}`,
      status: 404,
      durationMs: 1,
      event: "not_found",
      aborted: false,
    });
  }
  assert.equal(lines.length, 1);
  assert.ok(logger.bucketCount() <= MAX_BUCKETS);
  assert.ok(lines[0].length < 1_024);
  assert.doesNotMatch(lines.join("\n"), /\/api\/unknown\/\d|token=/);
  now += 10_001;
  logger.logRequest({
    requestId: "00000000-0000-4000-8000-000000000001",
    method: "GET", route: "/api/new-unique-path", status: 404,
    durationMs: 1, event: "not_found", aborted: false,
  });
  assert.equal(JSON.parse(lines[1]).suppressedSincePrevious, 4_999);
});

test("aborted requests are logged once", async () => {
  const lines = [];
  const { app } = createTestApp({ lines });
  await withServer(app, async (baseUrl) => {
    const url = new URL(`${baseUrl}/api/slow`);
    await new Promise((resolve) => {
      const request = http.get(url, (response) => response.resume());
      request.on("error", () => resolve());
      setTimeout(() => request.destroy(), 25);
    });
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
  const aborted = parseLines(lines).filter((record) => record.event === "aborted");
  assert.equal(aborted.length, 1);
  assert.equal(aborted[0].aborted, true);
});

