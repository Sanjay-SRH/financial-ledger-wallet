import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN, renderPage } from '../../test-utils.jsx';
import Requests from './Requests.jsx';

vi.mock('../../api/client.js', async (original) => ({
    ...(await original()),
    adminLoginRequests: vi.fn(),
    adminDecideLoginRequest: vi.fn(),
}));
const { adminLoginRequests, adminDecideLoginRequest } = await import('../../api/client.js');

const REQUEST = {
    id: 4,
    user_id: 2,
    user_email: 'alice@example.com',
    status: 'PENDING',
    created_at: '2026-12-01T10:00:00.000Z',
    expires_at: '2026-12-01T10:02:00.000Z',
};

beforeEach(() => {
    vi.clearAllMocks();
    adminLoginRequests.mockResolvedValue({ login_requests: [] });
});

describe('Admin login requests page (FR-9.2)', () => {
    it('says so when nothing waits', async () => {
        renderPage(<Requests pollMs={10000} />, { user: ADMIN });
        expect(await screen.findByText('No login is waiting for approval.')).toBeInTheDocument();
    });

    it('shows the user of each waiting request and warns before approving', async () => {
        adminLoginRequests.mockResolvedValue({ login_requests: [REQUEST] });
        renderPage(<Requests pollMs={10000} />, { user: ADMIN });
        expect(await screen.findByText('alice@example.com')).toBeInTheDocument();
        expect(screen.getByText(/Approve only after you have checked/)).toBeInTheDocument();
    });

    it('approves a request and shows whose login it was', async () => {
        adminLoginRequests.mockResolvedValueOnce({ login_requests: [REQUEST] }).mockResolvedValue({ login_requests: [] });
        adminDecideLoginRequest.mockResolvedValue({ status: 'APPROVED' });
        renderPage(<Requests pollMs={10000} />, { user: ADMIN });
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Approve' }));

        expect(adminDecideLoginRequest).toHaveBeenCalledWith('tok', 4, true);
        expect(await screen.findByText('Login of alice@example.com approved.')).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull());
    });

    it('denies a request', async () => {
        adminLoginRequests.mockResolvedValue({ login_requests: [REQUEST] });
        adminDecideLoginRequest.mockResolvedValue({ status: 'DENIED' });
        renderPage(<Requests pollMs={10000} />, { user: ADMIN });
        await userEvent.setup().click(await screen.findByRole('button', { name: 'Deny' }));
        expect(adminDecideLoginRequest).toHaveBeenCalledWith('tok', 4, false);
        expect(await screen.findByText('Login of alice@example.com denied.')).toBeInTheDocument();
    });

    it('keeps checking for new requests', async () => {
        renderPage(<Requests pollMs={20} />, { user: ADMIN });
        await waitFor(() => expect(adminLoginRequests.mock.calls.length).toBeGreaterThanOrEqual(3));
    });
});
