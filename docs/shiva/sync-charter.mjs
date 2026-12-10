// After editing docs/shiva/charter.md or docs/shiva/teachings.md, run:  node docs/shiva/sync-charter.mjs
// It rewrites lib/shiva-charter.js and lib/shiva-teachings.js (the copies the server ships).
// test/shiva.test.js fails if they differ from the master files.
import fs from 'node:fs';

const here = (p) => new URL(p, import.meta.url);

const charter = fs.readFileSync(here('./charter.md'), 'utf8');
fs.writeFileSync(here('../../lib/shiva-charter.js'), `// Shiva's instructions. The master copy is docs/shiva/charter.md; test/shiva.test.js fails if they differ.\n// Kept as a module so it ships inside the server bundle.\nexport default ${JSON.stringify(charter)};\n`);

import { parseTeachings } from './parse-teachings.mjs';

const teachings = parseTeachings(fs.readFileSync(here('./teachings.md'), 'utf8'));
fs.writeFileSync(here('../../lib/shiva-teachings.js'), `// The library of Shaiva teachings Shiva may draw on. The master copy is docs/shiva/teachings.md; test/shiva.test.js fails if they differ.\n// Regenerate with: node docs/shiva/sync-charter.mjs\nexport default ${JSON.stringify(teachings, null, 1)};\n`);
console.log(`lib/shiva-charter.js and lib/shiva-teachings.js updated (${teachings.length} entries)`);
