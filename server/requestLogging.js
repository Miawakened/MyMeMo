const { randomUUID } = require("node:crypto");

const WINDOW_MS = 10_000;
const MAX_BUCKETS = 256;
const MAX_SUPPRESSED = 1_000_000_000;
const METHOD_LABELS = new Set([
  "GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "OTHER",
]);
const EVENT_LABELS = new Set([
  "request_completed", "not_found", "authentication_failure", "access_denied",
  "origin_rejected", "rate_limited", "malformed_request", "request_too_large",
  "server_error", "aborted", "operational_error",
]);
const OPERATION_LABELS = new Set([
  "email_delivery_failed", "signup_rollback_failed", "guest_import_rollback_failed",
  "email_cooldown_store_failed", "email_cooldown_finalize_failed",
  "email_cooldown_release_failed", "email_token_cleanup_failed",
  "verification_rollback_failed", "password_reset_rollback_failed",
  "password_change_notification_failed", "email_change_rollback_failed",
  "account_image_cleanup_failed", "account_deletion_rollback_failed",
  "card_reorder_rollback_failed", "card_creation_rollback_failed",
  "card_deletion_rollback_failed", "quiz_rollback_failed",
  "quiz_image_cleanup_failed", "quiz_icon_rollback_failed",
  "topic_image_cleanup_failed", "topic_rollback_failed",
]);
const EXACT_ROUTES = new Map([
  ["/api/health", "/api/health"],
  ["/api/auth/signup", "/api/auth/signup"],
  ["/api/auth/import-guest-data", "/api/auth/import-guest-data"],
  ["/api/auth/signin", "/api/auth/signin"],
  ["/api/auth/resend-verification", "/api/auth/resend-verification"],
  ["/api/auth/verify-email", "/api/auth/verify-email"],
  ["/api/auth/request-password-reset", "/api/auth/request-password-reset"],
  ["/api/auth/reset-password", "/api/auth/reset-password"],
  ["/api/auth/me", "/api/auth/me"],
  ["/api/auth/change-email", "/api/auth/change-email"],
  ["/api/auth/confirm-email-change", "/api/auth/confirm-email-change"],
  ["/api/auth/account", "/api/auth/account"],
  ["/api/auth/logout", "/api/auth/logout"],
  ["/api/topics", "/api/topics"],
  ["/api/quizzes", "/api/quizzes"],
]);

function methodLabel(method) {
  return METHOD_LABELS.has(method) ? method : "OTHER";
}

// Return only fixed labels. Never include path segments, query strings or IDs.
function routeLabel(pathname) {
  const path = typeof pathname === "string" ? pathname.slice(0, 512).toLowerCase() : "";
  if (/\/\.env(?:\/|$)/.test(path) || path.endsWith("/.env")) return "probe:env";
  if (/\/\.git(?:\/|$)/.test(path)) return "probe:git";
  if (/\/wp-admin(?:\/|$)|\/wp-login\.php$/.test(path)) return "probe:wordpress";
  if (/\/phpmyadmin(?:\/|$)/.test(path)) return "probe:phpmyadmin";
  if (/\/actuator(?:\/|$)/.test(path)) return "probe:actuator";
  if (/\/vendor\/phpunit(?:\/|$)/.test(path)) return "probe:phpunit";
  if (/\.(?:php|asp|aspx|jsp)(?:\/|$)/.test(path)) return "probe:script";
  const normalized = path.length > 1 ? path.replace(/\/$/, "") : path;
  const exact = EXACT_ROUTES.get(normalized);
  if (exact) return exact;
  if (/^\/api\/topics\/[^/]+\/image$/.test(normalized)) return "/api/topics/:topicId/image";
  if (/^\/api\/topics\/[^/]+(?:\/icon)?$/.test(normalized)) return "/api/topics/:topicId";
  if (/^\/api\/quizzes\/[^/]+\/image$/.test(normalized)) return "/api/quizzes/:quizId/image";
  if (/^\/api\/quizzes\/[^/]+\/(?:topic|icon)$/.test(normalized)) return "/api/quizzes/:quizId/*";
  if (/^\/api\/quizzes\/[^/]+$/.test(normalized)) return "/api/quizzes/:quizId";
  if (/^\/api\/quizzes\/[^/]+\/cards(?:\/reorder|\/[^/]+)?$/.test(normalized)) return "/api/quizzes/:quizId/cards/*";
  if (path.startsWith("/api/auth/")) return "/api/auth/unknown";
  if (path.startsWith("/api/topics/")) return "/api/topics/unknown";
  if (path.startsWith("/api/quizzes/")) return "/api/quizzes/unknown";
  if (path.startsWith("/api/")) return "/api/unknown";
  return "non-api/unknown";
}

function statusLabel(status) {
  if (status === 400 || status === 401 || status === 403 || status === 404 || status === 413 || status === 429) {
    return String(status);
  }
  if (status >= 500) return "5xx";
  if (status >= 400) return "other_4xx";
  if (status >= 300) return "3xx";
  if (status >= 200) return "2xx";
  if (status >= 100) return "1xx";
  return "other";
}

function eventForResponse(req, res, status) {
  const marked = res.locals?.requestLogEvent;
  if (EVENT_LABELS.has(marked)) return marked;
  if (status === 429) return "rate_limited";
  if (status === 401) return "authentication_failure";
  if (status === 403) return "access_denied";
  if (status === 404) return "not_found";
  if (status >= 500) return "server_error";
  if (status >= 400) return "malformed_request";
  return "request_completed";
}

function createBoundedLogger({ write = (line) => process.stdout.write(`${line}\n`), now = Date.now } = {}) {
  // Keep one slot available for requests whose fixed bucket would exceed the
  // ordinary capacity, so high-cardinality traffic still has one aggregate.
  const buckets = new Map([["overflow", { lastEmittedAt: -Infinity, suppressed: 0 }]]);

  function emit(record) {
    // All fields are enums, UUIDs, timestamps and bounded numbers; serialized
    // lines therefore have a small, fixed upper bound.
    try {
      write(JSON.stringify(record));
    } catch {
      // Logging failure must not break the API response path.
    }
  }

  function record(base, key) {
    const time = now();
    let bucket = buckets.get(key);
    if (!bucket && buckets.size < MAX_BUCKETS) {
      bucket = { lastEmittedAt: -Infinity, suppressed: 0 };
      buckets.set(key, bucket);
    }
    if (!bucket) {
      key = "overflow";
      bucket = buckets.get(key);
      if (!bucket && buckets.size < MAX_BUCKETS) {
        bucket = { lastEmittedAt: -Infinity, suppressed: 0 };
        buckets.set(key, bucket);
      }
    }
    if (!bucket) return;

    if (time - bucket.lastEmittedAt < WINDOW_MS) {
      bucket.suppressed = Math.min(MAX_SUPPRESSED, bucket.suppressed + 1);
      return;
    }
    emit({ ...base, suppressedSincePrevious: bucket.suppressed });
    bucket.lastEmittedAt = time;
    bucket.suppressed = 0;
  }

  function logRequest({ requestId, method, route, status, durationMs, event, aborted }) {
    const safeRequestId = typeof requestId === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)
      ? requestId
      : randomUUID();
    const safeMethod = methodLabel(method);
    const safeRoute = routeLabel(route);
    const safeStatus = statusLabel(status);
    const safeEvent = EVENT_LABELS.has(event) ? event : "request_completed";
    const key = `${safeEvent}|${safeMethod}|${safeRoute}|${safeStatus}`;
    record({
      timestamp: new Date(now()).toISOString(),
      requestId: safeRequestId,
      method: safeMethod,
      route: safeRoute,
      status: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null,
      durationMs: Math.max(0, Math.min(86_400_000, Math.round(durationMs))),
      event: safeEvent,
      aborted: Boolean(aborted),
    }, key);
  }

  function logOperationalEvent(category) {
    const safeCategory = OPERATION_LABELS.has(category) ? category : "operational_error";
    const timestamp = new Date(now()).toISOString();
    record({ timestamp, event: "operational_error", category: safeCategory }, `operational|${safeCategory}`);
  }

  return { logRequest, logOperationalEvent, bucketCount: () => buckets.size };
}

const logger = createBoundedLogger();

function createRequestLogging(targetLogger = logger) {
  return function requestLogging(req, res, next) {
    const requestId = randomUUID();
    const startedAt = process.hrtime.bigint();
    let logged = false;
    res.setHeader("X-Request-Id", requestId);

    function finalize(aborted) {
      if (logged) return;
      logged = true;
      const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const status = res.statusCode;
      targetLogger.logRequest({
        requestId,
        method: req.method,
        route: req.path,
        status,
        durationMs: elapsedMs,
        event: aborted ? "aborted" : eventForResponse(req, res, status),
        aborted,
      });
    }

    res.once("finish", () => finalize(false));
    res.once("close", () => {
      if (!res.writableFinished) finalize(true);
    });
    next();
  };
}

const requestLogging = createRequestLogging();

module.exports = {
  requestLogging,
  createRequestLogging,
  logOperationalEvent: logger.logOperationalEvent,
  createBoundedLogger,
  routeLabel,
  MAX_BUCKETS,
};
