// The login is kept in sessionStorage, so a page reload keeps the user logged in and closing the tab
// logs them out, Storage can be missing or blocked (private windows), so every call is guarded and
// the app works without it.

const KEY = 'ledger-session';

export function loadSession() {
    try {
        const saved = JSON.parse(window.sessionStorage.getItem(KEY));
        if (saved && typeof saved.token === 'string' && saved.user) return saved;
    } catch {
        // no storage or broken value: act as logged out
    }
    return null;
}

export function saveSession(session) {
    try {
        window.sessionStorage.setItem(KEY, JSON.stringify(session));
    } catch {
        // storage unavailable: the user stays logged in until the page is reloaded
    }
}

export function clearSession() {
    try {
        window.sessionStorage.removeItem(KEY);
    } catch {
        //nothing to clear
    }
}
