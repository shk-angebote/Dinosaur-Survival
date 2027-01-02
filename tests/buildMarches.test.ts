import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILD_PHASE_LABELS, STRUCTURE_LABELS, buildMarches, buildRoutes } from '../src/game/buildMarches.ts';
import { builderReservation, createConstruction } from '../src/shared/allianceConstruction.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';

const NOW = 1_000_000;
const troops = { slinger: 10, clubman: 0, dinorider: 0 };
const squad = (uid: string, arriveAt: number, sentAt?: number) => ({ uid, name: uid, troops, heroIds: [], arriveAt, ...(sentAt ? { sentAt } : {}) });
const ali = () => ({
  allianceId: 'A',
  construction: { ...createConstruction({ id: 'c1', kind: 'nest', tileX: 100, tileY: 50, startedAt: 0, startedByUid: 'ich' }), builders: [squad('ich', NOW + 60_000, NOW - 20_000), squad('bea', NOW - 1)] },
  hq: { tileX: 90, tileY: 50, garrison: [squad('ich', NOW - 5_000)] },
  totems: [{ totemId: 't1', tileX: 120, tileY: 50, garrison: [squad('ich', NOW + 9_000)] }],
  constructionReturns: [
    { uid: 'ich', troops, freeAt: NOW + 30_000, sentAt: NOW - 10_000, tileX: 70, tileY: 40 },
    { uid: 'ich', troops, freeAt: NOW - 1, tileX: 70, tileY: 40 },
  ],
});
const home = (uid: string) => (uid === 'ich' ? { wx: 10, wy: 20 } : null);

test('Bautrupps: Hinmarsch, Mitbauen, Besatzung und Heimweg stehen in der Liste', () => {
  const mine = buildMarches(ali(), NOW).filter((m) => m.uid === 'ich');
  assert.deepEqual(mine.map((m) => [m.label, m.phase, m.target]), [
    ['Dodonest', 'out', 'site'],
    ['Hauptstützpunkt', 'garrison', 'hq'],
    ['Totempfahl', 'out', 't1'],
    ['Allianz-Bauwerk', 'back', null],
  ]);
  assert.equal(new Set(mine.map((m) => m.id)).size, 4);
  assert.equal(mine.length, builderReservation([ali()], 'ich', NOW).marches, 'die Liste zählt so viele Märsche wie der Server');
  assert.equal(buildMarches(ali(), NOW).find((m) => m.uid === 'bea')!.phase, 'work');
});

test('Bautrupps: auf der Karte laufen nur Trupps, die unterwegs sind, mit richtiger Richtung und Uhr', () => {
  const routes = buildRoutes([ali()], NOW, home);
  assert.deepEqual(routes.map((r) => [r.march.phase, r.from, r.to]), [
    ['out', { wx: 10, wy: 20 }, { wx: 100.5, wy: 50.5 }],
    ['out', { wx: 10, wy: 20 }, { wx: 120.5, wy: 50.5 }],
    ['back', { wx: 70.5, wy: 40.5 }, { wx: 10, wy: 20 }],
  ]);
  assert.deepEqual([routes[0].march.startedAt, routes[0].march.endsAt], [NOW - 20_000, NOW + 60_000]);
  assert.equal(routes[1].march.startedAt, NOW + 9_000 - 30_000, 'ohne Abmarschzeit 30 Sekunden vor Ankunft');
});

test('Bautrupps: alle Namen und Zustände sind übersetzt', () => {
  const words = [...Object.values(STRUCTURE_LABELS), ...Object.values(BUILD_PHASE_LABELS), 'Allianz-Bauwerk'];
  try {
    for (const lang of ['tr', 'fr', 'pl', 'ko', 'zh'] as const) {
      setLanguage(lang);
      for (const w of words) assert.notEqual(tm(w), w, `${lang}: ${w}`);
    }
  } finally {
    setLanguage('de');
  }
});
