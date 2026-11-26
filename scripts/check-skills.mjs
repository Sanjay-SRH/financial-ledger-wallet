//validate every agent skill. A skill is a folder containing SKILL.md
//Run from the repo root: node/scripts/check-skills.mjs

import { dirname, basename } from 'node:path';
import { walk, read, parseFrontmatter, finish } from './lib.mjs';

const skills = walk('.', (f) => basename(f) === 'SKILL.md');
const problems = [];

for(const file of skills) {
    const fm = parseFrontmatter(read(file));
    if(!fm) {
        problems.push(`${file}: missing frontmatter (--- name and description ---) at the top`);
        continue;
    }
    const { name, description } = fm.data;
    const folder = basename(dirname(file));
    if(!name) problems.push(`${file}: frontmatter needs a "name"`);
    else if (name !== folder) problems.push(`${file}: name "${name}" must match the folder name "${folder}"`);
    if (name && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) problems.push(`${file}: name must be lowercase letters, digits and hypens`);
    if(!description) problems.push(`${file}: frontmatter needs a "description"`);
    else if (description.length < 20) problems.push(`${file}: description is too short to tell an agent when to use the skill`);
    if(fm.body.trim().length < 50) problems.push(`${file}: the bodyis empty, add the steps the agent should follow`);
    if(!/\[\[^\]]+\]\]|brain \//.test(fm.body)) problems.push(`${file}: cite at least one brain note, for example [[nate-name]]`); 
}

finish('skills', problems, skills.length ? `${skills.length} skill(s) valid.` : 'No SKILL.md files yet.' );