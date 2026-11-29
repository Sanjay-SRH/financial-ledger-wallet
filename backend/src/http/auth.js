import { HttpError } from './errors.js';
import { authenticate } from '../services/auth.js';

// Reads "Authorization: Bearer <token>". Returns null when the header is missing or not a Bearer token.
export function bearerToken(headers) {
  const match = /^Bearer (\S+)$/.exec(headers?.authorization ?? '');
  return match ? match[1] : null;
}

// Use at the top of a protected route: const user = requireUser(db, headers).
// Throws 401 when there is no valid session.
export function requireUser(db, headers) {
  return authenticate(db, bearerToken(headers));
}

// For admin routes (NFR-9): the role is checked on the server, whatever the UI shows.
// Throws 401 without a session and 403 for a user who is not an administrator.
export function requireAdmin(db, headers) {
  const user = requireUser(db, headers);
  if (user.role !== 'admin') {
    throw new HttpError(403, 'FORBIDDEN', 'This action needs the administrator role');
  }
  return user;
}
