import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

import * as schema from "./schema";

export type Db = ReturnType<typeof createDb>;

/**
 * Opens the SQLite file (creating it and its folder if needed) and applies
 * pending migrations from ./drizzle. Shared by the app and CLI scripts.
 */
export function createDb(file = process.env.DATABASE_URL ?? "./data/devlog.db") {
  // Runtime paths: tell Turbopack not to trace them at build time.
  const dbFile = path.resolve(/*turbopackIgnore: true*/ file);
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });

  const sqlite = new Database(dbFile);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.resolve(/*turbopackIgnore: true*/ "./drizzle") });
  return db;
}
