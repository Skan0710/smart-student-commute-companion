/**
 * Authentication Validators
 *
 * Zod validation schemas for registration, login, and identity verification.
 */

const { z } = require('../utils/zod');
const { validatePasswordStrength } = require('../utils/password');

/** A password being set, held to the strength rules. */
const newPassword = z
  .string({ error: (issue) => (issue.input === undefined ? 'Password is required' : undefined) })
  .superRefine((val, ctx) => {
    const result = validatePasswordStrength(val);
    if (!result.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: result.message
      });
    }
  });

const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Enter your current password').max(128),
  new_password: newPassword
});

const resetPasswordSchema = z.object({
  access_token: z.string().min(20, 'That reset link is not valid').max(4096),
  new_password: newPassword
});

const registerSchema = z.object({
  email: z
    .string({ error: (issue) => (issue.input === undefined ? 'Email is required' : undefined) })
    .email('Invalid email address')
    .max(255, 'Email cannot exceed 255 characters')
    .transform(val => val.trim().toLowerCase()),
  password: newPassword,
  full_name: z
    .string({ error: (issue) => (issue.input === undefined ? 'Full name is required' : undefined) })
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name cannot exceed 100 characters')
    .transform(val => val.trim()),
  college_name: z
    .string({ error: (issue) => (issue.input === undefined ? 'College name is required' : undefined) })
    .min(2, 'College name must be at least 2 characters')
    .max(150, 'College name cannot exceed 150 characters')
    .transform(val => val.trim())
  // NOTE: `role` is deliberately not accepted from clients. Every
  // self-registered account is a student; admins are provisioned
  // out-of-band (see scripts/promote_admin.js). Unknown keys are stripped.
});

const loginSchema = z.object({
  email: z
    .string({ error: (issue) => (issue.input === undefined ? 'Email is required' : undefined) })
    .email('Invalid email address')
    .max(255)
    .transform(val => val.trim().toLowerCase()),
  password: z
    .string({ error: (issue) => (issue.input === undefined ? 'Password is required' : undefined) })
    .min(1, 'Password is required')
});

/**
 * Self-service profile update. Only display fields are editable; role,
 * email, id and password hash can never be changed through this endpoint.
 */
const updateProfileSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters')
      .optional(),
    college_name: z
      .string()
      .trim()
      .min(2, 'College name must be at least 2 characters')
      .max(150, 'College name cannot exceed 150 characters')
      .optional(),
    // Data URL or https URL; the controller validates magic bytes, re-encodes and
    // downsizes it. The length cap just keeps the parser from buffering huge strings.
    profile_picture: z
      .string()
      .max(7000000, 'Profile picture is too large')
      .optional()
      .nullable()
  })
  .refine(data => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

/** Google Sign-In ID token ("credential") as issued to the browser. */
const googleLoginSchema = z.object({
  credential: z
    .string({ error: (issue) => (issue.input === undefined ? 'Google credential is required' : undefined) })
    .min(20, 'Google credential is invalid')
    .max(4096, 'Google credential is invalid')
});

module.exports = {
  googleLoginSchema,
  changePasswordSchema,
  resetPasswordSchema,
  registerSchema,
  loginSchema,
  updateProfileSchema
};
