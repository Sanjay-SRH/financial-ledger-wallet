// Every failure is returned in one shape:
//   { "error": { "code": "INSUFFICIENT_FUNDS", "message": "..." } }

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function errorBody(code, message) {
  return { error: { code, message } };
}
