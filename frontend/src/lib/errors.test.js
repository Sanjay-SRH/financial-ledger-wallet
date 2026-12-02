import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client.js';
import { friendlyMessage } from './errors.js';

describe('friendlyMessage', () => {
  it('uses a clear text for known codes', () => {
    expect(friendlyMessage(new ApiError(422, 'INSUFFICIENT_FUNDS', 'The sender balance is too low'))).toMatch(/balance is too low/);
    expect(friendlyMessage(new ApiError(0, 'NETWORK_ERROR', 'x'))).toMatch(/Cannot reach the server/);
  });

  it('shows the server message for a code it does not know', () => {
    expect(friendlyMessage(new ApiError(400, 'VALIDATION_ERROR', 'email must be a valid address'))).toBe('email must be a valid address');
  });

  it('hides technical details of server errors', () => {
    expect(friendlyMessage(new ApiError(500, 'INTERNAL_ERROR', 'SqliteError: boom'))).toMatch(/went wrong on the server/);
  });

  it('has a fallback for anything else', () => {
    expect(friendlyMessage(undefined)).toBe('Something went wrong.');
  });
});
