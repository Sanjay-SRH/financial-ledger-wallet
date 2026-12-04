const LINKS = [
    ['/admin', 'Reconciliation'],
    ['/admin/users', 'Users'],
    ['/admin/wallets', 'Wallets'],
    ['/admin/transactions', 'transactions'],
    ['/admin/requests', 'Login requests'],
    ['/admin/audit', 'Audit log']
];

// The frame around every admin page: a title and a menu of the admin pages.
// Nothing here edits a balance or a ledger entry (FR-9.4): money moves only through funding and reversals.

export default function AdminLayout({ path, children }){
    return(
        <section>
            <h2>Admin console</h2>
            <nav className="subnav" aria-label="Admin">
                {LINKS.map(([to, label]) => (
                    <a key={to} href={`#${to}`} aria-current={path === to ? 'page' : undefined}>
                        {label}
                    </a>
                ))}
            </nav>
            {children}
        </section>
    );
}