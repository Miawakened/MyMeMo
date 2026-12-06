
const { z } = require("zod");

const createQuizSchema = z
  .object({
    name: z.string().trim().min(1, "Quiz name is required.").max(100),
    topicId: z.string().uuid("Choose a valid topic."),
    icon: z
      .string()
      .trim()
      .min(1, "Choose an icon.")
      .max(2048)
      .refine((value) => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      }, "Icon must be an HTTPS URL."),
      cards: z
  .array(
    z
      .object({
        question: z.string().trim().min(1, "Question is required.").max(4000),
        answer: z.string().trim().min(1, "Answer is required.").max(4000),
      })
      .strict()
  )
  .max(100, "A quiz can have at most 100 cards.")
  .optional(),
  })
  .strict();
  

  const renameQuizParamsSchema = z
  .object({
    quizId: z.string().uuid("Quiz ID must be a valid UUID."),
  })
  .strict();

const renameQuizSchema = z
  .object({
    name: z.string().trim().min(1, "Quiz name is required.").max(100),
  })
  .strict();

  const updateQuizTopicSchema = z
  .object({
    topicId: z.string().uuid("Choose a valid topic."),
  })
  .strict();

  const updateQuizIconSchema = z
  .object({
    icon: z
      .string()
      .trim()
      .min(1, "Choose an icon.")
      .max(2048)
      .refine((value) => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      }, "Icon must be an HTTPS URL."),
  })
  .strict();

  module.exports = {
    createQuizSchema,
    renameQuizParamsSchema,
    renameQuizSchema,
    updateQuizIconSchema,
    updateQuizTopicSchema
  };