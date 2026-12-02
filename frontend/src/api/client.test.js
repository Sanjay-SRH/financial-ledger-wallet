import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  createTransfer,
  getHistory,
  getMyWallets,
  getStatement,
  login,
  newIdempotencyKey,
  request,
} from './client.js';

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe('request', () => {
  it('returns the parsed JSON of a successful answer', async () => {
    fetch.mockResolvedValue(json(200, { status: 'ok' }));
    expect(await request('/health')).toEqual({ status: 'ok' });
    expect(fetch.mock.calls[0][0]).toBe('/api/health');
  });

  it('turns the standard error format into an ApiError', async () => {
    fetch.mockResolvedValue(json(422, { error: { code: 'INSUFFICIENT_FUNDS', message: 'too low' } }));
    const err = await request('/transfers').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect([err.status, err.code, err.message]).toEqual([422, 'INSUFFICIENT_FUNDS', 'too low']);
  });

  it('gives a generic error when the answer is not in the standard format', async () => {
    fetch.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));
    const err = await request('/x').catch((e) => e);
    expect([err.status, err.code]).toEqual([502, 'unknown_error']);
  });

  it('turns a network failure into an ApiError with status 0', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    const err = await request('/x').catch((e) => e);
    expect([err.status, err.code]).toEqual([0, 'NETWORK_ERROR']);
  });

  it('sends the session token as a Bearer header, and never in the address', async () => {
    fetch.mockResolvedValue(json(200, { wallets: [] }));
    await getMyWallets('secret-token');
    const [url, options] = fetch.mock.calls[0];
    expect(options.headers.Authorization).toBe('Bearer secret-token');
    expect(url).not.toContain('secret-token');
  });
});

describe('endpoints', () => {
  it('login sends the account number and the password in the body', async () => {
    fetch.mockResolvedValue(json(200, {}));
    await login({ accountNumber: '123', password: 'pw' });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(JSON.parse(options.body)).toEqual({ account_number: '123', password: 'pw' });
  });

  it('createTransfer sends the Idempotency-Key header and integer minor units', async () => {
    fetch.mockResolvedValue(json(201, { id: 7 }));
    await createTransfer('tok', 'key-1', { fromAccountNumber: 'A', toAccountNumber: 'B', amountMinor: 12550, note: '' });
    const [, options] = fetch.mock.calls[0];
    expect(options.headers['Idempotency-Key']).toBe('key-1');
    expect(JSON.parse(options.body)).toEqual({ from_account_number: 'A', to_account_number: 'B', amount_minor: 12550 });
  });

  it('getHistory adds only the parameters that are given', async () => {
    fetch.mockImplementation(async () => json(200, { entries: [] }));
    await getHistory('tok', 5, { limit: 20, beforeId: 99 });
    expect(fetch.mock.calls[0][0]).toBe('/api/me/wallets/5/history?limit=20&before_id=99');
    await getHistory('tok', 5);
    expect(fetch.mock.calls[1][0]).toBe('/api/me/wallets/5/history');
  });

  it('getStatement returns the text and the file name from the answer', async () => {
    fetch.mockResolvedValue(
      new Response('date,amount\r\n', { status: 200, headers: { 'Content-Disposition': 'attachment; filename="statement-111.csv"' } }),
    );
    expect(await getStatement('tok', 5)).toEqual({ filename: 'statement-111.csv', text: 'date,amount\r\n' });
  });

  it('every new idempotency key is different', () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });
});
