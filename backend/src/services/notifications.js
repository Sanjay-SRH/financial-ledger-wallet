import { HttpError } from '../http/errors.js';

// In-app notifications (FR-10, FR-7.2). A notification never contains a password, a hash or a token
// (FR-10.3): the texts below are built only from amounts, account numbers and transfer ids.

const NOTIFICATION_COLUMNS = 'id, kind, message, read_at, created_at';

function view(row) {
  return { id: row.id, kind: row.kind, message: row.message, read: row.read_at !== null, created_at: row.created_at };
}

// The user's notifications, newest first. beforeId is the cursor. unread_count counts all unread ones.
export function listNotifications(db, { userId, unreadOnly, limit, beforeId }) {
  const rows = db
    .prepare(
      `SELECT ${NOTIFICATION_COLUMNS} FROM notifications
        WHERE user_id = ? AND (? IS NULL OR id < ?) AND (? = 0 OR read_at IS NULL)
        ORDER BY id DESC LIMIT ?`,
    )
    .all(userId, beforeId, beforeId, unreadOnly ? 1 : 0, limit + 1);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL').get(userId);
  return {
    notifications: page.map(view),
    unread_count: n,
    next_before_id: hasMore ? page[page.length - 1].id : null,
  };
}

// Marks one of the user's own notifications as read. Marking it again changes nothing.
// Someone else's notification looks the same as one that does not exist.
export function markRead(db, { userId, id }) {
  return db
    .transaction(() => {
      const row = db.prepare(`SELECT ${NOTIFICATION_COLUMNS} FROM notifications WHERE id = ? AND user_id = ?`).get(id, userId);
      if (!row) throw new HttpError(404, 'NOTIFICATION_NOT_FOUND', 'No notification with this id');
      if (row.read_at === null) {
        db.prepare("UPDATE notifications SET read_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(id);
      }
      return view(db.prepare(`SELECT ${NOTIFICATION_COLUMNS} FROM notifications WHERE id = ?`).get(id));
    })
    .immediate();
}

export function markAllRead(db, { userId }) {
  const result = db
    .prepare("UPDATE notifications SET read_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND read_at IS NULL")
    .run(userId);
  return { marked_read: result.changes };
}

function insertNotification(db, userId, kind, message) {
  db.prepare('INSERT INTO notifications (user_id, kind, message) VALUES (?, ?, ?)').run(userId, kind, message);
}

// FR-10.1. Call it INSIDE the transfer's transaction, so the notifications exist exactly when the
// money moved: if the transfer rolls back, they roll back with it. Both sides are told.
export function notifyTransferCompleted(db, { transferId, from, to, amountMinor }) {
  insertNotification(
    db,
    from.user_id,
    'TRANSFER_SENT',
    `You sent ${amountMinor} minor units of ${from.currency} to account ${to.account_number} (transfer ${transferId}).`,
  );
  insertNotification(
    db,
    to.user_id,
    'TRANSFER_RECEIVED',
    `You received ${amountMinor} minor units of ${from.currency} from account ${from.account_number} (transfer ${transferId}).`,
  );
}

// FR-10.2. Call it AFTER a refused transfer has rolled back, so the notification is not rolled back
// with it. Only the user who started the transfer is told, and the text repeats what the API already
// answered to that user. It must never make a refused transfer fail in a new way, so errors are swallowed.
export function notifyTransferFailed(db, { userId, fromAccountNumber, toAccountNumber, amountMinor, reason }) {
  try {
    insertNotification(
      db,
      userId,
      'TRANSFER_FAILED',
      `Your transfer of ${amountMinor} minor units from account ${fromAccountNumber} to account ${toAccountNumber} was refused: ${reason}`,
    );
  } catch {
    // The user still has the error answer. The notification is only a convenience.
  }
}
