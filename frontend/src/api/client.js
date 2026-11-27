// Handles all communication with the backend.

// Vite forwards /api requests to the backend during development.
// Set VITE_API_BASE to configure the backend URL in production.
const BASE = import.meta.env?.VITE_API_BASE ?? '/api';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// Sends a request and returns the parsed response.
export async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // not JSON, handled below
  }

  if (!res.ok) {
    const err = data?.error;
    throw new ApiError(res.status, err?.code ?? 'unknown_error', err?.message ?? `Request failed (${res.status})`);
  }
  return data;
}

// Reuse the same key only when retrying the same transfer.
export function newIdempotencyKey() {
  return crypto.randomUUID();
}

export const getHealth = () => request('/health');