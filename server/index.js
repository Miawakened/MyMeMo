
const express = require("express");
const authRouter = require("./routes/auth");
const topicsRouter = require("./routes/topics");
const quizzesRouter = require("./routes/quizzes");
const cardsRouter = require("./routes/cards");
const helmet = require("helmet");
const cors = require("cors");
const config = require("./config");
const { globalRequestLimiter } = require("./globalRequestLimiter");
const { requestLogging } = require("./requestLogging");
const { jsonBodyParser } = require("./jsonBodyParser");
const { privateApiCache } = require("./privateApiCache");
const {
  ApiError,
  notFoundHandler,
  errorHandler,
} = require("./middleware");

const app = express();
app.set("trust proxy", 1);
// First middleware so every request gets a server-generated ID and is logged,
// including requests rejected by later middleware.
app.use(requestLogging);
app.use("/api", privateApiCache);
app.use(helmet());
app.use(
  cors({
    origin: config.webOrigin,
    credentials: true,
  })
);

// Apply before origin validation, body parsing, authentication queries, and
// route handlers. The global limiter is opt-in until the production proxy IP
// chain has been verified; route-specific limits remain enabled regardless.
app.use(globalRequestLimiter);

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

app.use((req, res, next) => {
  if (safeMethods.has(req.method)) {
    return next();
  }

  if (req.get("Origin") !== config.webOrigin) {
    res.locals.requestLogEvent = "origin_rejected";
    return next(
      new ApiError(
        403,
        "INVALID_ORIGIN",
        "This request origin is not allowed."
      )
    );
  }

  return next();
});

app.use(jsonBodyParser);
const PORT = config.port;

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/topics", topicsRouter);
app.use("/api/quizzes/:quizId/cards", cardsRouter);
app.use("/api/quizzes", quizzesRouter);
app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`API server listening at http://localhost:${PORT}`);
  });
}

module.exports = app;
