import { useEffect, useState } from 'react';
import { getHealth } from '../api/client.js';

// Welcome page. It also checks that the frontend can reach the backend.
export default function Home() {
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
      <p>Send money, keep a ledger, and check every balance. More pages are coming.</p>
      <p className="status" data-state={status.state}>
        Backend:{' '}
        {status.state === 'loading' && 'checking...'}
        {status.state === 'ok' && `connected (${status.body.status})`}
        {status.state === 'error' && `not reachable (${status.message})`}
      </p>
    </section>
  );
}
