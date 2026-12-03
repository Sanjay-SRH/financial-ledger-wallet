import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage } from '../test-utils.jsx';
import Notifications from './Notifications.jsx';

vi.mock('../api/client.js', async (original) => ({
  ...(await original()),
  getNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));
const { getNotifications, markNotificationRead, markAllNotificationsRead } = await import('../api/client.js');

const note = (id, over = {}) => ({
  id,
  kind: 'TRANSFER_RECEIVED',
  message: `You received 10.00 INR (transfer ${id})`,
  read: false,
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});
const page = (notifications, next = null) => ({ notifications, unread_count: 0, next_before_id: next });

beforeEach(() => vi.clearAllMocks());

describe('Notifications page (FR-10.2)', () => {
  it('lists the messages, marking unread ones as New', async () => {
    getNotifications.mockResolvedValue(page([note(2), note(1, { read: true })]));
    renderPage(<Notifications />);
    const items = await screen.findAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('New')).toBeInTheDocument();
    expect(within(items[1]).queryByText('New')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Mark notification/ })).toHaveLength(1);
    expect(getNotifications).toHaveBeenCalledWith('tok', { unread: false, limit: 20, beforeId: undefined });
  });

  it('marks one as read and reloads the list', async () => {
    getNotifications.mockResolvedValueOnce(page([note(2)])).mockResolvedValue(page([note(2, { read: true })]));
    markNotificationRead.mockResolvedValue({});
    renderPage(<Notifications />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Mark notification 2 as read' }));
    expect(markNotificationRead).toHaveBeenCalledWith('tok', 2);
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: /Mark notification/ })).toBeNull());
  });

  it('marks all as read, and the button is off when nothing is unread', async () => {
    getNotifications.mockResolvedValueOnce(page([note(2), note(1)])).mockResolvedValue(page([note(2, { read: true }), note(1, { read: true })]));
    markAllNotificationsRead.mockResolvedValue({ marked_read: 2 });
    renderPage(<Notifications />);
    const ui = userEvent.setup();
    await ui.click(await screen.findByRole('button', { name: 'Mark all as read' }));
    expect(markAllNotificationsRead).toHaveBeenCalledWith('tok');
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled());
  });

  it('shows only unread ones when asked', async () => {
    getNotifications.mockResolvedValue(page([note(3)]));
    renderPage(<Notifications />);
    await screen.findAllByRole('listitem');
    await userEvent.setup().click(screen.getByLabelText('Show only unread'));
    await vi.waitFor(() => expect(getNotifications).toHaveBeenLastCalledWith('tok', { unread: true, limit: 20, beforeId: undefined }));
  });

  it('loads older ones with the cursor', async () => {
    getNotifications.mockResolvedValueOnce(page([note(30)], 30)).mockResolvedValue(page([note(29)]));
    renderPage(<Notifications />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Load more' }));
    await vi.waitFor(() => expect(getNotifications).toHaveBeenLastCalledWith('tok', { unread: false, limit: 20, beforeId: 30 }));
    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
  });

  it('says so when there is nothing', async () => {
    getNotifications.mockResolvedValue(page([]));
    renderPage(<Notifications />);
    expect(await screen.findByText('Nothing found.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  });

  it('has no delete action', async () => {
    getNotifications.mockResolvedValue(page([note(1)]));
    renderPage(<Notifications />);
    await screen.findAllByRole('listitem');
    expect(screen.queryByRole('button', { name: /delete|remove/i })).toBeNull();
  });

  it('shows the error when the list cannot be loaded', async () => {
    getNotifications.mockRejectedValue(Object.assign(new Error('x'), { status: 0, code: 'NETWORK_ERROR' }));
    renderPage(<Notifications />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  });

  it('shows the error when marking fails and keeps the list', async () => {
    getNotifications.mockResolvedValue(page([note(2)]));
    markNotificationRead.mockRejectedValue(Object.assign(new Error('x'), { status: 404, code: 'NOTIFICATION_NOT_FOUND' }));
    renderPage(<Notifications />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Mark notification 2 as read' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});
