const { z } = require("zod");

const signUpSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254, "Email must be 254 characters or fewer.")
      .email("Enter a valid email address.")
      .transform((email) => email.toLowerCase()),
    password: z
      .string()
      .min(15, "Password must be at least 15 characters.")
      .max(128, "Password must be 128 characters or fewer."),
  })
  .strict();

  const signInSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254, "Email must be 254 characters or fewer.")
      .email("Enter a valid email address.")
      .transform((email) => email.toLowerCase()),
    password: z
      .string()
      .min(1, "Enter your password.")
      .max(128, "Password must be 128 characters or fewer."),
  })
  .strict();

  const verifyEmailSchema = z
  .object({
    token: z
      .string()
      .regex(/^[a-f0-9]{64}$/, "Verification token is invalid."),
  })
  .strict();

  const resendVerificationSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254, "Email must be 254 characters or fewer.")
      .email("Enter a valid email address.")
      .transform((email) => email.toLowerCase()),
  })
  .strict();

  const passwordResetRequestSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254, "Email must be 254 characters or fewer.")
      .email("Enter a valid email address.")
      .transform((email) => email.toLowerCase()),
  })
  .strict();

  const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .regex(/^[a-f0-9]{64}$/, "Password reset token is invalid."),
    newPassword: z
      .string()
      .min(15, "Password must be at least 15 characters.")
      .max(128, "Password must be 128 characters or fewer."),
  })
  .strict();

  const emailChangeRequestSchema = z
  .object({
    newEmail: z
      .string()
      .trim()
      .max(254, "Email must be 254 characters or fewer.")
      .email("Enter a valid email address.")
      .transform((email) => email.toLowerCase()),
    currentPassword: z
      .string()
      .min(1, "Enter your current password.")
      .max(128, "Password must be 128 characters or fewer."),
  })
  .strict();

const verifyEmailChangeSchema = z
  .object({
    token: z
      .string()
      .regex(/^[a-f0-9]{64}$/, "Email-change token is invalid."),
  })
  .strict();

  const deleteAccountSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Enter your current password.")
      .max(128, "Password must be 128 characters or fewer."),
    confirmation: z
      .string()
      .refine(
        (value) => value === "DELETE",
        "Type DELETE to confirm account deletion."
      ),
  })
  .strict();

  module.exports = {
    signUpSchema,
    verifyEmailSchema,
    resendVerificationSchema,
    signInSchema,
    passwordResetRequestSchema,
    resetPasswordSchema,
    emailChangeRequestSchema,
    verifyEmailChangeSchema,
    deleteAccountSchema
  };