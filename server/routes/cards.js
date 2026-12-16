
const express = require("express");
const pool = require("../db");
const { logOperationalEvent } = require("../requestLogging");
const {
  ApiError,
  requireAuth,
  validateBody,
  validateParams,
} = require("../middleware");
const {
  createCardParamsSchema,
  createCardSchema,
  updateCardParamsSchema,
  updateCardSchema,
  reorderCardsSchema,
} = require("../schemas/cards");

const router = express.Router({ mergeParams: true });

router.get(
  "/",
  requireAuth,
  validateParams(createCardParamsSchema),
  async (req, res, next) => {
    try {
      const quizResult = await pool.query(
        `SELECT id
         FROM quizzes
         WHERE id = $1 AND user_id = $2`,
        [req.params.quizId, req.user.id]
      );

      if (quizResult.rowCount === 0) {
        return next(
          new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.")
        );
      }

      const result = await pool.query(
        `SELECT id, quiz_id, question, answer, position, created_at, updated_at
         FROM cards
         WHERE quiz_id = $1
         ORDER BY position ASC`,
        [req.params.quizId]
      );

      res.status(200).json({ cards: result.rows });
    } catch (error) {
      return next(error);
    }
  }
);

router.put(
  "/reorder",
  requireAuth,
  validateParams(createCardParamsSchema),
  validateBody(reorderCardsSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const quizResult = await client.query(
        `SELECT id
         FROM quizzes
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [req.params.quizId, req.user.id]
      );

      if (quizResult.rowCount === 0) {
        throw new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.");
      }

      const cardsResult = await client.query(
        `SELECT id
         FROM cards
         WHERE quiz_id = $1
         ORDER BY position
         FOR UPDATE`,
        [req.params.quizId]
      );

      const existingIds = cardsResult.rows.map((card) => card.id);
      const requestedIds = req.body.cardIds.map((id) => id.toLowerCase());
      const existingIdSet = new Set(existingIds);

      if (
        requestedIds.length !== existingIds.length ||
        requestedIds.some((id) => !existingIdSet.has(id))
      ) {
        throw new ApiError(
          400,
          "INVALID_CARD_ORDER",
          "Provide every card in this quiz exactly once."
        );
      }

      for (const [index, cardId] of requestedIds.entries()) {
        await client.query(
          `UPDATE cards
           SET position = $1, updated_at = NOW()
           WHERE id = $2 AND quiz_id = $3`,
          [index + 1, cardId, req.params.quizId]
        );
      }

      const reorderedCards = await client.query(
        `SELECT id, quiz_id, question, answer, position, created_at, updated_at
         FROM cards
         WHERE quiz_id = $1
         ORDER BY position`,
        [req.params.quizId]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      res.status(200).json({ cards: reorderedCards.rows });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          logOperationalEvent("card_reorder_rollback_failed");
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
  "/",
  requireAuth,
  validateParams(createCardParamsSchema),
  validateBody(createCardSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const quizResult = await client.query(
        `SELECT id
         FROM quizzes
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [req.params.quizId, req.user.id]
      );

      if (quizResult.rowCount === 0) {
        throw new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.");
      }

      const positionResult = await client.query(
        `SELECT COALESCE(MAX(position), 0) + 1 AS next_position
         FROM cards
         WHERE quiz_id = $1`,
        [req.params.quizId]
      );

      const result = await client.query(
        `INSERT INTO cards (quiz_id, question, answer, position)
         VALUES ($1, $2, $3, $4)
         RETURNING id, quiz_id, question, answer, position, created_at, updated_at`,
        [
          req.params.quizId,
          req.body.question,
          req.body.answer,
          positionResult.rows[0].next_position,
        ]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      res.status(201).json({ card: result.rows[0] });
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          logOperationalEvent("card_creation_rollback_failed");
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

router.patch(
  "/:cardId",
  requireAuth,
  validateParams(updateCardParamsSchema),
  validateBody(updateCardSchema),
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `UPDATE cards AS c
         SET question = COALESCE($1, c.question),
             answer = COALESCE($2, c.answer),
             updated_at = NOW()
         FROM quizzes AS q
         WHERE c.id = $3
           AND c.quiz_id = q.id
           AND q.id = $4
           AND q.user_id = $5
         RETURNING c.id, c.quiz_id, c.question, c.answer,
                   c.position, c.created_at, c.updated_at`,
        [
          req.body.question ?? null,
          req.body.answer ?? null,
          req.params.cardId,
          req.params.quizId,
          req.user.id,
        ]
      );

      if (result.rowCount === 0) {
        return next(
          new ApiError(404, "CARD_NOT_FOUND", "Card not found.")
        );
      }

      res.status(200).json({ card: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  }
);

router.delete(
  "/:cardId",
  requireAuth,
  validateParams(updateCardParamsSchema),
  async (req, res, next) => {
    let client;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const quizResult = await client.query(
        `SELECT id
         FROM quizzes
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [req.params.quizId, req.user.id]
      );

      if (quizResult.rowCount === 0) {
        throw new ApiError(404, "QUIZ_NOT_FOUND", "Quiz not found.");
      }

      const deleteResult = await client.query(
        `DELETE FROM cards
         WHERE id = $1 AND quiz_id = $2
         RETURNING id`,
        [req.params.cardId, req.params.quizId]
      );

      if (deleteResult.rowCount === 0) {
        throw new ApiError(404, "CARD_NOT_FOUND", "Card not found.");
      }

      await client.query(
        `WITH ranked_cards AS (
           SELECT id,
                  ROW_NUMBER() OVER (ORDER BY position, created_at, id)::integer AS new_position
           FROM cards
           WHERE quiz_id = $1
         )
         UPDATE cards AS c
         SET position = ranked_cards.new_position,
             updated_at = NOW()
         FROM ranked_cards
         WHERE c.id = ranked_cards.id`,
        [req.params.quizId]
      );

      await client.query("COMMIT");
      transactionStarted = false;

      res.status(204).send();
    } catch (error) {
      if (client && transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          logOperationalEvent("card_deletion_rollback_failed");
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
