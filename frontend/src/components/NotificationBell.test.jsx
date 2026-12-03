import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NotificationBell from './NotificationBell.jsx';
import { NotificationsProvider } from '../lib/notifications.jsx';
import { AuthProvider } from '../auth.jsx';
import { saveSession } from '../lib/session.js';
import { ALICE } from '../test-utils.jsx';

vi.mock('../api/client.js', async (original) => ({ ...(await original()), getNotifications: vi.fn() }));
const { getNotifications } = await import('../api/client.js');

function show(count) {
  saveSession({ token: 'tok', user: ALICE });
  getNotifications.mockResolvedValue({ notifications: [], unread_count: count, next_before_id: null });
  return render(
    <AuthProvider>
      <NotificationsProvider pollMs={20}>
        <NotificationBell />
      </NotificationsProvider>
    </AuthProvider>,
  );
}

describe('NotificationBell', () => {
  it('names the count in words', async () => {
    show(2);
    expect(await screen.findByRole('link', { name: 'Notifications, 2 unread' })).toBeInTheDocument();
  });

  it('shows no number when everything is read', async () => {
    show(0);
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('shows 99+ for a very large count', async () => {
    show(250);
    await screen.findByRole('link', { name: 'Notifications, 250 unread' });
    expect(screen.getByText('99+')).toBeInTheDocument();
  });

  it('asks again by itself and shows the new number', async () => {
    show(1);
    await screen.findByRole('link', { name: 'Notifications, 1 unread' });
    getNotifications.mockResolvedValue({ notifications: [], unread_count: 4, next_before_id: null });
    expect(await screen.findByRole('link', { name: 'Notifications, 4 unread' })).toBeInTheDocument();
  });
});
