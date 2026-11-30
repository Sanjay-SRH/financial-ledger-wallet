// Creates an administrator account (there is no web page for this, on purpose),
// Run it inside the backend/ folder:
//   ADMIN_NAME="Admin" ADMIN_EMAIL=admin@example.com ADMIN_MOBILE=9876543210 ADMIN_PASSWORD=... npm run create-admin
// The password comes from an environment variable so it does not end up in the shell history
// as a command argument, it is never printed, the script prints the account number to log in with

import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { parseMobile, parseNewPassword } from '../src/http/account-input.js';
import { parseEmail, parseText } from '../src/http/validate.js';
import { registerUser } from '../src/services/registration.js';

const env = process.env;
const config = loadConfig(env);

const input = {
  name: env.ADMIN_NAME,
  email: env.ADMIN_EMAIL,
  mobile: env.ADMIN_MOBILE,
  password: env.ADMIN_PASSWORD,
};

const db = openDatabase(config.dbPath);
try {
  migrate(db, config.migrationsDir);
  const { user, wallet } = await registerUser(db, {
    name: parseText(input, 'name', { max: 100 }),
    email: parseEmail(input),
    mobile: parseMobile(input),
    password: parseNewPassword(input),
    role: 'admin',
  });
  console.log(`Administrator ${user.email} created. Account number: ${wallet.account_number}`);
} catch (err) {
  console.error(`Could not create the administrator: ${err.message}`);
  process.exitCode = 1;
} finally {
  db.close();
}
