import { useEffect, useState } from 'react';
import { getHealth } from '../api/client.js';
import { useAuth } from '../auth.jsx';

// Welcome page (SRS 3.1: Register and Login buttons). It also checks that the frontend can reach the backend.
export default function Home() {
  const { user } = useAuth();
  const [status, setStatus] = useState({ state: 'loading' });

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((body) => !cancelled && setStatus({ state: 'ok', body }))
      .catch((err) => !cancelled && setStatus({ state: 'error', message: err.message }));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="card">
      <h2>Welcome</h2>
      <p>Send money, keep a ledger, and check every balance.</p>
      <p className="actions">
        {user ? (
          <a className="button" href="#/dashboard">Go to your dashboard</a>
        ) : (
          <>
            <a className="button" href="#/register">Register</a>
            <a className="button secondary" href="#/login">Log in</a>
          </>
        )}
      </p>
      <p className="status" data-state={status.state}>
        Backend:{' '}
        {status.state === 'loading' && 'checking...'}
        {status.state === 'ok' && `connected (${status.body.status})`}
        {status.state === 'error' && `not reachable (${status.message})`}
      </p>
    </section>
  );
}
