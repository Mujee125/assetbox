import { z } from "zod";

// Same limits as the server (utils/password.ts): 8 to 72 BYTES, no NUL character.
const MIN_PASSWORD_BYTES = 8;
const MAX_PASSWORD_BYTES = 72;

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

// Passwords are never trimmed.
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().superRefine((value, ctx) => {
      let message: string | null = null;
      const bytes = byteLength(value);
      if (value.includes("\u0000")) message = "Contains characters that are not allowed.";
      else if (bytes < MIN_PASSWORD_BYTES) message = `Must be at least ${MIN_PASSWORD_BYTES} characters.`;
      else if (bytes > MAX_PASSWORD_BYTES) {
        message = `Must be at most ${MAX_PASSWORD_BYTES} bytes (some characters use more than one byte).`;
      }
      if (message) ctx.addIssue({ code: "custom", message });
    }),
    // Only for the form: this field is never sent to the server.
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "The new password must be different from the current one.",
    path: ["newPassword"],
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
