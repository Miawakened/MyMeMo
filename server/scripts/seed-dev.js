
const { Pool } = require("pg");
const config = require("../config");

async function main() {
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is missing.");
  }

  const databaseName = new URL(config.databaseUrl).pathname.slice(1);

  if (databaseName !== "mymemo_dev") {
    throw new Error("Seed script stopped: it only runs against mymemo_dev.");
  }

  const pool = new Pool({ connectionString: config.databaseUrl });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO users
        (id, email, email_normalized, password_hash, email_verified_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (id) DO NOTHING`,
      [
        "10000000-0000-4000-8000-000000000001",
        "demo@example.test",
        "demo@example.test",
        "dev-seed-not-a-real-password-hash",
      ]
    );

    await client.query(
      `INSERT INTO topics (id, user_id, name, icon)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [
        "20000000-0000-4000-8000-000000000001",
        "10000000-0000-4000-8000-000000000001",
        "Demo: Biology",
        "https://static-assets.codecademy.com/skillpaths/react-redux/redux-quiz-app/book.svg",
      ]
    );

    await client.query(
      `INSERT INTO quizzes (id, user_id, topic_id, name, icon)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [
        "30000000-0000-4000-8000-000000000001",
        "10000000-0000-4000-8000-000000000001",
        "20000000-0000-4000-8000-000000000001",
        "Demo: Cell Basics",
        "https://static-assets.codecademy.com/skillpaths/react-redux/redux-quiz-app/book.svg",
      ]
    );

    await client.query(
      `INSERT INTO cards (id, quiz_id, question, answer, position)
       VALUES
         ($1, $2, $3, $4, $5),
         ($6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING`,
      [
        "40000000-0000-4000-8000-000000000001",
        "30000000-0000-4000-8000-000000000001",
        "What is a cell?",
        "The basic structural unit of living organisms.",
        0,
        "40000000-0000-4000-8000-000000000002",
        "30000000-0000-4000-8000-000000000001",
        "What does DNA carry?",
        "Genetic instructions used by an organism.",
        1,
      ]
    );

    await client.query("COMMIT");
    console.log("Fake development seed data is ready in mymemo_dev.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Development seed failed. Check the local database configuration.");
  process.exitCode = 1;
});
