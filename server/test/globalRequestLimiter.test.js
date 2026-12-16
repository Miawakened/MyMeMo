// These tests only start loopback HTTP servers and use synthetic identities.
// Set safe values before importing server modules so dotenv or a local .env
// cannot cause a test to connect to a real database or provider.
process.env.NODE_ENV = "test";
process.env.PORT = "0";
process.env.DATABASE_URL =
  "postgresql://audit_test:audit_test@127.0.0.1:1/audit_test";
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
const cors = require("cors");
const {
  createGlobalRequestLimiter,
} = require("../globalRequestLimiter");
const authRouter = require("../routes/auth");
const imageUploadLimiter = require("../imageUploadLimiter");

const authOrigin = "https://app.example.test";

function testProxyAddress(req, _res, next) {
  // Test-only proxy simulation: the trusted edge replaces untrusted forwarding
  // headers with the address it observed. This header is not used in app code.
  const observedAddress = req.get("x-test-proxy-client-ip") || "198.51.100.10";
  delete req.headers["x-forwarded-for"];
  delete req.headers["cf-connecting-ip"];
  delete req.headers["x-test-proxy-client-ip"];
  req.headers["x-forwarded-for"] = observedAddress;
  next();
}

function errorResponder(err, _req, res, _next) {
  res.status(err.statusCode || 500).json({
    error: {
      code: err.code || "TEST_ERROR",
      message: err.message || "Test request failed.",
    },
  });
}

function createTestApp({
  limit = 300,
  windowMs = 60_000,
  enabled = true,
  downstream,
  parserCalls,
  includeCors = false,
  includeJsonParser = false,
  useTestProxy = true,
  useEnvironmentConfig = false,
  extraMiddleware,
} = {}) {
  const app = express();
  app.set("trust proxy", 1);

  if (useTestProxy) app.use(testProxyAddress);
  if (includeCors) {
    app.use(cors({ origin: authOrigin, credentials: true }));
  }

  app.use(
    useEnvironmentConfig
      ? createGlobalRequestLimiter()
      : createGlobalRequestLimiter({ enabled, limit, windowMs })
  );

  if (includeJsonParser) {
    app.use(
      express.json({
        limit: "10mb",
        verify: (req) => {
          if (parserCalls) parserCalls.count += 1;
          req.testBodyParserRan = true;
        },
      })
    );
  }

  if (extraMiddleware) app.use(extraMiddleware);

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.post("/api/test", (req, res) => {
    if (downstream) downstream(req);
    res.status(200).json({ ok: true });
  });
  app.post("/api/auth/signin", (_req, res) => res.status(200).json({ ok: true }));
  app.post("/api/test-upload", (req, res, next) => {
    req.user = { id: req.get("x-test-user-id") || "test-user-a" };
    imageUploadLimiter(req, res, (err) => {
      if (err) return next(err);
      return res.status(200).json({ ok: true });
    });
  });
  app.use((req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND" } });
  });
  app.use(errorResponder);
  return app;
}

async function withServer(app, callback) {
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await callback(baseUrl);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

function clientHeaders(clientIp, additional = {}) {
  return {
    "x-test-proxy-client-ip": clientIp,
    ...additional,
  };
}

async function post(baseUrl, path, headers = {}, body) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: body === undefined ? headers : {
      "content-type": "application/json",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function getRouteMiddleware(router, routePath, index = 0) {
  const layer = router.stack.find((item) => item.route?.path === routePath);
  assert.ok(layer, `expected router to contain ${routePath}`);
  return layer.route.stack[index].handle;
}

test("requests under the configured limit succeed and excess gets 429 + Retry-After", async () => {
  await withServer(createTestApp({ limit: 2 }), async (baseUrl) => {
    const headers = clientHeaders("203.0.113.10");
    assert.equal((await post(baseUrl, "/api/test", headers)).status, 200);
    assert.equal((await post(baseUrl, "/api/test", headers)).status, 200);

    const limited = await post(baseUrl, "/api/test", headers);
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    assert.equal((await limited.json()).error.code, "RATE_LIMITED");
  });
});

test("unknown routes and paths outside /api share the global limit", async () => {
  await withServer(createTestApp({ limit: 1 }), async (baseUrl) => {
    const headers = clientHeaders("203.0.113.11");
    assert.equal((await fetch(`${baseUrl}/missing/one`, { headers })).status, 404);
    assert.equal((await fetch(`${baseUrl}/another/missing`, { headers })).status, 429);
  });
});

test("the health endpoint shares the global budget rather than bypassing it", async () => {
  await withServer(createTestApp({ limit: 1 }), async (baseUrl) => {
    const headers = clientHeaders("203.0.113.12");
    assert.equal((await fetch(`${baseUrl}/api/health`, { headers })).status, 200);
    assert.equal((await post(baseUrl, "/api/test", headers)).status, 429);
  });
});

test("separate simulated IPv4 clients receive separate buckets", async () => {
  await withServer(createTestApp({ limit: 1 }), async (baseUrl) => {
    assert.equal(
      (await post(baseUrl, "/api/test", clientHeaders("203.0.113.20"))).status,
      200
    );
    assert.equal(
      (await post(baseUrl, "/api/test", clientHeaders("203.0.113.21"))).status,
      200
    );
    assert.equal(
      (await post(baseUrl, "/api/test", clientHeaders("203.0.113.20"))).status,
      429
    );
  });
});

test("default IPv6 /56 grouping prevents address-rotation limit bypass", async () => {
  await withServer(createTestApp({ limit: 1 }), async (baseUrl) => {
    assert.equal(
      (await post(baseUrl, "/api/test", clientHeaders("2001:db8:abcd:1201::1"))).status,
      200
    );
    assert.equal(
      (await post(baseUrl, "/api/test", clientHeaders("2001:db8:abcd:12ff::2"))).status,
      429
    );
    assert.equal(
      (await post(baseUrl, "/api/test", clientHeaders("2001:db8:abcd:1301::1"))).status,
      200
    );
  });
});

test("forged forwarding headers cannot rotate a client within the simulated trusted proxy", async () => {
  await withServer(createTestApp({ limit: 1 }), async (baseUrl) => {
    const first = await post(
      baseUrl,
      "/api/test",
      clientHeaders("203.0.113.30", {
        "x-forwarded-for": "198.51.100.1",
        "cf-connecting-ip": "198.51.100.2",
      })
    );
    const second = await post(
      baseUrl,
      "/api/test",
      clientHeaders("203.0.113.30", {
        "x-forwarded-for": "198.51.100.3",
        "cf-connecting-ip": "198.51.100.4",
      })
    );

    assert.equal(first.status, 200);
    assert.equal(second.status, 429);
  });
});

test("documents the direct-origin risk when trust proxy=1 receives caller-supplied XFF", async () => {
  await withServer(
    createTestApp({ limit: 1, useTestProxy: false }),
    async (baseUrl) => {
      const first = await post(baseUrl, "/api/test", {
        "x-forwarded-for": "198.51.100.101",
      });
      const second = await post(baseUrl, "/api/test", {
        "x-forwarded-for": "198.51.100.102",
      });

      // Express trusts one hop; with a direct connection, these headers are
      // treated as if they came from that trusted hop. The production origin
      // must therefore remain protected by the verified proxy boundary.
      assert.equal(first.status, 200);
      assert.equal(second.status, 200);
    }
  );
});

test("CORS preflight succeeds and does not consume the request budget", async () => {
  await withServer(
    createTestApp({ limit: 1, includeCors: true }),
    async (baseUrl) => {
      const preflight = await fetch(`${baseUrl}/api/test`, {
        method: "OPTIONS",
        headers: {
          origin: authOrigin,
          "access-control-request-method": "POST",
          "access-control-request-headers": "content-type",
          "x-test-proxy-client-ip": "203.0.113.40",
        },
      });
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get("access-control-allow-origin"), authOrigin);

      const headers = clientHeaders("203.0.113.40", { origin: authOrigin });
      assert.equal((await post(baseUrl, "/api/test", headers)).status, 200);
      assert.equal((await post(baseUrl, "/api/test", headers)).status, 429);
    }
  );
});

test("OPTIONS requests that are not CORS preflights are still counted", async () => {
  await withServer(createTestApp({ limit: 1 }), async (baseUrl) => {
    const headers = clientHeaders("203.0.113.41");
    assert.equal(
      (await fetch(`${baseUrl}/missing`, { method: "OPTIONS", headers })).status,
      404
    );
    assert.equal(
      (await fetch(`${baseUrl}/another-missing`, { method: "OPTIONS", headers })).status,
      429
    );
  });
});

test("limiting happens before body parsing and downstream work", async () => {
  let downstreamCalls = 0;
  const parserCalls = { count: 0 };
  await withServer(
    createTestApp({
      limit: 1,
      includeJsonParser: true,
      downstream: () => downstreamCalls++,
      parserCalls,
    }),
    async (baseUrl) => {
      const headers = clientHeaders("203.0.113.50");
      headers["content-type"] = "application/json";
      assert.equal(
        (await post(baseUrl, "/api/test", headers, { value: "first" })).status,
        200
      );

      const limited = await post(baseUrl, "/api/test", headers, { value: "blocked" });
      assert.equal(limited.status, 429);
      assert.equal(parserCalls.count, 1);
      assert.equal(downstreamCalls, 1);
    }
  );
});

test("disabling the global limiter preserves normal request handling", async () => {
  await withServer(
    createTestApp({ limit: 1, enabled: false }),
    async (baseUrl) => {
      const headers = clientHeaders("203.0.113.60");
      assert.equal((await post(baseUrl, "/api/test", headers)).status, 200);
      assert.equal((await post(baseUrl, "/api/test", headers)).status, 200);
    }
  );
});

test("environment configuration keeps the global limiter disabled unless opted in", async () => {
  const previousMax = process.env.GLOBAL_RATE_LIMIT_MAX;
  const previousWindow = process.env.GLOBAL_RATE_LIMIT_WINDOW_MS;
  process.env.GLOBAL_RATE_LIMIT_ENABLED = "false";
  process.env.GLOBAL_RATE_LIMIT_MAX = "1";
  process.env.GLOBAL_RATE_LIMIT_WINDOW_MS = "60000";

  try {
    await withServer(
      createTestApp({ useEnvironmentConfig: true }),
      async (baseUrl) => {
        const headers = clientHeaders("203.0.113.61");
        assert.equal((await post(baseUrl, "/api/test", headers)).status, 200);
        assert.equal((await post(baseUrl, "/api/test", headers)).status, 200);
      }
    );
  } finally {
    if (previousMax === undefined) delete process.env.GLOBAL_RATE_LIMIT_MAX;
    else process.env.GLOBAL_RATE_LIMIT_MAX = previousMax;
    if (previousWindow === undefined) delete process.env.GLOBAL_RATE_LIMIT_WINDOW_MS;
    else process.env.GLOBAL_RATE_LIMIT_WINDOW_MS = previousWindow;
    process.env.GLOBAL_RATE_LIMIT_ENABLED = "false";
  }
});

test("existing authentication-specific limits retain their configured thresholds", async () => {
  const cases = [
    { route: "/signup", limit: 5, windowSeconds: 900 },
    { route: "/signin", limit: 5, windowSeconds: 900 },
    { route: "/resend-verification", limit: 3, windowSeconds: 900 },
    { route: "/request-password-reset", limit: 3, windowSeconds: 900 },
    { route: "/reset-password", limit: 5, windowSeconds: 900 },
    { route: "/change-email", limit: 3, windowSeconds: 900 },
  ];

  for (const [index, testCase] of cases.entries()) {
    const routeLimiter = getRouteMiddleware(authRouter, testCase.route);
    const app = createTestApp({
      limit: 100,
      extraMiddleware: (req, res, next) => {
        if (req.path === "/api/auth/signin") return routeLimiter(req, res, next);
        return next();
      },
    });

    await withServer(app, async (baseUrl) => {
      const headers = clientHeaders(`203.0.113.${90 + index}`);
      for (let count = 0; count < testCase.limit; count += 1) {
        assert.equal((await post(baseUrl, "/api/auth/signin", headers)).status, 200);
      }
      const limited = await post(baseUrl, "/api/auth/signin", headers);
      assert.equal(limited.status, 429, `${testCase.route} should rate-limit`);
      assert.match(
        limited.headers.get("ratelimit-policy"),
        new RegExp(`w=${testCase.windowSeconds}`)
      );
    });
  }
});

test("existing image-upload limiter remains ten uploads per account per hour", async () => {
  await withServer(createTestApp({ limit: 100 }), async (baseUrl) => {
    const headers = clientHeaders("203.0.113.80", {
      "x-test-user-id": "synthetic-user-a",
    });
    for (let count = 0; count < 10; count += 1) {
      assert.equal((await post(baseUrl, "/api/test-upload", headers)).status, 200);
    }
    const limited = await post(baseUrl, "/api/test-upload", headers);
    assert.equal(limited.status, 429);
    assert.match((await limited.json()).error.message, /image uploads/i);
  });
});
