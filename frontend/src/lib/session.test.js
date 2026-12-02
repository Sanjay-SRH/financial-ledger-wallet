import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSession, loadSession, saveSession } from './session.js';

afterEach(() => vi.restoreAllMocks());

describe('session storage', () => {
  it('saves, loads and clears the login', () => {
    expect(loadSession()).toBeNull();
    saveSession({ token: 't', user: { id: 1 } });
    expect(loadSession()).toEqual({ token: 't', user: { id: 1 } });
    clearSession();
    expect(loadSession()).toBeNull();
  });

  it('ignores a broken or incomplete saved value', () => {
    window.sessionStorage.setItem('ledger-session', '{not json');
    expect(loadSession()).toBeNull();
    window.sessionStorage.setItem('ledger-session', JSON.stringify({ token: 5 }));
    expect(loadSession()).toBeNull();
  });

  it('keeps working when the storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(loadSession()).toBeNull();
    expect(() => saveSession({ token: 't', user: {} })).not.toThrow();
    expect(() => clearSession()).not.toThrow();
  });
});
