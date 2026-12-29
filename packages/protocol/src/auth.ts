import { z } from "zod";

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export const userIdSchema = z.string().regex(/^[a-z][a-z0-9_]{3,19}$/, "user_id_format");

export const passwordSchema = z.string().min(8, "password_length").max(128, "password_length");

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "display_name_length")
  .max(24, "display_name_length")
  .refine((value) => !hasControlChars(value), "display_name_chars");

export const signupSchema = z.strictObject({
  userId: userIdSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
});

export const loginSchema = z.strictObject({
  userId: z.string().min(1).max(40),
  password: z.string().min(1).max(128),
});

export const recoverSchema = z.strictObject({
  userId: userIdSchema,
  recoveryCode: z.string().trim().min(8).max(32),
  newPassword: passwordSchema,
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RecoverInput = z.infer<typeof recoverSchema>;
