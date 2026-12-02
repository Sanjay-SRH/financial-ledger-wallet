import { useState } from 'react';
import { adminDisableTwoFactor, adminUsers } from '../../api/client.js';
import { useAuth } from '../../auth.jsx';
import Alert from '../../components/Alert.jsx';
import ConfirmButton from '../../components/ConfirmButton.jsx';
import LoadMore from '../../components/LoadMore.jsx';
import { friendlyMessage } from '../../lib/errors.js';
import { formatDate } from '../../lib/format.js';
import { usePagedList } from '../../lib/usePagedList.js';

const PAGE = 20;

// FR-9.1: every user, with a filter. The one action is turning two-factor login off for a user who
// is locked out (ADR-0005). It is written to the audit log (FR-9.5).
export default function Users() {
  const { token, sessionEnded } = useAuth();
  const [form, setForm] = useState({ role: '', q: '' });
  const [filter, setFilter] = useState({ role: '', q: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const list = usePagedList(
    async (cursor) => {
      const page = await adminUsers(token, {
        role: filter.role || undefined,
        q: filter.q.trim() || undefined,
        afterId: cursor ?? undefined,
        limit: PAGE,
      });
      return { items: page.users, next: page.next_after_id };
    },
    JSON.stringify(filter),
  );

  async function turnOff(user) {
    setMessage('');
    setError('');
    try {
      await adminDisableTwoFactor(token, user.id);
      setMessage(`Two-factor login is off for ${user.email}.`);
      list.reload();
    } catch (err) {
      if (!sessionEnded(err)) setError(friendlyMessage(err));
    }
  }

  return (
    <div className="card">
      <h3>Users</h3>
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setFilter(form);
        }}
      >
        <label>
          Role
          <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
            <option value="">All</option>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <label>
          Name or email
          <input value={form.q} onChange={(event) => setForm({ ...form, q: event.target.value })} />
        </label>
        <button type="submit">Search</button>
      </form>
      <Alert>{error || list.error}</Alert>
      <Alert kind="success">{message}</Alert>
      {list.items.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Id</th>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>2FA</th>
              <th>Joined</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.items.map((user) => (
              <tr key={user.id}>
                <td>{user.id}</td>
                <td>{user.name}</td>
                <td>{user.email}</td>
                <td>{user.role}</td>
                <td>{user.two_factor_enabled ? 'On' : 'Off'}</td>
                <td>{formatDate(user.created_at)}</td>
                <td>
                  {user.two_factor_enabled && (
                    <ConfirmButton label="Turn off 2FA" className="secondary" onConfirm={() => turnOff(user)} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <LoadMore next={list.next} loading={list.loading} empty={list.items.length === 0} onMore={list.loadMore} />
    </div>
  );
}
