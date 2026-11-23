import { HttpError, errorBody } from './errors.js';

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

// Reads and parses a JSON request body. Returns undefined when the body is empty.
async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    }
    chunks.push(chunk);
  }
  if (size === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
}

// A tiny router: router.add('GET', '/wallets/:id', handler).
// A handler receives { params, query, body, headers } and returns { status, body }.
// Throw HttpError from a handler to return an error response.
export function createRouter() {
  const routes = [];

  function add(method, pattern, handler) {
    const keys = [];
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const source = escaped.replace(/:([A-Za-z_]+)/g, (_, key) => {
      keys.push(key);
      return '([^/]+)';
    });
    routes.push({ method, regex: new RegExp(`^${source}/?$`), keys, handler });
  }

  function match(method, pathname) {
    for (const route of routes) {
      if (route.method !== method) continue;
      const found = route.regex.exec(pathname);
      if (!found) continue;
      const params = {};
      route.keys.forEach((key, i) => {
        params[key] = decodeURIComponent(found[i + 1]);
      });
      return { route, params };
    }
    return null;
  }

  async function handle(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const matched = match(req.method, url.pathname);
      if (!matched) {
        throw new HttpError(404, 'NOT_FOUND', `No route for ${req.method} ${url.pathname}`);
      }
      const body = BODY_METHODS.has(req.method) ? await readJsonBody(req) : undefined;
      const result = await matched.route.handler({
        params: matched.params,
        query: url.searchParams,
        body,
        headers: req.headers,
      });
      sendJson(res, result.status ?? 200, result.body);
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, errorBody(err.code, err.message));
      } else {
        console.error(err);
        sendJson(res, 500, errorBody('INTERNAL_ERROR', 'Internal server error'));
      }
    }
  }

  return { add, handle };
}
