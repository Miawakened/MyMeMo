
const express = require("express");
const pool = require("../db");
const { ApiError, requireAuth, validateBody, validateParams } = require("../middleware");
const {
  createTopicSchema,
  renameTopicParamsSchema,
  renameTopicSchema,
  updateTopicIconSchema
} = require("../schemas/topics");
const receiveSingleImage = require("../uploadImage");
const { saveImage, deleteImage, readImage } = require("../imageStorage");
const imageUploadLimiter = require("../imageUploadLimiter");

const router = express.Router();

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, name, icon, image_key, created_at, updated_at
       FROM topics
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.status(200).json({ topics: result.rows });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/",
  requireAuth,
  validateBody(createTopicSchema),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `INSERT INTO topics (user_id, name, icon)
         VALUES ($1, $2, $3)
         RETURNING id, name, icon, image_key, created_at, updated_at`,
        [req.user.id, req.body.name, req.body.icon]
      );

      res.status(201).json({ topic: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  }
);

router.get(
  "/:topicId/image",
  requireAuth,
  validateParams(renameTopicParamsSchema),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT image_key
         FROM topics
         WHERE id = $1 AND user_id = $2`,
        [req.params.topicId, req.user.id]
      );

      if (result.rowCount === 0) {
        return next(new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found."));
      }

      if (!result.rows[0].image_key) {
        return next(new ApiError(404, "IMAGE_NOT_FOUND", "Topic has no uploaded image."));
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
  "/:topicId/image",
  requireAuth,
  validateParams(renameTopicParamsSchema),
  imageUploadLimiter,
  receiveSingleImage,
  async (req, res, next) => {
    let newImageKey;

    try {
      const current = await pool.query(
        `SELECT image_key
         FROM topics
         WHERE id = $1 AND user_id = $2`,
        [req.params.topicId, req.user.id]
      );

      if (current.rowCount === 0) {
        return next(
          new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.")
        );
      }

      const saved = await saveImage(req.file);
      newImageKey = saved.imageKey;

      const result = await pool.query(
        `UPDATE topics
         SET icon = NULL, image_key = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING id, name, icon, image_key, created_at, updated_at`,
        [newImageKey, req.params.topicId, req.user.id]
      );

      if (result.rowCount === 0) {
        await deleteImage(newImageKey);
        newImageKey = null;
        return next(
          new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.")
        );
      }

      const oldImageKey = current.rows[0].image_key;
      newImageKey = null;

      if (oldImageKey) {
        try {
          await deleteImage(oldImageKey);
        } catch (cleanupError) {
          console.error("Could not remove the previous topic image:", cleanupError);
        }
      }

      res.status(200).json({ topic: result.rows[0] });
    } catch (error) {
      if (newImageKey) {
        try {
          await deleteImage(newImageKey);
        } catch (cleanupError) {
          console.error("Could not remove the failed topic image:", cleanupError);
        }
      }

      return next(error);
    }
  }
);

router.patch(
  "/:topicId",
  requireAuth,
  validateParams(renameTopicParamsSchema),
  validateBody(renameTopicSchema),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `UPDATE topics
         SET name = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING id, name, icon, image_key, created_at, updated_at`,
        [req.body.name, req.params.topicId, req.user.id]
      );

      if (result.rowCount === 0) {
        return next(
          new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.")
        );
      }

      res.status(200).json({ topic: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  "/:topicId/icon",
  requireAuth,
  validateParams(renameTopicParamsSchema),
  validateBody(updateTopicIconSchema),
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
         FROM topics
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [req.params.topicId, req.user.id]
      );

      if (current.rowCount === 0) {
        throw new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.");
      }

      oldImageKey = current.rows[0].image_key;

      const result = await client.query(
        `UPDATE topics
         SET icon = $1, image_key = NULL, updated_at = NOW()
         WHERE id = $2 AND user_id = $3
         RETURNING id, name, icon, image_key, created_at, updated_at`,
        [req.body.icon, req.params.topicId, req.user.id]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      if (oldImageKey) {
        try {
          await deleteImage(oldImageKey);
        } catch (cleanupError) {
          console.error("Could not remove the previous topic image:", cleanupError);
        }
      }

      res.status(200).json({ topic: result.rows[0] });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Could not roll back topic icon update:", rollbackError);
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
  "/:topicId",
  requireAuth,
  validateParams(renameTopicParamsSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;
    let topicImageKey = null;
    let quizImageKeys = [];

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const topicResult = await client.query(
        `SELECT image_key
         FROM topics
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [req.params.topicId, req.user.id]
      );

      if (topicResult.rowCount === 0) {
        throw new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.");
      }

      topicImageKey = topicResult.rows[0].image_key;

      const quizzesResult = await client.query(
        `SELECT image_key
         FROM quizzes
         WHERE topic_id = $1 AND user_id = $2
         ORDER BY id
         FOR UPDATE`,
        [req.params.topicId, req.user.id]
      );

      quizImageKeys = quizzesResult.rows
        .map((quiz) => quiz.image_key)
        .filter(Boolean);

      const deleteResult = await client.query(
        `DELETE FROM topics
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [req.params.topicId, req.user.id]
      );

      if (deleteResult.rowCount === 0) {
        throw new ApiError(404, "TOPIC_NOT_FOUND", "Topic not found.");
      }

      await client.query("COMMIT");
      transactionStarted = false;

      const imageKeys = [topicImageKey, ...quizImageKeys].filter(Boolean);

      for (const imageKey of imageKeys) {
        try {
          await deleteImage(imageKey);
        } catch (cleanupError) {
          console.error("Could not remove an image from the deleted topic:", cleanupError);
        }
      }

      res.status(204).send();
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          console.error("Could not roll back topic deletion:", rollbackError);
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
