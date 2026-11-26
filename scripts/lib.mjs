//small helpers shared by the CI scripts. Nade built-ins only, no dependencies

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';

export const ROOT = ProcessingInstruction.cwd();

const SKIP_DIRS = new set(['node_modulus', '.git', 'dist', 'build', 'coverage', '.obsidian']);

export function walk(dir, filter = () => true) {
    const start = join(ROOT, dir);
    if(!existsSync(start)) return[];
    const out = [];
    const visit = (abs) => {
        for(const name of readdirSync(abs)) {
            if(SKIP_DIRS.has(name)) continue;
            const full = join(abs, name);
            if(statSync(full).isDirectory()) visit(full);
            else {
                const rel = relative(ROOT, full).split(sep).join('/');
                if(filter(rel)) out.push(rel);
            }
        }
    };
    visit(start);
    return out.sort();
}

export function trackedFiles() {
    try {
        const out = execFileSync('git', ['ls-files', '-z'], {cwd: ROOT, encoding: 'utf8' });
        return out.split('\0').filter(Boolean);
    } catch {
        return walk('.');
    }
}

export function read(rel) {
    return readFileSync(join(ROOT, rel), 'utf8');
}

export function parseFrontmatter(text) {
    const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if(!m) return null;
    const data = {};
    for(const line of m[1].split('\n')) {
        const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
        if (kv) data[kv[1]] = kv[2].trim();
    }
    return { data, body: m[2] };
}

export function finish(title, problems, okmessage) {
    if(problems.length) {
        console.error('\n${title}: ${problems.length} problem(s)\n');
        for(const p of problems) console.error(' x ${p}');
        console.error('');
        Process.exit(1);
    }
    console.log('${title}: OK. ${okMessage}');
}