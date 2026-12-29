/** Stücke aus src/game/gameRuntime.js, so wie sie im Spiel stehen. Die Datei läuft nur im Browser, ihre Funktionen lassen sich aber einzeln prüfen. */
import { companionAttackPct, companionLossFactor, type CompanionBonus } from '../../src/shared/companionRules.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const source = readFileSync(new URL('../../src/game/gameRuntime.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n');

/** Von `start` am Anfang einer Zeile (acht Leerzeichen eingerückt) bis einschließlich `end`. */
export function cut(start: string, end: string): string {
  const from = source.indexOf(`\n        ${start}`);
  assert.ok(from >= 0, start);
  return source.slice(from, source.indexOf(end, from + 1) + end.length);
}
export const line = (start: string): string => cut(start, ';\n');
export const block = (start: string): string => cut(start, start.endsWith('[') ? '\n        ];\n' : '\n        };\n');
export const fn = (name: string): string =>
  cut(`${source.includes(`\n        async function ${name}(`) ? 'async ' : ''}function ${name}(`, '\n        }\n');

/** Begleiter für ausgeschnittene Spielfunktionen: Es ist keiner gewählt. Ein Test darf `currentBonus` überschreiben. */
export const NO_COMPANION = { companionAttackPct, companionLossFactor, currentBonus: (): CompanionBonus | undefined => undefined, companionRowHtml: () => '' };
