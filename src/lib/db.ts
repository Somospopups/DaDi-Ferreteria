import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { migrate } from "./schema";
import { seed } from "./seed";

// En serverless (Vercel) el único directorio con escritura es /tmp: la demo se regenera en cada arranque en frío.
const DB_PATH =
  process.env.XCONS_DB_PATH ||
  (process.env.VERCEL ? "/tmp/xcons.db" : path.join(process.cwd(), "data", "xcons.db"));

declare global {
  var __xconsDb: Database.Database | undefined;
}

export function getDb(): Database.Database {
  if (globalThis.__xconsDb) return globalThis.__xconsDb;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  const count = db.prepare("SELECT COUNT(*) AS c FROM users").get() as { c: number };
  if (count.c === 0) seed(db);
  globalThis.__xconsDb = db;
  return db;
}
