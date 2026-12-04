import { useCallback, useEffect, useRef, useState } from 'react';
import { decideLoginRequest, getLoginRequests, getMe, setTwoFactor } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import { friendlyMessage } from '../lib/errors.js';
import { formatDate } from '../lib/format.js';

// FR-7: the two-factor switch, and the login requests waiting for this user's answer.
// Someone who logs in with 2FA on is waiting for a person who is already logged in to press Approve.
export default function Security({ pollMs = 5000 }) {
  const { token, user, setUser, sessionEnded } = useAuth();
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  // The saved copy of the user can be old: an administrator may have turned 2FA off in the meantime.
  // So the page asks the server for the real state, and the refs let the poll use the latest user.
  const userRef = useRef(user);
  const setUserRef = useRef(setUser);
  const changes = useRef(0); // counts own toggles, so an answer that was asked before a toggle is ignored
  userRef.current = user;
  setUserRef.current = setUser;

  const refresh = useCallback(async () => {
    const asked = changes.current;
    try {
      const [body, me] = await Promise.all([getLoginRequests(token), getMe(token)]);
      setRequests(body.login_requests);
      if (asked === changes.current && me.two_factor_enabled !== userRef.current.two_factor_enabled) {
        setUserRef.current({ ...userRef.current, two_factor_enabled: me.two_factor_enabled });
        setMessage(`Two-factor login was changed elsewhere, it is now ${me.two_factor_enabled ? 'on' : 'off'}.`);
      }
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
  }, [token, sessionEnded]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, pollMs);
    return () => clearInterval(timer);
  }, [refresh, pollMs]);

  async function toggle() {
    setError('');
    setMessage('');
    try {
      const enabled = !user.two_factor_enabled;
      await setTwoFactor(token, enabled);
      changes.current += 1;
      setUser({ ...user, two_factor_enabled: enabled });
      setMessage(enabled ? 'Two-factor login is now on.' : 'Two-factor login is now off.');
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
  }

  async function decide(id, approve) {
    setError('');
    setMessage('');
    try {
      await decideLoginRequest(token, id, approve);
      setMessage(approve ? 'Login approved.' : 'Login denied.');
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
    await refresh();
  }

  return (
    <section>
      <div className="card">
        <h2>Two-factor login</h2>
        <p>
          When this is on, a new login must be approved here, from a session that is already open.
          Keep one session open, or you may lock yourself out. An administrator can turn it off for you.
        </p>
        <p>
          Status: <strong>{user.two_factor_enabled ? 'On' : 'Off'}</strong>
        </p>
        <button type="button" onClick={toggle}>
          {user.two_factor_enabled ? 'Turn off' : 'Turn on'}
        </button>
      </div>
      <div className="card">
        <h2>Login requests</h2>
        <Alert>{error}</Alert>
        <Alert kind="success">{message}</Alert>
        {requests.length === 0 && <p className="muted">No login is waiting for approval.</p>}
        <ul className="entries">
          {requests.map((request) => (
            <li key={request.id}>
              <span>
                Login request {request.id}
                <small className="muted"> expires {formatDate(request.expires_at)}</small>
              </span>
              <span className="actions">
                <button type="button" onClick={() => decide(request.id, true)}>Approve</button>
                <button type="button" className="secondary" onClick={() => decide(request.id, false)}>Deny</button>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
