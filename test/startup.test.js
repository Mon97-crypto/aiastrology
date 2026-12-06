import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// Vercel's runtime does not auto-detect ES module syntax in CommonJS packages. The whole server
// must load without that crutch, or production shows "Unexpected token 'export'".
test('the server loads without module-syntax detection (as on Vercel)', () => {
  const out = execFileSync(process.execPath, ['--no-experimental-detect-module', '--input-type=module', '-e',
    "await import('./server.js'); console.log('loaded'); process.exit(0);"], { env: { ...process.env, VERCEL: '1' }, encoding: 'utf8' });
  assert.match(out, /loaded/);
});
