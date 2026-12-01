import { HttpError } from "../http/errors.js";
import { writeAudit } from "./auth.js";

// The reversal as the API shows it. It runs the other way round:
// The money goes from the receiver of the original txn back to its sender.
function reversalView(db, transactionId){
    const transaction = db
        .prepare('SELECT id, reverses_id, note, created_at FROM transactions WHERE id = ?')
        .get(transactionId);
    const entries = db
        .prepare(
            `SELECT le.direction, le.amount_minor, w.account_number, w.currency
                FROM ledger_entries le JOIN wallets w ON w.id = le.wallet_id
                WHERE le.transaction_id = ?`
        )
        .all(transactionId);
    const debit = entries.find((e) => e.direction === 'DEBIT');
    const credit = entries.find((e) => e.direction === 'CREDIT');
    return {
        id: transaction.id,
        type: 'reversal',
        reverses_id: transaction.reverses_id,
        from_account_number: debit.account_number,
        to_account_number: credit.account_number,
        currency: debit.currency,
        amount_minor: debit.amount_minor,
        note: transaction.note,
        created_at: transaction.created_at
    };
}
// Reverses a transfer (FR-4.2, FR-4.3, ADR-0003). The original rows are never touched, it points at the original through reverses_id.
// Rules: the transfer must exist, it may be reversed only once, and the receiver must still hold the money.
// Everything runs in one BEGIN IMMEDIATE transaction, so two administrators who reverse the same transfer at the same time get one reversal and one 409.
// adminId is the administrator doing it; the action is written to the audit log (FR-9.5).
export function reverseTransfer(db, {adminId, transferId, note = null}){
    const run = db.transaction(() => {
        const original = db.prepare("SELECT id FROM transactions WHERE id = ? AND type = 'transfer'").get(transferId);
        if(!original) throw new HttpError(404, 'TRANSFER_NOT_FOUND', 'No transfer with this id');
        if(db.prepare('SELECT 1 FROM transactions WHERE reverses_id = ?').get(transferId)){
            throw new HttpError(409, 'ALREADY_REVERSED', 'This transfer has been already reversed');
        }

        const entries = db
            .prepare('SELECT direction, wallet_id, amount_minor FROM ledger_entries WHERE transaction_id = ?')
            .all(transferId);
        const debit = entries.find((e) => e.direction === 'DEBIT');
        const credit = entries.find((e) => e.direction === 'CREDIT');
        const amount = debit.amount_minor;
        // The original sender gets the money back, the original receiver gives it up.
        const sender = db.prepare('SELECT id, balance_minor FROM wallets WHERE id = ?').get(debit.wallet_id);
        const receiver = db.prepare('SELECT id, balance_minor FROM wallets WHERE id = ?').get(credit.wallet_id);
        // Read inside the transaction, after the write lock is held.
        if(receiver.balance_minor < amount){
            throw new HttpError(422, 'INSUFFICIENT_FUNDS', 'The receiver no longer has enough money to give this transfer back');
        }
        if(sender.balance_minor + amount > Number.MAX_SAFE_INTEGER){
            throw new HttpError(422, 'LIMIT_EXCEEDED', 'The sender wallet cannot hold this amount');
        }
        const reversalId = db
            .prepare("INSERT INTO transactions (type, reverses_id, note) VALUES ('reversal', ?, ?)")
            .run(transferId, note ?? `Reversal of transfer ${transferId}`).lastInsertRowid;
        const addEntry = db.prepare(
            'INSERT INTO ledger_entries (transaction_id, wallet_id, direction, amount_minor) VALUES (?, ?, ?, ?)',
        );
        addEntry.run(reversalId, receiver.id, 'DEBIT', amount);
        addEntry.run(reversalId, sender.id, 'CREDIT', amount);
        db.prepare('UPDATE wallets SET balance_minor = balance_minor - ? WHERE id = ?').run(amount, receiver.id);
        db.prepare('UPDATE wallets SET balance_minor = balance_minor + ? WHERE id = ?').run(amount, sender.id);

        writeAudit(db, {
            event: 'TRANSFER_REVERSED',
            actorUserId: adminId,
            subject: `transfer ${transferId}`,
            detail: `reversal ${reversalId}`
        });
        return reversalView(db, reversalId);
    });

    try{
        return {
            status: 201,
            body: run.immediate()
        };
    }
    catch(err){
        if(err?.code === 'SQLITE_BUSY'){
            throw new HttpError(503, 'DATABASE_BUSY', 'The server is busy. Try again');
        }
        throw err;
    }
}