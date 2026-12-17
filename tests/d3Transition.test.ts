import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Im Server-Build lässt der Bundler das d3-Animationsmodul weg, wenn es nicht ausdrücklich eingebunden ist.
// Dann stürzt `.transition()` ab (Eventfenster auf dem Server), lokal mit `npm run dev` aber nicht.
test('jede Datei mit d3-Animation bindet d3-transition ausdrücklich ein', () => {
  const dir = join(import.meta.dirname, '..', 'src');
  for (const f of readdirSync(dir, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(f)) continue;
    const src = readFileSync(join(dir, f), 'utf8');
    if (!/from ['"]d3['"]/.test(src) || !src.includes('.transition(')) continue;
    assert.match(src, /import ['"]d3-transition['"]/, f);
  }
});
