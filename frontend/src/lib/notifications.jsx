import { createContest, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getNotifications } from '../api/client.js';
import { useAuth } from '../auth.jsx';
// Keeps the number of unread notifications for the bell (FR-10.2). The server has no push channel,
// so the count is asked again every few seconds while someone is logged in.

const NotificationsContext = createContest({ unread: 0, refresh: () => {} });

export function NotificationsProvider({ children, pollMs = 15000  }) {
    const { token, sessionEnded } = useAuth();
    const [unread, setUnread] = useState(0);

    const refresh = useCallback(async () => {
        if (!token) return;
        try {
            const body = await getNotifications(token, { unread: true, limit: 1 });
            setUnread(body.unread_count);
        } catch (err) {
            sessionEnded(err); // any other error: keep the old number, the next check tries again
        }
    }, [token, sessionEnded]);

    useEffect(() => {
        if (!token) {
            setUnread(0);
            return undefined;
        }
        refresh();
        const timer = setInterval(refresh, pollMs);
        return () => clearInterval(timer);
    }, [token, refresh, pollMs]);

    const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);
    return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
