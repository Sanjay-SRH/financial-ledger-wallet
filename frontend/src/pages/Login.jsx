import { useEffect, useRef, useState } from 'react';
import { getMe, login, pollLoginRequest } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { friendlyMessage } from '../lib/errors.js';
import { formatDate } from '../lib/format.js';
import { navigate } from '../lib/route.js';

// FR-7: log in with the account number and password. With 2FA on, the server answers PENDING and this
// page waits until the user approves the request from a session that is already open, or until it
// is denied or expires. pollMs is how often it asks (a test passes a small number).
export default function Login({ pollMs = 2000 }) {
  const { signIn, notice } = useAuth();
  const [accountNumber, setAccountNumber] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(null); // { id, pollToken, expiresAt }

  async function finish(session) {
    const user = await getMe(session.token);
    signIn({ token: session.token, user });
    navigate(user.role === 'admin' ? '/admin' : '/dashboard');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await login({ accountNumber: accountNumber.trim(), password });
      if (result.status === 'PENDING') {
        setWaiting({ id: result.login_request_id, pollToken: result.poll_token, expiresAt: result.expires_at });
      } else {
        await finish({ token: result.session_token });
      }
    } catch (err) {
      setError(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // While a request is pending, ask the server every pollMs. The session is handed out once.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!waiting) return undefined;
    let stopped = false;
    const timer = setInterval(async () => {
      try {
        const result = await pollLoginRequest({ id: waiting.id, pollToken: waiting.pollToken });
        if (stopped || result.status === 'PENDING') return;
        stopped = true;
        clearInterval(timer);
        if (result.status === 'APPROVED' && result.session_token) {
          await finishRef.current({ token: result.session_token });
        } else {
          setWaiting(null);
          setError(
            result.status === 'DENIED'
              ? 'The login was denied.'
              : 'The login request expired. Log in again to send a new one.',
          );
        }
      } catch (err) {
        if (stopped) return;
        stopped = true;
        clearInterval(timer);
        setWaiting(null);
        setError(friendlyMessage(err));
      }
    }, pollMs);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [waiting, pollMs]);

  if (waiting) {
    return (
      <section className="card">
        <h2>Waiting for approval</h2>
        <p>
          Two-factor login is on for this account. Open the app where you are already logged in, go to
          <strong> Security</strong>, and approve this login.
        </p>
        <p className="status">This request expires at {formatDate(waiting.expiresAt)}.</p>
        <button type="button" className="secondary" onClick={() => setWaiting(null)}>
          Cancel
        </button>
      </section>
    );
  }

  return (
    <section className="card">
      <h2>Log in</h2>
      <Alert kind="info">{notice}</Alert>
      <form onSubmit={submit} noValidate>
        <Field
          label="Account number"
          value={accountNumber}
          onChange={(event) => setAccountNumber(event.target.value)}
          autoComplete="username"
          inputMode="numeric"
          required
        />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
        <Alert>{error}</Alert>
        <button type="submit" disabled={busy}>
          {busy ? 'Logging in...' : 'Log in'}
        </button>
      </form>
      <p>
        No account yet? <a href="#/register">Register</a>
      </p>
    </section>
  );
}
