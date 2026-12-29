import { z } from "zod";
import { checkNewPassword } from "../utils/password";
import { emailSchema } from "./email";

// Passwords are plain strings on purpose: never trimmed, never changed.
// Login does NOT check the password length here. An empty or too long password
// must get the same generic 401 as any wrong password, so the service handles it.
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string(),
});

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, "Required."),
  newPassword: z.string().superRefine((value, ctx) => {
    const message = checkNewPassword(value);
    if (message) ctx.addIssue({ code: "custom", message });
  }),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
