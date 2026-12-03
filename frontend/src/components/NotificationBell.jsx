import { useNotifications } from '../lib/notifications.jsx';

// the bell in the menu, the number is also written in words, so it does not depend on colour
export default function NotificationBell({ current }) {
    const { unread } = useNotifications();
    const label = unread === 0 ? 'Notifications' : `Notifications, ${unread} unread`;
    return (
        <a href="#/notifications" aria-label={label} aria-current={current ? 'page' : undefined} className="bell">
            <span aria-hidden="true">Notifications</span>
            {unread > 0 && (
                <span className="badge" aria-hidden="true">
                    {unread > 99 ? '99+' : unread}
                </span>
            )}
        </a>
    );
}
