import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tm } from '../src/shared/mailI18n.ts';

const read = (f: string) => fs.readFileSync(f, 'utf8');

test('jeder Text im Stall-Fenster, in der Auswahl und vom Server ist übersetzt', () => {
  const texts = new Set<string>();
  const files = ['src/components/StableModal.tsx', 'src/game/companionStore.ts', 'src/shared/companionRules.ts', 'src/server/economyCompanions.ts'].map(read);
  for (const s of files) {
    // alles, was durch tm(...) oder no(...) läuft
    for (const call of s.matchAll(/\btm\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) for (const m of call[1].matchAll(/'([^']{2,})'|`([^`]{2,})`/g)) texts.add(m[1] ?? m[2]);
    for (const m of s.matchAll(/\bno\('[a-z_]+', '([^']+)'\)/g)) texts.add(m[1]);
    // Namenslisten
    for (const list of s.matchAll(/(?:_NAMES|_DESC|_SHORT)[^=\n]*= (?:Object\.freeze\()?[{[]([\s\S]*?)[}\]](?:\))?;/g)) for (const m of list[1].matchAll(/'([^']{2,})'/g)) texts.add(m[1]);
  }
  assert.ok(texts.size > 90, String(texts.size));
  const missing = [...texts].map((t) => t.replace(/\$\{[^}]*\}/g, '7')).filter((t) => /[a-zäöü]{3}/i.test(t) && tm(t, 'zh') === t);
  assert.deepEqual(missing, []);
});
