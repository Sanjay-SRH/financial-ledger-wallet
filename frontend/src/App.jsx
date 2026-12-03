import { useEffect } from 'react';
import { AuthProvider, useAuth } from './auth.jsx';
import NotificationBell from './components/NotificationBell.jsx';
import { NotificationsProvider } from './lib/notifications.jsx';
import { navigate, resolveRoute, useHashPath } from './lib/route.js';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import AuditLog from './pages/admin/AuditLog.jsx';
import Reconcile from './pages/admin/Reconcile.jsx';
import Requests from './pages/admin/Requests.jsx';
import Transactions from './pages/admin/Transactions.jsx';
import Users from './pages/admin/Users.jsx';
import Wallets from './pages/admin/Wallets.jsx';
import Dashboard from './pages/Dashboard.jsx';
import History from './pages/History.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Notifications from './pages/Notifications.jsx';
import Register from './pages/Register.jsx';
import Security from './pages/Security.jsx';
import Transfer from './pages/Transfer.jsx';

const PAGES = {
  '/': Home,
  '/register': Register,
  '/login': Login,
  '/dashboard': Dashboard,
  '/transfer': Transfer,
  '/history': History,
  '/notifications': Notifications,
  '/security': Security,
  '/admin': Reconcile,
  '/admin/users': Users,
  '/admin/wallets': Wallets,
  '/admin/transactions': Transactions,
  '/admin/requests': Requests,
  '/admin/audit': AuditLog,
};

const NAV = [
  ['/dashboard', 'Dashboard'],
  ['/transfer', 'Send money'],
  ['/history', 'History'],
  ['/security', 'Security'],
];

function Shell() {
  const { user, signOut } = useAuth();
  const path = useHashPath();
  const isAdmin = user?.role === 'admin';
  const route = resolveRoute(path, Boolean(user), isAdmin);

  // A redirect changes the address too, so the address always shows the page that is open.
  useEffect(() => {
    if (route !== 'notfound' && route !== path) navigate(route);
  }, [route, path]);
  const Page = PAGES[route];

  return (
    <div className="app">
      <header className="app-header">
        <h1>Ledger Wallet</h1>
        {user && (
          <nav aria-label="Main">
            {NAV.map(([to, label]) => (
              <a key={to} href={`#${to}`} aria-current={route === to ? 'page' : undefined}>
                {label}
              </a>
            ))}
            <NotificationBell current={route === '/notifications'} />
            {isAdmin && (
              <a href="#/admin" aria-current={route.startsWith('/admin') ? 'page' : undefined}>
                Admin
              </a>
            )}
            <button type="button" className="link" onClick={async () => { await signOut(); navigate('/login'); }}>
              Log out
            </button>
          </nav>
        )}
      </header>
      <main>
        {Page && route.startsWith('/admin') ? (
          <AdminLayout path={route}>
            <Page />
          </AdminLayout>
        ) : Page ? (
          <Page />
        ) : (
          <section className="card">
            <h2>Page not found</h2>
            <p><a href="#/">Back to the start</a></p>
          </section>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NotificationsProvider>
        <Shell />
      </NotificationsProvider>
    </AuthProvider>
  );
}
