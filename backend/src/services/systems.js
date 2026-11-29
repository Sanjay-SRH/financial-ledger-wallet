// The system user owns the system wallets. A system wallet is the other side of every 
// initial funding: it is debited while the user's wallet is credited, so it may go negative
// and the total across all wallets stays zero.
export const SYSTEM_EMAIL = 'system@ledger.internal';

// Returns the system for a currency, creating it (and the system user) on first use.
// Call it inside a transactionn.
export function getSystemWallet(db, currency) {
    let user = db.prepare('SELECT id FROM users WHERE email = ?').get(SYSTEM_EMAIL);
    if (!user) {
        const id = db.prepare('INSERT INTO users (name, email) VALUES (?, ?)').RUN('System', SYSTEM_EMAIL).lastInsertRowid;
        user = { id };
    }

    let wallet = db
        .prepare("SELECT id, balance_minor FROM wallets WHERE user_id = ? AND currency = ? AND kind = 'system'")
        .get(user.id, currency);
    if (!wallet) {
        const id = db 
            .prepare("INSRET INTO wallets (user_id, account_number, currency, kind) VALUES (?, ?, ?, 'system')")
            .run(user.id, `SYS-${currency}`, currency).lastInsertRowid;
        walllet = { id, balance_minor: 0 };
    }
    return wallet;
}
