import { formatMinor } from './money.js';

// a ledger entry as the user reads it: "+25.00" for money received, "-25.00" for money sent.
export function signedAmount(direction, minor, currency) {
    return `${direction === 'CREDIT' ? '+' : '-'}${formatMinor(minor, currency)}`;
}

// the backend sends UTC times such as 2026-12-01T10:15:00.00Z, they are shown in the browser's time zone
export function formatDate(iso) {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? String(iso) : date.toLocaleString();
}

const TYPES = { transfer: 'Transfer', initial_funding: 'Funding', reversal: 'Reversal' };
export const typeLabel = (type) => TYPES[type] ?? type;

const STATUSES = { COMPLETED: 'Completed', REVERSED: 'Reversed', REVERSAL: 'Reversal' };
export const statusLabel = (status) => STATUSES[status] ?? status;
