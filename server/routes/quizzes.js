
const express = require("express");
const pool = require("../db");
const {
  ApiError,
  requireAuth,
  validateBody,
  validateParams,
} = require("../middleware");
const {
  createQuizSchema,
  renameQuizParamsSchema,
  renameQuizSchema,
  updateQuizIconSchema,
  updateQuizTopicSchema
} = require("../schemas/quizzes");
const receiveSingleImage = require("../uploadImage");
const { saveImage, deleteImage, readImage } = require("../imageStorage");
const imageUploadLimiter = require("../imageUploadLimiter");


const router = express.Router();

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
         q.id,
         q.name,
         q.icon,
         q.image_key,
         q.topic_id,
         t.name AS topic_name,
         (SELECT COUNT(*)::int FROM cards c WHERE c.quiz_id = q.id) AS card_count,
         q.created_at,
         q.updated_at
       FROM quizzes q
       JOIN topics t ON t.id = q.topic_id
       WHERE q.user_id = $1
       ORDER BY q.created_at DESC`,
      [req.user.id]
    );

    res.status(200).json({ quizzes: result.rows });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/",
  requireAuth,
  validateBody(createQuizSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const quizResult = await client.query(
        `INSERT INTO quizzes (user_id, topic_id, name, icon)
         SELECT $1, topics.id, $3, $4
         FROM topics
         WHERE topics.id = $2 AND topics.user_id = $1
         RETURNING id, name, icon, image_key, topic_id, created_at, updated_at`,
        [req.user.id, req.body.topicId, req.body.name, req.body.icon]
      );

      if (quizResult.rowCount === 0) {
        throw new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.");
      }

      const quiz = quizResult.rows[0];
      const cards = [];

      for (const [index, card] of (req.body.cards || []).entries()) {
        const cardResult = await client.query(
          `INSERT INTO cards (quiz_id, question, answer, position)
           VALUES ($1, $2, $3, $4)
           RETURNING id, quiz_id, question, answer, position, created_at, updated_at`,
          [quiz.id, card.question, card.answer, index + 1]
        );

        cards.push(cardResult.rows[0]);
      }

      await client.query("COMMIT");
      transactionStarted = false;

      res.status(201).json({ quiz, cards });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Could not roll back quiz creation:", rollbackError);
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

router.get(
  "/:quizId/image",
  requireAuth,
  validateParams(renameQuizParamsSchema),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT image_key
         FROM quizzes
         WHERE id = $1 AND user_id = $2`,
        [req.params.quizId, req.user.id]
      );

      if (result.rowCount === 0) {
        return next(new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found."));
      }

      if (!result.rows[0].image_key) {
        return next(new ApiError(404, "IMAGE_NOT_FOUND", "Quiz has no uploaded image."));
      }

      const image = await readImage(result.rows[0].image_key);
      res.set({
        "Content-Type": image.mimeType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.send(image.buffer);
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  "/:quizId/image",
  requireAuth,
  validateParams(renameQuizParamsSchema),
  imageUploadLimiter,
  receiveSingleImage,
  async (req, res, next) => {
    let newImageKey;

    try {
      const current = await pool.query(
        `SELECT image_key
         FROM quizzes
         WHERE id = $1 AND user_id = $2`,
        [req.params.quizId, req.user.id]
      );

      if (current.rowCount === 0) {
        return next(
          new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.")
        );
      }

      const saved = await saveImage(req.file);
      newImageKey = saved.imageKey;

      const result = await pool.query(
        `UPDATE quizzes
         SET icon = NULL, image_key = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING id, name, icon, image_key, topic_id, created_at, updated_at`,
        [newImageKey, req.params.quizId, req.user.id]
      );

      if (result.rowCount === 0) {
        await deleteImage(newImageKey);
        newImageKey = null;
        return next(
          new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.")
        );
      }

      const oldImageKey = current.rows[0].image_key;
      newImageKey = null;

      if (oldImageKey) {
        try {
          await deleteImage(oldImageKey);
        } catch (cleanupError) {
          console.error("Could not remove the previous quiz image:", cleanupError);
        }
      }

      res.status(200).json({ quiz: result.rows[0] });
    } catch (error) {
      if (newImageKey) {
        try {
          await deleteImage(newImageKey);
        } catch (cleanupError) {
          console.error("Could not remove the failed quiz image:", cleanupError);
        }
      }

      return next(error);
    }
  }
);

router.patch(
  "/:quizId",
  requireAuth,
  validateParams(renameQuizParamsSchema),
  validateBody(renameQuizSchema),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `UPDATE quizzes
         SET name = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING id, name, icon, image_key, topic_id, created_at, updated_at`,
        [req.body.name, req.params.quizId, req.user.id]
      );

      if (result.rowCount === 0) {
        return next(
          new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.")
        );
      }

      res.status(200).json({ quiz: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  "/:quizId/topic",
  requireAuth,
  validateParams(renameQuizParamsSchema),
  validateBody(updateQuizTopicSchema),
  async (req, res, next) => {
    try {
      const topicResult = await pool.query(
        `SELECT id
         FROM topics
         WHERE id = $1 AND user_id = $2`,
        [req.body.topicId, req.user.id]
      );

      if (topicResult.rowCount === 0) {
        return next(
          new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.")
        );
      }

      const quizResult = await pool.query(
        `UPDATE quizzes
         SET topic_id = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING id, name, icon, image_key, topic_id, created_at, updated_at`,
        [req.body.topicId, req.params.quizId, req.user.id]
      );

      if (quizResult.rowCount === 0) {
        return next(
          new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.")
        );
      }

      res.status(200).json({ quiz: quizResult.rows[0] });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  "/:quizId/icon",
  requireAuth,
  validateParams(renameQuizParamsSchema),
  validateBody(updateQuizIconSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;
    let oldImageKey = null;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const current = await client.query(
        `SELECT image_key
         FROM quizzes
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [req.params.quizId, req.user.id]
      );

      if (current.rowCount === 0) {
        throw new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.");
      }

      oldImageKey = current.rows[0].image_key;

      const result = await client.query(
        `UPDATE quizzes
         SET icon = $1, image_key = NULL, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING id, name, icon, image_key, topic_id, created_at, updated_at`,
        [req.body.icon, req.params.quizId, req.user.id]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      if (oldImageKey) {
        try {
          await deleteImage(oldImageKey);
        } catch (cleanupError) {
          console.error("Could not remove the previous quiz image:", cleanupError);
        }
      }

      res.status(200).json({ quiz: result.rows[0] });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Could not roll back quiz icon update:", rollbackError);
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

router.delete(
  "/:quizId",
  requireAuth,
  validateParams(renameQuizParamsSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;
    let oldImageKey = null;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const current = await client.query(
        `SELECT image_key
         FROM quizzes
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [req.params.quizId, req.user.id]
      );

      if (current.rowCount === 0) {
        throw new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.");
      }

      oldImageKey = current.rows[0].image_key;

      const result = await client.query(
        `DELETE FROM quizzes
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [req.params.quizId, req.user.id]
      );

      if (result.rowCount === 0) {
        throw new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.");
      }

      await client.query("COMMIT");
      transactionStarted = false;

      if (oldImageKey) {
        try {
          await deleteImage(oldImageKey);
        } catch (cleanupError) {
          console.error("Could not remove the deleted quiz image:", cleanupError);
        }
      }

      res.status(204).send();
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Could not roll back quiz deletion:", rollbackError);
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

module.exports = router;
