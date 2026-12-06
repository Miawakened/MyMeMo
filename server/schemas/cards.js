
const { z } = require("zod");

const createCardParamsSchema = z
  .object({
    quizId: z.string().uuid("Quiz ID must be a valid UUID."),
  })
  .strict();

const createCardSchema = z
  .object({
    question: z.string().trim().min(1, "Question is required.").max(4000),
    answer: z.string().trim().min(1, "Answer is required.").max(4000),
  })
  .strict();

  const updateCardParamsSchema = z
  .object({
    quizId: z.string().uuid("Quiz ID must be a valid UUID."),
    cardId: z.string().uuid("Card ID must be a valid UUID."),
  })
  .strict();

const updateCardSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(1, "Question is required.")
      .max(4000)
      .optional(),
    answer: z
      .string()
      .trim()
      .min(1, "Answer is required.")
      .max(4000)
      .optional(),
  })
  .strict()
  .refine(
    (value) => value.question !== undefined || value.answer !== undefined,
    "Provide a question, an answer, or both."
  );

  const reorderCardsSchema = z
  .object({
    cardIds: z.array(
      z.string().uuid("Card IDs must be valid UUIDs.")
    ),
  })
  .strict()
  .refine(
    ({ cardIds }) => new Set(cardIds).size === cardIds.length,
    {
      message: "Each card ID must appear only once.",
      path: ["cardIds"],
    }
  );

module.exports = {
  createCardParamsSchema,
  createCardSchema,
  updateCardParamsSchema,
  updateCardSchema,
  reorderCardsSchema,
};