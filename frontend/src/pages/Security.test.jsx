import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALICE, renderPage } from '../test-utils.jsx';
import Security from './Security.jsx';

vi.mock('../api/client.js', async (original) => ({
  ...(await original()),
  getLoginRequests: vi.fn(),
  getMe: vi.fn(),
  decideLoginRequest: vi.fn(),
  setTwoFactor: vi.fn(),
}));
const { getLoginRequests, getMe, decideLoginRequest, setTwoFactor } = await import('../api/client.js');

const REQUEST = { id: 4, status: 'PENDING', created_at: '2026-12-01T10:00:00.000Z', expires_at: '2026-12-01T10:02:00.000Z' };

beforeEach(() => {
  vi.clearAllMocks();
  getLoginRequests.mockResolvedValue({ login_requests: [] });
  getMe.mockResolvedValue({ ...ALICE, two_factor_enabled: false });
});

describe('Security page (FR-7)', () => {
  it('turns two-factor login on and shows the new state', async () => {
    setTwoFactor.mockResolvedValue({ two_factor_enabled: true });
    renderPage(<Security pollMs={10000} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Turn on' }));

    expect(setTwoFactor).toHaveBeenCalledWith('tok', true);
    expect(await screen.findByText('Two-factor login is now on.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn off' })).toBeInTheDocument();
  });

  it('lists a waiting login and approves it', async () => {
    getLoginRequests.mockResolvedValueOnce({ login_requests: [REQUEST] }).mockResolvedValue({ login_requests: [] });
    decideLoginRequest.mockResolvedValue({ status: 'APPROVED' });
    renderPage(<Security pollMs={10000} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Approve' }));

    expect(decideLoginRequest).toHaveBeenCalledWith('tok', 4, true);
    expect(await screen.findByText('Login approved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull());
  });

  it('denies a waiting login', async () => {
    getLoginRequests.mockResolvedValue({ login_requests: [REQUEST] });
    decideLoginRequest.mockResolvedValue({ status: 'DENIED' });
    renderPage(<Security pollMs={10000} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Deny' }));
    expect(decideLoginRequest).toHaveBeenCalledWith('tok', 4, false);
  });

  it('shows Turn on and Off when an administrator turned two-factor off after this page was opened', async () => {
    getMe.mockResolvedValueOnce({ ...ALICE, two_factor_enabled: true }).mockResolvedValue({ ...ALICE, two_factor_enabled: false });
    renderPage(<Security pollMs={30} />, { user: { ...ALICE, two_factor_enabled: true } });
    expect(await screen.findByRole('button', { name: 'Turn off' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Turn on' })).toBeInTheDocument();
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.getByText('Two-factor login was changed elsewhere, it is now off.')).toBeInTheDocument();
  });

  it('corrects an old saved state as soon as the page opens', async () => {
    getMe.mockResolvedValue({ ...ALICE, two_factor_enabled: false });
    renderPage(<Security pollMs={10000} />, { user: { ...ALICE, two_factor_enabled: true } });
    expect(await screen.findByRole('button', { name: 'Turn on' })).toBeInTheDocument();
    expect(screen.getByText('Off')).toBeInTheDocument();
  });

  it('shows On when the server says it is on, and keeps the user in sync', async () => {
    getMe.mockResolvedValue({ ...ALICE, two_factor_enabled: true });
    renderPage(<Security pollMs={10000} />);
    expect(await screen.findByRole('button', { name: 'Turn off' })).toBeInTheDocument();
    expect(screen.getByText('On')).toBeInTheDocument();
  });

  it('checks for new login requests again and again', async () => {
    renderPage(<Security pollMs={20} />);
    await waitFor(() => expect(getLoginRequests.mock.calls.length).toBeGreaterThanOrEqual(3));
  });
});
