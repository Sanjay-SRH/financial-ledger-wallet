import { useEffect, useRef, useState } from 'react';
import { createTransfer, getMyWallets, newIdempotencyKey } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { friendlyMessage } from '../lib/errors.js';
import { formatMinor, parseToMinor } from '../lib/money.js';

// FR-2: send money from one of your wallets to a receiver account number.
// The Idempotency-Key is made when a transfer is first sent and kept while the outcome is unknown
// (no answer, or a server error), so pressing the button again can never send the money twice.
// After a clear answer (done, or refused) the next attempt gets a new key.
export default function Transfer() {
  const { token, sessionEnded } = useAuth();
  const [wallets, setWallets] = useState(null);
  const [form, setForm] = useState({ from: '', to: '', amount: '', note: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const attempt = useRef(null); // { fingerprint, key }

  async function loadWallets() {
    try {
      const { wallets: list } = await getMyWallets(token);
      setWallets(list);
      setForm((current) => (current.from || !list.length ? current : { ...current, from: list[0].account_number }));
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
  }

  useEffect(() => {
    loadWallets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const set = (name) => (event) => {
    setForm({ ...form, [name]: event.target.value });
    setDone(null);
  };

  async function submit(event) {
    event.preventDefault();
    setError('');
    setDone(null);
    const from = wallets.find((wallet) => wallet.account_number === form.from);
    const to = form.to.trim();
    if (!from) return setError('Choose the wallet to send from.');
    if (!to) return setError('Enter the receiver account number.');
    let amountMinor;
    try {
      amountMinor = parseToMinor(form.amount, from.currency);
    } catch {
      return setError(`Enter an amount like 125${from.currency === 'JPY' ? '' : '.50'} (more than zero).`);
    }
    const note = form.note.trim();

    const fingerprint = JSON.stringify([from.account_number, to, amountMinor, note]);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: newIdempotencyKey() };

    setBusy(true);
    try {
      const transfer = await createTransfer(token, attempt.current.key, {
        fromAccountNumber: from.account_number,
        toAccountNumber: to,
        amountMinor,
        note,
      });
      attempt.current = null;
      setDone({ id: transfer.id, text: `${formatMinor(amountMinor, from.currency)} ${from.currency} to ${to}` });
      setForm((current) => ({ ...current, to: '', amount: '', note: '' }));
      await loadWallets();
    } catch (err) {
      if (sessionEnded(err)) return;
      // Keep the key only when we do not know whether the money moved.
      if (err.status !== 0 && err.status < 500) attempt.current = null;
      setError(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (wallets === null && !error) return <p className="status">Loading...</p>;
  const selected = wallets?.find((wallet) => wallet.account_number === form.from);

  return (
    <section className="card">
      <h2>Send money</h2>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="from">From</label>
          <select id="from" value={form.from} onChange={set('from')}>
            {wallets?.map((wallet) => (
              <option key={wallet.id} value={wallet.account_number}>
                {wallet.account_number} &middot; {formatMinor(wallet.balance_minor, wallet.currency)} {wallet.currency}
              </option>
            ))}
          </select>
        </div>
        <Field label="Receiver account number" value={form.to} onChange={set('to')} inputMode="numeric" required />
        <Field
          label={`Amount${selected ? ` (${selected.currency})` : ''}`}
          value={form.amount}
          onChange={set('amount')}
          inputMode="decimal"
          hint="For example 125.50"
          required
        />
        <Field label="Note (optional)" value={form.note} onChange={set('note')} maxLength={200} />
        <Alert>{error}</Alert>
        <Alert kind="success">{done && `Sent ${done.text}. Transaction number ${done.id}.`}</Alert>
        <button type="submit" disabled={busy || !wallets?.length}>
          {busy ? 'Sending...' : 'Send'}
        </button>
      </form>
    </section>
  );
}
