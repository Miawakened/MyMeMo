const pool = require("./db");
const { ApiError } = require("./middleware");

function requireImageOwner(kind) {
  const table = kind === "topic" ? "topics" : kind === "quiz" ? "quizzes" : null;
  if (!table) throw new Error("Unsupported image resource.");
  return async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT image_key FROM ${table} WHERE id = $1 AND user_id = $2`,
        [req.params[`${kind}Id`], req.user.id]
      );
      if (!result.rowCount) {
        return next(new ApiError(404, `${kind.toUpperCase()}_NOT_FOUND`, `${kind === "topic" ? "Topic" : "Quiz"} not found.`));
      }
      req.imageOwner = result.rows[0];
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { requireImageOwner };
