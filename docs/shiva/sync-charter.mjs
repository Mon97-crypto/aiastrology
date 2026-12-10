// After editing docs/shiva/charter.md, run:  node docs/shiva/sync-charter.mjs
// It rewrites lib/shiva-charter.js (the copy the server ships). test/shiva.test.js fails if the two differ.
import fs from 'node:fs';
const text = fs.readFileSync(new URL('./charter.md', import.meta.url), 'utf8');
fs.writeFileSync(new URL('../../lib/shiva-charter.js', import.meta.url), `// Shiva's instructions. The master copy is docs/shiva/charter.md; test/shiva.test.js fails if they differ.\n// Kept as a module so it ships inside the server bundle.\nexport default ${JSON.stringify(text)};\n`);
console.log('lib/shiva-charter.js updated');
