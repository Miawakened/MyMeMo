const { rateLimit } = require("express-rate-limit");
const { ApiError } = require("./middleware");

const imageUploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  handler: (req, res, next) => {
    next(
      new ApiError(
        429,
        "UPLOAD_RATE_LIMITED",
        "Too many image uploads. Try again in an hour."
      )
    );
  },
});

module.exports = imageUploadLimiter;