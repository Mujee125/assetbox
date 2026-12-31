import { z } from "zod";

// Same rule as the server (text(100) in schemas/common.ts): trimmed,
// 1 to 100 characters, no control characters (new line, tab, NUL).
export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Required.")
    .max(100, "Must be at most 100 characters.")
    .refine((value) => !/\p{Cc}/u.test(value), "Contains characters that are not allowed."),
});

export type CategoryFormValues = z.infer<typeof categoryFormSchema>;
