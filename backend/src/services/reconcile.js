import { writeAudit } from "./auth.js";
// checks that the books are consistent (FR-5). It only READS the ledger and the balances, and it never repairs anything.
// A mismatch is reported and a person decides what to do.
// 1. all credits together equal all debits together (FR-5.1).
// 2. every wallet's stored balance equals credits minus debits of its ledger entries (FR-5.2).
// 3. every single transaction balances too (extra check, it shows WHICH transaction is wrong).
// The read runs in one transaction, so it sees one consistent snapshot even while transfers happen.
export function reconcileLedger(db, {adminId}){
    const report = db.transaction(() => {
        const totals = db
            .prepare(
                `SELECT COUNT(*) AS ledger_entries,
                    COALESCE(SUM(CASE direction WHEN 'CREDIT' THEN amount_minor ELSE 0 END), 0) AS total_credits_minor,
                    COALESCE(SUM(CASE direction WHEN 'DEBIT' THEN amount_minor ELSE 0 END), 0) AS total_debits_minor
                FROM ledger_entries`
            )
            .get();
        const transactions = db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n;

        const wallets = db
            .prepare(
                `SELECT w.id AS wallet_id, w.account_number, w.balance_minor AS stored_balance_minor,
                    COALESCE(SUM(CASE le.direction WHEN 'CREDIT' THEN le.amount_minor ELSE -le.amount_minor END), 0)
                    AS ledger_balance_minor FROM wallets w LEFT JOIN ledger_entries le ON le.wallet_id = w.id
                GROUP BY w.id ORDER BY w.id`
            )
            .all();
        const walletMismatches = wallets
            .filter((w) => w.stored_balance_minor !== w.ledger_balance_minor)
            .map((w) => ({ ...w, difference_minor: w.stored_balance_minor - w.ledger_balance_minor }));
        const unbalancedTransactions = db
            .prepare(
                `SELECT transaction_id, SUM(CASE direction WHEN 'CREDIT' THEN amount_minor ELSE 0 END)
                AS credits_minor, SUM(CASE direction WHEN 'DEBIT' THEN amount_minor ELSE 0 END) 
                AS debits_minor FROM ledger_entries GROUP BY transaction_id
                HAVING credits_minor != debits_minor ORDER BY transaction_id`
            )
            .all();
        const ledgerBalanced = totals.total_credits_minor === totals.total_debits_minor;
        const pass = ledgerBalanced && walletMismatches.length === 0 && unbalancedTransactions.length === 0;

        return{
            status: pass ? 'PASS' : 'FAIL',
            checked_at: new Date().toISOString(),
            totals: {
                transactions,
                ledger_entries: totals.ledger_entries,
                wallets: wallets.length,
                total_credits_minor: totals.total_credits_minor,
                total_debits_minor: totals.total_debits_minor
            },
            ledger_balanced: ledgerBalanced,
            wallet_mismatches: walletMismatches,
            unbalanced_transactions: unbalancedTransactions
        };
    })();
    // Running the check is an administrator action, so it is recorded (FR-9.5).
    writeAudit(db, {
        event: 'ADMIN_RECONCILE',
        actorUserId: adminId,
        detail: `${report.status}: ${report.wallet_mismatches.length} wallet mismatch(es), ${report.unbalanced_transactions.length} unbalanced transaction(s)`
    });
    return report;
}