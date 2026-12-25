/** Kammern der Dino-Höhlen im Spiel: was Fenster, Vorschau und Rückkehr-Meldung sagen (src/game/chamberView.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { caveOwnersKey, caveTheme, chamberBoard, delveNotice, delvePhaseText, delvePreview, delveProblem } from '../src/game/chamberView.ts';
import { syncDelveMarches } from '../src/game/delveMarches.ts';
import type { CavesDTO, DelveJobDTO } from '../src/shared/apiTypes.ts';
import { CAVE_SPOTS } from '../src/shared/caveSpots.ts';
import { CHAMBER_COUNT, DELVE, chamberPower, delveLoot, type ChamberProgress } from '../src/shared/dinoCaves.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { assertTranslated } from './fixtures/caveFight.ts';

const MIN = 60_000;
const WEEK = Date.UTC(2027, 0, 1, 19);
const T0 = WEEK + 24 * 60 * MIN;
const NAMES: Record<string, string> = {
  pvePaint: 'PvE-Malerei', pvpPaint: 'PvP-Malerei', goldenBones: 'Goldene Knochen', amethystLarge: 'Urzeit-Amethyst', gearChest: 'Ausrüstungskiste',
};
const nameOf = (id: string) => NAMES[id] ?? id;
const de = (n: number) => n.toLocaleString('de-DE');
/** Feste Leerzeichen in der Beute zählen beim Vergleichen wie normale. */
const plain = (list: string[]) => list.map((s) => s.replaceAll('\u00A0', ' '));
/** Jeder Text muss in allen Sprachen anders lauten als auf Deutsch, auch die eingesetzten Namen. */
const translated = (...texts: string[]) => {
  for (const text of texts.filter((s) => /\p{L}/u.test(s))) {
    assertTranslated(text);
    for (const lang of ['tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const) assert.notEqual(tm(text, lang), text, `${lang}: ${text}`);
  }
};

const job = (over: Partial<DelveJobDTO> = {}): DelveJobDTO => ({
  id: 'delve_1', caveId: 'cave_west', fight: WEEK, from: 6, to: 8, reached: 8, victory: true, heroIds: ['kaya'],
  troops: { slinger: 1200, clubman: 60, dinorider: 40 }, wounded: { slinger: 550, clubman: 30, dinorider: 10 },
  startedAt: T0, arriveAt: T0 + MIN, leavesAt: T0 + 4 * MIN, returnAt: T0 + 5 * MIN, ...over,
});
const marchAt = (nowMs: number, over: Partial<DelveJobDTO> = {}) => syncDelveMarches([], [job(over)], nowMs)[0];

/* ---------- Beute jeder Höhle ---------- */

test('Jede Höhle sagt in einem Satz, was dort zu holen ist', () => {
  const themes = CAVE_SPOTS.map((s) => caveTheme(s.id));
  assert.deepEqual(themes, [
    'Hier liegen Amethyste und Kisten für die Ausrüstung deiner Helden.',
    'Hier liegen Splitter für neue und stärkere Helden.',
    'Hier liegt Malerei für die Fähigkeiten deiner Helden.',
    'Hier liegen Beschleuniger und Marsch-Tempo.',
  ]);
  translated(...themes);
});

/* ---------- Fenster der Besitzer ---------- */

const board = (over: Partial<Parameters<typeof chamberBoard>[0]> = {}) => {
  const out = chamberBoard({
    caveId: 'cave_west', week: WEEK, chambers: { cave_west: { fight: WEEK, cleared: 5 } }, easy: false, march: undefined, nowMs: T0, nameOf, ...over,
  });
  translated(out.progress, out.next?.title ?? '', out.next?.who ?? '', out.note, out.squad?.phase ?? '');
  return out;
};
/** Die Leiste als Zeichen: # geräumt, > als Nächstes, . bewohnt; Schatzkammern in Klammern. */
const bar = (b: ReturnType<typeof board>) =>
  b.cells.map((c) => { const s = { cleared: '#', next: '>', waiting: '.' }[c.state]; return c.treasure ? `(${s})` : s; }).join('');

test('Fenster der Besitzer wie im Entwurf: Leiste, nächste Kammer, Bewohner und Beute', () => {
  const b = board();
  assert.equal(bar(b), '####(#)>...(.)');
  assert.equal(b.progress, '5 von 10 geräumt');
  assert.deepEqual({ ...b.next, loot: plain(b.next!.loot) }, {
    title: 'Als Nächstes: Kammer 6',
    who: `Basalt-Stegosaurus, Stufe 9, Kampfkraft ${de(chamberPower(6))}`,
    loot: ['8× PvE-Malerei'],
  });
  assert.deepEqual([b.caveId, b.note, b.squad], ['cave_west', '', null]);
});

test('Am Anfang der Woche sind alle Kammern bewohnt, der Stand der Vorwoche zählt nicht', () => {
  const others: (Record<string, ChamberProgress> | undefined)[] = [
    undefined, { cave_west: { fight: WEEK - 1, cleared: 7 } }, { cave_east: { fight: WEEK, cleared: 7 } },
  ];
  for (const chambers of others) {
    const b = board({ chambers });
    assert.deepEqual([bar(b), b.progress, b.next!.title], ['>...(.)....(.)', '0 von 10 geräumt', 'Als Nächstes: Kammer 1']);
  }
});

test('Schatzkammern heißen auch so, mit Goldenen Knochen', () => {
  const b = board({ chambers: { cave_west: { fight: WEEK, cleared: 4 } } });
  assert.equal(b.next!.title, 'Als Nächstes: Schatzkammer 5');
  assert.deepEqual(plain(b.next!.loot), ['6× PvE-Malerei', '6× PvP-Malerei', '1× Goldene Knochen']);
});

test('Testschalter CAVE_EASY: Das Fenster nennt die kleine Kampfkraft', () => {
  assert.match(board({ easy: true, chambers: {} }).next!.who, /Kampfkraft 544$/);
});

test('Alles geräumt: ein Satz statt der nächsten Kammer', () => {
  const b = board({ chambers: { cave_west: { fight: WEEK, cleared: 10 } } });
  assert.deepEqual([bar(b), b.progress, b.next, b.squad], ['####(#)####(#)', '10 von 10 geräumt', null, null]);
  assert.equal(b.note, 'Du hast hier schon alle Kammern geräumt. Nach dem nächsten Kampf sind sie wieder bewohnt.');
});

test('Eigener Trupp unterwegs: Die Leiste zeigt sein Ziel, das Fenster wo er ist und wie lange noch', () => {
  const at = (nowMs: number) => board({ march: marchAt(nowMs), nowMs });
  const b = at(T0 + 10_000);
  assert.equal(bar(b), '####(#)>>>.(.)');
  assert.deepEqual([b.progress, b.next, b.note], ['5 von 10 geräumt', null, 'In dieser Dino-Höhle ist schon ein Trupp von dir unterwegs.']);
  assert.deepEqual(b.squad, { phase: 'Hinmarsch (1.300 Soldaten)', endsAt: T0 + MIN });
  assert.deepEqual(at(T0 + 2.5 * MIN).squad, { phase: 'Erkundet Kammer 7 (Ziel: Kammer 8)', endsAt: T0 + 4 * MIN });
  assert.deepEqual(at(T0 + 4.5 * MIN).squad, { phase: 'Rückmarsch zur Siedlung', endsAt: T0 + 5 * MIN });
});

test('Ein Trupp aus der Vorwoche hält die Höhle besetzt, sein Ziel gehört aber nicht zu den neuen Kammern', () => {
  const b = board({ chambers: { cave_west: { fight: WEEK, cleared: 1 } }, march: marchAt(T0, { fight: WEEK - 1 }) });
  assert.equal(bar(b), '#>..(.)....(.)');
  assert.deepEqual([b.next, b.squad!.phase], [null, 'Hinmarsch (1.300 Soldaten)']);
});

/* ---------- Wo der Trupp gerade ist ---------- */

test('In der Höhle: jede Minute eine Kammer weiter, das Ziel steht dabei, bis er dort ist', () => {
  const phase = (ms: number, over: Partial<DelveJobDTO> = {}) => {
    const text = delvePhaseText(marchAt(T0 + ms, over), T0 + ms);
    translated(text);
    return text;
  };
  assert.deepEqual([MIN, 2 * MIN - 1, 2 * MIN, 3 * MIN, 4 * MIN - 1].map((ms) => phase(ms)), [
    'Erkundet Kammer 6 (Ziel: Kammer 8)', 'Erkundet Kammer 6 (Ziel: Kammer 8)', 'Erkundet Kammer 7 (Ziel: Kammer 8)', 'Erkundet Kammer 8', 'Erkundet Kammer 8',
  ]);
  assert.equal(phase(MIN, { to: 6, reached: 6, leavesAt: T0 + 2 * MIN }), 'Erkundet Kammer 6');
  assert.equal(phase(9 * MIN), 'Rückmarsch zur Siedlung');
  assert.equal(delvePhaseText(marchAt(T0 + 4 * MIN - 1), T0 + 4 * MIN + 500), 'Erkundet Kammer 8', 'zwischen zwei Takten nie weiter als bis zum Ziel');
});

test('Die Karte verrät eine Niederlage nicht vor der Umkehr', () => {
  const lost = { victory: false, reached: 6, leavesAt: T0 + 2 * MIN, returnAt: T0 + 3 * MIN };
  for (const ms of [0, MIN, 1.5 * MIN, 2 * MIN - 1]) assert.equal(delvePhaseText(marchAt(T0 + ms, lost), T0 + ms), delvePhaseText(marchAt(T0 + ms), T0 + ms), `${ms}`);
  assert.equal(delvePhaseText(marchAt(T0 + 2 * MIN, lost), T0 + 2 * MIN), 'Rückmarsch zur Siedlung');
});

/* ---------- Truppwahl mit Vorschau ---------- */

/** Beispiel-Trupp „Signalfeuer 15“ aus dem Entwurf: 379.000 Kampfkraft, davon 69.000 von den Helden. */
const HERO = 43_654 * 1.59;
const TROOP = 194_772 * 1.59;
const preview = (over: Partial<Parameters<typeof delvePreview>[0]> & { soldiers?: number; strength?: number } = {}) => {
  const { soldiers = 4400, strength = 1, ...run } = over;
  const out = delvePreview({
    caveId: 'cave_west', cleared: 5, depth: null, troops: { slinger: soldiers, clubman: 0, dinorider: 0 },
    powerOf: (t) => (HERO + (TROOP * t.slinger) / 4400) * strength, lossFactor: 1, easy: false, nameOf, ...run,
  });
  translated(...out.rows.flatMap((r) => [r.chamber, r.who, r.chance]), out.outlook.chance, out.risk);
  return out;
};
const rows = (p: ReturnType<typeof preview>) => p.rows.map((r) => `${r.chamber} ${r.chance}`);

test('Beispiel aus dem Entwurf: Kammer 6 ist sicher, Kammer 7 zu 41 %, etwa 1.190 Verwundete', () => {
  const p = preview({ depth: 7 });
  assert.deepEqual(p.rows, [
    { chamber: 'Kammer 6', who: 'Basalt-Stegosaurus', power: de(chamberPower(6)), chance: 'sicher', tone: 'sure' },
    { chamber: 'Kammer 7', who: 'Basalt-Stegosaurus', power: de(chamberPower(7)), chance: '41 %', tone: 'risky' },
  ]);
  assert.deepEqual([p.from, p.depth, plain(p.loot)], [6, 7, ['8× PvE-Malerei', '8× PvP-Malerei']]);
  assert.equal(Math.round(p.wounded / 10) * 10, 1190);
  assert.equal(p.squadPower, '379.097');
  assert.deepEqual(p.outlook, { chance: '41 %', tone: 'risky' });
  assert.equal(p.risk, 'Scheitert der Trupp, kommt er ohne Beute und mit mindestens 1.100 Verwundeten zurück.');
});

test('Vorgeschlagen ist die tiefste Kammer, die sicher ist, mindestens die nächste', () => {
  const depth = (over: Parameters<typeof preview>[0]) => preview(over).depth;
  assert.equal(depth({}), 6);
  assert.equal(depth({ cleared: 0 }), 6, 'auch über mehrere Kammern: Verwundete sind mitgerechnet');
  assert.equal(depth({ strength: 0.5 }), 6, 'nichts ist sicher: trotzdem die nächste');
  assert.equal(depth({ strength: 6 }), CHAMBER_COUNT);
  assert.equal(depth({ cleared: 9 }), 10);
  assert.equal(depth({ soldiers: 0, powerOf: () => 0 }), 6);
});

test('Mit − und + gewählt: Es bleibt dabei, aber nie über der nächsten Kammer oder unter Kammer 10', () => {
  const depth = (n: number, over: Parameters<typeof preview>[0] = {}) => preview({ depth: n, ...over }).depth;
  assert.deepEqual([depth(8), depth(8, { strength: 6 }), depth(8, { strength: 0.1 })], [8, 8, 8]);
  assert.deepEqual([depth(3), depth(99)], [6, 10]);
});

test('Ein sicherer Zug nennt kein Risiko, ein aussichtsloser verspricht nichts', () => {
  const safe = preview();
  assert.deepEqual([rows(safe), safe.outlook, safe.risk], [['Kammer 6 sicher'], { chance: 'sicher', tone: 'sure' }, '']);
  const hopeless = preview({ depth: 8 });
  assert.deepEqual(rows(hopeless), ['Kammer 6 sicher', 'Kammer 7 41 %', 'Kammer 8 keine Chance']);
  assert.deepEqual([hopeless.rows[2].tone, hopeless.outlook], ['hopeless', { chance: 'keine Chance', tone: 'hopeless' }]);
});

test('Sicher heißt sicher: Knapp darunter stehen höchstens 99 %, knapp über null mindestens 1 %', () => {
  const chance = (ratio: number) => preview({ depth: 6, powerOf: () => ratio * chamberPower(6) }).rows[0].chance;
  assert.deepEqual([chance(1), chance(0.9999), chance(0.501), chance(0.5)], ['sicher', '99 %', '1 %', 'keine Chance']);
});

test('Aussicht über mehrere unsichere Kammern: Alle müssen gelingen', () => {
  const power = 0.9 * chamberPower(6);
  const second = 2 * (power / chamberPower(7) - 0.5);
  const p = preview({ depth: 7, powerOf: () => power });
  assert.deepEqual([rows(p), p.outlook.chance], [['Kammer 6 80 %', `Kammer 7 ${Math.round(second * 100)} %`], `${Math.round(80 * second)} %`]);
});

test('Niederlage: mindestens jeder vierte Soldat, mit der Forschung „Schildwall“ weniger, von drei Soldaten keiner', () => {
  assert.match(preview({ depth: 7, lossFactor: 0.7 }).risk, /mindestens 770 Verwundeten/);
  assert.deepEqual([preview({ depth: 7 }).wounded, preview({ depth: 7, lossFactor: 0.7 }).wounded], [1186, 831], 'auch auf dem Weg dorthin');
  assert.equal(preview({ soldiers: 3, powerOf: () => 1 }).risk, 'Scheitert der Trupp, kommt er ohne Beute zurück.');
});

test('Die Vorschau zeigt genau die Beute dieses Zugs', () => {
  for (const { id } of CAVE_SPOTS) {
    const p = preview({ caveId: id, cleared: 3, depth: 5 });
    assert.deepEqual(plain(p.loot), Object.entries(delveLoot(id, 4, 5)).map(([item, n]) => `${n}× ${nameOf(item)}`));
  }
});

test('Warum gerade kein Trupp losziehen kann: ein Grund nach dem anderen', () => {
  const why = (over: Partial<Parameters<typeof delveProblem>[0]> = {}) => {
    const text = delveProblem({ freeMarches: 1, stamina: 25, freeSoldiers: 10, soldiers: 5, ...over });
    translated(text);
    return text;
  };
  assert.equal(why(), '');
  assert.equal(why({ freeMarches: 0, stamina: 0, freeSoldiers: 0, soldiers: 0 }), 'Alle Marschwarteschlangen belegt');
  assert.equal(why({ stamina: 24, soldiers: 0 }), 'Dir fehlt Ausdauer: Du hast 24 von 25.');
  assert.equal(why({ freeSoldiers: 0, soldiers: 0 }), 'Gerade ist kein Soldat frei.');
  assert.equal(why({ soldiers: 0 }), 'Wähle mindestens einen Soldaten.');
});

/* ---------- Rückkehr ---------- */

const notice = (over: Partial<DelveJobDTO> = {}, items: Record<string, number> = {}) => {
  const out = delveNotice(job(over), items, nameOf);
  translated(out.title);
  assert.doesNotMatch(tm(out.detail, 'en').replace(/×.*?(,|$)/g, ''), /Verwundete|Beute/, out.detail);
  return { title: out.title, detail: plain([out.detail])[0] };
};

test('Rückkehr-Meldung: welche Kammern, welche Beute, wie viele Verwundete', () => {
  assert.deepEqual(notice({}, { pvePaint: 18, pvpPaint: 8 }), {
    title: 'Dino-Höhle West: Kammern 6 bis 8 geräumt', detail: '18× PvE-Malerei, 8× PvP-Malerei, 590 Verwundete',
  });
  assert.deepEqual(notice({ from: 8, wounded: { slinger: 0, clubman: 0, dinorider: 0 } }, { pvePaint: 10 }), {
    title: 'Dino-Höhle West: Kammer 8 geräumt', detail: '10× PvE-Malerei',
  });
});

test('Rückkehr-Meldung nach einer Niederlage: woran es lag und was es gekostet hat', () => {
  assert.deepEqual(notice({ victory: false, reached: 7, caveId: 'cave_north' }), {
    title: 'Dino-Höhle Nord: Kammer 7 war zu stark', detail: 'Ohne Beute zurück, 590 Verwundete',
  });
  assert.equal(notice({ victory: false, reached: 7, wounded: { slinger: 0, clubman: 0, dinorider: 0 } }).detail, 'Ohne Beute zurück');
});

/* ---------- Zugang ---------- */

test('Neue Besitzer oder ein neuer Kampf: Der Zugang muss neu geholt werden, laufende Zeiten ändern nichts', () => {
  const caves = (week: number, owners: (string | null)[], asOf = 1): CavesDTO => ({
    asOf, fight: null, week, nextStartsAt: null, previousOwners: [],
    caves: owners.map((o, i) => ({ id: CAVE_SPOTS[i].id, owner: o && { allianceId: o, tag: o, name: o, ms: 1 } })) as any,
  });
  const key = caveOwnersKey(caves(WEEK, ['A', null, 'B', null]));
  assert.equal(caveOwnersKey(caves(WEEK, ['A', null, 'B', null], 99)), key);
  for (const other of [caves(WEEK, ['A', null, null, 'B']), caves(WEEK, [null, null, 'B', null]), caves(WEEK + DELVE.chamberMs, ['A', null, 'B', null]), null]) {
    assert.notEqual(caveOwnersKey(other), key);
  }
});
