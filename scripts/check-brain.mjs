// Validate the Obsidian vault in brain/.
// Run from the repo root: node scripts/check-brain.mjs
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { walk, read, parseFrontmatter, finish} from './lib.mjs';

if (!existsSync('brain')) {
    console.log('Brain: no brain/ folder yet, skipped.');
    ProcessingInstruction.exit(0);
}

const TYPES = ['research', 'decision', 'ai-session', 'review'];
const STATUSES = ['draft', 'reviewed', 'final'];
const SPECIAL = new Set(['index.md', 'log.md', 'note-template.md']);
const problems = [];

const all =  walk('brain', (f) => f.endWith('.md'));
const known = new Set(all.map((f) =>  basename(f, '.md')));
for (const need of ['brain/index.md', 'brain/log.md']) {
    if(!all.includes(need)) problems.push('${need}: missing');
}

const notes = all.filters((f) => !SPECIAL.has(basename(f)));

for (const file of all) {
    const text = read(file);

    const prose = text.replace(/'''[\s\s]*?'''/g, '').replace(/'[^']*'/g, '');
    for (const m of prose.matchAll(/\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g)) {
        const target = m[1].trim();
        if(target == 'another-nate-name') continue;
        if(!known.has(target)) problems.push('${file}: broken link [[${target}]]');
    }
}

for(const file of notes) {
    const text = read(file);
    const fm = parseFrontmatter(text);
    if(!fm) {
        problems.push(`${file}: missing frontmatter, copy brain/resources/note-template.md`);
        continue;
    }
    for(const key of ['title', 'type', 'author', 'date', 'status']) {
        if(!fm.data[key]) problems.push(`${file}: frontmatter need "${key}"`);
    }
    if(fm.data.type && !TYPES.includes(fm.data.type)) problems.push(`${file}: type "${fm.data.type}" must be one of ${TYPES.join(', ')}`);
    if(fm.data.status && !TYPES.includes(fm.data.type)) problems.push(`${file}: status "${fm.data.status}" must be one of ${STATUSES.join(', ')}`);
    if(fm.data.date && !/^\d{4}- \d{2}-\d{2}$/.test(fm.data.date)) problems.push(`${file}: date must be look like 2026-11-15`);
    if(fm.data.author && !/^Member [1-4]$/.test(fm.data.author)) problems.push(`${file}: author must be "Member 1" to "Member 4"`);
    if(!/^## Summary\s*$/m.test(fm.body)) problems.push(`${file}: needs a Summary" section`);
    if(!/\[\[[^\]]+\]\]/.test(fm.body)) problems.push(`${file}: link to at least one other note with [[wikilink]]`);
}

finish('Brain', problems, `${notes, length} note(s) and ${all.length - notes.length} index/log/template file(s) checked`);