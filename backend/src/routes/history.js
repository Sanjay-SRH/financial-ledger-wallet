import { requireUser } from '../http/auth.js';
import { parseId, parseLimit, parseOptionalId } from '../http/validate.js';
import { getHistory, getOwnWallet, getStatementCsv, listOwnWallets } from '../services/history.js';

// Balance and history of the logged-in user (FR-8). The user id always comes from the session,
// never from the request, so a user can only ever reach their own wallets (FR-8.3, NFR-10).
export function registerHistoryRoutes(router, db) {
  router.add('GET', '/me/wallets', ({ headers }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: { wallets: listOwnWallets(db, user.id) } };
  });

  router.add('GET', '/me/wallets/:id', ({ headers, params }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: getOwnWallet(db, { userId: user.id, id: parseId(params.id) }) };
  });

  router.add('GET', '/me/wallets/:id/history', ({ headers, params, query }) => {
    const user = requireUser(db, headers);
    return {
      status: 200,
      body: getHistory(db, {
        userId: user.id,
        walletId: parseId(params.id),
        limit: parseLimit(query, { fallback: 50, max: 200 }),
        beforeId: parseOptionalId(query, 'before_id'),
      }),
    };
  });

  router.add('GET', '/me/wallets/:id/statement.csv', ({ headers, params }) => {
    const user = requireUser(db, headers);
    const { csv, accountNumber } = getStatementCsv(db, { userId: user.id, walletId: parseId(params.id) });
    return {
      status: 200,
      text: csv,
      contentType: 'text/csv; charset=utf-8',
      headers: { 'Content-Disposition': `attachment; filename="statement-${accountNumber}.csv"` },
    };
  });
}
