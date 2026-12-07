import test from 'node:test';
import assert from 'node:assert/strict';
import { makePdf } from '../public/report.js';

test('the PDF writer makes a well-formed file whose cross-reference table points at every object', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]); // a stand-in JPEG; the structure is what is checked here
  const bytes = makePdf([{ jpeg, w: 10, h: 10 }, { jpeg, w: 10, h: 10 }], 'Janma Kundli - Ananyā (test)');
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
  assert.match(text, /\/Count 2/);
  const xref = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.ok(text.slice(xref).startsWith('xref'));
  const rows = text.slice(xref).split('\n').slice(3).filter((l) => / 00000 n $/.test(l));
  assert.equal(rows.length, 2 + 3 * 2 + 1); // catalog, pages, 3 per page, info
  rows.forEach((r, i) => assert.ok(text.slice(Number(r.slice(0, 10))).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset`));
  assert.match(text, /\/Title \(Janma Kundli - Anany test\)/); // non-ASCII and brackets are stripped safely
});
