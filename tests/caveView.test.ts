/** Dino-Höhlen im Spiel: was Schild und Fenster sagen (src/game/caveView.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { caveCard, caveSign, caveStandings, type CaveViewer } from '../src/game/caveView.ts';
import type { CaveDTO, CavesDTO } from '../src/shared/apiTypes.ts';
import { assertTranslated } from './fixtures/caveFight.ts';

process.env.TZ = 'Europe/Berlin';
const SEC = 1000;
const MIN = 60 * SEC;
const START = Date.UTC(2027, 0, 1, 19);
const END = START + 30 * MIN;
const NOW = END - 17 * MIN - 42 * SEC;
const NEXT = START + 7 * 24 * 60 * MIN;
const G = { allianceId: 'G', tag: 'GLU', name: 'Glutwächter' };
const R = { allianceId: 'R', tag: 'RAP', name: 'Raptorenzahn' };
const inside = (a: typeof G) => ({ ...a, tribeName: 'Stamm', since: START });
const time = (a: typeof G, min: number, sec: number) => ({ allianceId: a.allianceId, name: `[${a.tag}] ${a.name}`, ms: min * MIN + sec * SEC });

const cave = (over: Partial<CaveDTO> = {}): CaveDTO => ({
  id: 'cave_west', name: 'Dino-Höhle West', x: 240, y: 600, holder: null, power: 54_379, soldiers: 0, capacity: 0, standings: [], owner: null, ...over,
});
const held = (a: typeof G): Partial<CaveDTO> => ({ holder: inside(a), power: 265_000, soldiers: 5800, capacity: 20_000, standings: [time(G, 8, 10), time(R, 3, 5)] });
const world = (over: Partial<CavesDTO> = {}): CavesDTO => ({ asOf: NOW, fight: { startsAt: START, endsAt: END }, week: START, nextStartsAt: NEXT, previousOwners: [], caves: [], ...over });
const idle = (over: Partial<CavesDTO> = {}) => world({ fight: null, ...over });
const member: CaveViewer = { allianceId: 'G', bonfire: 6, squad: null, access: null };
const THEME = 'Hier liegt Malerei für die Fähigkeiten deiner Helden.';
const STAYS = 'Zurückrufen geht nicht: Ein Trupp in der Höhle bleibt bis zum Kampfende drin.';
/** `others`: was die übrigen Höhlen zeigen. */
const card = (c: Partial<CaveDTO> = {}, w: CavesDTO = world(), viewer: Partial<CaveViewer> = {}, now = NOW, others: CaveDTO[] = []) => {
  const shown = cave(c);
  const out = caveCard(shown, { ...w, caves: [shown, ...others] }, { ...member, ...viewer }, now, (sec) => `${sec} Sek.`);
  for (const text of [out.title, out.fight ? out.sub : '', out.fight?.force ?? '', out.squad, out.problem, ...out.lines]) assertTranslated(text);
  return out;
};

test('Besetzungszeit: Wer drin sitzt, sammelt seit dem letzten Stand weiter, aber nur bis zum Kampfende', () => {
  const at = (now: number, w = world(), c = cave(held(R))) => caveStandings(c, w, now).map((s) => [s.allianceId, s.ms]);
  const g = 8 * MIN + 10 * SEC;
  const r = 3 * MIN + 5 * SEC;
  assert.deepEqual(at(NOW), [['G', g], ['R', r]]);
  assert.deepEqual(at(NOW + 4 * SEC), [['G', g], ['R', r + 4 * SEC]]);
  assert.deepEqual(at(NOW + 6 * MIN), [['R', r + 6 * MIN], ['G', g]], 'überholt steht er oben');
  assert.deepEqual(at(END + MIN), [['R', r + (END - NOW)], ['G', g]]);
  assert.deepEqual(at(NOW - 5 * SEC), [['G', g], ['R', r]], 'eine nachgehende Uhr zieht nichts ab');
  assert.deepEqual(at(NOW + MIN, world(), cave({ standings: [time(G, 8, 10)] })), [['G', g]], 'die Wächter sammeln nichts');
  assert.deepEqual(at(NOW + MIN, idle(), cave({ standings: [time(G, 8, 10)] })), [['G', g]]);
});

test('Schild: im Kampf die Restzeit und wer drin sitzt, sonst das Kürzel der Besitzer', () => {
  const sign = (c: Partial<CaveDTO>, w = world(), mine: string | null = 'G') => caveSign(cave(c), w, mine, NOW);
  assert.deepEqual(sign({}), { meta: '⚔ 17:42', side: 'none', fight: true });
  assert.deepEqual(sign(held(R)), { meta: '⚔ 17:42 [RAP]', side: 'enemy', fight: true });
  assert.deepEqual(sign(held(G)), { meta: '⚔ 17:42 [GLU]', side: 'own', fight: true });
  assert.equal(sign(held(G), world(), null).side, 'enemy');
  assert.deepEqual(sign({ owner: { ...G, ms: 1 } }, idle()), { meta: '👑 [GLU]', side: 'own', fight: false });
  assert.deepEqual(sign({ owner: { ...R, ms: 1 } }, idle()), { meta: '👑 [RAP]', side: 'enemy', fight: false });
  assert.deepEqual(sign({}, idle()), { meta: '', side: 'none', fight: false });
  assert.equal(caveSign(cave(), world(), 'G', END + 2 * SEC).meta, '⚔ 0:00', 'nie negativ');
  assert.equal(caveSign(cave(), world(), 'G', END - 1).meta, '⚔ 0:01');
});

test('Fenster im Kampf: Besetzer, Besatzung, Zeiten und Angriff', () => {
  const c = card(held(R));
  assert.deepEqual([c.title, c.sub, c.action, c.problem, c.squad], ['Kampf um die Dino-Höhle West', 'noch 17:42', 'attack', '', '']);
  assert.deepEqual(c.fight, {
    who: '[RAP] Raptorenzahn', side: 'enemy', force: '5.800 von 20.000 Soldaten, Kampfkraft 265.000',
    standings: [{ who: '[GLU] Glutwächter', time: '8:10', side: 'own' }, { who: '[RAP] Raptorenzahn', time: '3:05', side: 'enemy' }],
  });
  assert.deepEqual(c.lines, [THEME, 'Eure Allianz darf heute eine Höhle gewinnen.', STAYS]);
});

test('Fenster im Kampf: Am Anfang sitzen die Wächter drin', () => {
  const c = card();
  assert.deepEqual(c.fight, { who: 'Raptor-Rudel', side: 'none', force: 'Kampfkraft 54.379', standings: [] });
  assert.equal(c.action, 'attack');
});

test('Fenster im Kampf: Die eigene Höhle kann man verstärken, auch an der Grenze', () => {
  const squad = { heroIds: ['kaya'], troops: { slinger: 200, clubman: 60, dinorider: 40 } };
  const c = card(held(G), world(), { squad });
  assert.deepEqual([c.action, c.problem, c.fight!.side, c.lines.at(-1)], ['reinforce', '', 'own', STAYS]);
  assert.equal(c.squad, 'Dein Trupp sitzt drin (300 Soldaten) und kommt nach dem Kampf von selbst zurück.');
  const heroOnly = card(held(G), world(), { squad: { heroIds: ['kaya'], troops: { slinger: 0, clubman: 0, dinorider: 0 } } });
  assert.equal(heroOnly.squad, 'Dein Trupp sitzt drin und kommt nach dem Kampf von selbst zurück.');
});

test('Fenster im Kampf: Wer nicht darf, sieht den Grund statt der Knöpfe', () => {
  const east = cave({ id: 'cave_east', ...held(G) });
  const south = cave({ id: 'cave_south', ...held(G) });
  const why = (viewer: Partial<CaveViewer>, w = world(), others: CaveDTO[] = [], now = NOW) => {
    const c = card(held(R), w, viewer, now, others);
    assert.equal(c.action, null);
    return c.problem;
  };
  assert.equal(why({ allianceId: null }), 'Nur Allianzmitglieder kämpfen um die Dino-Höhlen.');
  assert.equal(why({ bonfire: 5 }), 'Für den Kampf um die Dino-Höhlen brauchst du Signalfeuer Stufe 6.');
  assert.equal(why({}, world(), [east]), 'Eure Allianz sitzt schon in einer Dino-Höhle. Mehr darf sie heute nicht besetzen.');
  assert.equal(why({}, world({ previousOwners: ['G'] }), [east, south]), 'Eure Allianz sitzt schon in zwei Dino-Höhlen. Mehr darf sie heute nicht besetzen.');
  assert.equal(why({}, world(), [], END), 'Der Kampf ist vorbei. Gleich steht fest, wem die Höhle gehört.');
  assert.deepEqual(card(held(R), world(), { allianceId: null }).lines, [THEME]);
  assert.deepEqual(card(held(R), world(), {}, NOW, [east]).lines, [THEME], 'die Grenze steht schon im Grund');
});

test('Fenster im Kampf: Wer in der Vorwoche eine Höhle hatte, darf zwei gewinnen', () => {
  const w = world({ previousOwners: ['G'] });
  const c = card(held(R), w, {}, NOW, [cave({ id: 'cave_east', ...held(G) })]);
  assert.equal(c.action, 'attack');
  assert.deepEqual(c.lines, [THEME, 'Eure Allianz darf heute zwei Höhlen gewinnen, weil ihr letzte Woche eine gehört hat.', STAYS]);
});

const RULES = [
  'Einmal in der Woche wird 30 Minuten lang um die vier Dino-Höhlen gekämpft. Wer eine Höhle am längsten besetzt, dem gehört sie bis zum nächsten Kampf.',
  'Mitkämpfen dürfen Allianzmitglieder ab Signalfeuer Stufe 6.',
];
const ONE = 'Eure Allianz darf im nächsten Kampf eine Höhle gewinnen.';
const TWO = 'Eure Allianz darf im nächsten Kampf zwei Höhlen gewinnen, weil ihr schon eine gehört.';
const ONLY_OWNERS = 'Hinein darf nur die Allianz, der diese Dino-Höhle gehört.';

test('Fenster unter der Woche: wem die Höhle gehört, was dort liegt, wer hineindarf, Countdown und Regeln', () => {
  const other = card({ owner: { ...R, ms: 1 } }, idle({ previousOwners: ['R'] }), { access: false }, NEXT - 90 * SEC);
  assert.deepEqual([other.title, other.sub, other.fight, other.action, other.problem, other.open], ['Dino-Höhle West', '[X: 240, Y: 600]', null, null, '', false]);
  assert.deepEqual(other.lines, ['Gehört [RAP] Raptorenzahn bis Freitag, 20:00 Uhr.', THEME, ONLY_OWNERS, 'Nächster Kampf in 90 Sek.', ...RULES, ONE]);
  const nobody = card({}, idle(), { allianceId: null, bonfire: 2 }, NEXT - 90 * SEC);
  assert.deepEqual(nobody.lines, [
    'Diese Höhle gehört noch niemandem. Gekämpft wird am Freitag um 20:00 Uhr.', THEME, ONLY_OWNERS, 'Nächster Kampf in 90 Sek.', ...RULES,
  ]);
});

test('Fenster der Besitzer: Die Kammern sind offen, das Kleingedruckte zum Kampf fällt weg', () => {
  const own = (access: boolean | null, w = idle({ previousOwners: ['G'] })) => card({ owner: { ...G, ms: 1 } }, w, { access }, NEXT - 90 * SEC);
  const lines = ['Gehört eurer Allianz bis Freitag, 20:00 Uhr.', THEME];
  assert.deepEqual([own(true).open, own(true).lines], [true, lines]);
  assert.deepEqual([own(null).open, own(null).lines], [false, lines], 'noch nicht bekannt: keine falsche Absage');
  assert.deepEqual([own(false).open, own(false).lines], [false, [
    ...lines, 'Hinein darf nur, wer beim Ende des letzten Kampfs schon in der Allianz war.', 'Nächster Kampf in 90 Sek.', ...RULES, TWO,
  ]]);
  assert.equal(own(true, world()).open, false, 'während gekämpft wird, sind die Kammern zu');
});

test('Eine fremde oder freie Höhle bleibt zu, auch wenn der Zugang noch von den alten Besitzern stammt', () => {
  for (const owner of [{ ...R, ms: 1 }, null]) assert.equal(card({ owner }, idle(), { access: true }).open, false);
  assert.equal(card({ owner: { ...R, ms: 1 } }, idle(), { access: true, allianceId: null }).open, false);
});

test('Fenster unter der Woche: In anderen Zeitzonen liegt der Kampf am Samstag', () => {
  process.env.TZ = 'Asia/Seoul';
  try {
    assert.equal(card({ owner: { ...G, ms: 1 } }, idle()).lines[0], 'Gehört eurer Allianz bis Samstag, 04:00 Uhr.');
  } finally {
    process.env.TZ = 'Europe/Berlin';
  }
});

test('Fenster nach einem Testkampf: ohne nächsten Termin kein Countdown', () => {
  const w = idle({ nextStartsAt: null });
  assert.equal(card({ owner: { ...G, ms: 1 } }, w).lines[0], 'Gehört eurer Allianz bis zum nächsten Kampf.');
  assert.deepEqual(card({ owner: { ...R, ms: 1 } }, w).lines, ['Gehört [RAP] Raptorenzahn bis zum nächsten Kampf.', THEME, ONLY_OWNERS, ...RULES, ONE]);
  assert.equal(card({}, w).lines[0], 'Diese Höhle gehört noch niemandem.');
});
