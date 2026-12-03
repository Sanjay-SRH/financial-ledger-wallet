import { useState } from 'react';
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import LoadMore from '../components/LoadMore.jsx';
import { friendlyMessage } from '../lib/errors.js';
import { formatDate } from '../lib/format.js';
import { useNotifications } from '../lib/notifications.jsx';
import { usePagedList } from '../lib/usePagedList.js';

const PAGE = 20;

// FR-10.2: the notifications of the logged-in user, newest first. They are only marked as read when
// the user says so, and none can be deleted.
export default function Notifications() {
  const { token, sessionEnded } = useAuth();
  const { refresh: refreshBell } = useNotifications();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState('');

  const list = usePagedList(
    async (cursor) => {
      const body = await getNotifications(token, { unread: unreadOnly, limit: PAGE, beforeId: cursor ?? undefined });
      return { items: body.notifications, next: body.next_before_id };
    },
    unreadOnly,
  );

  async function act(call) {
    setError('');
    try {
      await call();
      await Promise.all([list.reload(), refreshBell()]);
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
  }

  const hasUnread = list.items.some((n) => !n.read);

  return (
    <section className="card">
      <h2>Notifications</h2>
      <div className="filters">
        <label className="check">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
          Show only unread
        </label>
        <button type="button" className="secondary" disabled={!hasUnread} onClick={() => act(() => markAllNotificationsRead(token))}>
          Mark all as read
        </button>
      </div>
      <Alert>{error || list.error}</Alert>
      <ul className="notifications">
        {list.items.map((n) => (
          <li key={n.id} className={n.read ? 'read' : 'unread'}>
            <p>
              {!n.read && <strong className="new">New </strong>}
              {n.message}
            </p>
            <small>{formatDate(n.created_at)}</small>
            {!n.read && (
              <button type="button" className="link" aria-label={`Mark notification ${n.id} as read`} onClick={() => act(() => markNotificationRead(token, n.id))}>
                Mark as read
              </button>
            )}
          </li>
        ))}
      </ul>
      <LoadMore next={list.next} loading={list.loading} empty={list.items.length === 0} onMore={list.loadMore} />
    </section>
  );
}
