// Reads docs/shiva/teachings.md into entries. Used by sync-charter.mjs and by the tests.
/** Reads the library: each "## id | Title" starts an entry; fields are one line each ("Topics:", "Source:", "Story:", ...). */
export function parseTeachings(md) {
  const entries = [];
  for (const block of md.split(/\n## /).slice(1)) {
    const [head, ...lines] = block.split('\n');
    const [id, title] = head.split('|').map((s) => s.trim());
    const f = {};
    for (const line of lines) {
      const m = /^(Topics|Source|Story|Teaching|Use for|Careful):\s*(.+)$/.exec(line.trim());
      if (m) f[m[1]] = m[2].trim();
    }
    const missing = ['Topics', 'Source', 'Story', 'Teaching', 'Use for', 'Careful'].filter((k) => !f[k]);
    if (!id || !title || missing.length) throw new Error(`teachings.md entry "${head}" is missing: ${missing.join(', ') || 'id or title'}`);
    entries.push({
      id, title, topics: f.Topics.split(',').map((s) => s.trim()).filter(Boolean),
      text: `${title}\nSource: ${f.Source}\nStory: ${f.Story}\nTeaching: ${f.Teaching}\nUse for: ${f['Use for']}\nCareful: ${f.Careful}`,
    });
  }
  return entries;
}

