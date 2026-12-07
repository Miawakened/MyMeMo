
const express = require("express");
const authRouter = require("./routes/auth");
const topicsRouter = require("./routes/topics");
const quizzesRouter = require("./routes/quizzes");
const cardsRouter = require("./routes/cards");
const helmet = require("helmet");
const cors = require("cors");
const config = require("./config");
const {
  ApiError,
  notFoundHandler,
  errorHandler,
} = require("./middleware");

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(
  cors({
    origin: config.webOrigin,
    credentials: true,
  })
);

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

app.use((req, res, next) => {
  if (safeMethods.has(req.method)) {
    return next();
  }

  if (req.get("Origin") !== config.webOrigin) {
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

const defaultJsonParser = express.json({ limit: "10kb" });
const guestImportJsonParser = express.json({ limit: "10mb" });

app.use((req, res, next) => {
  if (
    req.method === "POST" &&
    req.path === "/api/auth/import-guest-data"
  ) {
    return guestImportJsonParser(req, res, next);
  }

  return defaultJsonParser(req, res, next);
});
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

app.listen(PORT, () => {
  console.log(`API server listening at http://localhost:${PORT}`);
});
