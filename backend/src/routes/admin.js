import { requireAdmin } from '../http/auth.js'
import {
    fail, 
    parseCurrency,
    parseAmountMinor, 
    parseId,
    parseLimit, 
    parseOptionalId, 
    parseText, 
    requireObject
} from '../http/validate.js'
import { decideLoginRequest, listAllPendingLoginRequests } from '../services/auth.js'
import { reverseTransfer} from '../services/reversals.js'
import { fundExistingWallet } from '../services/wallets.js'
import { reconcileLedger } from '../services/reconcile.js'
import {
    disableTwoFactorForUser, 
    listAdminTransactions, 
    listAdminUsers,
    listAdminWallets, 
    listAuditLog
} from '../services/admin.js'

// An optional query value that must be one of a fixed set, or null when absent.
function parseOptionalChoice(query, name, allowed){
    const raw = query.get(name);
    if(raw == null) return null;
    if(!allowed.includes(raw)) return fail(`${name} must be one of: ${allowed.join(', ')}`);
    return raw;
}

// An optional text value from the query string (trimmed), or null when absent or empty.
function parseOptionalText(query, name, max){
    const raw = query.get(name);
    if(raw == null || raw.trim() === '') return null;
    const text = raw.trim();
    if(text.length > max) return fail(`${name} must be at most ${max} characters`);
    return text;
}

// Every router here starts with requireAdmin: 401 without a session, 403 for a normal user (NFR-9).
// There is deliberately no route that edits a balance (FR-9.4).
export function registerAdminRoutes(router, db){
    // FR-4.2, FR-4.3. Body (optional): {"note": "why"}.
    router.add('POST', '/transfers/:id/reverse', ({ headers, params, body }) => {
        const admin = requireAdmin(db, headers);
        const transferId = parseId(params.id);
        let note = null;
        if(body !== undefined){
            const input = requireObject(body);
            if(input.note !== undefined && input.note !== null) note = parseText(input, 'note', {max: 200});
        }
        return reverseTransfer(db, { adminId: admin.id, transferId, note });
    });

    // FR-5. Read only check of the books; it never repairs data/
    router.add('GET', '/admin/reconcile', ({ headers }) => {
        const admin = requireAdmin(db, headers);
        return {status: 200, body: reconcileLedger(db, {adminId: admin.id }) };
    });

    // FR-9.1
    router.add('GET', '/admin/users', ({ headers, query }) => {
        requireAdmin(db, headers);
        return{
            status: 200,
            body: listAdminUsers(db, {
                role: parseOptionalChoice(query, 'role', ['user', 'admin']),
                q: parseOptionalText(query, 'q', 100),
                limit: parseLimit(query, { fallback:100, max: 500}),
                afterId: parseOptionalId(query, 'after_id')
            })
        };
    });

    router.add('GET', '/admin/wallets', ({ headers, query }) => {
        requireAdmin(db, headers);
        const currency = query.get('currency') === null ? null : parseCurrency({currency: query.get('currency')});
        return {
            status: 200,
            body: listAdminWallets(db, {
                userId: parseOptionalId(query, 'user_id'),
                currency,
                kind: parseOptionalChoice(query, 'kind', ['user', 'system']),
                accountNumber: parseOptionalText(query, 'account_number', 40),
                limit: parseLimit(query, {fallback: 100, max: 500 }),
                afterId: parseOptionalId(query, 'after_id')
            })
        };
    });

    router.add('GET', '/admin/transactions', ({ headers, query }) => {
        requireAdmin(db, headers);
        return {
            status: 200,
            body: listAdminTransactions(db, {
                type: parseOptionalChoice(query, 'type', ['transfer', 'reversal', 'initial_funding']),
                userId: parseOptionalId(query, 'user_id'),
                accountNumber: parseOptionalText(query, 'account_number', 40),
                limit: parseLimit(query, {fallback: 50, max: 200 }),
                beforeId: parseOptionalId(query, 'before_id')
            })
        };
    });

    // FR-9.3
    router.add('GET', '/admin/audit-log', ({ headers, query }) => {
        requireAdmin(db, headers);
        return {
            status: 200,
            body: listAuditLog(db, {
                event: parseOptionalText(query, 'event', 60),
                actorUserId: parseOptionalId(query, 'actor_user_id'),
                limit: parseLimit(query, {fallback: 100, max: 500 }),
                beforeId: parseOptionalId(query, 'before_id')
            })
        };
    });

    // FR-9.2: pending login requests of all users, and the decision on one of them.
    router.add('GET', '/admin/login-requests', ({ headers }) => {
        requireAdmin(db, headers);
        return {
            status: 200,
            body: {
                login_requests: listAllPendingLoginRequests(db)
            }
        };
    });

    router.add('POST', '/admin/login-requests/:id/approve', ({ headers, params }) => {
        const admin = requireAdmin(db, headers);
        return {
            status: 200,
            body: decideLoginRequest(db, {userId: null, id: parseId(params.id), approve: true, adminId: admin.id})
        };
    });

    router.add('POST', '/admin/login-requests/:id/deny', ({ headers, params }) => {
        const admin = requireAdmin(db, headers);
        return {
            status: 200,
            body: decideLoginRequest(db, {userId: null, id: parseId(params.id), approve: false, adminId: admin.id})
        };
    });

    // FR-1.4, FR-9.4: add money to a wallet through a ledger transaction from the system wallet
    router.add('POST', '/admin/wallets/:id/fund',  ({ headers, params, body }) => {
        const admin = requireAdmin(db, headers);
        const walletId = parseId(params.id);
        const input = requireObject(body);
        const amountMinor = parseAmountMinor(input.amount_minor, 'amount_minor');
        return { status: 201, body: fundExistingWallet(db,  { adminId: admin.id, walletId, amountMinor }) };
    });

    // The way out of the 2FA limit in ADR-0005.
    router.add('POST', '/admin/users/:id/disable-two-factor', ({ headers, params }) => {
        const admin = requireAdmin(db, headers);
        return {
            status: 200,
            body: disableTwoFactorForUser(db, {adminId: admin.id, userId: parseId(params.id)})
        };
    });
}