import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { WALLET_INR, renderPage } from '../test-utils.jsx';
import Transfer from './Transfer.jsx';

vi.mock('../api/client.js', async (original) => ({
  ...(await original()),
  getMyWallets: vi.fn(),
  createTransfer: vi.fn(),
}));
const { getMyWallets, createTransfer } = await import('../api/client.js');

async function open() {
  renderPage(<Transfer />);
  await screen.findByLabelText('From');
  return userEvent.setup();
}

async function fill(user, { to = '222222222222', amount = '125.50', note = '' } = {}) {
  const toField = screen.getByLabelText('Receiver account number');
  const amountField = screen.getByLabelText(/Amount/);
  const noteField = screen.getByLabelText('Note (optional)');
  for (const field of [toField, amountField, noteField]) await user.clear(field);
  await user.type(toField, to);
  await user.type(amountField, amount);
  if (note) await user.type(noteField, note);
}

const send = (user) => user.click(screen.getByRole('button', { name: 'Send' }));
const keyOfCall = (n) => createTransfer.mock.calls[n][1];

beforeEach(() => {
  vi.clearAllMocks();
  getMyWallets.mockResolvedValue({ wallets: [WALLET_INR] });
});

describe('Transfer page (FR-2)', () => {
  it('sends integer minor units from the chosen wallet and shows the result', async () => {
    createTransfer.mockResolvedValue({ id: 9 });
    const user = await open();
    await fill(user, { note: ' lunch ' });
    await send(user);

    expect(await screen.findByText(/Sent 125.50 INR to 222222222222. Transaction number 9/)).toBeInTheDocument();
    expect(createTransfer).toHaveBeenCalledWith('tok', expect.any(String), {
      fromAccountNumber: '111111111111',
      toAccountNumber: '222222222222',
      amountMinor: 12550,
      note: 'lunch',
    });
    expect(screen.getByLabelText(/Amount/)).toHaveValue('');
  });

  it('refuses a bad amount in the browser and sends nothing', async () => {
    const user = await open();
    for (const bad of ['', '0', '-5', '1.234', 'abc']) {
      await fill(user, { amount: bad || ' ' });
      await send(user);
      expect(await screen.findByRole('alert')).toHaveTextContent('Enter an amount');
    }
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('asks for the receiver', async () => {
    const user = await open();
    await fill(user, { to: ' ' });
    await send(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('receiver');
    expect(createTransfer).not.toHaveBeenCalled();
  });

  it('keeps the same Idempotency-Key when the answer never arrived, so a retry cannot pay twice (TQ-1)', async () => {
    createTransfer.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'x')).mockResolvedValueOnce({ id: 9 });
    const user = await open();
    await fill(user);
    await send(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
    await send(user);
    await screen.findByText(/Transaction number 9/);

    expect(createTransfer).toHaveBeenCalledTimes(2);
    expect(keyOfCall(1)).toBe(keyOfCall(0));
  });

  it('keeps the key after a server error, because the money may have moved', async () => {
    createTransfer.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'x')).mockResolvedValueOnce({ id: 9 });
    const user = await open();
    await fill(user);
    await send(user);
    await screen.findByRole('alert');
    await send(user);
    await screen.findByText(/Transaction number 9/);
    expect(keyOfCall(1)).toBe(keyOfCall(0));
  });

  it('uses a new key after a refusal, and for a different transfer', async () => {
    createTransfer
      .mockRejectedValueOnce(new ApiError(422, 'INSUFFICIENT_FUNDS', 'x'))
      .mockResolvedValue({ id: 9 });
    const user = await open();
    await fill(user, { amount: '999999' });
    await send(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('balance is too low');
    await fill(user, { amount: '10' });
    await send(user);
    await screen.findByText(/Transaction number 9/);
    await fill(user, { amount: '10' });
    await send(user);
    await waitFor(() => expect(createTransfer).toHaveBeenCalledTimes(3));

    expect(new Set([keyOfCall(0), keyOfCall(1), keyOfCall(2)]).size).toBe(3);
  });

  it('uses a new key when the same transfer is tried again after a clear refusal', async () => {
    createTransfer.mockRejectedValueOnce(new ApiError(422, 'INSUFFICIENT_FUNDS', 'x')).mockResolvedValueOnce({ id: 9 });
    const user = await open();
    await fill(user);
    await send(user);
    await screen.findByRole('alert');
    await send(user);
    await screen.findByText(/Transaction number 9/);
    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
  });

  it('turns a changed transfer into a new key even after an unknown outcome', async () => {
    createTransfer.mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'x')).mockResolvedValueOnce({ id: 9 });
    const user = await open();
    await fill(user, { amount: '10' });
    await send(user);
    await screen.findByRole('alert');
    await fill(user, { amount: '20' });
    await send(user);
    await screen.findByText(/Transaction number 9/);
    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
  });
});
