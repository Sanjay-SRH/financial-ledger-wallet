import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WALLET_INR, renderPage } from '../test-utils.jsx';
import Dashboard from './Dashboard.jsx';

vi.mock('../api/client.js', async (original) => ({
  ...(await original()),
  getMyWallets: vi.fn(),
  getHistory: vi.fn(),
}));
const { getMyWallets, getHistory } = await import('../api/client.js');

beforeEach(() => vi.clearAllMocks());

describe('Dashboard (FR-8.1)', () => {
  it('shows the balance in major units and the recent activity', async () => {
    getMyWallets.mockResolvedValue({ wallets: [WALLET_INR] });
    getHistory.mockResolvedValue({
      entries: [
        {
          id: 1, type: 'transfer', direction: 'CREDIT', amount_minor: 2500, currency: 'INR',
          other_party: { account_number: '222222222222', name: 'Bob' }, created_at: '2026-12-01T10:00:00.000Z',
        },
      ],
      next_before_id: null,
    });
    renderPage(<Dashboard />);

    expect(await screen.findByText('500.00')).toBeInTheDocument();
    expect(screen.getByText('+25.00')).toBeInTheDocument();
    expect(screen.getByText(/Bob/)).toBeInTheDocument();
    expect(getHistory).toHaveBeenCalledWith('tok', 1, { limit: 5 });
  });

  it('warns when the stored balance does not match the ledger', async () => {
    getMyWallets.mockResolvedValue({ wallets: [{ ...WALLET_INR, ledger_balance_minor: 49900, verified: false }] });
    getHistory.mockResolvedValue({ entries: [], next_before_id: null });
    renderPage(<Dashboard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('does not match the ledger (499.00)');
  });

  it('shows the error when the wallets cannot be loaded', async () => {
    getMyWallets.mockRejectedValue(Object.assign(new Error('x'), { status: 0, code: 'NETWORK_ERROR' }));
    renderPage(<Dashboard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  });
});
