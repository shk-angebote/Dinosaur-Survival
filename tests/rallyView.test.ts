import test from 'node:test';
import assert from 'node:assert/strict';
import { noFightText, powerShare, squadFate, staleRallies } from '../src/game/rallyView.ts';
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

test('Bericht: Die Anteile ergeben zusammen 100 %, auch wenn Fähigkeiten die Rallye stärker machen', () => {
  setLanguage('de');
  const p = (power: number, travelMs = 0) => ({ joinedAt: 0, travelMs, power }) as any;
  const participants = [p(3000), p(1000, 500), p(5860, 1500)];
  // 4.000 aus den Trupps, 6.000 mit dem Bonus aller Helden
  const rally = { gatherEndsAt: 1000, participants, battleResult: { totalRallyPower: 6000 } } as any;
  assert.deepEqual(participants.map((x) => powerShare(rally, x)), ['75%', '25%', 'zu spät'], 'wer zu spät kam, zählt in der Summe nicht mit');
  assert.equal(powerShare({ ...rally, participants: [p(0)] }, p(0)), '0%');
});

test('Gebundene Soldaten: Was der Server nicht mehr kennt, wird frei', () => {
  const bound = { alt: { kept: true }, offen: { kept: true, at: 0 }, neu: { kept: true, at: 70_001 }, frueher: { at: 0 } };
  assert.deepEqual(staleRallies(bound, ['offen'], 100_000), ['alt'], '„neu“ ist keine 30 Sekunden alt, „frueher“ ist vom Bestand abgezogen und kommt nur mit der Abrechnung zurück');
  assert.deepEqual(staleRallies(bound, ['offen'], 100_002), ['alt', 'neu']);
  assert.deepEqual(staleRallies(bound, undefined, 100_002), [], 'der Server hat nichts dazu gesagt');
  assert.deepEqual(staleRallies(undefined, [], 100_002), []);
});
