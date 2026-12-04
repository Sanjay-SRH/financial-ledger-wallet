import { HttpError, errorBody } from './errors.js';

const MAX_BODY_BYTES = 1024 * 1024; // Maximum request body size of 1MB
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']); // HTTP methods for which the server should read a request body.

// Converts a JS object to JSON and sends it as an HTTP response with the given status code.
function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

// Sends plain text such as a CSV file. extraHeaders can add Content-Disposition for a download.
function sendText(res, status, text, contentType, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(text),
    ...extraHeaders,
  });
  res.end(text);
}
// Reads and parses a JSON request body. Returns undefined when the body is empty.
async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  // Reads the incoming request body in chunks
  for await (const chunk of req){
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      // throws payload too large error if body size exceeds MAX_BODY_BYTES.
      throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    }
    chunks.push(chunk);
  }
  if(size === 0) return undefined;
  try{
    // Combines the chunks and parses them as JSON.
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  catch{
    throw new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
}

// Creates a custom router to manage HTTP routes without using an external routing library like Express.
// Maintains a routes array that stores registered routes, their HTTP methods, URL patterns and handler functions.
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
        try {
          params[key] = decodeURIComponent(found[i + 1]);
        } catch {
          throw new HttpError(400, 'BAD_REQUEST', 'The address contains a broken % sequence');
        }
      });
      return { route, params };
    }
    return null;
  }

  async function handle(req, res) {
    try{
      let url;
      try {
        url = new URL(req.url, 'http://localhost');
      } catch {
        throw new HttpError(400, 'BAD_REQUEST', 'The address is not valid');
      }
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
        ip: req.socket?.remoteAddress ?? 'unknown',
      });
      if (result.text !== undefined) {
        sendText(res, result.status ?? 200, result.text, result.contentType ?? 'text/plain; charset=utf-8', result.headers);
      } else {
        sendJson(res, result.status ?? 200, result.body);
      }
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
