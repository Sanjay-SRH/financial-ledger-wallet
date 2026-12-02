import { useState } from 'react';
import { adminReverseTransfer, adminTransactions } from '../../api/client.js';
import { useAuth } from '../../auth.jsx';
import Alert from '../../components/Alert.jsx';
import LoadMore from '../../components/LoadMore.jsx';
import { friendlyMessage } from '../../lib/errors.js';
import { formatDate, typeLabel } from '../../lib/format.js';
import { formatMinor } from '../../lib/money.js';
import { usePagedList } from '../../lib/usePagedList.js';

const PAGE = 20;

// FR-9.1 and FR-4: every transaction, newest first, and the reversal of a transfer. A reversal never
// changes the original: it adds a new transaction that moves the money back (ADR-0003). A transfer
// can be reversed once, and only while the receiver still has the money.
export default function Transactions() {
  const { token, sessionEnded } = useAuth();
  const [form, setForm] = useState({ type: '', accountNumber: '' });
  const [filter, setFilter] = useState(form);
  const [reversing, setReversing] = useState(null); // { id, note }
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const list = usePagedList(
    async (cursor) => {
      const page = await adminTransactions(token, {
        type: filter.type || undefined,
        accountNumber: filter.accountNumber.trim() || undefined,
        beforeId: cursor ?? undefined,
        limit: PAGE,
      });
      return { items: page.transactions, next: page.next_before_id };
    },
    JSON.stringify(filter),
  );

  async function reverse() {
    setMessage('');
    setError('');
    try {
      const result = await adminReverseTransfer(token, reversing.id, reversing.note.trim());
      setMessage(`Transfer ${reversing.id} was reversed. The reversal is transaction ${result.id}.`);
      setReversing(null);
      list.reload();
    } catch (err) {
      if (sessionEnded(err)) return;
      setError(
        err.code === 'INSUFFICIENT_FUNDS'
          ? 'The receiver no longer has enough money to give this transfer back.'
          : friendlyMessage(err),
      );
    }
  }

  return (
    <div className="card">
      <h3>Transactions</h3>
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setFilter(form);
        }}
      >
        <label>
          Type
          <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
            <option value="">All</option>
            <option value="transfer">Transfer</option>
            <option value="reversal">Reversal</option>
            <option value="initial_funding">Funding</option>
          </select>
        </label>
        <label>
          Account number
          <input
            value={form.accountNumber}
            onChange={(event) => setForm({ ...form, accountNumber: event.target.value })}
          />
        </label>
        <button type="submit">Search</button>
      </form>
      <Alert>{error || list.error}</Alert>
      <Alert kind="success">{message}</Alert>
      {list.items.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Id</th>
              <th>Type</th>
              <th>From, to</th>
              <th className="num">Amount</th>
              <th>Status</th>
              <th>Date</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.items.map((tx) => (
              <tr key={tx.id}>
                <td>{tx.id}</td>
                <td>
                  {typeLabel(tx.type)}
                  {tx.note && <small className="muted">{tx.note}</small>}
                </td>
                <td>
                  {tx.from_account_number}
                  <small className="muted">to {tx.to_account_number}</small>
                </td>
                <td className="num">
                  {formatMinor(tx.amount_minor, tx.currency)} {tx.currency}
                </td>
                <td>
                  {tx.reverses_id !== null && `Reverses ${tx.reverses_id}`}
                  {tx.reversed_by_id !== null && `Reversed by ${tx.reversed_by_id}`}
                </td>
                <td>{formatDate(tx.created_at)}</td>
                <td>
                  {tx.type === 'transfer' &&
                    tx.reversed_by_id === null &&
                    (reversing?.id === tx.id ? (
                      <form
                        className="actions"
                        onSubmit={(event) => {
                          event.preventDefault();
                          reverse();
                        }}
                      >
                        <input
                          aria-label={`Reason for reversing transfer ${tx.id}`}
                          placeholder="Reason (optional)"
                          maxLength={200}
                          value={reversing.note}
                          onChange={(event) => setReversing({ id: tx.id, note: event.target.value })}
                        />
                        <button type="submit">Confirm reversal</button>
                        <button type="button" className="secondary" onClick={() => setReversing(null)}>
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <button type="button" className="secondary" onClick={() => setReversing({ id: tx.id, note: '' })}>
                        Reverse
                      </button>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <LoadMore next={list.next} loading={list.loading} empty={list.items.length === 0} onMore={list.loadMore} />
    </div>
  );
}
