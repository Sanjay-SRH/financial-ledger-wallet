import http from 'node:http';
import { createRouter } from './http/router.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerHistoryRoutes } from './routes/history.js';
import { registerNotificationRoutes } from './routes/notifications.js';
import { registerRegistrationRoutes } from './routes/registration.js';
import { registerTransferRoutes } from './routes/transfers.js';
import { registerUserRoutes } from './routes/users.js';
import { registerWalletRoutes } from './routes/wallets.js';

// Builds the router with every route. Feature routes (wallets, transfers, admin...)
// are added here as they are built, each in its own module.
export function createApp({ db }) {
  const router = createRouter();

  // Read-only health check. Also used by the local-check skill.
  router.add('GET', '/health', () => {
    db.prepare('SELECT 1').get();
    return { status: 200, body: { status: 'ok' } };
  });
  
  registerAdminRoutes(router, db);
  registerAuthRoutes(router, db);
  registerHistoryRoutes(router, db);
  registerNotificationRoutes(router, db);
  registerRegistrationRoutes(router, db);
  registerTransferRoutes(router, db);
  registerUserRoutes(router, db);
  registerWalletRoutes(router, db);

  return router;
}

export function createServer({ db }) {
  const router = createApp({ db });
  return http.createServer((req, res) => {
    router.handle(req, res);
  });
}
