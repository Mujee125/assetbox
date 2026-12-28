export type LogLevel = "info" | "warn" | "error";
type Fields = Record<string, unknown>;
type Sink = (level: LogLevel, line: string) => void;

// Keys that must never reach the logs (compared in lower case).
const SENSITIVE_KEYS = new Set([
  "password",
  "newpassword",
  "currentpassword",
  "temporarypassword",
  "token",
  "authorization",
  "secret",
  "cookie",
  "email",
  "body",
]);

// These three are set by the logger itself and cannot be overwritten.
const RESERVED_KEYS = new Set(["time", "level", "msg"]);

const defaultSink: Sink = (level, line) => {
  const stream = level === "error" ? process.stderr : process.stdout;
  stream.write(`${line}\n`);
};

let sink: Sink = defaultSink;

// Tests use this to capture or silence the output. Pass null to restore the default.
export function setLogSink(next: Sink | null): void {
  sink = next ?? defaultSink;
}

function cleanFields(fields: Fields): Fields {
  const clean: Fields = {};
  for (const [key, value] of Object.entries(fields)) {
    if (RESERVED_KEYS.has(key)) continue;
    clean[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? "[redacted]" : value;
  }
  return clean;
}

// Turns an error into safe log fields.
// Prisma messages can contain query values, so for them we log only name and code.
export function errorFields(error: unknown): Fields {
  if (!(error instanceof Error)) return { errorType: typeof error };
  const fields: Fields = { errorName: error.name };
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string") fields.errorCode = code;
  if (!error.name.startsWith("PrismaClient")) {
    fields.errorMessage = error.message.slice(0, 200);
  }
  return fields;
}

function write(level: LogLevel, msg: string, fields: Fields = {}): void {
  const time = new Date().toISOString();
  let line: string;
  try {
    line = JSON.stringify({ time, level, msg, ...cleanFields(fields) });
  } catch {
    // Circular objects or BigInt values cannot be turned into JSON.
    line = JSON.stringify({
      time,
      level,
      msg,
      logError: "fields could not be serialized",
    });
  }
  sink(level, line);
}

export const logger = {
  info: (msg: string, fields?: Fields) => write("info", msg, fields),
  warn: (msg: string, fields?: Fields) => write("warn", msg, fields),
  error: (msg: string, fields?: Fields) => write("error", msg, fields),
};
