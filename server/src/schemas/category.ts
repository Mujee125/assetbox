import { z } from "zod";
import { text } from "./common";

// Body for create and rename: only "name", trimmed, 1 to 100 characters, no control characters.
export const categoryBodySchema = z.strictObject({ name: text(100) });
export type CategoryBody = z.infer<typeof categoryBodySchema>;

// GET /categories takes no query keys: any key is a 400.
export const categoryListQuerySchema = z.strictObject({});
