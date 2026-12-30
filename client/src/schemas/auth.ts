import { z } from "zod";

// Same email rules as the server (trim, max 254, valid format).
// The password is never trimmed and has no length rule on login:
// the server answers every bad password with the same generic 401.
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your email.")
    .max(254, "Must be at most 254 characters.")
    .pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Enter your password."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
