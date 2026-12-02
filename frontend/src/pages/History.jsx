import { useCallback, useEffect, useState } from 'react';
import { getHistory, getMyWallets, getStatement } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import { friendlyMessage } from '../lib/errors.js';
import { formatDate, signedAmount, statusLabel, typeLabel } from '../lib/format.js';

const PAGE = 20;

// FR-8.2 and FR-8.4: a read-only list of the debits and credits of one wallet, newest first, with
// "Load more" and a CSV statement. There is no edit or delete anywhere on this page.
export default function History() {
  const { token, sessionEnded } = useAuth();
  const [wallets, setWallets] = useState(null);
  const [walletId, setWalletId] = useState('');
  const [entries, setEntries] = useState([]);
  const [next, setNext] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMyWallets(token)
      .then(({ wallets: list }) => {
        if (cancelled) return;
        setWallets(list);
        if (list.length) setWalletId(String(list[0].id));
      })
      .catch((err) => !cancelled && !sessionEnded(err) && setError(friendlyMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [token, sessionEnded]);

  const load = useCallback(
    async (id, beforeId) => {
      setLoading(true);
      setError('');
      try {
        const page = await getHistory(token, id, { limit: PAGE, beforeId });
        setEntries((current) => (beforeId ? [...current, ...page.entries] : page.entries));
        setNext(page.next_before_id);
      } catch (err) {
        if (!sessionEnded(err)) setError(friendlyMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [token, sessionEnded],
  );

  useEffect(() => {
    if (walletId) load(walletId, null);
  }, [walletId, load]);

  async function download() {
    setError('');
    try {
      const { filename, text } = await getStatement(token, walletId);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
  }

  if (wallets === null && !error) return <p className="status">Loading...</p>;

  return (
    <section className="card">
      <h2>Transaction history</h2>
      <div className="field">
        <label htmlFor="wallet">Wallet</label>
        <select id="wallet" value={walletId} onChange={(event) => setWalletId(event.target.value)}>
          {wallets?.map((wallet) => (
            <option key={wallet.id} value={wallet.id}>
              {wallet.account_number} ({wallet.currency})
            </option>
          ))}
        </select>
      </div>
      <Alert>{error}</Alert>
      {entries.length === 0 && !loading && walletId && <p className="muted">No transactions yet.</p>}
      {entries.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Other party</th>
              <th>Status</th>
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td>{formatDate(entry.created_at)}</td>
                <td>
                  {typeLabel(entry.type)}
                  {entry.note && <small className="muted"> {entry.note}</small>}
                </td>
                <td>
                  {entry.other_party.name}
                  <small className="muted"> {entry.other_party.account_number}</small>
                </td>
                <td>{statusLabel(entry.status)}</td>
                <td className={`num ${entry.direction === 'CREDIT' ? 'in' : 'out'}`}>
                  {signedAmount(entry.direction, entry.amount_minor, entry.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="actions">
        {next !== null && (
          <button type="button" className="secondary" disabled={loading} onClick={() => load(walletId, next)}>
            Load more
          </button>
        )}
        {walletId && (
          <button type="button" className="secondary" onClick={download}>
            Download CSV statement
          </button>
        )}
      </p>
    </section>
  );
}
