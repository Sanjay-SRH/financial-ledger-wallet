import { HttpError } from '../http/errors.js';
import {
    parseAmountMinor,
    parseCurrency,
    parseId,
    parseLimit,
    parseOptionalId,
    requireObject,
} from '../http/validate.js';
import { createWallet, getLedger, getWallet, listWallets } from '../services/wallets.js';

export function registerWalletRoutes(router, db) {
    router.add('POST', '/wallets', ({ body }) => {
        const input = requireObject(body);
        const userId = parseId(input.user_id, 'user_id');
        const currency = parseCurrency(input);
        const fundingMinor = input.initial_funding_minor === undefined ? null : parseAmountMinor(input.initial_funding_minor, 'initial_funding_minor');
        return { status: 201, body: createWallet(db, { userId, currency, fundingMinor }) };
    });

    router.add('GET', '/wallets', ({ query }) => {
        const limit = parselimit(query, { fallback: 100, max: 500 });
        const userId = parseOptionalId(query, 'user_id');
        return { status: 200, body: { wallets: listWallets(db, { userId, limit }) } };
    });

    router.add('GET', '/wallets/:id', ({ params }) => {
        const wallet = getWallet(db, parseId(params.id));
        if (!wallet) throw new HttpError(404, 'WALLET_NOT_FOUND', 'No wallet with this id');
        return { status: 200, body: wallet };
    });

    router.add('GET', '/wallets/:id/ledger', ({ params, query }) => {
        const id = parseId(params.id);
        const limit = parseLimit(query, { fallback: 50, max: 200 });
        const beforeId = parseOptionalId(query, 'before_id');
        return { status: 200, body: getLedger(db, id, { limit, beforeId }) };
    });
}
