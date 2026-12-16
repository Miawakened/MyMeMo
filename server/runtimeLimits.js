function positiveMs(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647) {
    throw new Error(`${name} must be a positive integer in milliseconds.`);
  }
  return number;
}

module.exports = {
  dbConnectMs: positiveMs("DB_CONNECT_TIMEOUT_MS", 5000),
  dbIdleMs: positiveMs("DB_IDLE_TIMEOUT_MS", 30000),
  dbStatementMs: positiveMs("DB_STATEMENT_TIMEOUT_MS", 120000),
  dbLockMs: positiveMs("DB_LOCK_TIMEOUT_MS", 5000),
  r2Ms: positiveMs("R2_TIMEOUT_MS", 30000),
  emailMs: positiveMs("EMAIL_TIMEOUT_MS", 15000),
};
