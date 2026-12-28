/** Die Schutzregel in den Caddy-Vorlagen erlaubt genau die Welt-Kennungs-Skripte, die der Server einbaut. Sonst startet das Spiel nicht mehr, sobald sie scharf ist. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { injectWorldIntoHtml, readWorldConfig } from '../src/server/worldConfig.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const envOf = (p: string) => Object.fromEntries(read(p).split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const hash = (env: Record<string, string>) => {
  const script = /<script>(.*)<\/script>/.exec(injectWorldIntoHtml('<head></head>', readWorldConfig(env, '/tmp/x')))![1];
  return `sha256-${createHash('sha256').update(script).digest('base64')}`;
};

test('Die Prüfsummen beider Welten stehen in beiden Vorlagen', () => {
  const expected = [hash({}), hash(envOf('deploy/ashvale-world2.env.example'))].sort();
  for (const file of ['deploy/Caddyfile', 'deploy/Caddyfile.mehrere-welten']) {
    const rule = /Content-Security-Policy(?:-Report-Only)? "([^"]+)"/.exec(read(file))?.[1] ?? '';
    assert.deepEqual([...rule.matchAll(/'(sha256-[^']+)'/g)].map((m) => m[1]).sort(), expected, file);
    assert.doesNotMatch(rule.match(/script-src[^;]*/)![0], /unsafe/, file);
  }
});

test('Die Startseite enthält sonst keine eingebauten Skripte', () => {
  assert.doesNotMatch(read('index.html'), /<script(?![^>]*\bsrc=)[^>]*>|\son[a-z]+=/i);
});
