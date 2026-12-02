import { useState } from 'react';
import { adminReconcile } from '../../api/client.js';
import { useAuth } from '../../auth.jsx';
import Alert from '../../components/Alert.jsx';
import { friendlyMessage } from '../../lib/errors.js';
import { formatDate } from '../../lib/format.js';

// FR-5: check that every stored balance equals the sum of its ledger entries and that credits equal
// debits. The check only reads: it never repairs anything. Amounts here are in minor units because
// the totals mix currencies.
export default function Reconcile() {
    const { token, sessionEnded } = useAuth();
    const [report, setReport] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function run() {
        setBusy(true);
        setError('');
        try {
            setReport(await adminReconcile(token));
        } catch (err) {
            if (!sessionEnded(err)) setError(friendlyMessage(err));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="card">
            <h3>Reconciliation</h3>
            <p>Checks the whole ledger. Running it is written to the audit log.</p>
            <p className="actions">
                <button type="button" onClick={run} disabled={busy}>
                    {busy ? 'Checking...' : 'Run reconciliation'}
                </button>
            </p>
            <Alert>{error}</Alert>
            {report && (
                <div aria-live="polite">
                    <p className="big" data-testid="result" data-result={report.status}>
                        {report.status}
                    </p>
                    <p className="muted">Checked {formatDate(report.checked_at)}</p>
                    <ul>
                        <li>Transactions: {report.totals.transactions}</li>
                        <li>Ledger entries: {report.totals.ledger_entries}</li>
                        <li>Wallets: {report.totals.wallets}</li>
                        <li>Total credits (minor units): {report.totals.total_credits_minor}</li>
                        <li>Total debits (minor units): {report.totals.total_debits_minor}</li>
                        <li>Credits equal debits: {report.ledger_balanced ? 'yes' : 'NO'}</li>
                    </ul>
                    {report.wallet_mismatches.length > 0 && (
                        <>
                            <h4>Wallets whose balance differs from the ledger</h4>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Account</th>
                                        <th className="num">Stored</th>
                                        <th className="num">Ledger</th>
                                        <th className="num">Difference</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.wallet_mismatches.map((w) => (
                                        <tr key={w.wallet_id}>
                                            <td>{w.account_number}</td>
                                            <td className="num">{w.stored_balance_minor}</td>
                                            <td className="num">{w.ledger_balance_minor}</td>
                                            <td className="num">{w.difference_minor}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    )}
                    {report.unbalanced_transactions.length > 0 && (
                        <>
                            <h4>Transactions whose credits differ from their debits</h4>
                            <table>
                                <thead>
                                    <tr>
                                        <th>Transaction</th>
                                        <th className="num">Credits</th>
                                        <th className="num">Debits</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.unbalanced_transactions.map((t) => (
                                        <tr key={t.transaction_id}>
                                            <td>{t.transaction_id}</td>
                                            <td className="num">{t.credits_minor}</td>
                                            <td className="num">{t.debits_minor}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}