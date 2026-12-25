import test from 'node:test';
import assert from 'node:assert/strict';
import { noFightText, powerShare, squadFate } from '../src/game/rallyView.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import { bossTarget } from '../src/shared/bossRules.ts';
import { ensureBosses, sanitizeBossWorld } from '../src/server/bossWorld.ts';
import { caveTarget, nestTarget, volcanoTarget } from '../src/shared/volcanoRallyTarget.ts';
import { assertTranslated } from './fixtures/caveFight.ts';

const cave = caveTarget({ id: 'cave_west', name: 'Dino-Höhle West', x: 240, y: 600, garrisonPower: 500 });
const nest = nestTarget({ id: 'nest_nw', name: 'Dinonest Nordwest', x: 1, y: 1, garrisonPower: 500 });
const NOW = 1_800_000_000_000;

test('Kein Kampf: Jedes Ziel nennt seinen eigenen Grund', () => {
  setLanguage('de');
  const world = sanitizeBossWorld(undefined, NOW - 14 * 86_400_000);
  ensureBosses(world, NOW, false, [], Math.random);
  assert.equal(noFightText(bossTarget(Object.values(world.bosses)[0])!), 'Zu spät: Der Boss war schon besiegt.');
  assert.equal(noFightText(volcanoTarget(500)), 'Zu spät: Der Kampf war schon vorbei.');
  assert.equal(noFightText(nest), 'Zu spät: Der Kampf war schon vorbei.');
  assert.equal(noFightText(cave), 'Kein Kampf. Den Grund nennt der Bericht im Postfach.');
  for (const target of [nest, cave]) assertTranslated(noFightText(target));
});

test('Wo der Trupp nach dem Kampf geblieben ist', () => {
  const rally = (over = {}, victory = true) => ({ volcanoBooked: true, gatherEndsAt: 1000, battleResult: { victory }, ...over }) as any;
  const p = { joinedAt: 0, travelMs: 500 } as any;
  const late = { joinedAt: 0, travelMs: 1500 } as any;
  assert.equal(squadFate(rally(), p), 'Als Besatzung eingezogen');
  assert.equal(squadFate(rally({}, false), p), 'Wieder zu Hause');
  assert.equal(squadFate(rally(), late), null, 'wer zu spät kam, war nicht dabei');
  assert.equal(squadFate(rally({ battleResult: null }), p), null, 'der Kampf steht noch aus');
  assert.equal(squadFate(rally({ volcanoBooked: undefined }), p), null, 'Bosse: Der Trupp läuft erst heim');
  for (const victory of [true, false]) assertTranslated(squadFate(rally({}, victory), p)!);
});

test('Bericht: Wer zu spät kam, hat keinen Anteil an der Kampfkraft', () => {
  setLanguage('de');
  const rally = { gatherEndsAt: 1000, battleResult: { totalRallyPower: 4660 } } as any;
  const share = (power: number, travelMs: number) => powerShare(rally, { joinedAt: 0, travelMs, power } as any);
  assert.equal(share(4660, 500), '100%');
  assert.equal(share(1165, 500), '25%');
  assert.equal(share(5860, 1500), 'zu spät', 'seine Truppen zählen in der Summe nicht mit, sonst stünden hier 126 %');
  assert.equal(powerShare({ gatherEndsAt: 1000, battleResult: { totalRallyPower: 0 } } as any, { joinedAt: 0, travelMs: 0, power: 0 } as any), '0%');
});
