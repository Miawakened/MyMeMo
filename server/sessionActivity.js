async function refreshSessionActivity(db, tokenHash) {
  return db.query(
    `UPDATE sessions SET last_used_at = NOW()
     WHERE token_hash = $1 AND expires_at > clock_timestamp()
       AND (last_used_at IS NULL OR last_used_at <= NOW() - INTERVAL '5 minutes')`,
    [tokenHash]
  );
}

module.exports = { refreshSessionActivity };
