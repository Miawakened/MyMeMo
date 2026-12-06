
const { z } = require("zod");

const uuid = z.string().uuid();

const httpsIcon = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => {
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }, "Icon must be an HTTPS URL.");

const guestImportSchema = z
  .object({
    importId: uuid,

    topics: z.array(
      z
        .object({
          id: uuid,
          name: z.string().trim().min(1).max(100),
          icon: httpsIcon,
        })
        .strict()
    ),

    quizzes: z.array(
      z
        .object({
          id: uuid,
          name: z.string().trim().min(1).max(100),
          topicId: uuid,
          icon: httpsIcon,
        })
        .strict()
    ),

    cards: z.array(
      z
        .object({
          id: uuid,
          quizId: uuid,
          question: z.string().trim().min(1).max(4000),
          answer: z.string().trim().min(1).max(4000),
          position: z.number().int().positive(),
        })
        .strict()
    ),
  })
  .strict()
  .superRefine((data, context) => {
    const topicIds = new Set(data.topics.map((topic) => topic.id));
    const quizIds = new Set(data.quizzes.map((quiz) => quiz.id));

    for (const [index, quiz] of data.quizzes.entries()) {
      if (!topicIds.has(quiz.topicId)) {
        context.addIssue({
          code: "custom",
          path: ["quizzes", index, "topicId"],
          message: "This quiz refers to a topic missing from the import.",
        });
      }
    }

    for (const [index, card] of data.cards.entries()) {
      if (!quizIds.has(card.quizId)) {
        context.addIssue({
          code: "custom",
          path: ["cards", index, "quizId"],
          message: "This card refers to a quiz missing from the import.",
        });
      }
    }
  });

module.exports = { guestImportSchema };