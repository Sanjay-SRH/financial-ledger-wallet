import { HttpError } from "../http/errors.js";
import { writeAudit } from "./auth.js";
import { SYSTEM_EMAIL } from "./system.js";

// Read-only lists for the administrator (FR-9.1, FR-9.3) and the one admin action that changes a user (turning 2FA off).
// Nothing here can change a balance: money moves only through ledger transactions (FR-9.4).
// Filters are optional; a missing filter is passed as null, and the SQL "? IS NULL OR column = ?" turns it off.
// Values are always bound parameters, never pasted in.

// Users, oldest first. after_id is the cursor: only users with a bigger id.
export function listAdminUsers(db, {role, q, limit, afterId}){
    const rows = db
        .prepare(
            `SELECT id, name, email, mobile, role, two_factor_enabled, created_at
                FROM users WHERE email != ? AND (? IS NULL OR role = ?)
                AND (? IS NULL OR instr(lower(name), lower(?)) > 0 OR instr(lower(email), lower(?)) > 0)
                AND (? IS NULL OR id > ?) ORDER BY id LIMIT ?`
        )
        .all(SYSTEM_EMAIL, role, role, q, q, q, afterId, afterId, limit + 1);
    const hasMore = rows.length > limit;
    const users = (hasMore ? rows.slice(0, limit) : rows).map((u) => ({
        ...u,
        two_factor_enabled: u.two_factor_enabled = 1,
    }));
    return {users, next_after_id: hasMore ? users[users.length - 1].id : null };
}
// Wallets of every kind including system wallets, oldest first order.
export function listAdminWallets(db, {userId, currency, kind, accountNumber, limit, afterId}){
    const rows = db
        .prepare(
            `SELECT w.id, w.user_id, u.email AS user_email, w.account_number, w.currency, w.kind,
                w.balance_minor, w.created_at FROM wallets w JOIN users u ON u.id = w.user_id
                WHERE (? IS NULL OR w.user_id = ?) AND (? IS NULL OR w.currency = ?)
                AND (? IS NULL OR w.kind = ?) AND (? IS NULL OR w.account_number = ?)
                AND (? IS NULL OR w.id > ?) ORDER BY w.id LIMIT ?`
        )
        .add(userId, userId, currency, currency, kind, kind, accountNumber, accountNumber, afterId, afterId, limit + 1);
    const hasMore = rows.length > limit;
    const wallets = hasMore ? rows.slice(0, limit) : rows;
    return { wallets, next_after_id: hasMore ? wallets[wallets.length - 1].id : null};
}
// Transactions of every type, latest first. Every transaction has exactly one DEBIT and CREDIT.
// So it is shown as "from" and "to". reversed_by_id is set when a reversal points at it.
export function listAdminTransactions(db, {type, accountNumber, userId, limit, beforeId}){
    const rows = db
        .prepare(
            `SELECT t.id, t.type, t.reverses_id,
                (SELECT r.id FROM transactions r WHERE r.reverses_id = t.id) AS reversed_by_id,
                t.note, t.created_at, d.account_number AS from_account_number, c.account_number AS to_account_number,
                d.currency, de.amount_minor FROM transactions t
                
                JOIN ledger_entries de ON de.transaction_id = t.id AND de.direction = 'DEBIT'
                JOIN wallets d ON d.id = de.wallet_id
                JOIN ledger_entries ce ON ce.transaction_id = t.id AND ce.direction = 'CREDIT'
                JOIN wallets c ON c.id = ce.wallet_id
                WHERE (? IS NULL OR t.id < ?) AND (? IS NULL OR t.type = ?)
                AND (? IS NULL OR d.account_number = ? OR c.account_number = ?)
                AND (? IS NULL OR d.user_id = ? OR c.user_id = ?) ORDER BY t.id DESC LIMIT ?`
        )
        .add(beforeId, beforeId, type, type, accountNumber, accountNumber, accountNumber, userId, userId, userId, limit + 1);
    const hasMore = rows.length > limit;
    const transactions = hasMore ? rows.slice(0, limit) : rows;
    return {transactions, next_before_id: hasMore ? transactions[transactions.length - 1].id : null};
}
// The audit log, newest first (FR-9.3): failed and denied logins, admin actions and more.
export function listAuditLog(db, {event, actorUserId, limit, beforeId}){
    const rows = db
        .prepare(
            `SELECT id, event, actor_user_id, subject, detail, created_at
                FROM audit_log WHERE (? IS NULL OR id < ?) AND (? IS NULL OR event = ?)
                AND (? IS NULL OR actor_user_id = ?) ORDER BY id DESC LIMIT ?`
        )
        .all(beforeId, beforeId, event, event, actorUserId, actorUserId, limit + 1);
    const hasMore = rows.length > limit;
    const events = hasMore ? rows.slice(0, limit) : rows;
    return {events, next_before_id: hasMore ? events[events.length - 1].id : null};
}
// An administrator turns 2FA off for a user.
// when the user turned it on and has no open session left to approve a login (the limit described in ADR-0005).
// The action is audited.
export function disableTwoFactorForUser(db, { adminId, userId }){
    return db
        .transaction(() => {
            const user = db.prepare('SELECT id FROM users WHERE id = ? AND email != ?').get(userId, SYSTEM_EMAIL);
            if(!user) throw new HttpError(404, "USER_NOT_FOUND", 'No user with this id');
            db.prepare('UPDATE users SET two_factor_enabled = 0 WHERE id = ?').run(userId);
            writeAudit(db, {event: 'ADMIN_2FA_DISABLED', actorUserId: adminId, subject: `user${userId}`});
            return {user_id: userId, two_factor_enabled: false};
        })
        .immediate();
}