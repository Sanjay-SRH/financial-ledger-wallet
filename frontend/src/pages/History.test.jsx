import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WALLET_INR, renderPage } from '../test-utils.jsx';
import History from './History.jsx';

vi.mock('../api/client.js', async (original) => ({
  ...(await original()),
  getMyWallets: vi.fn(),
  getHistory: vi.fn(),
  getStatement: vi.fn(),
}));
const { getMyWallets, getHistory, getStatement } = await import('../api/client.js');

const entry = (id, over = {}) => ({
  id,
  transaction_id: id,
  type: 'transfer',
  status: 'COMPLETED',
  direction: 'DEBIT',
  amount_minor: 12550,
  currency: 'INR',
  other_party: { account_number: '222222222222', name: 'Bob' },
  note: null,
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  getMyWallets.mockResolvedValue({ wallets: [WALLET_INR] });
});

describe('History page (FR-8.2, FR-8.4)', () => {
  it('lists debits and credits with sign, other party and status', async () => {
    getHistory.mockResolvedValue({
      entries: [
        entry(3, { status: 'REVERSAL', type: 'reversal', direction: 'CREDIT' }),
        entry(2, { status: 'REVERSED' }),
        entry(1, { type: 'initial_funding', direction: 'CREDIT', amount_minor: 50000, other_party: { account_number: 'SYS-INR', name: 'System' } }),
      ],
      next_before_id: null,
    });
    renderPage(<History />);

    const rows = await screen.findAllByRole('row');
    expect(rows).toHaveLength(4); // header + 3
    expect(within(rows[1]).getByText('+125.50')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Reversal', { selector: 'td:nth-child(4)' })).toBeInTheDocument();
    expect(within(rows[2]).getByText('-125.50')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Reversed')).toBeInTheDocument();
    expect(within(rows[3]).getByText('+500.00')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Funding')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete|edit/i })).toBeNull();
  });

  it('loads the next page with the cursor and appends it', async () => {
    getHistory
      .mockResolvedValueOnce({ entries: [entry(5), entry(4)], next_before_id: 4 })
      .mockResolvedValueOnce({ entries: [entry(3)], next_before_id: null });
    renderPage(<History />);
    const user = userEvent.setup();
    await screen.findAllByRole('row');
    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findAllByRole('row')).toHaveLength(4);
    expect(getHistory).toHaveBeenLastCalledWith('tok', '1', { limit: 20, beforeId: 4 });
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('says so when there is nothing yet', async () => {
    getHistory.mockResolvedValue({ entries: [], next_before_id: null });
    renderPage(<History />);
    expect(await screen.findByText('No transactions yet.')).toBeInTheDocument();
  });

  it('downloads the CSV statement of the chosen wallet', async () => {
    getHistory.mockResolvedValue({ entries: [entry(1)], next_before_id: null });
    getStatement.mockResolvedValue({ filename: 'statement-111111111111.csv', text: 'date\r\n' });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderPage(<History />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Download CSV/ }));

    expect(getStatement).toHaveBeenCalledWith('tok', '1');
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});
