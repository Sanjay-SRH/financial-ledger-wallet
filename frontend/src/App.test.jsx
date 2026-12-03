import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';
import { ApiError } from './api/client.js';
import { loadSession } from './lib/session.js';
import { ADMIN, WALLET_INR, renderPage } from './test-utils.jsx';

vi.mock('./api/client.js', async (original) => ({
  ...(await original()),
  getHealth: vi.fn(),
  adminReconcile: vi.fn(),
  adminUsers: vi.fn(),
  getNotifications: vi.fn(),
  getMyWallets: vi.fn(),
  getHistory: vi.fn(),
  logout: vi.fn(),
}));
const { getHealth, getNotifications, getMyWallets, getHistory, logout, adminUsers } = await import('./api/client.js');

const go = (hash) => act(async () => { window.location.hash = hash; });

beforeEach(() => {
  vi.clearAllMocks();
  getHealth.mockResolvedValue({ status: 'ok' });
  getNotifications.mockResolvedValue({ notifications: [], unread_count: 0, next_before_id: null });
  getMyWallets.mockResolvedValue({ wallets: [WALLET_INR] });
  getHistory.mockResolvedValue({ entries: [], next_before_id: null });
  logout.mockResolvedValue({});
});

describe('App', () => {
  it('shows the welcome page with Register and Log in to a visitor', async () => {
    renderPage(<App />, { signedIn: false });
    expect(await screen.findByRole('link', { name: 'Register' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('sends a visitor from every private page to the login page', async () => {
    renderPage(<App />, { signedIn: false });
    for (const path of ['/dashboard', '/transfer', '/history', '/notifications', '/security']) {
      await go(path);
      expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
      await waitFor(() => expect(window.location.hash).toBe('#/login'));
    }
    expect(getMyWallets).not.toHaveBeenCalled();
  });

  it('shows the menu to a logged-in user and sends login to the dashboard', async () => {
    renderPage(<App />);
    await go('/login');
    expect(await screen.findByText('Hello, Alice')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/dashboard');
  });

  it('logs out on the server and on the device, then shows the login page', async () => {
    renderPage(<App />);
    await go('/dashboard');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(logout).toHaveBeenCalledWith('tok');
    expect(loadSession()).toBeNull();
  });

  it('when the server says the session ended (401) the user is sent to login with a notice', async () => {
    getMyWallets.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'Login required'));
    renderPage(<App />);
    await go('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByText('Your session ended. Please log in again.')).toBeInTheDocument();
    expect(loadSession()).toBeNull();
  });

  it('shows the Admin link and the console to an administrator', async () => {
    adminUsers.mockResolvedValue({ users: [], next_after_id: null });
    renderPage(<App />, { user: ADMIN });
    await go('/admin/users');
    expect(await screen.findByRole('heading', { name: 'Admin console' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument();
  });

  it('keeps a normal user out of the console: no Admin link, and the address leads to the dashboard', async () => {
    renderPage(<App />);
    await go('/admin/users');
    expect(await screen.findByText('Hello, Alice')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(adminUsers).not.toHaveBeenCalled();
    await waitFor(() => expect(window.location.hash).toBe('#/dashboard'));
  });

  it('sends a visitor from the console to the login page', async () => {
    renderPage(<App />, { signedIn: false });
    await go('/admin');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('shows the bell with the number of unread notifications', async () => {
    getNotifications.mockResolvedValue({ notifications: [], unread_count: 3, next_before_id: null });
    renderPage(<App />);
    await go('/dashboard');
    expect(await screen.findByRole('link', { name: 'Notifications, 3 unread' })).toHaveAttribute('href', '#/notifications');
    expect(getNotifications).toHaveBeenCalledWith('tok', { unread: true, limit: 1 });
  });

  it('shows no bell to a visitor and asks the server nothing', async () => {
    renderPage(<App />, { signedIn: false });
    expect(await screen.findByRole('link', { name: 'Register' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Notifications/ })).toBeNull();
    expect(getNotifications).not.toHaveBeenCalled();
  });

  it('shows a page for an unknown address', async () => {
    renderPage(<App />, { signedIn: false });
    await go('/admin/secret');
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  });
});
