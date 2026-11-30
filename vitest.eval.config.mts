import path from "node:path";

import { defineConfig } from "vitest/config";

// OPENAI_API_KEY / AI_MODEL from .env (missing file is fine: the evals then skip).
try {
  process.loadEnvFile(path.resolve(import.meta.dirname, ".env"));
} catch {}

/**
 * Live agent evals (`npm run eval`): real OpenAI calls, a separate SQLite file,
 * and the API key from `.env`. Not part of `npm test`.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "node_modules/server-only/empty.js"),
    },
  },
  test: {
    environment: "node",
    include: ["evals/**/*.eval.ts"],
    env: {
      AI_MOCK: "false",
      DATABASE_URL: "./data/test/eval.db",
    },
    testTimeout: 120_000,
    // One case at a time: shared DB, and easier to read the output.
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
