const { Pool } = require("pg");
const config = require("./config");

if (!config.databaseUrl) {
  throw new Error("DATABASE_URL is missing from the backend environment.");
}

const pool = new Pool({
  connectionString: config.databaseUrl,
});

module.exports = pool;