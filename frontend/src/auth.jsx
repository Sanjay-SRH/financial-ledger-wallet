import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import * as api from './api/client.js';
import { clearSession, loadSession, saveSession } from './lib/session.js';

const AuthContext = createContext(null);

// Keeps who is logged in. Pages read it with useAuth().
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => loadSession());
  const [notice, setNotice] = useState('');

  const signIn = useCallback((next) => {
    saveSession(next);
    setNotice('');
    setSession(next);
  }, []);

  // Ends the session on the server (best effort) and on this device.
  const signOut = useCallback(
    async (message = '') => {
      const token = session?.token;
      clearSession();
      setSession(null);
      setNotice(message);
      if (token) await api.logout(token).catch(() => {});
    },
    [session],
  );

  // Pages call this with every error. A 401 means the session ended (expired or logged out elsewhere):
  // the user is sent to the login page. It returns true when it handled the error.
  const sessionEnded = useCallback(
    (err) => {
      if (err?.status !== 401) return false;
      clearSession();
      setSession(null);
      setNotice('Your session ended. Please log in again.');
      return true;
    },
    [],
  );

  const value = useMemo(
    () => ({ token: session?.token ?? null, user: session?.user ?? null, notice, signIn, signOut, sessionEnded, setUser: (user) => signIn({ ...session, user }) }),
    [session, notice, signIn, signOut, sessionEnded],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
