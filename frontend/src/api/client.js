// The one place that talks to the backend. Pages call these functions, never fetch() directly.

// In development Vite forwards /api to the backend (see vite.config.js).
// For a production build set VITE_API_BASE to the backend address.
const BASE = import.meta.env?.VITE_API_BASE ?? '/api';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// Sends the request. A network failure (server down, no connection) becomes an ApiError with
// status 0, so pages handle one kind of error only.
async function send(path, { method = 'GET', body, headers = {}, token } = {}) {
  try {
    return await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server');
  }
}

// The backend reports errors as { error: { code, message } }, which becomes an ApiError.
async function failure(res, text) {
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // not JSON, the generic message below is used
  }
  const err = data?.error;
  return new ApiError(res.status, err?.code ?? 'unknown_error', err?.message ?? `Request failed (${res.status})`);
}

// Returns the parsed JSON of a successful answer.
export async function request(path, options = {}) {
  const res = await send(path, options);
  const text = await res.text();
  if (!res.ok) throw await failure(res, text);
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(res.status, 'unknown_error', 'The server sent an answer that is not JSON');
  }
}

// A new random key for one logical transfer. Reuse the same key only when retrying that transfer.
export function newIdempotencyKey() {
  return crypto.randomUUID();
}

const query = (params) => {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) search.set(name, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const getHealth = () => request('/health');

// Registration and login (FR-6, FR-7)
export const register = ({ name, email, mobile, password, currency }) =>
  request('/auth/register', { method: 'POST', body: { name, email, mobile, password, currency } });
export const login = ({ accountNumber, password }) =>
  request('/auth/login', { method: 'POST', body: { account_number: accountNumber, password } });
export const pollLoginRequest = ({ id, pollToken }) =>
  request(`/auth/login-requests/${id}/poll`, { method: 'POST', body: { poll_token: pollToken } });
export const logout = (token) => request('/auth/logout', { method: 'POST', token });
export const getMe = (token) => request('/auth/me', { token });

// Security: 2FA switch and the login requests of this user (FR-7.2)
export const setTwoFactor = (token, enabled) => request('/auth/two-factor', { method: 'POST', body: { enabled }, token });
export const getLoginRequests = (token) => request('/auth/login-requests', { token });
export const decideLoginRequest = (token, id, approve) =>
  request(`/auth/login-requests/${id}/${approve ? 'approve' : 'deny'}`, { method: 'POST', token });

// Wallets, history and transfers (FR-8, FR-2)
export const getMyWallets = (token) => request('/me/wallets', { token });
export const getNotifications = (token, { unread, limit, beforeId } = {}) =>
  request(`/notifications${query({ unread: unread ? 'true' : undefined, limit, before_id: beforeId })}`, { token });
export const markNotificationRead = (token, id) => request(`/notifications/${id}/read`, { method: 'POST', token });
export const markAllNotificationsRead = (token) => request('/notifications/read-all', { method: 'POST', token });
export const getHistory = (token, walletId, { limit, beforeId } = {}) =>
  request(`/me/wallets/${walletId}/history${query({ limit, before_id: beforeId })}`, { token });
export const createTransfer = (token, idempotencyKey, { fromAccountNumber, toAccountNumber, amountMinor, note }) =>
  request('/transfers', {
    method: 'POST',
    token,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: {
      from_account_number: fromAccountNumber,
      to_account_number: toAccountNumber,
      amount_minor: amountMinor,
      ...(note ? { note } : {}),
    },
  });

// The CSV statement (FR-8.4). Returns { filename, text } so the page can offer it as a download.
export async function getStatement(token, walletId) {
  const res = await send(`/me/wallets/${walletId}/statement.csv`, { token });
  const text = await res.text();
  if (!res.ok) throw await failure(res, text);
  const match = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '');
  return { filename: match ? match[1] : 'statement.csv', text };
}

// Administrator calls (FR-4, FR-5, FR-9). The server checks the role on every one of them (NFR-9).
export const adminReconcile = (token) => request('/admin/reconcile', { token });
export const adminUsers = (token, { role, q, afterId, limit } = {}) =>
  request(`/admin/users${query({ role, q, after_id: afterId, limit })}`, { token });
export const adminWallets = (token, { currency, kind, accountNumber, afterId, limit } = {}) =>
  request(`/admin/wallets${query({ currency, kind, account_number: accountNumber, after_id: afterId, limit })}`, { token });
export const adminTransactions = (token, { type, accountNumber, beforeId, limit } = {}) =>
  request(`/admin/transactions${query({ type, account_number: accountNumber, before_id: beforeId, limit })}`, { token });
export const adminAuditLog = (token, { event, beforeId, limit } = {}) =>
  request(`/admin/audit-log${query({ event, before_id: beforeId, limit })}`, { token });
export const adminLoginRequests = (token) => request('/admin/login-requests', { token });
export const adminDecideLoginRequest = (token, id, approve) =>
  request(`/admin/login-requests/${id}/${approve ? 'approve' : 'deny'}`, { method: 'POST', token });
export const adminFundWallet = (token, walletId, amountMinor) =>
  request(`/admin/wallets/${walletId}/fund`, { method: 'POST', token, body: { amount_minor: amountMinor } });
export const adminReverseTransfer = (token, transferId, note) =>
  request(`/transfers/${transferId}/reverse`, { method: 'POST', token, ...(note ? { body: { note } } : {}) });
export const adminDisableTwoFactor = (token, userId) =>
  request(`/admin/users/${userId}/disable-two-factor`, { method: 'POST', token });
