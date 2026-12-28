import { defineConfig } from "eslint/config";
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "node_modules", "prisma/migrations"] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  // Server code must use the logger (it redacts secrets), never console.
  { rules: { "no-console": "error" } },
  // CLI scripts print to the terminal on purpose.
  { files: ["scripts/**/*.ts"], rules: { "no-console": "off" } },
);
