import { useEffect, useState } from 'react';

// a very small router based on the part of the address after "#", for example /#/transfer,
// it needs no server settings, so the built files work on any static host

export const PUBLIC_PATHS = ['/', '/register', '/login'];
export const PRIVATE_PATHS = ['/dashboard', '/transfer', '/history', '/security'];
export const ADMIN_PATHS = [
    '/admin', '/admin/users',
    '/admin/wallets', '/admin/transactions',
    '/admin/requests', 'admin/audit'
];

export function pathFromHash(hash) {
    const path = String(hash ?? '').replace(/^#/, '');
    return path.startsWith('/') ? path : '/';
}

// Decides which page to show. A visitor who is not logged in is sent to /login, and a logged-in
// user who opens a public page goes to the dashboard. The admin pages are for administrators only:
// anyone else is sent to the dashboard (the server refuses them as well, NFR-9). Unknown paths
// give 'notfound'.
export function resolveRoute(path, signedIn, isAdmin = false) {
    if (ADMIN_PATHS.includes(path)) {
        if (!signedIn) return '/login';
        return isAdmin ? path : '/dashboard';
    }
    if (PRIVATE_PATHS.includes(path)) return signedIn ? path : '/login';
    if (PUBLIC_PATHS.includes(path)) return signedIn && path !== '/' ? '/dashboard' : path;
    return 'notfound';
}

export function navigate(path) {
    window.location.hash = path;
}

export function useHashPath() {
    const [path, setPath] = useState(() => pathFromHash(window.location.hash));
    useEffect(() => {
        const update = () => setPath(pathFromHash(window.location.hash));
        window.addEventListener('hashchange', update);
        return () => window.removeEventListener('hashchange', update);
    }, []);
    return path
}
