const crypto = require("crypto");
const { refreshSessionActivity } = require("./sessionActivity");
const pool = require("./db");
const { isGuestImportRequest } = require("./jsonBodyParser");

class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));

      return next(
        new ApiError(
          400,
          "VALIDATION_ERROR",
          "Request body is invalid.",
          details
        )
      );
    }

    req.body = result.data;
    next();
  };
}

function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));

      return next(
        new ApiError(
          400,
          "VALIDATION_ERROR",
          "URL parameters are invalid.",
          details
        )
      );
    }

    req.params = result.data;
    next();
  };
}

function getSessionToken(req) {
  const cookieHeader = req.headers.cookie || "";
  const sessionCookie = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("mymemo_session="));

  return sessionCookie
    ? sessionCookie.slice("mymemo_session=".length)
    : null;
}

async function requireAuth(req, res, next, { deferSessionTouch = false } = {}) {
  const rawToken = getSessionToken(req);

  if (!rawToken || !/^[a-f0-9]{64}$/.test(rawToken)) {
    return next(new ApiError(401, "NOT_SIGNED_IN", "Sign in required."));
  }

  try {
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    const result = await pool.query(
      `SELECT u.id, u.email,
              (s.last_used_at IS NULL OR s.last_used_at <= NOW() - INTERVAL '5 minutes') AS needs_touch
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.expires_at > NOW()
         AND u.email_verified_at IS NOT NULL`,
      [tokenHash]
    );

    if (result.rowCount === 0) {
      return next(new ApiError(401, "NOT_SIGNED_IN", "Sign in required."));
    }

    if (deferSessionTouch) {
      req.authSessionHash = tokenHash;
    } else if (result.rows[0].needs_touch !== false) {
      await refreshSessionActivity(pool, tokenHash);
    }

    req.user = {
      id: result.rows[0].id,
      email: result.rows[0].email,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}

function notFoundHandler(req, res, next) {
  next(
    new ApiError(
      404,
      "NOT_FOUND",
      "No API route found."
    )
  );
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    // Do not hand raw exceptions to Express's default handler, which can print
    // stack traces and error messages to stderr. Close the partial response;
    // requestLogging records the resulting abort without exposing the error.
    res.locals.requestLogEvent = "server_error";
    return res.destroy();
  }

  const statusCode = Number(err.statusCode || err.status) || 500;
  const isClientError = statusCode >= 400 && statusCode < 500;
  const isInvalidJson = err.type === "entity.parse.failed";
  const isOversizedBody = err.type === "entity.too.large" || statusCode === 413;
  const isGuestImport = isGuestImportRequest(req);

  if (isInvalidJson) res.locals.requestLogEvent = "malformed_request";
  else if (isOversizedBody) res.locals.requestLogEvent = "request_too_large";

  const error = {
    code: isInvalidJson
      ? isGuestImport ? "INVALID_GUEST_IMPORT_JSON" : "INVALID_JSON"
      : isGuestImport && isOversizedBody
        ? "GUEST_IMPORT_TOO_LARGE"
      : isClientError
        ? err.code || "BAD_REQUEST"
        : "INTERNAL_SERVER_ERROR",
    message: isInvalidJson
      ? isGuestImport
        ? "Guest import data is malformed. Nothing was imported; your guest data is still saved on this device."
        : "Request body must contain valid JSON."
      : isGuestImport && isOversizedBody
        ? "This guest import exceeds the 10 MB request limit. Nothing was imported; your guest data is still saved on this device."
      : isClientError
        ? err.message
        : "An unexpected server error occurred.",
  };

  if (isClientError && err.details) {
    error.details = err.details;
  }

  res.status(isInvalidJson ? 400 : statusCode).json({ error });
}

module.exports = {
  ApiError,
  validateBody,
  notFoundHandler,
  errorHandler,
  requireAuth,
  validateParams,
};
