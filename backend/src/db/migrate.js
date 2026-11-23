import fs from 'node:fs';
import path from 'node:path';

// Applies every .sql file in migrationsDir that has not been applied yet, in name order.
// Each file runs inside its own transaction, so a failing migration changes nothing.
// Returns the names of the migrations that were applied in this call.
export function migrate(db, migrationsDir) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )
  `);

  const applied = new Set(
    db.prepare('SELECT name FROM schema_migrations').all().map((row) => row.name),
  );
  const record = db.prepare('INSERT INTO schema_migrations (name) VALUES (?)');

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const ran = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      record.run(file);
    })();
    ran.push(file);
  }
  return ran;
}
