import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN, renderPage } from '../../test-utils.jsx';
import Users from './Users.jsx';

vi.mock('../../api/client.js', async (original) => ({
    ...(await original()),
    adminUsers: vi.fn(),
    adminDisableTwoFactor: vi.fn(),
}));
const { adminUsers, adminDisableTwoFactor } = await import('../../api/client.js');

const user = (id, over = {}) => ({
    id,
    name: `User ${id}`,
    email: `u${id}@example.com`,
    mobile: '9876543210',
    role: 'user',
    two_factor_enabled: false,
    created_at: '2026-12-01T10:00:00.000Z',
    ...over,
});

beforeEach(() => vi.clearAllMocks());

describe('Admin users page (FR-9.1)', () => {
    it('lists the users with their role and 2FA state', async () => {
        adminUsers.mockResolvedValue({ users: [user(1, { role: 'admin' }), user(2, { two_factor_enabled: true })], next_after_id: null });
        renderPage(<Users />, { user: ADMIN });

        const rows = await screen.findAllByRole('row');
        expect(rows).toHaveLength(3);
        expect(within(rows[1]).getByText('admin')).toBeInTheDocument();
        expect(within(rows[2]).getByText('On')).toBeInTheDocument();
        expect(adminUsers).toHaveBeenCalledWith('tok', { role: undefined, q: undefined, afterId: undefined, limit: 20 });
    });

    it('searches with the role and the text', async () => {
        adminUsers.mockResolvedValue({ users: [user(1)], next_after_id: null });
        renderPage(<Users />, { user: ADMIN });
        const ui = userEvent.setup();
        await screen.findAllByRole('row');
        await ui.selectOptions(screen.getByLabelText('Role'), 'admin');
        await ui.type(screen.getByLabelText('Name or email'), ' bob ');
        await ui.click(screen.getByRole('button', { name: 'Search' }));

        await vi.waitFor(() =>
        expect(adminUsers).toHaveBeenLastCalledWith('tok', { role: 'admin', q: 'bob', afterId: undefined, limit: 20 }),
        );
    });

    it('loads the next page with the cursor and appends it', async () => {
        adminUsers
        .mockResolvedValueOnce({ users: [user(1), user(2)], next_after_id: 2 })
        .mockResolvedValueOnce({ users: [user(3)], next_after_id: null });
        renderPage(<Users />, { user: ADMIN });
        await screen.findAllByRole('row');
        await userEvent.setup().click(screen.getByRole('button', { name: 'Load more' }));

        expect(await screen.findAllByRole('row')).toHaveLength(4);
        expect(adminUsers).toHaveBeenLastCalledWith('tok', { role: undefined, q: undefined, afterId: 2, limit: 20 });
        expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    });

    it('turns 2FA off only after the question is answered with Yes, then reloads', async () => {
        adminUsers
        .mockResolvedValueOnce({ users: [user(2, { two_factor_enabled: true })], next_after_id: null })
        .mockResolvedValueOnce({ users: [user(2)], next_after_id: null });
        adminDisableTwoFactor.mockResolvedValue({ user_id: 2, two_factor_enabled: false });
        renderPage(<Users />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Turn off 2FA' }));
        expect(adminDisableTwoFactor).not.toHaveBeenCalled();
        await ui.click(screen.getByRole('button', { name: 'Yes' }));

        expect(adminDisableTwoFactor).toHaveBeenCalledWith('tok', 2);
        expect(await screen.findByText('Two-factor login is off for u2@example.com.')).toBeInTheDocument();
        await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Turn off 2FA' })).toBeNull());
    });

    it('shows the empty text when nobody matches', async () => {
        adminUsers.mockResolvedValue({ users: [], next_after_id: null });
        renderPage(<Users />, { user: ADMIN });
        expect(await screen.findByText('Nothing found.')).toBeInTheDocument();
    });

    it('shows the error when the list cannot be loaded', async () => {
        adminUsers.mockRejectedValue(Object.assign(new Error('x'), { status: 0, code: 'NETWORK_ERROR' }));
        renderPage(<Users />, { user: ADMIN });
        expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
    });
});
