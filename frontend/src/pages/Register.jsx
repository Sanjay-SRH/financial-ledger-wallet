import { useState } from 'react';
import { register } from '../api/client.js';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { friendlyMessage } from '../lib/errors.js';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];

// FR-6: create an account. The first wallet gets an account number, which is the login name.
export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', mobile: '', password: '', currency: 'INR' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  const set = (name) => (event) => setForm({ ...form, [name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await register(form);
      setDone(result.acknowledgement.account_number);
    } catch (err) {
      setError(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="card">
        <h2>Registration complete</h2>
        <p>Your account number is:</p>
        <p className="big" data-testid="account-number">{done}</p>
        <p>Write it down. You log in with this number and your password.</p>
        <p className="actions">
          <a className="button" href="#/login">Go to login</a>
        </p>
      </section>
    );
  }

  return (
    <section className="card">
      <h2>Create an account</h2>
      <form onSubmit={submit} noValidate>
        <Field label="Full name" value={form.name} onChange={set('name')} autoComplete="name" required />
        <Field label="Email" type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
        <Field
          label="Mobile number"
          type="tel"
          value={form.mobile}
          onChange={set('mobile')}
          autoComplete="tel"
          hint="10 to 15 digits, for example 98765 43210"
          required
        />
        <Field
          label="Password"
          type="password"
          value={form.password}
          onChange={set('password')}
          autoComplete="new-password"
          hint="At least 8 characters"
          required
        />
        <div className="field">
          <label htmlFor="currency">Currency of your first wallet</label>
          <select id="currency" value={form.currency} onChange={set('currency')}>
            {CURRENCIES.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </div>
        <Alert>{error}</Alert>
        <button type="submit" disabled={busy}>
          {busy ? 'Creating...' : 'Register'}
        </button>
      </form>
    </section>
  );
}
