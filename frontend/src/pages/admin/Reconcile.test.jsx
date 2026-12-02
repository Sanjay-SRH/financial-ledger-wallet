import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN, renderPage } from '../../test-utils.jsx';
import Reconcile from './Reconcile.jsx';

vi.mock('../../api/client.js', async (original) => ({ ...(await original()), adminReconcile: vi.fn() }));
const { adminReconcile } = await import('../../api/client.js');

const PASS = {
    status: 'PASS',
    checked_at: '2026-12-01T10:00:00.000Z',
    totals: { transactions: 3, ledger_entries: 6, wallets: 4, total_credits_minor: 1000, total_debits_minor: 1000 },
    ledger_balanced: true,
    wallet_mismatches: [],
    unbalanced_transactions: [],
};

beforeEach(() => vi.clearAllMocks());

describe('Reconciliation page (FR-5)', () => {
    it('runs only when asked, then shows PASS and the totals', async () => {
        adminReconcile.mockResolvedValue(PASS);
        renderPage(<Reconcile />, { user: ADMIN });
        expect(adminReconcile).not.toHaveBeenCalled();
        await userEvent.setup().click(screen.getByRole('button', { name: 'Run reconciliation' }));

        expect(await screen.findByTestId('result')).toHaveTextContent('PASS');
        expect(adminReconcile).toHaveBeenCalledWith('tok');
        expect(screen.getByText('Transactions: 3')).toBeInTheDocument();
        expect(screen.getByText('Credits equal debits: yes')).toBeInTheDocument();
        expect(screen.queryByText(/differs from the ledger/)).toBeNull();
    });

    it('shows FAIL with every mismatching wallet and unbalanced transaction', async () => {
        adminReconcile.mockResolvedValue({
            ...PASS,
            status: 'FAIL',
            ledger_balanced: false,
            wallet_mismatches: [
                { wallet_id: 1, account_number: '111111111111', stored_balance_minor: 900, ledger_balance_minor: 1000, difference_minor: -100 },
                { wallet_id: 2, account_number: '222222222222', stored_balance_minor: 5, ledger_balance_minor: 0, difference_minor: 5 },
            ],
            unbalanced_transactions: [{ transaction_id: 7, credits_minor: 10, debits_minor: 9 }],
        });
        renderPage(<Reconcile />, { user: ADMIN });
        await userEvent.setup().click(screen.getByRole('button', { name: 'Run reconciliation' }));

        expect(await screen.findByTestId('result')).toHaveTextContent('FAIL');
        expect(screen.getByText('111111111111')).toBeInTheDocument();
        expect(screen.getByText('222222222222')).toBeInTheDocument();
        expect(screen.getByText('-100')).toBeInTheDocument();
        expect(screen.getByText('Credits equal debits: NO')).toBeInTheDocument();
        expect(screen.getByText('7')).toBeInTheDocument();
    });

    it('shows the error when the check cannot run', async () => {
        adminReconcile.mockRejectedValue(Object.assign(new Error('x'), { status: 403, code: 'FORBIDDEN' }));
        renderPage(<Reconcile />, { user: ADMIN });
        await userEvent.setup().click(screen.getByRole('button', { name: 'Run reconciliation' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('do not have the right');
    });
});