async function resetPasswordWithToken({ pool, tokenHash, newPassword, hashPassword }) {
  // This read is only an early rejection optimization. It deliberately does
  // not lock or consume the token; the conditional DELETE below is authoritative.
  const initialCheck = await pool.query(
    `SELECT user_id
     FROM password_reset_tokens
     WHERE token_hash = $1 AND expires_at > NOW()`,
    [tokenHash]
  );
  if (initialCheck.rowCount === 0) return { valid: false };
  const userId = initialCheck.rows[0].user_id;

  // Argon2 work happens outside a transaction and without holding a row lock.
  const passwordHash = await hashPassword(newPassword);
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    // Lock the user first, as token issuance does. This also serializes resets
    // using different tokens for the same user without reversing lock order.
    const userResult = await client.query(
      "SELECT email FROM users WHERE id = $1 FOR UPDATE",
      [userId]
    );
    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return { valid: false };
    }

    // Recheck expiration and atomically claim the single-use token.
    const consumed = await client.query(
      `DELETE FROM password_reset_tokens
       WHERE token_hash = $1 AND user_id = $2 AND expires_at > clock_timestamp()
       RETURNING user_id`,
      [tokenHash, userId]
    );
    if (consumed.rowCount === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return { valid: false };
    }

    await client.query(
      `UPDATE users
       SET password_hash = $1, updated_at = NOW()
       WHERE id = $2`,
      [passwordHash, userId]
    );
    await client.query(
      "DELETE FROM password_reset_tokens WHERE user_id = $1",
      [userId]
    );
    await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    await client.query("COMMIT");
    transactionStarted = false;

    return { valid: true, userEmail: userResult.rows[0].email };
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // The original failure is more useful; the request logger records only
        // its safe status category, never this error object.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { resetPasswordWithToken };
