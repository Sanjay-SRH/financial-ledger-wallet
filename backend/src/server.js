import { loadConfig } from './config.js';
import { openDatabase } from './db/connection.js';
import { migrate } from './db/migrate.js';
import { createServer } from './app.js';

const config = loadConfig();
const db = openDatabase(config.dbPath);

const applied = migrate(db, config.migrationsDir);
if (applied.length > 0) console.log(`Applied migrations: ${applied.join(', ')}`);

const server = createServer({ db });
server.listen(config.port, () => {
  console.log(`Ledger API listening on http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
