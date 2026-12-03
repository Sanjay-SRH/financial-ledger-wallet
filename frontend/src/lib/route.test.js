import { describe, expect, it } from 'vitest';
import { ADMIN_PATHS, pathFromHash, resolveRoute } from './route.js';

describe('pathFromHash', () => {
  it('reads the path after the #', () => {
    expect(pathFromHash('#/transfer')).toBe('/transfer');
    expect(pathFromHash('')).toBe('/');
    expect(pathFromHash('#nonsense')).toBe('/');
  });
});

describe('resolveRoute', () => {
  it('sends a visitor who is not logged in to the login page from every private page', () => {
    for (const path of ['/dashboard', '/transfer', '/history', '/notifications', '/security']) {
      expect(resolveRoute(path, false)).toBe('/login');
    }
  });

  it('lets a visitor open the public pages', () => {
    for (const path of ['/', '/register', '/login']) expect(resolveRoute(path, false)).toBe(path);
  });

  it('sends a logged-in user from login and register to the dashboard', () => {
    expect(resolveRoute('/login', true)).toBe('/dashboard');
    expect(resolveRoute('/register', true)).toBe('/dashboard');
    expect(resolveRoute('/', true)).toBe('/');
    expect(resolveRoute('/transfer', true)).toBe('/transfer');
  });

  it('lets only an administrator open the admin pages', () => {
    for (const path of ADMIN_PATHS) {
      expect(resolveRoute(path, false, false)).toBe('/login');
      expect(resolveRoute(path, true, false)).toBe('/dashboard');
      expect(resolveRoute(path, true, true)).toBe(path);
    }
  });

  it('knows an unknown path', () => {
    expect(resolveRoute('/admin/secret', true)).toBe('notfound');
  });
});
