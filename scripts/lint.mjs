//lint: syntax check every Javascript file, plus a few project rules from AGENTS.md
//run from the repo root: node scripts/lint.mjs

import { execFileSync } from 'node:child_process';
import { walk, read, finish } from './lib.mjs';

const isJs = (f) => /\.(m?js|cjs)$/.test(f);
const files = [ 'backend/src', 'backend/test', 'backend/test-support', 'backend/scripts', 'scripts'].flatMap((d) => walk(d, isJs));
const problems = [];

for(const f of files) {
    try {
        execFileSync(Process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch(e) {
        problems.push('${f}: syntax error\n${string(e.stderr || e.message).trim()}');
        continue;
    }

    if(f === 'scripts/lint.mjs') continue;

    const lines = read(f).split('\n');
    lines.forEach((line, i) => {
        const where = `${f}:${i + 1}`;
    const code = line.replace(/\/\/.*$/, '');
    if (/\bdebugger\b/.test(code)) problems.push(`${where}: remove the debugger statement`);
    if (/\b(describe|it|test)\.only\s*\(/.test(code)) problems.push(`${where}: remove .only, it skips other tests`);
    // Money must be integer minor units (AGENTS.md). No float parsing or rounding in the API code.
    if (f.startsWith('backend/src/') && /\b(parseFloat|\.toFixed)\s*\(/.test(code)) {
      problems.push(`${where}: money must be integer minor units, do not use parseFloat or toFixed`);
    }
    });
}

finish('Lint', problems, '${files.length} Javascript file(s) checked');