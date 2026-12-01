import { HttpError } from '../http/errors.js';
import { requireAdmin } from '../http/auth.js';
import { parseEmail, parseId, parseLimit, parseText, requireObject } from '../http/validate.js';
import { writeAudit } from '../services/auth.js';
import { createUser, getUser, listUsers } from '../services/users.js';

// These routes are for administrator (NF-9, NFR-10), a person registers with POST /auth/register,
// and the administrator console uses GET /admin/users, both checks are made on the server
export function registerUserRoutes(router, db) {
    // Creates a user without a password, that user cannot log in until a password is set
    router.add('POST', '/users', ({ headers, body }) => {
        const admin = requireAdmin(db, headers);
        const input = requireObject(body);
        const user = createUser(db, {
            name: parseText(input, 'name', { max: 100 }),
            email: parseEmail(input),
        });
        writeAudit(db, { event: 'ADMIN_USER_CREATED', actorUserId: admin.id, subject: `user ${user.id}` });
        return { status: 201, body: user};
    });

    router.add('GET', '/users', ({ headers, query }) => {
        requireAdmin(db, headers);
        const limit = parseLimit(query, { fallback: 100, max: 500 });
        return { status: 200, body: { users: listUsers(db, { limit }) } };
    });

    router.add('GET', '/users/:id', ({ headers, params }) => {
        requireAdmin(db, headers);
        const user = getUser(db, parseId(params.id));
        if (!user) throw new HttpError(404, 'USER_NOT_FOUND', 'No user with this id');
        return { status: 200, body: user };
    });
}
