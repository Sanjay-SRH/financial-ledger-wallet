import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN, renderPage } from '../../test-utils.jsx';
import AuditLog from './AuditLog.jsx';

vi.mock('../../api/client.js', async (original) => ({ ...(await original()), adminAuditLog: vi.fn() }));
const { adminAuditLog } = await import('../../api/client.js');

const row = (id, over = {}) => ({
    id,
    event: 'ADMIN_RECONCILE',
    actor_user_id: 1,
    subject: null,
    detail: 'PASS',
    created_at: '2026-12-01T10:00:00.000Z',
    ...over,
});

beforeEach(() => vi.clearAllMocks());

describe('Audit log page (FR-9.3)', () => {
    it('lists the events newest first and shows a dash for empty fields', async () => {
        adminAuditLog.mockResolvedValue({
            events: [row(2, { event: 'LOGIN_FAILED', actor_user_id: null, subject: 'account 123', detail: null }), row(1)],
            next_before_id: null,
        });
        renderPage(<AuditLog />, { user: ADMIN });

        const rows = await screen.findAllByRole('row');
        expect(rows).toHaveLength(3);
        expect(within(rows[1]).getByText('LOGIN_FAILED')).toBeInTheDocument();
        expect(within(rows[1]).getAllByText('-')).toHaveLength(2);
        expect(within(rows[2]).getByText('ADMIN_RECONCILE')).toBeInTheDocument();
    });

    it('has no edit or delete action', async () => {
        adminAuditLog.mockResolvedValue({ events: [row(1)], next_before_id: null });
        renderPage(<AuditLog />, { user: ADMIN });
        await screen.findAllByRole('row');
        expect(screen.queryByRole('button', { name: /edit|delete|remove/i })).toBeNull();
    });

    it('filters by event and pages with the cursor', async () => {
        adminAuditLog
            .mockResolvedValueOnce({ events: [row(30)], next_before_id: 30 })
            .mockResolvedValue({ events: [row(29)], next_before_id: null });
        renderPage(<AuditLog />, { user: ADMIN });
        const ui = userEvent.setup();
        await ui.click(await screen.findByRole('button', { name: 'Load more' }));
        await vi.waitFor(() =>
            expect(adminAuditLog).toHaveBeenLastCalledWith('tok', { event: undefined, beforeId: 30, limit: 25 }),
        );
        await ui.selectOptions(screen.getByLabelText('Event'), 'TRANSFER_REVERSED');
        await ui.click(screen.getByRole('button', { name: 'Search' }));
        await vi.waitFor(() =>
            expect(adminAuditLog).toHaveBeenLastCalledWith('tok', { event: 'TRANSFER_REVERSED', beforeId: undefined, limit: 25 }),
        );
    });
});