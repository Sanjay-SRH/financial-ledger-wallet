import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

// Opens a SQLite database with the settings this project relies on.
// Use ':memory:' (the default) for tests: a fresh, isolated database every time.
export function openDatabase(dbPath = ':memory:') {
  const inMemory = dbPath === ':memory:';
  if (!inMemory) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);

  // WAL lets readers work while a write is in progress (needed for FR-3).
  if (!inMemory) db.pragma('journal_mode = WAL');
  // SQLite does not enforce foreign keys unless asked to.
  db.pragma('foreign_keys = ON');
  // If another connection holds the write lock, wait up to 5 s instead of failing at once.
  db.pragma('busy_timeout = 5000');

  return db;
}
