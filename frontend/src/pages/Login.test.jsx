import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { loadSession } from '../lib/session.js';
import { ALICE, renderPage } from '../test-utils.jsx';
import Login from './Login.jsx';

vi.mock('../api/client.js', async (original) => ({
  ...(await original()),
  login: vi.fn(),
  pollLoginRequest: vi.fn(),
  getMe: vi.fn(),
  logout: vi.fn(),
}));
const { login, pollLoginRequest, getMe } = await import('../api/client.js');

const PENDING = { status: 'PENDING', login_request_id: 4, poll_token: 'poll-1', expires_at: '2026-12-01T10:02:00.000Z' };

async function submit() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Account number'), ' 111111111111 ');
  await user.type(screen.getByLabelText('Password'), 'alice password 1');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  getMe.mockResolvedValue(ALICE);
});

describe('Login page (FR-7)', () => {
  it('logs in without 2FA and keeps the session', async () => {
    login.mockResolvedValue({ session_token: 'tok-1', expires_at: 'x', user: ALICE });
    renderPage(<Login />, { signedIn: false });
    await submit();

    await waitFor(() => expect(loadSession()).toEqual({ token: 'tok-1', user: ALICE }));
    expect(login).toHaveBeenCalledWith({ accountNumber: '111111111111', password: 'alice password 1' });
    expect(window.location.hash).toBe('#/dashboard');
  });

  it('shows a friendly error for a wrong password and stores nothing', async () => {
    login.mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid account number or password'));
    renderPage(<Login />, { signedIn: false });
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('wrong');
    expect(loadSession()).toBeNull();
  });

  it('with 2FA it waits, asks again until approved, then logs in once', async () => {
    login.mockResolvedValue(PENDING);
    pollLoginRequest
      .mockResolvedValueOnce({ status: 'PENDING' })
      .mockResolvedValueOnce({ status: 'APPROVED', session_token: 'tok-2', expires_at: 'x' });
    renderPage(<Login pollMs={10} />, { signedIn: false });
    await submit();

    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument();
    await waitFor(() => expect(loadSession()?.token).toBe('tok-2'));
    expect(pollLoginRequest).toHaveBeenCalledWith({ id: 4, pollToken: 'poll-1' });
    expect(pollLoginRequest).toHaveBeenCalledTimes(2);
    expect(getMe).toHaveBeenCalledWith('tok-2');
  });

  it('shows a denied login and goes back to the form', async () => {
    login.mockResolvedValue(PENDING);
    pollLoginRequest.mockResolvedValue({ status: 'DENIED' });
    renderPage(<Login pollMs={10} />, { signedIn: false });
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('denied');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(loadSession()).toBeNull();
  });

  it('shows an expired request and stops asking', async () => {
    login.mockResolvedValue(PENDING);
    pollLoginRequest.mockResolvedValue({ status: 'EXPIRED' });
    renderPage(<Login pollMs={10} />, { signedIn: false });
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('expired');
    const calls = pollLoginRequest.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(pollLoginRequest.mock.calls.length).toBe(calls);
  });

  it('cancel stops asking for the session', async () => {
    login.mockResolvedValue(PENDING);
    pollLoginRequest.mockResolvedValue({ status: 'PENDING' });
    renderPage(<Login pollMs={10} />, { signedIn: false });
    await submit();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    const calls = pollLoginRequest.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(pollLoginRequest.mock.calls.length).toBe(calls);
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });
});
