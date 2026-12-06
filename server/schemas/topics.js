
const { z } = require("zod");

const createTopicSchema = z
  .object({
    name: z.string().trim().min(1, "Topic name is required.").max(100),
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

  const renameTopicParamsSchema = z
  .object({
    topicId: z.string().uuid("Topic ID must be a valid UUID."),
  })
  .strict();

const renameTopicSchema = z
  .object({
    name: z.string().trim().min(1, "Topic name is required.").max(100),
  })
  .strict();

  const updateTopicIconSchema = z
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
    createTopicSchema,
    renameTopicParamsSchema,
    renameTopicSchema,
    updateTopicIconSchema
  };