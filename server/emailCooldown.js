const crypto = require("node:crypto");
const config = require("./config");

const RECIPIENT_COOLDOWN_MINUTES = 10;
const RESERVATION_MINUTES = RECIPIENT_COOLDOWN_MINUTES;
const COOLDOWN_RETENTION_HOURS = 24;

function normalizeRecipient(email) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function recipientKey(email) {
  if (config.sessionSecret.length < 32) {
    throw new Error("A strong SESSION_SECRET is required for email cooldowns.");
  }
  const normalized = normalizeRecipient(email);
  return crypto
    .createHmac("sha256", config.sessionSecret)
    .update("mymemo:email-cooldown:v1\0")
    .update(normalized)
    .digest("hex");
}

async function reserveEmailRecipient(pool, email) {
  const key = recipientKey(email);
  const reservationId = crypto.randomUUID();
  const client = await pool.connect();
  let inTransaction = false;

  try {
    await client.query("BEGIN");
    inTransaction = true;
    await client.query(
      `DELETE FROM email_recipient_cooldowns
       WHERE (last_sent_at IS NULL AND reserved_until <= clock_timestamp())
          OR (last_sent_at <= clock_timestamp() - INTERVAL '${COOLDOWN_RETENTION_HOURS} hours'
              AND reserved_until <= clock_timestamp())`
    );
    const result = await client.query(
      `INSERT INTO email_recipient_cooldowns
         (recipient_key, reservation_id, reserved_until)
       VALUES ($1, $2, clock_timestamp() + INTERVAL '${RESERVATION_MINUTES} minutes')
       ON CONFLICT (recipient_key) DO UPDATE
       SET reservation_id = EXCLUDED.reservation_id,
           reserved_until = clock_timestamp() + INTERVAL '${RESERVATION_MINUTES} minutes'
       WHERE (email_recipient_cooldowns.last_sent_at IS NULL
              OR email_recipient_cooldowns.last_sent_at <= clock_timestamp() - INTERVAL '${RECIPIENT_COOLDOWN_MINUTES} minutes')
         AND email_recipient_cooldowns.reserved_until <= clock_timestamp()
       RETURNING recipient_key`,
      [key, reservationId]
    );
    await client.query("COMMIT");
    inTransaction = false;
    return result.rowCount === 1 ? { key, reservationId } : null;
  } catch (error) {
    if (inTransaction) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the reservation failure without logging database details.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

async function markEmailRecipientSent(pool, reservation) {
  const result = await pool.query(
    `UPDATE email_recipient_cooldowns
     SET last_sent_at = clock_timestamp(), reservation_id = NULL, reserved_until = clock_timestamp()
     WHERE recipient_key = $1 AND reservation_id = $2`,
    [reservation.key, reservation.reservationId]
  );
  return result.rowCount === 1;
}

async function releaseEmailRecipient(pool, reservation) {
  const result = await pool.query(
    `DELETE FROM email_recipient_cooldowns
     WHERE recipient_key = $1 AND reservation_id = $2`,
    [reservation.key, reservation.reservationId]
  );
  return result.rowCount === 1;
}

module.exports = {
  reserveEmailRecipient,
  markEmailRecipientSent,
  releaseEmailRecipient,
  normalizeRecipient,
  recipientKey,
  RECIPIENT_COOLDOWN_MINUTES,
  RESERVATION_MINUTES,
  COOLDOWN_RETENTION_HOURS,
};
