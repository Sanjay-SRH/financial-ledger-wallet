import { render } from '@testing-library/react';
import { AuthProvider } from './auth.jsx';
import { saveSession } from './lib/session.js';

export const ALICE = { id: 2, name: 'Alice', email: 'alice@example.com', role: 'user', two_factor_enabled: false };
export const ADMIN = { id: 1, name: 'Admin', email: 'admin@example.com', role: 'admin', two_factor_enabled: false };

// renders a page inside the login created, with ( signedId: tru) the user is laready logged in 
export function renderPage(ui, { signedIn = true, user = ALICE } = {}) {
  if (signedIn) saveSession({ token: 'tok', user });
  return render(<AuthProvider>{ui}</AuthProvider>);
}

export const WALLET_INR = {
  id: 1,
  account_number: '111111111111',
  currency: 'INR',
  balance_minor: 50000,
  ledger_balance_minor: 50000,
  verified: true,
};
