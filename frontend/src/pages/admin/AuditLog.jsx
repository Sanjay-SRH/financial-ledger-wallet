import { useState } from 'react';
import { adminAuditLog } from '../../api/client.js';
import { useAuth } from '../../auth.jsx';
import Alert from '../../components/Alert.jsx';
import LoadMore from '../../components/LoadMore.jsx';
import { formatDate } from '../../lib/format.js';
import { usePagedList } from '../../lib/usePagedList.js';

const PAGE = 25;
export const AUDIT_EVENTS = [
    'LOGIN_FAILED',
    'LOGIN_DENIED',
    'LOGIN_EXPIRED',
    'ADMIN_LOGIN_APPROVED',
    'ADMIN_LOGIN_DENIED',
    'ADMIN_2FA_DISABLED',
    'ADMIN_RECONCILE',
    'ADMIN_WALLET_CREATED',
    'ADMIN_WALLET_FUNDED',
    'ADMIN_USER_CREATED',
    'TRANSFER_REVERSED',
];

// FR-9.3: failed and denied logins and every administrator action, newest first. Read-only: the
// database does not allow an audit entry to be changed or deleted (FR-4.1).
export default function AuditLog() {
    const { token } = useAuth();
    const [event, setEvent] = useState('');
    const [filter, setFilter] = useState('');

    const list = usePagedList(
        async (cursor) => {
            const page = await adminAuditLog(token, {
                event: filter || undefined,
                beforeId: cursor ?? undefined,
                limit: PAGE,
            });
            return { items: page.events, next: page.next_before_id };
        },
        filter,
    );

    return (
        <div className="card">
            <h3>Audit log</h3>
            <form
                className="filters"
                onSubmit={(submit) => {
                    submit.preventDefault();
                    setFilter(event);
                }}
            >
                <label>
                    Event
                    <select value={event} onChange={(change) => setEvent(change.target.value)}>
                        <option value="">All</option>
                        {AUDIT_EVENTS.map((name) => (
                            <option key={name}>{name}</option>
                        ))}
                    </select>
                </label>
                <button type="submit">Search</button>
            </form>
            <Alert>{list.error}</Alert>
            {list.items.length > 0 && (
                <table>
                    <thead>
                        <tr>
                            <th>Id</th>
                            <th>Time</th>
                            <th>Event</th>
                            <th>Actor</th>
                            <th>Subject</th>
                            <th>Detail</th>
                        </tr>
                    </thead>
                    <tbody>
                        {list.items.map((row) => (
                            <tr key={row.id}>
                                <td>{row.id}</td>
                                <td>{formatDate(row.created_at)}</td>
                                <td>{row.event}</td>
                                <td>{row.actor_user_id ?? '-'}</td>
                                <td>{row.subject ?? '-'}</td>
                                <td>{row.detail ?? '-'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <LoadMore next={list.next} loading={list.loading} empty={list.items.length === 0} onMore={list.loadMore} />
        </div>
    );
}
