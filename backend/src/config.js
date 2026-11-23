import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Folder holding the numbered .sql migration files.
export const MIGRATIONS_DIR = path.join(backendRoot, 'migrations');

// Reads settings from environment variables, with safe defaults for local work.
//   PORT     port the API listens on (default 3000)
//   DB_PATH  SQLite file path (default backend/data/ledger.db)
export function loadConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${env.PORT}`);
  }
  return {
    port,
    dbPath: env.DB_PATH ?? path.join(backendRoot, 'data', 'ledger.db'),
    migrationsDir: MIGRATIONS_DIR,
  };
}
