import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand, type CommandContext } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { sanitizeNodeWorld } from '../src/server/nodeWorld.ts';
import { sanitizeDinoWorld } from '../src/server/dinoWorld.ts';
import type { FireRainState } from '../src/server/fireRain.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const NOON = Date.UTC(2027, 0, 10, 11);
const EVENING = Date.UTC(2027, 0, 10, 18);
const T = NOON + 5 * MIN;

function blob(over: any = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, inventory: { march_boost_50: 2 }, vipPoints: 0,
    troopTiers: { slinger: { 1: 100 }, clubman: {}, dinorider: {} },
    heroes: { zara: { unlocked: true, level: 1, stars: 1 } },
    stamina: 100, staminaRegenAt: NOON, marketClaimAt: 0,
    ...over,
  };
}
function player(uid: string, over: any = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], uid, NOON, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const rainOf = (startsAt: number, prefix: string): FireRainState => ({
  startsAt, endsAt: startsAt + HOUR, chunks: Array.from({ length: 5 }, (_, i) => ({ id: `fire_${prefix}_${i + 1}`, xPct: 10 + 2 * i, yPct: 80 })),
});

/** Welt mit Mittags-Regen (Brocken fire_m_1 bis fire_m_5) und den Büchern der Spieler. */
function world(...uids: string[]) {
  const w = {
    rain: rainOf(NOON, 'm'),
    books: new Map(uids.map((u) => [u, player(u)])),
    ctx: {} as CommandContext,
    cmd(uid: string, command: any, now = T) {
      const r = executeEconomyCommand(w.books.get(uid)!, uid, command, { ...w.ctx, fireRain: w.rain }, now, sanitizeDinoWorld(undefined, NOON), sanitizeNodeWorld(undefined));
      w.books.set(uid, r.ledger);
      return r.response as any;
    },
    send: (uid: string, marchId: string, chunk: string, over: any = {}, now = T) =>
      w.cmd(uid, { type: 'gather_start', expeditionId: marchId, targetId: `fire_${chunk}`, huntTroops: { slinger: 5 }, itemIds: [], travelSec: 60, ...over }, now),
    collect: (uid: string, marchId: string, now: number) => w.cmd(uid, { type: 'gather_collect', expeditionId: marchId }, now),
    job: (uid: string, marchId: string) => w.books.get(uid)!.world!.gathers!.find((g) => g.id === marchId)!,
    tally: (uid: string) => w.books.get(uid)!.world!.fireRain?.chunks ?? 0,
  };
  return w;
}

test('Losschicken: Beute und alle Zeiten stehen sofort fest, der Brocken ist vergeben', () => {
  const w = world('a');
  const r = w.send('a', 'g1', 'm_1');
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const j = w.job('a', 'g1');
  assert.deepEqual([j.nodeId, j.resource, j.amount, j.xp, j.resolved], ['fire_m_1', 'stone', 400, 0, true]);
  assert.equal(j.items.amethystSmall, 3);
  assert.deepEqual([j.arriveAt, j.gatherEndsAt, j.returnAt], [T + 1 * MIN, T + 3 * MIN, T + 4 * MIN]);
  assert.ok(j.squadPower > 0);
  assert.deepEqual(w.rain.chunks.map((c) => c.takenUntil), [T + 3 * MIN, undefined, undefined, undefined, undefined]);
  assert.equal(r.world.fireRain.chunks, 1, 'der Browser bekommt den Zähler mit');
});

test('Losschicken: ein Held allein reicht', () => {
  const w = world('a');
  assert.equal(w.send('a', 'g1', 'm_1', { itemIds: ['zara'], huntTroops: {} }).ok, true);
});

test('Abholen: erst nach der Rückkehr, genau einmal, zählt als Sammelauftrag der Woche', () => {
  const w = world('a');
  w.send('a', 'g1', 'm_1');
  const j = structuredClone(w.job('a', 'g1'));
  assert.equal(w.collect('a', 'g1', j.returnAt - 1).code, 'not_ready');
  const before = w.books.get('a')!.resources.stone;
  const r = w.collect('a', 'g1', j.returnAt);
  assert.deepEqual(r.gatherCollected, { id: 'g1', resource: 'stone', amount: 400, items: j.items, xp: 0 });
  const book = w.books.get('a')!;
  assert.equal(book.resources.stone, before + 400);
  assert.equal(book.inventory!.amethystSmall, 3);
  assert.equal(book.weekly!.counts.gathers, 1);
  assert.equal(w.collect('a', 'g1', j.returnAt).code, 'no_gather');
});

test('Stein: 10 Minuten der eigenen Produktion', () => {
  const w = world();
  w.books.set('a', player('a', { pop: { total: 40, growthProgress: 0, injured: 0, injuryHealsAt: 0 }, buildings: { bonfire: { level: 5, workers: 0 }, quarry: { level: 5, workers: 10 } } }));
  w.send('a', 'g1', 'm_1');
  const { amount } = w.job('a', 'g1');
  // Ohne Brocken wächst der Stein in derselben Zeit durch den Steinbruch
  const own = w.books.get('a')!.resources.stone;
  w.cmd('a', { type: 'stamina_claim' }, T + 10 * MIN);
  const produced = w.books.get('a')!.resources.stone - own;
  assert.ok(amount > 500, `nur ${amount}`);
  assert.ok(Math.abs(amount - produced) / produced < 0.1, `Brocken ${amount}, 10 Minuten Steinbruch ${Math.round(produced)}`);
});

test('Vergeben: Der zweite Spieler geht leer aus, ihm wird nichts gezählt und kein Soldat gebunden', () => {
  const w = world('a', 'b');
  w.send('a', 'g1', 'm_1');
  const takenUntil = w.rain.chunks[0].takenUntil;
  assert.equal(w.send('b', 'g1', 'm_1').code, 'chunk_taken');
  assert.equal(w.tally('b'), 0);
  assert.equal(w.books.get('b')!.world!.gathers!.length, 0);
  assert.equal(w.rain.chunks[0].takenUntil, takenUntil);
  assert.equal(w.send('b', 'g1', 'm_2').ok, true);
});

test('Grenze: höchstens 3 je Regen, auch wenn die Trupps schon zurück sind; der nächste Regen zählt neu', () => {
  const w = world('a');
  for (const n of [1, 2, 3]) {
    assert.equal(w.send('a', `g${n}`, `m_${n}`, {}, T + n * 5 * MIN).ok, true);
    assert.equal(w.collect('a', `g${n}`, T + n * 5 * MIN + 4 * MIN).ok, true);
  }
  assert.equal(w.send('a', 'g4', 'm_4', {}, T + 30 * MIN).code, 'chunk_limit');
  assert.equal(w.rain.chunks[3].takenUntil, undefined, 'der vierte Brocken bleibt für andere frei');
  assert.equal(w.tally('a'), 3);
  w.rain = rainOf(EVENING, 'e');
  assert.equal(w.send('a', 'g5', 'e_1', {}, EVENING + MIN).ok, true);
  assert.equal(w.tally('a'), 1);
});

test('Abgelehnt: Der Brocken bleibt frei, und nichts wird gezählt', () => {
  const cases: Record<string, any> = {
    no_squad: { huntTroops: {} },
    invalid_troops: { huntTroops: { slinger: 101 } },
    invalid_heroes: { itemIds: ['gibtsnicht'] },
    duplicate: { expeditionId: 'lang' },
    no_chunk: { expeditionId: '' },
  };
  const w = world('a');
  w.send('a', 'lang', 'm_5');
  for (const [code, over] of Object.entries(cases)) {
    assert.equal(w.send('a', 'neu', 'm_1', over).code, code);
    assert.equal(w.rain.chunks[0].takenUntil, undefined, code);
    assert.equal(w.tally('a'), 1, code);
  }
  // Vulkan-Besatzung und Angriffe auf Siedlungen stehen nicht im Buch, binden aber auch Helden, Soldaten und Märsche
  const reserved = { heroIds: ['zara'], troops: { slinger: 90, clubman: 0, dinorider: 0 } };
  w.ctx = { reserved };
  assert.equal(w.send('a', 'neu', 'm_1', { itemIds: ['zara'] }).code, 'invalid_heroes');
  assert.equal(w.send('a', 'neu', 'm_1', { huntTroops: { slinger: 6 } }).code, 'invalid_troops');
  w.ctx = { reserved: { ...reserved, marches: 5 } };
  assert.equal(w.send('a', 'neu', 'm_1').code, 'busy');
  assert.equal(w.rain.chunks[0].takenUntil, undefined);
  assert.equal(w.tally('a'), 1);
});

test('Gebunden: Soldaten und Helden eines Trupps können nicht noch einmal los', () => {
  const w = world('a');
  assert.equal(w.send('a', 'g1', 'm_1', { huntTroops: { slinger: 60 }, itemIds: ['zara'] }).ok, true);
  assert.equal(w.send('a', 'g2', 'm_2', { huntTroops: { slinger: 41 } }).code, 'invalid_troops');
  assert.equal(w.send('a', 'g2', 'm_2', { itemIds: ['zara'] }).code, 'invalid_heroes');
  assert.equal(w.send('a', 'g2', 'm_2', { huntTroops: { slinger: 40 } }).ok, true);
});

test('Kein Brocken: unbekannte Kennung, vorbei, abgeschaltet', () => {
  const w = world('a');
  assert.equal(w.send('a', 'g1', 'alt_1').code, 'no_chunk');
  assert.equal(w.send('a', 'g1', 'm_1', {}, w.rain.endsAt).code, 'no_chunk');
  const off: any = executeEconomyCommand(w.books.get('a')!, 'a', { type: 'gather_start', expeditionId: 'g1', targetId: 'fire_m_1', huntTroops: { slinger: 5 } } as any, {}, T, undefined, sanitizeNodeWorld(undefined));
  assert.equal(off.response.code, 'no_chunk');
});

test('Ende: Wer kurz vorher losgeschickt hat, bekommt seine Beute', () => {
  const w = world('a');
  assert.equal(w.send('a', 'g1', 'm_1', { travelSec: 600 }, w.rain.endsAt - 1).ok, true);
  w.rain = { startsAt: NOON, endsAt: NOON + HOUR, chunks: [] };
  const { returnAt } = w.job('a', 'g1');
  assert.equal(returnAt, NOON + HOUR - 1 + 22 * MIN);
  assert.equal(w.collect('a', 'g1', returnAt).ok, true);
});

test('Vulkanasche: höchstens 3 am Tag über beide Regen, getrennt vom Limit der Expeditionen', (t) => {
  t.mock.method(Math, 'random', () => 0); // jeder Wurf gelingt
  const w = world('a');
  const ashDaily = { day: Math.floor(NOON / (24 * HOUR)), count: 15 };
  w.books.get('a')!.ashDaily = { ...ashDaily };
  const ashOf = (marchId: string, chunk: string, now: number) => {
    assert.equal(w.send('a', marchId, chunk, {}, now).ok, true);
    const { items, returnAt } = w.job('a', marchId);
    assert.equal(items.goldenBones, 1, 'nur die Asche ist begrenzt');
    w.collect('a', marchId, returnAt);
    return items.volcanicAsh ?? 0;
  };
  assert.deepEqual([1, 2, 3].map((n) => ashOf(`m${n}`, `m_${n}`, T + n * 5 * MIN)), [1, 1, 1]);
  assert.equal(w.books.get('a')!.inventory!.volcanicAsh, 3);
  assert.deepEqual(w.books.get('a')!.ashDaily, ashDaily);
  w.rain = rainOf(EVENING, 'e');
  assert.equal(ashOf('e1', 'e_1', EVENING + MIN), 0);
  w.rain = rainOf(NOON + 24 * HOUR, 'n');
  assert.equal(ashOf('n1', 'n_1', NOON + 24 * HOUR + MIN), 1);
});

test('Feuerring: Er bleibt, denn um Brocken wird nicht gekämpft', () => {
  const w = world('a');
  w.books.get('a')!.shieldUntil = T + 5 * HOUR;
  assert.equal(w.send('a', 'g1', 'm_1').ok, true);
  assert.equal(w.books.get('a')!.shieldUntil, T + 5 * HOUR);
});

test('Tempo-Item: verkürzt Hin- und Rückweg, während der Bergung wird es nicht verbraucht', () => {
  const w = world('a');
  w.send('a', 'g1', 'm_1');
  const boost = (now: number) => w.cmd('a', { type: 'march_boost', expeditionId: 'g1', itemId: 'march_boost_50' }, now);
  const times = () => [w.job('a', 'g1').arriveAt, w.job('a', 'g1').gatherEndsAt, w.job('a', 'g1').returnAt].map((x) => (x - T) / SEC);
  assert.deepEqual(times(), [60, 180, 240]);
  assert.equal(boost(T + 20 * SEC).ok, true);
  assert.deepEqual(times(), [40, 160, 220]);
  assert.equal(w.rain.chunks[0].takenUntil, T + 160 * SEC, 'der Brocken ist früher geborgen');
  assert.equal(boost(T + 100 * SEC).code, 'no_march');
  assert.equal(w.books.get('a')!.inventory!.march_boost_50, 1);
  assert.equal(boost(T + 180 * SEC).ok, true);
  assert.deepEqual(times(), [40, 160, 200]);
  assert.equal(w.rain.chunks[0].takenUntil, T + 160 * SEC);
});

test('Speichern und Abgleich: Auftrag und Zähler bleiben erhalten, kaputte Zähler stören nicht', () => {
  const w = world('a');
  w.send('a', 'g1', 'm_1');
  const book = w.books.get('a')!;
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(book)))!;
  assert.deepEqual(loaded.world!.gathers, book.world!.gathers);
  assert.deepEqual(loaded.world!.fireRain, book.world!.fireRain);
  const synced: any = reconcileEconomy(book, blob(), [], 'a', T + MIN, { authoritative: true });
  assert.deepEqual(synced.ledger.world.fireRain, book.world!.fireRain);
  assert.deepEqual(synced.ledger.world.gathers, book.world!.gathers);
  const broken = JSON.parse(JSON.stringify(book));
  broken.world.fireRain = 'kaputt';
  w.books.set('a', sanitizeLedger(broken)!);
  assert.equal(w.send('a', 'g2', 'm_2').ok, true);
  assert.equal(w.tally('a'), 1);
});

test('Zurückrufen geht beim Glutbrocken nicht: Seine Beute steht seit dem Losschicken fest, der Brocken bleibt vergeben', () => {
  const w = world('a');
  w.send('a', 'g1', 'm_1');
  const job = structuredClone(w.job('a', 'g1'));
  for (const now of [T + 10 * SEC, job.arriveAt + 10 * SEC]) {
    const r = w.cmd('a', { type: 'gather_recall', expeditionId: 'g1' }, now);
    assert.deepEqual([r.ok, r.code], [false, 'no_recall']);
  }
  assert.deepEqual(w.job('a', 'g1'), job);
  assert.equal(w.rain.chunks[0].takenUntil, job.gatherEndsAt);
});
