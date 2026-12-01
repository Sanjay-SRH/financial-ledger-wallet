import { HttpError } from '../http/errors.js';
import { toCsv } from '../http/csv.js';

// Balance and history for the logged-in user (FR-8). Every query is limited to the user's own
// wallets, and another user's wallet looks the same as one that does not exist (FR-8.3, NFR-10).

export const STATEMENT_MAX_ROWS = 10_000;

const WALLET_VIEW = `
  SELECT w.id, w.account_number, w.currency, w.balance_minor, w.created_at,
         COALESCE((SELECT SUM(CASE le.direction WHEN 'CREDIT' THEN le.amount_minor ELSE -le.amount_minor END)
                     FROM ledger_entries le WHERE le.wallet_id = w.id), 0) AS ledger_balance_minor
    FROM wallets w`;

// FR-8.1. The balance is shown together with the sum of the wallet's ledger entries. "verified" is
// true when they are equal, so a damaged balance is visible to the user, not hidden.
function walletView(row) {
  return {
    id: row.id,
    account_number: row.account_number,
    currency: row.currency,
    balance_minor: row.balance_minor,
    ledger_balance_minor: row.ledger_balance_minor,
    verified: row.balance_minor === row.ledger_balance_minor,
    created_at: row.created_at,
  };
}

export function listOwnWallets(db, userId) {
  return db
    .prepare(`${WALLET_VIEW} WHERE w.user_id = ? AND w.kind = 'user' ORDER BY w.id`)
    .all(userId)
    .map(walletView);
}

export function getOwnWallet(db, { userId, id }) {
  const row = db.prepare(`${WALLET_VIEW} WHERE w.id = ? AND w.user_id = ? AND w.kind = 'user'`).get(id, userId);
  if (!row) throw new HttpError(404, 'WALLET_NOT_FOUND', 'No wallet with this id');
  return walletView(row);
}

// One ledger entry of the wallet with the other party of the same transaction.
//   status: COMPLETED, REVERSED (a transfer that an administrator reversed later) or REVERSAL.
const HISTORY_SQL = `
  SELECT le.id, le.transaction_id, t.type, t.note, le.direction, le.amount_minor, w.currency, le.created_at,
         CASE
           WHEN t.type = 'reversal' THEN 'REVERSAL'
           WHEN t.type = 'transfer' AND EXISTS (SELECT 1 FROM transactions r WHERE r.reverses_id = t.id) THEN 'REVERSED'
           ELSE 'COMPLETED'
         END AS status,
         ow.account_number AS other_account_number, ou.name AS other_name
    FROM ledger_entries le
    JOIN transactions t ON t.id = le.transaction_id
    JOIN wallets w ON w.id = le.wallet_id
    JOIN ledger_entries oe ON oe.transaction_id = le.transaction_id AND oe.wallet_id != le.wallet_id
    JOIN wallets ow ON ow.id = oe.wallet_id
    JOIN users ou ON ou.id = ow.user_id
   WHERE le.wallet_id = ? AND (? IS NULL OR le.id < ?)
   ORDER BY le.id DESC
   LIMIT ?`;

function historyView(row) {
  return {
    id: row.id,
    transaction_id: row.transaction_id,
    type: row.type,
    status: row.status,
    direction: row.direction,
    amount_minor: row.amount_minor,
    currency: row.currency,
    other_party: { account_number: row.other_account_number, name: row.other_name },
    note: row.note,
    created_at: row.created_at,
  };
}

// FR-8.2. Read-only, newest first. beforeId is the cursor: only entries with a smaller id.
export function getHistory(db, { userId, walletId, limit, beforeId }) {
  getOwnWallet(db, { userId, id: walletId });
  const rows = db.prepare(HISTORY_SQL).all(walletId, beforeId, beforeId, limit + 1);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { entries: page.map(historyView), next_before_id: hasMore ? page[page.length - 1].id : null };
}

const STATEMENT_HEADER = [
  'date',
  'transaction_id',
  'type',
  'status',
  'direction',
  'amount_minor',
  'currency',
  'other_account_number',
  'other_name',
  'note',
];

// FR-8.4. The statement is every entry of the wallet, newest first, up to STATEMENT_MAX_ROWS.
// Amounts are positive minor units and the direction column says DEBIT or CREDIT, so no cell starts
// with a minus sign.
export function getStatementCsv(db, { userId, walletId }) {
  const wallet = getOwnWallet(db, { userId, id: walletId });
  const rows = db.prepare(HISTORY_SQL).all(walletId, null, null, STATEMENT_MAX_ROWS);
  const csv = toCsv(
    STATEMENT_HEADER,
    rows.map((r) => [
      r.created_at,
      r.transaction_id,
      r.type,
      r.status,
      r.direction,
      r.amount_minor,
      r.currency,
      r.other_account_number,
      r.other_name,
      r.note,
    ]),
  );
  return { csv, accountNumber: wallet.account_number };
}
