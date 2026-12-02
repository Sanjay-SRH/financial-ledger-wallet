import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client.js';
import { ADMIN, renderPage } from '../../test-utils.jsx';
import Wallets from './Wallets.jsx';

vi.mock('../../api/client.js', async (original) => ({
    ...(await original()),
    adminWallets: vi.fn(),
    adminFundWallet: vi.fn(),
}));
const { adminWallets, adminFundWallet } = await import('../../api/client.js');

const wallet = (id, over = {}) => ({
    id,
    user_id: id,
    user_email: `u${id}@example.com`,
    account_number: `${id}`.repeat(12),
    currency: 'INR',
    kind: 'user',
    balance_minor: 12550,
    created_at: '2026-12-01T10:00:00.000Z',
    ...over,
});

beforeEach(() => {
    vi.clearAllMocks();
    adminWallets.mockResolvedValue({
        wallets: [wallet(1), wallet(2, { kind: 'system', account_number: 'SYS-INR', user_email: 'system@ledger.local', balance_minor: -12550 })],
        next_after_id: null,
    });
});

describe('Admin wallets page (FR-9.1, FR-1.4)', () => {
    it('shows every wallet with its balance in major units', async () => {
        renderPage(<Wallets />, { user: ADMIN });
        expect(await screen.findByText('125.50 INR')).toBeInTheDocument();
        expect(screen.getByText('-125.50 INR')).toBeInTheDocument();
        expect(screen.getByText('SYS-INR')).toBeInTheDocument();
    });

    it('offers "Add money" for user wallets only', async () => {
        renderPage(<Wallets />, { user: ADMIN });
        await screen.findByText('SYS-INR');
        expect(screen.getAllByRole('button', { name: 'Add money' })).toHaveLength(1);
    });

    it('adds money as integer minor units, shows the transaction number and reloads', async () => {
        adminFundWallet.mockResolvedValue({ wallet: {}, funding_transaction_id: 9 });
        renderPage(<Wallets />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Add money' }));
        await ui.type(screen.getByLabelText(/Amount to add/), '1000.50');
        await ui.click(screen.getByRole('button', { name: 'Add' }));

        expect(await screen.findByText(/Added 1000.50 INR to 111111111111. Transaction number 9/)).toBeInTheDocument();
        expect(adminFundWallet).toHaveBeenCalledWith('tok', 1, 100050);
        await vi.waitFor(() => expect(adminWallets).toHaveBeenCalledTimes(2));
    });

    it('refuses a bad amount in the browser and sends nothing', async () => {
        renderPage(<Wallets />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Add money' }));
        for (const bad of ['0', '-5', '1.234', 'abc']) {
            await ui.clear(screen.getByLabelText(/Amount to add/));
            await ui.type(screen.getByLabelText(/Amount to add/), bad);
            await ui.click(screen.getByRole('button', { name: 'Add' }));
            expect(await screen.findByRole('alert')).toHaveTextContent('Enter an amount');
        }
        expect(adminFundWallet).not.toHaveBeenCalled();
    });

    it('shows the refusal of the server and keeps the form open', async () => {
        adminFundWallet.mockRejectedValue(new ApiError(422, 'LIMIT_EXCEEDED', 'The wallet cannot hold this amount'));
        renderPage(<Wallets />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Add money' }));
        await ui.type(screen.getByLabelText(/Amount to add/), '5');
        await ui.click(screen.getByRole('button', { name: 'Add' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('cannot hold');
        expect(screen.getByLabelText(/Amount to add/)).toBeInTheDocument();
    });

    it('sends the filters to the server', async () => {
        renderPage(<Wallets />, { user: ADMIN });
        const ui = userEvent.setup();
        await screen.findByText('SYS-INR');
        await ui.selectOptions(screen.getByLabelText('Currency'), 'USD');
        await ui.selectOptions(screen.getByLabelText('Kind'), 'system');
        await ui.type(screen.getByLabelText('Account number'), ' SYS-USD ');
        await ui.click(screen.getByRole('button', { name: 'Search' }));
        await vi.waitFor(() =>
            expect(adminWallets).toHaveBeenLastCalledWith('tok', {
                currency: 'USD',
                kind: 'system',
                accountNumber: 'SYS-USD',
                afterId: undefined,
                limit: 20,
            }),
        );
    });
});
