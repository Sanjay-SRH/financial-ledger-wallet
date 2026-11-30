import { HttpError } from '../http/errors.js';
import { requireUser } from '../http/auth.js';
import { parseAmountMinor, parseId, parseText, requireObject } from '../http/validate.js';
import { createTransfer, getTransfer } from '../services/transfers.js';

const MAX_KEY_LENGTH = 255;

// The Idempotency-Key header (FR-2.1): required, 1 to 255 printable characters without spaces
// Clients should send a random UUID for each transfer they mean to make

function parseIdempontencyKey(headers) {
    const raw = headers['idempotency-key'];
    const key = typeof raw === 'string' ? raw.trim() : '';
    if (key === '') {
        throw new HttpError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'The Idempotency-Key headersis required');
    }
    if (key.length > MAX_KEY_LENGTH || !/^[\x21-\x7E]+$/.test(key)) {
        throw new HttpError(
            400,
            'VALIDATION_ERROR',
            'Idempotency-Key must be 1 to ${MAX-KEY-LENGTH} visible characters without spaces',
        );
    }
    return key;
}

export function registerTransferRoutes(router, db) {
    
  // FR-2 and FR-3. Header: Idempotency-Key. Body: from_account_number (one of the user's own
  // wallets), to_account_number, amount_minor, optional note.
  router.add('POST', '/transfers', ({ headers, body }) => {
    const user = requireUser(db, headers);
    const idempotencyKey = parseIdempotencyKey(headers);
    const input = requireObject(body);
    const transfer = {
      userId: user.id,
      idempotencyKey,
      fromAccountNumber: parseText(input, 'from_account_number', { max: 40 }),
      toAccountNumber: parseText(input, 'to_account_number', { max: 40 }),
      amountMinor: parseAmountMinor(input.amount_minor, 'amount_minor'),
      note: input.note === undefined || input.note === null ? null : parseText(input, 'note', { max: 200 }),
    };
    return createTransfer(db, transfer);
  });

  router.add('GET', '/transfers/:id', ({ headers, params }) => {
    const user = requireUser(db, headers);
    return { status: 200, body: getTransfer(db, { userId: user.id, role: user.role, id: parseId(params.id) }) };
  });
}