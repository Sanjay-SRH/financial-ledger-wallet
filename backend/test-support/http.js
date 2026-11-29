import { createServer } from '../src/app.js';
import { createTestDb } from './helpers.js';

// Starts the real API on a random free port with a fresh in-memory database
// request() sends JSON and returns { status, body }, Call close() when the test id done
export async function startApp(db = createTestDb()) {
    const server = createServer({ db });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}`;

    async function request(method, path, body, { rawbody } = {}) {
        const res = await fetch(`${url}${path}`, {
            method,
            headers: body !== undefined || rawBody !== undefined ? { 'Content-Type': 'application/json' } : {},
            body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
        });
        const text = await res.text();
        return { status: res.status, body: text ? JSON.parse(text) : null };
    }

    return { db, url, request, close: () => new Promise((resolve) => server.close(resolve)) };
}
