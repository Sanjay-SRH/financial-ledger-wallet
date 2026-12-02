import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client.js';
import { ADMIN, renderPage } from '../../test-utils.jsx';
import Transactions from './Transactions.jsx';

vi.mock('../../api/client.js', async (original) => ({
    ...(await original()),
    adminTransactions: vi.fn(),
    adminReverseTransfer: vi.fn(),
}));
const { adminTransactions, adminReverseTransfer } = await import('../../api/client.js');

const tx = (id, over = {}) => ({
    id,
    type: 'transfer',
    reverses_id: null,
    reversed_by_id: null,
    note: null,
    created_at: '2026-12-01T10:00:00.000Z',
    from_account_number: '111111111111',
    to_account_number: '222222222222',
    currency: 'INR',
    amount_minor: 25000,
    ...over,
});

const PAGE = {
    transactions: [
        tx(4, { type: 'reversal', reverses_id: 3 }),
        tx(3, { reversed_by_id: 4 }),
        tx(2),
        tx(1, { type: 'initial_funding', from_account_number: 'SYS-INR' }),
    ],
    next_before_id: null,
};

beforeEach(() => {
    vi.clearAllMocks();
    adminTransactions.mockResolvedValue(PAGE);
});

describe('Admin transactions page (FR-9.1, FR-4)', () => {
    it('lists every type with its status', async () => {
        renderPage(<Transactions />, { user: ADMIN });
        const rows = await screen.findAllByRole('row');
        expect(rows).toHaveLength(5);
        expect(within(rows[1]).getByText('Reverses 3')).toBeInTheDocument();
        expect(within(rows[2]).getByText('Reversed by 4')).toBeInTheDocument();
        expect(within(rows[4]).getByText('Funding')).toBeInTheDocument();
        expect(within(rows[3]).getByText('250.00 INR')).toBeInTheDocument();
    });

    it('offers Reverse only for a transfer that is not reversed yet', async () => {
        renderPage(<Transactions />, { user: ADMIN });
        await screen.findAllByRole('row');
        expect(screen.getAllByRole('button', { name: 'Reverse' })).toHaveLength(1);
        const rows = screen.getAllByRole('row');
        expect(within(rows[3]).getByRole('button', { name: 'Reverse' })).toBeInTheDocument();
    });

    it('reverses with the reason after a confirmation step, then reloads', async () => {
        adminReverseTransfer.mockResolvedValue({ id: 5, type: 'reversal', reverses_id: 2 });
        renderPage(<Transactions />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Reverse' }));
        expect(adminReverseTransfer).not.toHaveBeenCalled();
        await ui.type(screen.getByLabelText(/Reason for reversing transfer 2/), ' sent by mistake ');
        await ui.click(screen.getByRole('button', { name: 'Confirm reversal' }));

        expect(await screen.findByText('Transfer 2 was reversed. The reversal is transaction 5.')).toBeInTheDocument();
        expect(adminReverseTransfer).toHaveBeenCalledWith('tok', 2, 'sent by mistake');
        await vi.waitFor(() => expect(adminTransactions).toHaveBeenCalledTimes(2));
    });

    it('Cancel closes the reason box and reverses nothing', async () => {
        renderPage(<Transactions />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Reverse' }));
        await ui.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(adminReverseTransfer).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Reverse' })).toBeInTheDocument();
    });

    it('explains it when the receiver no longer has the money', async () => {
        adminReverseTransfer.mockRejectedValue(new ApiError(422, 'INSUFFICIENT_FUNDS', 'x'));
        renderPage(<Transactions />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Reverse' }));
        await ui.click(screen.getByRole('button', { name: 'Confirm reversal' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('The receiver no longer has enough money');
    });

    it('explains it when the transfer was already reversed', async () => {
        adminReverseTransfer.mockRejectedValue(new ApiError(409, 'ALREADY_REVERSED', 'x'));
        renderPage(<Transactions />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Reverse' }));
        await ui.click(screen.getByRole('button', { name: 'Confirm reversal' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('already reversed');
    });

    it('pages with the cursor and filters by type and account', async () => {
        adminTransactions.mockResolvedValueOnce({ transactions: [tx(9)], next_before_id: 9 }).mockResolvedValue({ transactions: [tx(8)], next_before_id: null });
        renderPage(<Transactions />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Load more' }));
        await vi.waitFor(() =>
            expect(adminTransactions).toHaveBeenLastCalledWith('tok', { type: undefined, accountNumber: undefined, beforeId: 9, limit: 20 }),
        );
        await ui.selectOptions(screen.getByLabelText('Type'), 'reversal');
        await ui.type(screen.getByLabelText('Account number'), '222222222222');
        await ui.click(screen.getByRole('button', { name: 'Search' }));
        await vi.waitFor(() =>
            expect(adminTransactions).toHaveBeenLastCalledWith('tok', {
                type: 'reversal',
                accountNumber: '222222222222',
                beforeId: undefined,
                limit: 20,
            }),
        );
    });
});