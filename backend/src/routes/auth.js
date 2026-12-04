import { HttpError } from '../http/errors.js';
import { bearerToken, requireUser } from '../http/auth.js';
import { fail, parseId, parseText, requireObject } from '../http/validate.js';
import {
  decideLoginRequest,
  listPendingLoginRequests,
  login,
  logout,
  pollLoginRequest,
  setTwoFactor,
} from '../services/auth.js';

const MAX_PASSWORD_LENGTH = 128;

// A password is used exactly as typed (no trimming). Only its type and length are checked here.
function parsePassword(body) {
  const value = body.password;
  if (typeof value !== 'string' || value.length === 0) return fail('password must be a non-empty text value');
  if (value.length > MAX_PASSWORD_LENGTH) return fail(`password must be at most ${MAX_PASSWORD_LENGTH} characters`);
  return value;
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, two_factor_enabled: user.two_factor_enabled };
}

export function registerAuthRoutes(router, db) {
  // FR-7.1. Without 2FA the answer is a session. With 2FA it is a PENDING login request.
  router.add('POST', '/auth/login', async ({ body, ip }) => {
    const input = requireObject(body);
    const result = await login(db, {
      accountNumber: parseText(input, 'account_number', { max: 40 }),
      password: parsePassword(input),
      ip,
    });
    if (result.kind === 'pending') {
      return {
        status: 202,
        body: {
          status: 'PENDING',
          login_request_id: result.loginRequestId,
          poll_token: result.pollToken,
          expires_at: result.expiresAt,
        },
      };
    }
    const user = db.prepare('SELECT id, name, email, role, two_factor_enabled FROM users WHERE id = ?').get(result.userId);
    return {
      status: 200,
      body: {
        session_token: result.token,
        expires_at: result.expiresAt,
        user: publicUser({ ...user, two_factor_enabled: user.two_factor_enabled === 1 }),
      },
    };
  });

  // The browser that logged in asks whether its request was approved. No session needed,
  // the poll token it received at login is the proof.
  router.add('POST', '/auth/login-requests/:id/poll', ({ params, body }) => {
    const input = requireObject(body);
    const pollToken = parseText(input, 'poll_token', { max: 200 });
    const result = pollLoginRequest(db, parseId(params.id), pollToken);
    const out = { status: result.status };
    if (result.token) {
      out.session_token = result.token;
      out.expires_at = result.sessionExpiresAt;
    }
    return { status: 200, body: out };
  });

  // FR-7.2. The user approves or denies from a session that is already open.
  router.add('GET', '/auth/login-requests', ({ headers }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: { login_requests: listPendingLoginRequests(db, user.id) } };
  });

  router.add('POST', '/auth/login-requests/:id/approve', ({ headers, params }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: decideLoginRequest(db, { userId: user.id, id: parseId(params.id), approve: true }) };
  });

  router.add('POST', '/auth/login-requests/:id/deny', ({ headers, params }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: decideLoginRequest(db, { userId: user.id, id: parseId(params.id), approve: false }) };
  });

  router.add('POST', '/auth/two-factor', ({ headers, body }) => {
    const user = requireUser(db, headers);
    const input = requireObject(body);
    if (typeof input.enabled !== 'boolean') throw new HttpError(400, 'VALIDATION_ERROR', 'enabled must be true or false');
    setTwoFactor(db, user.id, input.enabled);
    return { status: 200, body: { two_factor_enabled: input.enabled } };
  });

  router.add('GET', '/auth/me', ({ headers }) => {
    return { status: 200, body: publicUser(requireUser(db, headers)) };
  });

  router.add('POST', '/auth/logout', ({ headers }) => {
    requireUser(db, headers);
    logout(db, bearerToken(headers));
    return { status: 200, body: { status: 'logged_out' } };
  });
}
