import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { childCollections } from "../definitions.ts";
import { createEvidenceTables } from "./evidence.ts";

export function openDatabase(path: string): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 5000, enableForeignKeyConstraints: true });
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS controls (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT,
      description TEXT
    ) STRICT;
  `);
  for (const table of childCollections) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ${table} (
        control_id TEXT NOT NULL REFERENCES controls(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        name TEXT,
        description TEXT,
        PRIMARY KEY (control_id, id)
      ) STRICT;
    `);
  }
  createEvidenceTables(db);
  return db;
}
