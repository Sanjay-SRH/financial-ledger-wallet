//scan git-tracked files for secrets.No external tolls needed
//run from the repo root: node scripts/scan-secrets.mjs
//To allow a known-safe line (for example a dummy value in a test)

import { basename } from 'node:path';
import { trackedFiles, read, finish } from './lib.mjs';

const RULES = [
    ['private key', /-----BEGIN (?:RSA |EC  |DSA |OPENSSH |PGP )?PRIVATE KEY-----/],
    ['AWS access key id', /\bAKIA[0-9A-Z]{16}\b/],
    ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
    ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
    ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
    ['Anthropic or OpenAI style key', /\bsk-(?:ant-)?[A-Za-z0-9_-]{32,}\b/],
    ['hard-coded credential', /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|jwt[_-]?secret)\b["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i],
];

const SKIP_FILES = new Set(['package-lock.json', 'scripts/scan-secrets.mjs']);
const SKIP_EXT = /\.(png|jpe?g|gif|webp|ico|pdf|zip|woff2?|ttf|db|sqlite3?)$/i;

const problems = [];
let scanned = 0;

for(const file of trackedFiles()) {
    if (SKIP_FILES.has(file) || SKIP_EXT.test(file)) continue;

    if(/^\.env(\..+)?$/.test(basename(file)) && !/\.example$|\.sample$/.test(file)) {
        problems.push(`${file}: environment files must not be committed (add it to .gitignore)`);
        continue;
    }

    let text;
    try { text = read(file); } catch { continue; } 
    scanned++;
    text.split('\n').forEach((line, i) => {
        if(line.includes('secret-scan:allow')) return;
        for(const [label, re] of RULES) {
            if(re.test(line)) problems.push(`${file}: ${i+1}: possible ${label}`);
        }
    });
}

finish('Secret scan', problems, `${scanned} file(s) scanned`);