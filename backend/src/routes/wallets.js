import { HttpError } from '../http/errors.js';
import { requireAdmin, requireUser } from '../http/auth.js';
import {
    parseAmountMinor,
    parseCurrency,
    parseId,
    parseLimit,
    parseOptionalId,
    requireObject,
} from '../http/validate.js';
import { createWallet, createWalletAs, getLedger, getWallet, listWallets } from '../services/wallets.js';

// Wallet routes, a logged-in user can create their own wallet (POST /wallets) and reads their wallets
// and history through the /me/... routes, everything else here is for administrator (NFR-9, NFR-10)
export function registerWalletRoutes(router, db) {
    // Body: currency, and for administrator optionally user_id and initial_funding_minor
    router.add('POST', '/wallets', ({ headers, body }) => {
        const actor = requireUser(db, headers);
        const input = requireObject(body);
        const userId = input.user_id === undefined ? null : parseId(input.user_id, 'user_id');
        const currency = parseCurrency(input);
        const fundingMinor = input.initial_funding_minor === undefined ? null : parseAmountMinor(input.initial_funding_minor, 'initial_funding_minor');
        return { status: 201, body: createWalletAs(db, { actor, userId, currency, fundingMinor }) };
    });

    router.add('GET', '/wallets', ({ headers, query }) => {
        requireAdmin(db, headers);
        const limit = parseLimit(query, { fallback: 100, max: 500 });
        const userId = parseOptionalId(query, 'user_id');
        return { status: 200, body: { wallets: listWallets(db, { userId, limit }) } };
    });

    router.add('GET', '/wallets/:id', ({ headers, params }) => {
        requireAdmin(db, headers);
        const wallet = getWallet(db, parseId(params.id));
        if (!wallet) throw new HttpError(404, 'WALLET_NOT_FOUND', 'No wallet with this id');
        return { status: 200, body: wallet };
    });

    router.add('GET', '/wallets/:id/ledger', ({ headers, params, query }) => {
        requireAdmin(db, headers);
        const id = parseId(params.id);
        const limit = parseLimit(query, { fallback: 50, max: 200 });
        const beforeId = parseOptionalId(query, 'before_id');
        return { status: 200, body: getLedger(db, id, { limit, beforeId }) };
    });
}
