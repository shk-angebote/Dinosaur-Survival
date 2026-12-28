/** Die Schutzregel in den Caddy-Vorlagen erlaubt genau die Welt-Kennungs-Skripte, die der Server einbaut. Sonst startet das Spiel nicht mehr, sobald sie scharf ist. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { watchPortraits } from '../src/game/portraitFallback.ts';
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

test('Im Spiel hängt kein Skript direkt an einem Element, die Schutzregel würde es sperren', () => {
  const files = readdirSync(new URL('../src', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(js|tsx?)$/.test(f));
  const found = files.filter((f) => /\son(click|error|load|change|input|key\w+|submit|focus|blur|mouse\w+|touch\w+|pointer\w+)=["']/.test(read(`src/${f.replaceAll('\\', '/')}`)));
  assert.deepEqual(found, []);
});

test('Fehlt ein Heldenbild, erscheint die gezeichnete Figur', () => {
  const el = (name: string, next: unknown = null) => ({ classList: { contains: (c: string) => c === name }, style: { display: '' }, nextElementSibling: next });
  const drawn = el('hl-portrait-fallback');
  const img = el('hl-portrait-img', drawn);
  let on: ((e: { target: unknown }) => void) | undefined;
  let capture: unknown;
  watchPortraits({ addEventListener: (_: string, f: never, c: unknown) => { on = f; capture = c; } } as never);
  assert.equal(capture, true);
  const other = el('logo', el('x'));
  on!({ target: other });
  on!({ target: null });
  assert.equal(other.style.display, '');
  on!({ target: img });
  assert.deepEqual([img.style.display, drawn.style.display], ['none', 'flex']);
});

test('Die Startseite enthält sonst keine eingebauten Skripte', () => {
  assert.doesNotMatch(read('index.html'), /<script(?![^>]*\bsrc=)[^>]*>|\son[a-z]+=/i);
});
