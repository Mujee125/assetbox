import { config } from "dotenv";
import { z } from "zod";

// An empty value ("PORT=") counts as "not set", so the default applies.
function emptyToUndefined(source: Record<string, string | undefined>) {
  const clean: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(source)) {
    clean[key] = value === "" ? undefined : value;
  }
  return clean;
}

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const port = z.coerce.number().int().min(1).max(65535);
// One rule for the server and for scripts/create-admin.ts.
export const bcryptRoundsSchema = z.coerce.number().int().min(10).max(14).default(12);

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: port.default(4000),

    DATABASE_URL: z
      .string()
      .refine(
        (value) =>
          value.startsWith("postgresql://") || value.startsWith("postgres://"),
        "must start with postgresql://",
      ),

    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/, "must look like 8h, 30m or 7d")
      .default("8h"),
    BCRYPT_ROUNDS: bcryptRoundsSchema,

    // Must be exactly an origin: no path and no trailing slash.
    CLIENT_URL: z
      .url()
      .refine(
        (value) => new URL(value).origin === value,
        "must be an origin without a path or trailing slash",
      ),

    EMAIL_ENABLED: booleanString,
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: port.optional(),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASS: z.string().min(1).optional(),
    EMAIL_FROM: z.email().optional(),

    OVERDUE_CRON: z.string().min(1).default("0 9 * * *"),
    OVERDUE_REPEAT_DAYS: z.coerce.number().int().min(1).max(30).default(3),
    RUN_OVERDUE_ON_STARTUP: booleanString,
  })
  .superRefine((env, ctx) => {
    if (!env.EMAIL_ENABLED) return;
    const required = [
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASS",
      "EMAIL_FROM",
    ] as const;
    for (const key of required) {
      if (env[key] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "is required when EMAIL_ENABLED=true",
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

// Throws an Error that lists variable names and reasons, never the values.
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(emptyToUndefined(source));
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `- ${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(`Invalid environment variables:\n${lines.join("\n")}`);
  }
  return result.data;
}

// Used once by server.ts: load .env, validate, and stop the process if it is wrong.
export function loadEnv(): Env {
  config({ quiet: true });
  try {
    return parseEnv(process.env);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exit(1);
  }
}
