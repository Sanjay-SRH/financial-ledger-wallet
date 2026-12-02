import { useEffect, useState } from 'react';
import { getHistory, getMyWallets } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import { friendlyMessage } from '../lib/errors.js';
import { formatDate, signedAmount, typeLabel } from '../lib/format.js';
import { formatMinor } from '../lib/money.js';

// Balance and recent activity (FR-8.1, FR-8.2). Each wallet shows its balance next to the ledger sum,
// and says when the two do not match.
export default function Dashboard() {
  const { token, user, sessionEnded } = useAuth();
  const [state, setState] = useState({ loading: true, wallets: [], recent: {}, error: '' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { wallets } = await getMyWallets(token);
        const recent = {};
        await Promise.all(
          wallets.map(async (wallet) => {
            recent[wallet.id] = (await getHistory(token, wallet.id, { limit: 5 })).entries;
          }),
        );
        if (!cancelled) setState({ loading: false, wallets, recent, error: '' });
      } catch (err) {
        if (cancelled || sessionEnded(err)) return;
        setState({ loading: false, wallets: [], recent: {}, error: friendlyMessage(err) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, sessionEnded]);

  return (
    <section>
      <h2>Hello, {user?.name}</h2>
      <Alert>{state.error}</Alert>
      {state.loading && <p className="status">Loading your wallets...</p>}
      {!state.loading && !state.error && state.wallets.length === 0 && (
        <p className="card">You have no wallet yet.</p>
      )}
      {state.wallets.map((wallet) => (
        <article className="card wallet" key={wallet.id} aria-label={`Wallet ${wallet.account_number}`}>
          <p className="muted">Account {wallet.account_number}</p>
          <p className="balance">
            {formatMinor(wallet.balance_minor, wallet.currency)} <span>{wallet.currency}</span>
          </p>
          {!wallet.verified && (
            <Alert>
              This balance does not match the ledger ({formatMinor(wallet.ledger_balance_minor, wallet.currency)}).
              Contact the administrator.
            </Alert>
          )}
          <h3>Recent activity</h3>
          {state.recent[wallet.id]?.length ? (
            <ul className="entries">
              {state.recent[wallet.id].map((entry) => (
                <li key={entry.id}>
                  <span>
                    {typeLabel(entry.type)} &middot; {entry.other_party.name}
                    <small className="muted"> {formatDate(entry.created_at)}</small>
                  </span>
                  <strong className={entry.direction === 'CREDIT' ? 'in' : 'out'}>
                    {signedAmount(entry.direction, entry.amount_minor, entry.currency)}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No activity yet.</p>
          )}
        </article>
      ))}
      <p className="actions">
        <a className="button" href="#/transfer">Send money</a>
        <a className="button secondary" href="#/history">Full history</a>
      </p>
    </section>
  );
}
