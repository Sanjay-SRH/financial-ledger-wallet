// friendly tests for the error code the backend sends (SRS 3.1: every screen shows friendly errors)
// a code that is not listed shows the message the server sent
const TEXTS = {
    NETWORK_ERROR: 'Cannot reach the server, Check your connection and try again.',
    UNAUTHORIZED: 'Please log in again.',
    INVALID_CREDENTIALS: 'The account number or password is wrong.',
    TOO_MANY_ATTEMPTS: 'Too many logins. Wait a few minutes and try again.',
    INSUFFICIENT_FUNDS: 'Your balance is too low for this transfer.',
    SAME_AMOUNT: 'You cannot send money to the same wallet.',
    CURRENCY_MISMATCH: 'The two wallets use different currencies.',
    WALLET_NOT_FOUND: 'No wallet with this account number ws found.',
    LIMIT_EXCEEDED: 'The receiver cannot hold this amount.',
    IDEMPOTENCY_KEY_REUSED: 'This request was already used for a different transfer. Start the transfer again.',
    EMAIL_TAKEN: 'This email address is already registered.',
    MOBILE_TAKEN: 'This mobile number is already registered.',
    ALREADY_REVERSED: 'This transfer was already reversed.',
    TRANSFER_NOT_FOUND: 'This transfer no longer exists.',
    USER_NOT_FOUND: 'This user no longer exists.',
    FORBIDDEN: 'You do not have the right to do this.',
    LOGIN_REQUEST_CLOSED: 'This login request is already closed.',
    LOGIN_REQUEST_NOT_FOUND: 'Thislogin request no longer exists.',
};

export function friendlyMessage(err) {
    if (err && TEXTS[err.code]) return TEXTS[err.code];
    if (err?.status >= 500) return 'Something went wrong on the server. Try again in a moment.';
    return err?.message || 'Something went wrong.';
}