import { useEffect } from 'react';
import { AuthProvider, useAuth } from './auth.jsx';
import { navigate, resolveRoute, useHashPath } from './lib/route.js';
import Dashboard from './pages/Dashboard.jsx';
import History from './pages/History.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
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
  '/security': Security,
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
  const route = resolveRoute(path, Boolean(user));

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
            <button type="button" className="link" onClick={async () => { await signOut(); navigate('/login'); }}>
              Log out
            </button>
          </nav>
        )}
      </header>
      <main>
        {Page ? (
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
      <Shell />
    </AuthProvider>
  );
}
