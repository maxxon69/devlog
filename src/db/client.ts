import "server-only";

import { createDb, type Db } from "./connection";

// One connection per process; survives dev hot reloads.
const globalForDb = globalThis as unknown as { devlogDb?: Db };

export const db: Db = globalForDb.devlogDb ?? createDb();

if (process.env.NODE_ENV !== "production") globalForDb.devlogDb = db;
