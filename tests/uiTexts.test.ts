import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tm } from '../src/shared/mailI18n.ts';
import { STABLE_TEXT_ROWS } from '../src/shared/uiTextStable.ts';
import { PROFILE_TEXT_ROWS } from '../src/shared/uiTextProfile.ts';
import { CAVE_TEXT_ROWS } from '../src/shared/uiTextCaves.ts';
import { RALLY_TEXT_ROWS } from '../src/shared/uiTextRally.ts';
import { SHOP_TEXT_ROWS } from '../src/shared/uiTextShop.ts';
import { ACCOUNT_TEXT_ROWS } from '../src/shared/uiTextAccount.ts';
import { JOIN_TEXT_ROWS } from '../src/shared/uiTextJoin.ts';
import { WORLD_TEXT_ROWS } from '../src/shared/uiTextWorld.ts';
import { WILD_TEXT_ROWS } from '../src/shared/uiTextWild.ts';
import { MISC_TEXT_ROWS } from '../src/shared/uiTextMisc.ts';
import { ALLIANCE_TEXT_ROWS } from '../src/shared/uiTextAlliance.ts';
import { BATTLE_TEXT_ROWS } from '../src/shared/uiTextBattle.ts';
import { ONLINE_TEXT_ROWS } from '../src/shared/uiTextOnline.ts';
import { GAME_TEXT_ROWS } from '../src/shared/uiTextGame.ts';
import { GAME_ALLIANCE_TEXT_ROWS } from '../src/shared/uiTextGameAlliance.ts';
import { SERVER_TEXT_ROWS } from '../src/shared/uiTextServer.ts';
import { SERVER_ALLIANCE_TEXT_ROWS } from '../src/shared/uiTextServerAlliance.ts';

// Je Datei in tests/fixtures: aus dem Programmtext gesammelte Anzeigetexte (Zahlen als 5).
const files = fs.readdirSync('tests/fixtures').filter((f) => /^ui-.*\.txt$/.test(f));

for (const file of files) {
  test(`jeder Text aus ${file} wird uebersetzt`, () => {
    const texts = fs.readFileSync(`tests/fixtures/${file}`, 'utf8').split(/\r?\n/).filter(Boolean);
    assert.deepEqual(texts.filter((s) => tm(s, 'fr') === s), []);
  });
}

test('Textzeilen: 8 Sprachen mit denselben Platzhaltern', () => {
  const holes = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const row of [...ACCOUNT_TEXT_ROWS, ...JOIN_TEXT_ROWS, ...SHOP_TEXT_ROWS, ...RALLY_TEXT_ROWS, ...WORLD_TEXT_ROWS, ...WILD_TEXT_ROWS, ...MISC_TEXT_ROWS, ...ALLIANCE_TEXT_ROWS, ...BATTLE_TEXT_ROWS, ...ONLINE_TEXT_ROWS, ...SERVER_TEXT_ROWS, ...SERVER_ALLIANCE_TEXT_ROWS, ...GAME_TEXT_ROWS, ...GAME_ALLIANCE_TEXT_ROWS, ...CAVE_TEXT_ROWS, ...STABLE_TEXT_ROWS, ...PROFILE_TEXT_ROWS]) {
    assert.equal(row.length, 8, row[0]);
    assert.ok(row.every(Boolean), row[0]);
    for (const cell of row) assert.equal(holes(cell), holes(row[0]), `${row[0]} -> ${cell}`);
  }
});
