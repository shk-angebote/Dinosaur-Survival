import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * Das Signalfeuer hieß in manchen Sprachen je nach Fenster anders (Koreanisch vier Wörter, Chinesisch fünf).
 * Gültig ist ein Wort je Sprache: Signal Fire, İşaret Ateşi, Feu de signal, Ognisko, Signaalvuur, 봉화대, 烽火台.
 */
const WRONG: [string, RegExp][] = [
  ['Englisch', /\bBonfire (?:lvl|wood|support|\{)|Signal Bonfire|[’a-z] bonfire\b(?! =)|shortName: 'Bonfire'|\bBeacon\b/i],
  ['Türkisch', /Sinyal Ateş/i],
  ['Französisch', /brasier/i],
  ['Koreanisch', /봉화(?!대)|화톳불|모닥불 ?\{|신호 (?:불|모닥불)|신호화|봉화대을/],
  ['Chinesisch', /烽火(?!台)|信号(?:火|篝火)|篝火 ?(?:\{|Lv)/],
];
const dir = 'src/shared/';

test('Das Signalfeuer heißt in jeder Sprache überall gleich', () => {
  const found: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    readFileSync(dir + file, 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(?:\/\/|\/?\*)/.test(line)) return;
      for (const [lang, re] of WRONG) if (re.test(line)) found.push(`${file}:${i + 1} ${lang}: ${re.exec(line)![0]}`);
    });
  }
  assert.deepEqual(found, []);
});
