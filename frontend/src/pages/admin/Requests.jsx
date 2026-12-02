import { useCallback, useEffect, useState } from 'react';
import { adminDecideLoginRequest, adminLoginRequests } from '../../api/client.js';
import { useAuth } from '../../auth.jsx';
import Alert from '../../components/Alert.jsx';
import { friendlyMessage } from '../../lib/errors.js';
import { formatDate } from '../../lib/format.js';

// FR-9.2: the login requests that wait for approval, from all users. Approving lets whoever holds the
// request log in as that user, so approve only after you have checked who is asking. Both answers are
// written to the audit log with the administrator as actor (FR-9.5).
export default function Requests({ pollMs = 5000 }) {
    const { token, sessionEnded } = useAuth();
    const [requests, setRequests] = useState([]);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const refresh = useCallback(async () => {
        try {
            const body = await adminLoginRequests(token);
            setRequests(body.login_requests);
        } catch (err) {
            if (!sessionEnded(err)) setError(friendlyMessage(err));
        }
    }, [token, sessionEnded]);

    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, pollMs);
        return () => clearInterval(timer);
    }, [refresh, pollMs]);

    async function decide(request, approve) {
        setError('');
        setMessage('');
        try {
            await adminDecideLoginRequest(token, request.id, approve);
            setMessage(`Login of ${request.user_email} ${approve ? 'approved' : 'denied'}.`);
        } catch (err) {
            if (!sessionEnded(err)) setError(friendlyMessage(err));
        }
        await refresh();
    }

    return (
        <div className="card">
            <h3>Login requests</h3>
            <p>
                Approve only after you have checked that the person asking is the user. If you are not sure, deny.
            </p>
            <Alert>{error}</Alert>
            <Alert kind="success">{message}</Alert>
            {requests.length === 0 && <p className="muted">No login is waiting for approval.</p>}
            <ul className="entries">
                {requests.map((request) => (
                    <li key={request.id}>
                        <span>
                            {request.user_email}
                            <small className="muted">expires {formatDate(request.expires_at)}</small>
                        </span>
                        <span className="actions">
                            <button type="button" onClick={() => decide(request, true)}>
                                Approve
                            </button>
                            <button type="button" className="secondary" onClick={() => decide(request, false)}>
                                Deny
                            </button>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}