// Creates one ADMIN account. Interactive: name, email, hidden password.
// The password is never an argument, never in the environment, never printed.
import dotenv from "dotenv";
import { bcryptRoundsSchema } from "../src/config/env.js";
import { createAdminUser, parseAdminEmail, parseAdminName } from "../src/services/adminService.js";
import type { Parsed } from "../src/services/adminService.js";
import { checkNewPassword } from "../src/utils/password.js";
import { describeTarget, isHostConfirmed } from "../src/utils/safety.js";

const MAX_TRIES = 3;

class Cancelled extends Error {}

function say(message: string): void {
  process.stdout.write(`${message}\n`);
}

function isTerminal(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && typeof process.stdin.setRawMode === "function");
}

// Reads one line key by key. Hidden input prints nothing at all.
function readLine(label: string, hidden: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const typed: string[] = [];
    process.stdout.write(label);

    const finish = (error?: Error): void => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(typed.join(""));
    };

    const onData = (chunk: string): void => {
      if (chunk.startsWith("\u001b")) return; // arrow keys and similar
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return finish();
        if (char === "\u0003") return finish(new Cancelled()); // Ctrl+C
        if (char === "\u0004" && typed.length === 0) return finish(new Cancelled()); // Ctrl+D
        if (char === "\u007f" || char === "\b") {
          const removed = typed.pop();
          if (removed !== undefined && !hidden) process.stdout.write("\b \b");
          continue;
        }
        if (char < " ") continue; // other control characters
        typed.push(char);
        if (!hidden) process.stdout.write(char);
      }
    };

    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.on("data", onData);
    stdin.resume();
  });
}

async function askValid(label: string, parse: (raw: string) => Parsed<string>): Promise<string | null> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const result = parse(await readLine(label, false));
    if (result.ok) return result.value;
    say(result.message);
  }
  return null;
}

async function askPassword(): Promise<string | null> {
  say("Password: 8 to 72 bytes. It is not shown while you type.");
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const first = await readLine("Password: ", true);
    const problem = checkNewPassword(first);
    if (problem) {
      say(problem);
      continue;
    }
    const second = await readLine("Repeat the password: ", true);
    if (second !== first) {
      say("The two passwords are different. Try again.");
      continue;
    }
    return first;
  }
  return null;
}

async function main(): Promise<number> {
  dotenv.config({ quiet: true });

  if (!isTerminal()) {
    say("Refusing to continue: this needs an interactive terminal (the password must be hidden).");
    return 1;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    say("DATABASE_URL is not set.");
    return 1;
  }
  const rawRounds = process.env.BCRYPT_ROUNDS;
  const rounds = bcryptRoundsSchema.safeParse(rawRounds === "" ? undefined : rawRounds);
  if (!rounds.success) {
    say("BCRYPT_ROUNDS must be a whole number from 10 to 14.");
    return 1;
  }

  // Only host and database name are ever shown, never the URL.
  let target;
  try {
    target = describeTarget(url);
  } catch (error) {
    say((error as Error).message);
    return 1;
  }
  say(`Database: ${target.database} on ${target.host}`);
  if (!target.isLocal) {
    say("WARNING: this is NOT a local database.");
    const answer = await readLine(`Type the hostname (${target.host}) to continue: `, false);
    if (!isHostConfirmed(answer, target.host)) {
      say("The hostname did not match. Nothing was changed.");
      return 1;
    }
  }

  // Imported only now, so the database client exists only after the checks passed.
  const { prisma } = await import("../src/db/prisma.js");
  try {
    const name = await askValid("Name: ", parseAdminName);
    if (name === null) return failTooMany();
    const email = await askValid("Email: ", parseAdminEmail);
    if (email === null) return failTooMany();
    const password = await askPassword();
    if (password === null) return failTooMany();

    const result = await createAdminUser(prisma, { name, email, password, bcryptRounds: rounds.data });
    if (!result.ok) {
      say(`Not created. ${result.message}`);
      return 1;
    }
    say(`Admin created: ${result.user.email} (id ${result.user.id}).`);
    say("This account must change its password at the first login.");
    return 0;
  } finally {
    await prisma.$disconnect();
  }
}

function failTooMany(): number {
  say("Too many invalid answers. Nothing was changed.");
  return 1;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    if (error instanceof Cancelled) {
      say("Cancelled. Nothing was changed.");
    } else {
      // Name and code only: Prisma errors can contain the typed values.
      const name = error instanceof Error ? error.name : "unknown error";
      const code = typeof error === "object" && error !== null && "code" in error ? ` (${String(error.code)})` : "";
      process.stderr.write(`create-admin failed. ${name}${code}\n`);
    }
    process.exitCode = 1;
  });
