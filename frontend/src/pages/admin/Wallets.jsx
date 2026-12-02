import { useState } from 'react';
import { adminFundWallet, adminWallets } from '../../api/client.js';
import { useAuth } from '../../auth.jsx';
import Alert from '../../components/Alert.jsx';
import LoadMore from '../../components/LoadMore.jsx';
import { friendlyMessage } from '../../lib/errors.js';
import { formatMinor, parseToMinor } from '../../lib/money.js';
import { usePagedList } from '../../lib/usePagedList.js';

const PAGE = 20;
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];

// FR-9.1 and FR-1.4: every wallet with its balance, and a way to add money to a user wallet.
// The balance is never edited. "Add money" is a normal ledger transaction from the system wallet
// of the currency (FR-9.4), and it is written to the audit log (FR-9.5).
export default function Wallets() {
  const { token, sessionEnded } = useAuth();
  const [form, setForm] = useState({ currency: '', kind: '', accountNumber: '' });
  const [filter, setFilter] = useState(form);
  const [funding, setFunding] = useState(null); // { id, amount }
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const list = usePagedList(
    async (cursor) => {
      const page = await adminWallets(token, {
        currency: filter.currency || undefined,
        kind: filter.kind || undefined,
        accountNumber: filter.accountNumber.trim() || undefined,
        afterId: cursor ?? undefined,
        limit: PAGE,
      });
      return { items: page.wallets, next: page.next_after_id };
    },
    JSON.stringify(filter),
  );

  async function fund(wallet) {
    setMessage('');
    setError('');
    let amountMinor;
    try {
      amountMinor = parseToMinor(funding.amount, wallet.currency);
    } catch {
      setError('Enter an amount like 500 or 125.50 (more than zero).');
      return;
    }
    try {
      const result = await adminFundWallet(token, wallet.id, amountMinor);
      setMessage(
        `Added ${formatMinor(amountMinor, wallet.currency)} ${wallet.currency} to ${wallet.account_number}. Transaction number ${result.funding_transaction_id}.`,
      );
      setFunding(null);
      list.reload();
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
  }

  return (
    <div className="card">
      <h3>Wallets</h3>
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setFilter(form);
        }}
      >
        <label>
          Currency
          <select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
            <option value="">All</option>
            {CURRENCIES.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </label>
        <label>
          Kind
          <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
            <option value="">All</option>
            <option value="user">User wallets</option>
            <option value="system">System wallets</option>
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
              <th>Account</th>
              <th>Owner</th>
              <th>Kind</th>
              <th className="num">Balance</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.items.map((wallet) => (
              <tr key={wallet.id}>
                <td>{wallet.account_number}</td>
                <td>{wallet.user_email}</td>
                <td>{wallet.kind}</td>
                <td className="num">
                  {formatMinor(wallet.balance_minor, wallet.currency)} {wallet.currency}
                </td>
                <td>
                  {wallet.kind === 'user' &&
                    (funding?.id === wallet.id ? (
                      <form
                        className="actions"
                        onSubmit={(event) => {
                          event.preventDefault();
                          fund(wallet);
                        }}
                      >
                        <input
                          aria-label={`Amount to add to ${wallet.account_number}`}
                          inputMode="decimal"
                          value={funding.amount}
                          onChange={(event) => setFunding({ id: wallet.id, amount: event.target.value })}
                        />
                        <button type="submit">Add</button>
                        <button type="button" className="secondary" onClick={() => setFunding(null)}>
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <button type="button" className="secondary" onClick={() => setFunding({ id: wallet.id, amount: '' })}>
                        Add money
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
