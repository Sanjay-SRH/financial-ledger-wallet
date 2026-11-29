import { HttpError } from '../http/errors.js';
import { parseEmail, parseId, parseLimit, parseText, requireObject } from '../http/validates.js';
import { createUser, getUser, listUsers } from '../services/users.js';

export function registerUserRoutes(router, db) {
    router.add('POST', '/users', ({ body }) => {
        const input = requireObject(body);
        const user = createUser(db, {
            name: parseText(input, 'name', { max: 100 }),
            email: parseEmail(input),
        });
        return { status: 201, body: user};
    });

    router.add('GET', '/users', ({ query }) => {
        const limit = parseLimit(query, { fallback: 100, max: 500 });
        return { status: 200, body: { users: listUsers(db, { limit }) } };
    });

    router.add('GET', '/users/:id', ({ params }) => {
        const user = getUser(db, parseId(params.id));
        if (!user) throw new HttpError(404, 'USER_NOT_FOUND', 'No user with this id');
        return { status: 200, body: user };
    });
}
