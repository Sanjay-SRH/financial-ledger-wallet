import { HttpError } from '../http/errors.js';
import { requireUser } from '../http/auth.js';
import { parseId, parseLimit, parseOptionalId } from '../http/validate.js';
import { listNotifications, markAllRead, markRead } from '../services/notifications.js';

// In-app notifications of the logged-in user (FR-10). The client polls GET /notifications.
export function registerNotificationRoutes(router, db) {
  router.add('GET', '/notifications', ({ headers, query }) => {
    const user = requireUser(db, headers);
    const unread = query.get('unread');
    if (unread !== null && unread !== 'true' && unread !== 'false') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'unread must be true or false');
    }
    return {
      status: 200,
      body: listNotifications(db, {
        userId: user.id,
        unreadOnly: unread === 'true',
        limit: parseLimit(query, { fallback: 50, max: 200 }),
        beforeId: parseOptionalId(query, 'before_id'),
      }),
    };
  });

  router.add('POST', '/notifications/read-all', ({ headers }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: markAllRead(db, { userId: user.id }) };
  });

  router.add('POST', '/notifications/:id/read', ({ headers, params }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: markRead(db, { userId: user.id, id: parseId(params.id) }) };
  });
}
