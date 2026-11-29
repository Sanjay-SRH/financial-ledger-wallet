import crypto from 'node:crypto';

// Password hashing with scrypt, which is built into Node.js (no extra package, nothing to compile).
// The stored text holds the algorithm, its settings and the random salt together with the hash:
//   scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>
// so the settings can be raised later and old hashes still verify.
const N = 2 ** 15;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const MAX_MEMORY = 64 * 1024 * 1024;

function derive(password, salt, n, r, p, length) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, length, { N: n, r, p, maxmem: MAX_MEMORY }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_LENGTH);
  const key = await derive(password, salt, N, R, P, KEY_LENGTH);
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

// Returns true or false. Never throws for a malformed stored value, it just returns false.
export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [n, r, p] = parts.slice(1, 4).map(Number);
  if (![n, r, p].every(Number.isInteger)) return false;
  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (expected.length === 0) return false;
  try {
    const actual = await derive(password, salt, n, r, p, expected.length);
    // Constant-time comparison, so the time taken does not leak how much matched.
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// A real hash of a throw-away password. Login verifies against it when the account does not exist,
// so an unknown account takes as long as a wrong password and reveals nothing.
let dummyHash;
export async function getDummyHash() {
  dummyHash ??= await hashPassword(crypto.randomBytes(16).toString('hex'));
  return dummyHash;
}
