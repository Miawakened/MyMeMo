const { rateLimit } = require("express-rate-limit");

const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_LIMIT = 300;
const MAX_WINDOW_MS = 2_147_483_647;
const MAX_LIMIT = 1_000_000;

function positiveIntegerFromEnv(name, fallback, maximum) {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum
    ? parsed
    : fallback;
}

function createGlobalRequestLimiter({
  enabled = process.env.GLOBAL_RATE_LIMIT_ENABLED === "true",
  windowMs = positiveIntegerFromEnv(
    "GLOBAL_RATE_LIMIT_WINDOW_MS",
    DEFAULT_WINDOW_MS,
    MAX_WINDOW_MS
  ),
  limit = positiveIntegerFromEnv(
    "GLOBAL_RATE_LIMIT_MAX",
    DEFAULT_LIMIT,
    MAX_LIMIT
  ),
} = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Actual CORS preflights are answered by cors() before this middleware.
    // Any other request that reaches the limiter, including OPTIONS, counts.
    skip: () => !enabled,
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Try again shortly.",
      },
    },
  });
}

const globalRequestLimiter = createGlobalRequestLimiter();

module.exports = { createGlobalRequestLimiter, globalRequestLimiter };
