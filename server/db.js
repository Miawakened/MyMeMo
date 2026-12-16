const { Pool } = require("pg");
const config = require("./config");
const limits = require("./runtimeLimits");
const { logOperationalEvent } = require("./requestLogging");

if (!config.databaseUrl) {
  throw new Error("DATABASE_URL is missing from the backend environment.");
}

const pool = new Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: limits.dbConnectMs,
  idleTimeoutMillis: limits.dbIdleMs,
  statement_timeout: limits.dbStatementMs,
  lock_timeout: limits.dbLockMs,
});

pool.on("error", () => logOperationalEvent("database_idle_error"));

module.exports = pool;
