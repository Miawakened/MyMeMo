
const { z } = require("zod");

const MAX_IMPORTED_TOPICS = 200;
const MAX_IMPORTED_QUIZZES = 500;
const MAX_IMPORTED_CARDS = 2500;
const MAX_IMPORTED_RECORDS = 3000;

function exceedsGuestImportLimits(data) {
  if (!data || typeof data !== "object") return false;
  const topics = Array.isArray(data.topics) ? data.topics.length : 0;
  const quizzes = Array.isArray(data.quizzes) ? data.quizzes.length : 0;
  const cards = Array.isArray(data.cards) ? data.cards.length : 0;
  return topics > MAX_IMPORTED_TOPICS || quizzes > MAX_IMPORTED_QUIZZES ||
    cards > MAX_IMPORTED_CARDS || topics + quizzes + cards > MAX_IMPORTED_RECORDS;
}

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
    ).max(MAX_IMPORTED_TOPICS, `An import can contain at most ${MAX_IMPORTED_TOPICS} topics.`),

    quizzes: z.array(
      z
        .object({
          id: uuid,
          name: z.string().trim().min(1).max(100),
          topicId: uuid,
          icon: httpsIcon,
        })
        .strict()
    ).max(MAX_IMPORTED_QUIZZES, `An import can contain at most ${MAX_IMPORTED_QUIZZES} quizzes.`),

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
    ).max(MAX_IMPORTED_CARDS, `An import can contain at most ${MAX_IMPORTED_CARDS} cards.`),
  })
  .strict()
  .superRefine((data, context) => {
    if (data.topics.length + data.quizzes.length + data.cards.length > MAX_IMPORTED_RECORDS) {
      context.addIssue({
        code: "custom",
        path: ["cards"],
        message: `An import can contain at most ${MAX_IMPORTED_RECORDS} total topics, quizzes, and cards.`,
      });
    }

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

module.exports = {
  guestImportSchema,
  exceedsGuestImportLimits,
  MAX_IMPORTED_TOPICS,
  MAX_IMPORTED_QUIZZES,
  MAX_IMPORTED_CARDS,
  MAX_IMPORTED_RECORDS,
};
