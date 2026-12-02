import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { renderPage } from '../test-utils.jsx';
import Register from './Register.jsx';

vi.mock('../api/client.js', async (original) => ({ ...(await original()), register: vi.fn() }));
const { register } = await import('../api/client.js');

async function fillForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Full name'), 'Alice Test');
  await user.type(screen.getByLabelText('Email'), 'alice@example.com');
  await user.type(screen.getByLabelText('Mobile number'), '98765 43210');
  await user.type(screen.getByLabelText('Password'), 'alice password 1');
  return user;
}

beforeEach(() => vi.clearAllMocks());

describe('Register page (FR-6)', () => {
  it('sends the form and shows the new account number', async () => {
    register.mockResolvedValue({ acknowledgement: { account_number: '123456789012' } });
    renderPage(<Register />, { signedIn: false });
    const user = await fillForm();
    await user.selectOptions(screen.getByLabelText(/Currency/), 'USD');
    await user.click(screen.getByRole('button', { name: 'Register' }));

    expect(await screen.findByTestId('account-number')).toHaveTextContent('123456789012');
    expect(register).toHaveBeenCalledWith({
      name: 'Alice Test',
      email: 'alice@example.com',
      mobile: '98765 43210',
      password: 'alice password 1',
      currency: 'USD',
    });
  });

  it('shows the message of a refused registration and keeps what was typed', async () => {
    register.mockRejectedValue(new ApiError(409, 'EMAIL_TAKEN', 'email already registered'));
    renderPage(<Register />, { signedIn: false });
    const user = await fillForm();
    await user.click(screen.getByRole('button', { name: 'Register' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already registered');
    expect(screen.getByLabelText('Email')).toHaveValue('alice@example.com');
  });
});
