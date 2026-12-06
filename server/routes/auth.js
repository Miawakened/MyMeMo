const crypto = require("crypto");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const argon2 = require("argon2");
const pool = require("../db");
const config = require("../config");
const { deleteImage } = require("../imageStorage");
const {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
  sendEmailChangeVerification
} = require("../emailService");

const {
  ApiError,
  requireAuth,
  validateBody,
} = require("../middleware");
const {
  signUpSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  signInSchema,
  passwordResetRequestSchema,
  resetPasswordSchema,
  emailChangeRequestSchema,
  deleteAccountSchema,
  verifyEmailChangeSchema,
} = require("../schemas/auth");
const { guestImportSchema } = require("../schemas/guestImport");

const router = express.Router();

function getSessionToken(req) {
  const cookieHeader = req.headers.cookie || "";
  const sessionCookie = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("mymemo_session="));

  return sessionCookie
    ? sessionCookie.slice("mymemo_session=".length)
    : null;
}

function clearSessionCookie(res) {
  res.clearCookie("mymemo_session", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

const signUpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many signup attempts. Try again later.",
    },
  },
});

const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many sign-in attempts. Try again later.",
    },
  },
});

const resendVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Try again later.",
    },
  },
});

const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many password-reset requests. Try again later.",
    },
  },
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many password-reset attempts. Try again later.",
    },
  },
});

const emailChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Too many email-change requests. Try again later.",
    },
  },
});

router.post(
  "/signup",
  signUpLimiter,
  validateBody(signUpSchema),
  async (req, res, next) => {
    const canSendEmail =
  config.emailProvider === "resend" &&
  config.emailApiKey &&
  config.emailFrom;

if (!canSendEmail && process.env.NODE_ENV !== "development") {
  return next(
    new ApiError(
      503,
      "EMAIL_NOT_CONFIGURED",
      "Email delivery is not configured."
    )
  );
}

    const { email, password } = req.body;
    let client;
    let transactionStarted = false;

    try {
      const passwordHash = await argon2.hash(password, {
        type: argon2.argon2id,
      });

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");

      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const result = await client.query(
        `INSERT INTO users (email, email_normalized, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, email`,
        [email, email, passwordHash]
      );

      await client.query(
        `INSERT INTO verification_tokens (token_hash, user_id, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
        [tokenHash, result.rows[0].id]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      const verificationUrl = new URL("/verify-email", config.webOrigin);
      verificationUrl.searchParams.set("token", rawToken);

      let verificationMessage;

      if (canSendEmail) {
        try {
          await sendVerificationEmail(
            result.rows[0].email,
            verificationUrl.toString()
          );
          verificationMessage =
            "Account created. Check your email for a verification link.";
        } catch (emailError) {
          console.error("Verification email could not be sent.");

          if (process.env.NODE_ENV === "development") {
            console.log("Local verification link:", verificationUrl.toString());
            verificationMessage =
              "Account created, but email sending failed. Use the local link in the backend terminal.";
          } else {
            verificationMessage =
              "Account created, but the verification email could not be sent. Please request a replacement link.";
          }
        }
      } else {
        console.log("Local verification link:", verificationUrl.toString());
        verificationMessage =
          "Account created. Use the local verification link in the backend terminal.";
      }

      res.status(201).json({
        message: verificationMessage,
        user: {
          id: result.rows[0].id,
          email: result.rows[0].email,
          emailVerified: false,
        },
      });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Signup rollback failed:", rollbackError.message);
        }
      }

      if (
        error.code === "23505" &&
        error.constraint === "users_email_normalized_unique"
      ) {
        return next(
          new ApiError(
            409,
            "EMAIL_ALREADY_REGISTERED",
            "An account with this email is already registered."
          )
        );
      }

      return next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

router.post(
  "/import-guest-data",
  requireAuth,
  validateBody(guestImportSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;

    try {
      const { importId, topics, quizzes, cards } = req.body;
      const payloadHash = crypto
        .createHash("sha256")
        .update(JSON.stringify(req.body))
        .digest("hex");

      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const receiptInsert = await client.query(
        `INSERT INTO guest_import_receipts (user_id, import_id, payload_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, import_id) DO NOTHING`,
        [req.user.id, importId, payloadHash]
      );

      if (receiptInsert.rowCount === 0) {
        const existingReceipt = await client.query(
          `SELECT payload_hash
           FROM guest_import_receipts
           WHERE user_id = $1 AND import_id = $2
           FOR UPDATE`,
          [req.user.id, importId]
        );

        if (
          existingReceipt.rowCount === 0 ||
          existingReceipt.rows[0].payload_hash.trim() !== payloadHash
        ) {
          throw new ApiError(
            409,
            "IMPORT_ID_REUSED",
            "This import ID was already used for different data."
          );
        }

        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(200).json({
          message: "Guest data was already imported.",
          alreadyImported: true,
        });
      }

      for (const topic of topics) {
        await client.query(
          `INSERT INTO topics (id, user_id, name, icon)
           VALUES ($1, $2, $3, $4)`,
          [topic.id, req.user.id, topic.name, topic.icon]
        );
      }

      for (const quiz of quizzes) {
        await client.query(
          `INSERT INTO quizzes (id, user_id, topic_id, name, icon)
           VALUES ($1, $2, $3, $4, $5)`,
          [quiz.id, req.user.id, quiz.topicId, quiz.name, quiz.icon]
        );
      }

      for (const card of cards) {
        await client.query(
          `INSERT INTO cards (id, quiz_id, question, answer, position)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            card.id,
            card.quizId,
            card.question,
            card.answer,
            card.position,
          ]
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return res.status(201).json({
        message: "Guest data imported successfully.",
        alreadyImported: false,
        imported: {
          topics: topics.length,
          quizzes: quizzes.length,
          cards: cards.length,
        },
      });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Guest import rollback failed:", rollbackError.message);
        }
      }

      return next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

router.post(
  "/signin",
  signInLimiter,
  validateBody(signInSchema),
  async (req, res, next) => {
    try {
      const { email, password } = req.body;

      const result = await pool.query(
        `SELECT id, email, password_hash, email_verified_at
         FROM users
         WHERE email_normalized = $1`,
        [email]
      );

      const user = result.rows[0];

      if (!user || !(await argon2.verify(user.password_hash, password))) {
        return next(
          new ApiError(
            401,
            "INVALID_CREDENTIALS",
            "Email or password is incorrect."
          )
        );
      }

      if (!user.email_verified_at) {
        return next(
          new ApiError(
            403,
            "EMAIL_NOT_VERIFIED",
            "Verify your email before signing in."
          )
        );
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");

      await pool.query(
        `INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
        [tokenHash, user.id]
      );

      res.cookie("mymemo_session", rawToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.status(200).json({
        message: "Signed in successfully.",
        user: {
          id: user.id,
          email: user.email,
          emailVerified: true,
        },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  "/resend-verification",
  resendVerificationLimiter,
  validateBody(resendVerificationSchema),
  async (req, res, next) => {
    const canSendEmail =
  config.emailProvider === "resend" &&
  config.emailApiKey &&
  config.emailFrom;

if (!canSendEmail && process.env.NODE_ENV !== "development") {
  return next(
    new ApiError(
      503,
      "EMAIL_NOT_CONFIGURED",
      "Email delivery is not configured."
    )
  );
}

    let client;
    let transactionStarted = false;
    let verificationUrl = null;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const userResult = await client.query(
        `SELECT id
         FROM users
         WHERE email_normalized = $1
           AND email_verified_at IS NULL
         FOR UPDATE`,
        [req.body.email]
      );

      if (userResult.rowCount > 0) {
        const userId = userResult.rows[0].id;

        await client.query(
          "DELETE FROM verification_tokens WHERE user_id = $1",
          [userId]
        );

        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto
          .createHash("sha256")
          .update(rawToken)
          .digest("hex");

        await client.query(
          `INSERT INTO verification_tokens (token_hash, user_id, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
          [tokenHash, userId]
        );

        verificationUrl = new URL("/verify-email", config.webOrigin);
        verificationUrl.searchParams.set("token", rawToken);
      }

      await client.query("COMMIT");
      transactionStarted = false;

      let message =
        "If an unverified account exists for that email, a verification link will be sent.";

      if (verificationUrl && canSendEmail) {
        try {
          const userResult = await pool.query(
            "SELECT email FROM users WHERE email_normalized = $1",
            [req.body.email]
          );
          await sendVerificationEmail(
            userResult.rows[0].email,
            verificationUrl.toString()
          );
        } catch (emailError) {
          console.error("Verification email could not be sent.");
          const canSendEmail =
            config.emailProvider === "resend" &&
            config.emailApiKey &&
            config.emailFrom;

          if (!canSendEmail && process.env.NODE_ENV !== "development") {
            return next(
              new ApiError(
                503,
                "EMAIL_NOT_CONFIGURED",
                "Email delivery is not configured."
              )
            );
          }
          console.log("Local verification link:", verificationUrl.toString());
          message =
            "If an unverified account exists, use the replacement link in the backend terminal.";
        }
      } else if (verificationUrl) {
        console.log("Local verification link:", verificationUrl.toString());
        message =
          "If an unverified account exists, a replacement link will appear in the backend terminal.";
      }

      res.status(200).json({
        message,
      });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Resend rollback failed:", rollbackError.message);
        }
      }

      return next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

router.post(
  "/verify-email",
  validateBody(verifyEmailSchema),
  async (req, res, next) => {
    try {
      const tokenHash = crypto
        .createHash("sha256")
        .update(req.body.token)
        .digest("hex");

      const result = await pool.query(
        `WITH consumed_token AS (
           DELETE FROM verification_tokens
           WHERE token_hash = $1
             AND expires_at > NOW()
           RETURNING user_id
         )
         UPDATE users
         SET email_verified_at = NOW(),
             updated_at = NOW()
         WHERE id = (SELECT user_id FROM consumed_token)
           AND email_verified_at IS NULL
         RETURNING id, email`,
        [tokenHash]
      );

      if (result.rowCount === 0) {
        return next(
          new ApiError(
            400,
            "INVALID_OR_EXPIRED_TOKEN",
            "This verification link is invalid, expired, or already used."
          )
        );
      }

      res.status(200).json({
        message: "Email verified successfully. You can try to sign in now!",
        user: {
          id: result.rows[0].id,
          email: result.rows[0].email,
          emailVerified: true,
        },
      });
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  "/request-password-reset",
  passwordResetRequestLimiter,
  validateBody(passwordResetRequestSchema),
  async (req, res, next) => {
    const canSendEmail =
    config.emailProvider === "resend" &&
    config.emailApiKey &&
    config.emailFrom;

  if (!canSendEmail && process.env.NODE_ENV !== "development") {
    return next(
      new ApiError(
        503,
        "EMAIL_NOT_CONFIGURED",
        "Email delivery is not configured."
      )
    );
  }

    let client;
    let transactionStarted = false;
    let resetUrl = null;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const userResult = await client.query(
        `SELECT id
         FROM users
         WHERE email_normalized = $1
           AND email_verified_at IS NOT NULL
         FOR UPDATE`,
        [req.body.email]
      );

      if (userResult.rowCount > 0) {
        const userId = userResult.rows[0].id;

        await client.query(
          "DELETE FROM password_reset_tokens WHERE user_id = $1",
          [userId]
        );

        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto
          .createHash("sha256")
          .update(rawToken)
          .digest("hex");

        await client.query(
          `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
          [tokenHash, userId]
        );

        resetUrl = new URL("/reset-password", config.webOrigin);
        resetUrl.searchParams.set("token", rawToken);
      }

      await client.query("COMMIT");
      transactionStarted = false;

      let message =
        "If a verified account exists for that email, password-reset instructions will be sent.";

      if (resetUrl && canSendEmail) {
        try {
          const emailResult = await pool.query(
            "SELECT email FROM users WHERE email_normalized = $1",
            [req.body.email]
          );

          await sendPasswordResetEmail(
            emailResult.rows[0].email,
            resetUrl.toString()
          );
        } catch (emailError) {
          console.error("Password-reset email could not be sent.");

          if (process.env.NODE_ENV === "development") {
            console.log("Local password reset link:", resetUrl.toString());
            message =
              "If a verified account exists, use the reset link in the backend terminal.";
          }
        }
      } else if (resetUrl) {
        console.log("Local password reset link:", resetUrl.toString());
        message =
          "If a verified account exists, a reset link will appear in the backend terminal.";
      }

      res.status(200).json({
        message,
      });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Password-reset rollback failed:", rollbackError.message);
        }
      }

      return next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

router.post(
  "/reset-password",
  passwordResetLimiter,
  validateBody(resetPasswordSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;

    try {
      const { token, newPassword } = req.body;
      const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
      const passwordHash = await argon2.hash(newPassword, {
        type: argon2.argon2id,
      });

      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const tokenResult = await client.query(
        `DELETE FROM password_reset_tokens
         WHERE token_hash = $1
           AND expires_at > NOW()
         RETURNING user_id`,
        [tokenHash]
      );

      if (tokenResult.rowCount === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return next(
          new ApiError(
            400,
            "INVALID_OR_EXPIRED_TOKEN",
            "This password reset link is invalid, expired, or already used."
          )
        );
      }

      const userId = tokenResult.rows[0].user_id;

      const userResult = await client.query(
        "SELECT email FROM users WHERE id = $1",
        [userId]
      );
      const userEmail = userResult.rows[0].email;

      await client.query(
        `UPDATE users
         SET password_hash = $1,
             updated_at = NOW()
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

      clearSessionCookie(res);

      try {
        await sendPasswordChangedEmail(userEmail);
      } catch {
        console.error("Password-change notification email could not be sent.");
      }

      res.status(200).json({
        message: "Password reset successfully. Please sign in with your new password.",
      });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Password-reset rollback failed:", rollbackError.message);
        }
      }

      return next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

router.get("/me", async (req, res, next) => {
  try {
    const rawToken = getSessionToken(req);

    if (!rawToken || !/^[a-f0-9]{64}$/.test(rawToken)) {
      clearSessionCookie(res);
      return next(new ApiError(401, "NOT_SIGNED_IN", "Sign in required."));
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    const result = await pool.query(
      `SELECT u.id, u.email, u.email_verified_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.expires_at > NOW()`,
      [tokenHash]
    );

    if (result.rowCount === 0) {
      clearSessionCookie(res);
      return next(new ApiError(401, "NOT_SIGNED_IN", "Sign in required."));
    }

    await pool.query(
      "UPDATE sessions SET last_used_at = NOW() WHERE token_hash = $1",
      [tokenHash]
    );

    res.status(200).json({
      user: {
        id: result.rows[0].id,
        email: result.rows[0].email,
        emailVerified: Boolean(result.rows[0].email_verified_at),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/change-email",
  emailChangeLimiter,
  requireAuth,
  validateBody(emailChangeRequestSchema),
  async (req, res, next) => {
    try {
      const { newEmail, currentPassword } = req.body;

      const userResult = await pool.query(
        "SELECT password_hash, email_normalized FROM users WHERE id = $1",
        [req.user.id]
      );

      if (userResult.rowCount === 0) {
        return next(new ApiError(401, "NOT_SIGNED_IN", "Sign in required."));
      }

      const user = userResult.rows[0];

      if (newEmail === user.email_normalized) {
        return next(
          new ApiError(400, "EMAIL_UNCHANGED", "That is already your email address.")
        );
      }

      const passwordMatches = await argon2.verify(
        user.password_hash,
        currentPassword
      );

      if (!passwordMatches) {
        return next(
          new ApiError(401, "INVALID_CURRENT_PASSWORD", "Your current password is incorrect.")
        );
      }

      await pool.query(
        "DELETE FROM email_change_tokens WHERE expires_at <= NOW()"
      );

      const existingEmail = await pool.query(
        "SELECT id FROM users WHERE email_normalized = $1",
        [newEmail]
      );

      if (existingEmail.rowCount > 0) {
        return next(
          new ApiError(409, "EMAIL_IN_USE", "That email address is already in use.")
        );
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");

      const confirmationUrl = new URL("/change-email", config.webOrigin);
      confirmationUrl.searchParams.set("token", rawToken);

      await pool.query(
        `INSERT INTO email_change_tokens
           (user_id, new_email, new_email_normalized, token_hash, expires_at)
         VALUES ($1, $2, $3, $4, NOW() + INTERVAL '1 hour')
         ON CONFLICT (user_id) DO UPDATE
         SET new_email = EXCLUDED.new_email,
             new_email_normalized = EXCLUDED.new_email_normalized,
             token_hash = EXCLUDED.token_hash,
             expires_at = EXCLUDED.expires_at,
             created_at = NOW()`,
        [req.user.id, newEmail, newEmail, tokenHash]
      );

      await sendEmailChangeVerification(
        newEmail,
        confirmationUrl.toString()
      );

      res.status(200).json({
        message:
          "Confirmation link sent to your new email. Your current email stays active until you confirm it.",
      });
    } catch (error) {
      if (error.code === "23505") {
        return next(
          new ApiError(409, "EMAIL_IN_USE", "That email address is already in use or pending confirmation.")
        );
      }

      return next(error);
    }
  }
);

router.post(
  "/confirm-email-change",
  validateBody(verifyEmailChangeSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;

    try {
      const tokenHash = crypto
        .createHash("sha256")
        .update(req.body.token)
        .digest("hex");

      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const tokenResult = await client.query(
        `DELETE FROM email_change_tokens
         WHERE token_hash = $1
           AND expires_at > NOW()
         RETURNING user_id, new_email, new_email_normalized`,
        [tokenHash]
      );

      if (tokenResult.rowCount === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return next(
          new ApiError(
            400,
            "INVALID_OR_EXPIRED_TOKEN",
            "This email-change link is invalid, expired, or already used."
          )
        );
      }

      const emailChange = tokenResult.rows[0];

      const updatedUser = await client.query(
        `UPDATE users
         SET email = $1,
             email_normalized = $2,
             email_verified_at = NOW(),
             updated_at = NOW()
         WHERE id = $3
         RETURNING id, email, email_verified_at`,
        [
          emailChange.new_email,
          emailChange.new_email_normalized,
          emailChange.user_id,
        ]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      res.status(200).json({
        message: "Email address updated and verified successfully.",
        user: {
          id: updatedUser.rows[0].id,
          email: updatedUser.rows[0].email,
          emailVerified: Boolean(updatedUser.rows[0].email_verified_at),
        },
      });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Email-change rollback failed:", rollbackError.message);
        }
      }

      if (error.code === "23505") {
        return next(
          new ApiError(
            409,
            "EMAIL_IN_USE",
            "That email address is now in use. Request a change to a different address."
          )
        );
      }

      return next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

router.delete(
  "/account",
  requireAuth,
  validateBody(deleteAccountSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;
    let imageKeys = [];

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const userResult = await client.query(
        "SELECT password_hash FROM users WHERE id = $1 FOR UPDATE",
        [req.user.id]
      );

      if (userResult.rowCount === 0) {
        throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
      }

      const passwordMatches = await argon2.verify(
        userResult.rows[0].password_hash,
        req.body.currentPassword
      );

      if (!passwordMatches) {
        throw new ApiError(
          401,
          "INVALID_CURRENT_PASSWORD",
          "Your current password is incorrect."
        );
      }

      const topicImages = await client.query(
        `SELECT image_key
         FROM topics
         WHERE user_id = $1 AND image_key IS NOT NULL
         FOR UPDATE`,
        [req.user.id]
      );

      const quizImages = await client.query(
        `SELECT image_key
         FROM quizzes
         WHERE user_id = $1 AND image_key IS NOT NULL
         FOR UPDATE`,
        [req.user.id]
      );

      imageKeys = [
        ...topicImages.rows.map((row) => row.image_key),
        ...quizImages.rows.map((row) => row.image_key),
      ];

      const deleteResult = await client.query(
        "DELETE FROM users WHERE id = $1 RETURNING id",
        [req.user.id]
      );

      if (deleteResult.rowCount === 0) {
        throw new ApiError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
      }

      await client.query("COMMIT");
      transactionStarted = false;

      clearSessionCookie(res);

      for (const imageKey of imageKeys) {
        try {
          await deleteImage(imageKey);
        } catch (cleanupError) {
          console.error("Could not remove an image from a deleted account.");
        }
      }

      return res.status(204).send();
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Account-deletion rollback failed.");
        }
      }

      return next(error);
    } finally {
      if (client) {
        client.release();
      }
    }
  }
);

router.post("/logout", async (req, res, next) => {
  try {
    const rawToken = getSessionToken(req);

    if (rawToken && /^[a-f0-9]{64}$/.test(rawToken)) {
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");

      await pool.query("DELETE FROM sessions WHERE token_hash = $1", [
        tokenHash,
      ]);
    }

    clearSessionCookie(res);
    res.status(200).json({ message: "Signed out successfully." });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;