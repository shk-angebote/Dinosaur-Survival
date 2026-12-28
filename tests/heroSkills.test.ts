/** Helden-Fähigkeiten halten, was ihr Text verspricht: im Kampf, bei der Beute, beim Sammeln und auf dem Marsch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as BrowserModule from '../src/game/worldHuntAndCombat.js';
import { previewSquad } from '../src/game/rallyView.ts';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { startDelve } from '../src/server/economyCaves.ts';
import { garrisonContribution, squadLossFactor } from '../src/server/economyCombat.ts';
import { prepareSquad, startGather } from '../src/server/economyGather.ts';
import { startHunt } from '../src/server/economyHunt.ts';
import { startFireChunk } from '../src/server/fireRain.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { evaluateVolcanoSquad } from '../src/server/economyVolcano.ts';
import { serverMarchSec } from '../src/server/marchTime.ts';
import { resolveNodeArrivals } from '../src/server/nodeArrivals.ts';
import { startPvpAttack, type PvpContext } from '../src/server/pvpAttacks.ts';
import { powerOf, pvpDefender, pvpForce } from '../src/server/pvpCombat.ts';
import { evaluateRallySquad } from '../src/server/rallyTroops.ts';
import { heroPower, huntSquadPower, volcanoSquadParts } from '../src/shared/combatPower.ts';
import { gatherSpeedMult } from '../src/shared/gatherRules.ts';
import { HERO_ROSTER } from '../src/shared/heroRules.ts';
import { HERO_SKILLS, PREY_OF, skillById, skillLossFactor, skillMarchCut, skillValue } from '../src/shared/heroSkills.ts';
import { DINO_SPECIES } from '../src/shared/dinoRules.ts';
import { getHeroSkillDisplay, setLanguage } from '../src/shared/i18n.ts';
import { averageUnitPower } from '../src/shared/rallyPower.ts';
import { TROOP_RULES } from '../src/shared/troopRules.ts';
import { volcanoTarget } from '../src/shared/volcanoRallyTarget.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const HOUR = 3_600_000;
const NONE = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 } };
const LANGS = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];
const only = (over: object) => ({ slinger: 0, clubman: 0, dinorider: 0, ...over });
const hero = (level = 1) => ({ unlocked: true, level: 1, stars: 5, skills: { pvp: [level, level, level], pve: [level, level, level] } });
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { assert.ok(r.ok, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };

/** Buch mit 5.000 Soldaten jeder Art und den genannten Helden. */
function ledger(heroes: Record<string, unknown> = {}): any {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 6, workers: 0 } }, economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 0, inventory: {}, vipPoints: 0, heroes,
    troopTiers: { slinger: { 1: 5000 }, clubman: { 1: 5000 }, dinorider: { 1: 5000 } },
    stamina: 100, staminaRegenAt: T0, marketClaimAt: 0,
  }, [], 'x', T0, { authoritative: true });
  assert.ok(r.ok);
  // Die Kaufheldin übernimmt das Buch nie aus einem Browser-Stand
  if (heroes.kaya) r.ledger.heroes.kaya = heroes.kaya;
  return r.ledger;
}
const base = (id: string, l: any) => heroPower(id, l.heroes[id], l.gear);

test('Alle 60 Fähigkeiten haben eine Wirkung, und der Text nennt sie in 8 Sprachen mit ihrer Zahl', () => {
  assert.deepEqual(Object.keys(HERO_SKILLS).sort(), Object.keys(HERO_ROSTER).sort());
  assert.deepEqual(Object.keys(PREY_OF).sort(), DINO_SPECIES.map((s) => s.id).sort());
  const prefixes = { rexar: 'rx', aurelia: 'au', kaya: 'ky', valkor: 'vk', zara: 'zr', brak: 'bk', krag: 'kg', mira: 'mr', torv: 'tv', sera: 'sr' };
  let count = 0;
  for (const [id, prefix] of Object.entries(prefixes)) for (const branch of ['pvp', 'pve'] as const) for (let i = 0; i < 3; i++) {
    const effect = HERO_SKILLS[id][branch][i];
    const key = `${prefix}_${branch}${i + 1}`;
    assert.equal(skillById(key)?.effect, effect, key);
    assert.ok(skillValue(effect, 6) > skillValue(effect, 1) && skillValue(effect, 1) > 0, key);
    const texts = LANGS.map((lang) => { setLanguage(lang as never); return getHeroSkillDisplay({ id: key }, 6); });
    setLanguage('de' as never);
    for (const [n, { name, desc }] of texts.entries()) {
      assert.ok(name && desc.includes(String(skillValue(effect, 6))) && !/undefined|NaN|\{/.test(desc), `${LANGS[n]} ${key}: ${name} / ${desc}`);
    }
    assert.equal(new Set(texts.map((t) => t.desc)).size, 8, `${key} ist in jeder Sprache anders`);
    count++;
  }
  assert.equal(count, 60);
  assert.equal(skillById('xx_pvp1'), null);
  assert.equal(skillById('rx_pvp4'), null);
});

test('Schlagkraft: Die eigene Kraft des Helden zählt mehr, im PvP immer und gegen Dinos nur bei seiner Beute', () => {
  const l = ledger({ aurelia: hero(), zara: hero(3) });
  assert.equal(volcanoSquadParts(['aurelia'], {}, l.heroes, l.gear).heroBase, Math.round(base('aurelia', l) * 2.15));
  const hunt = (heroes: string[], id: string) => huntSquadPower(heroes, {}, DINO_SPECIES.find((s) => s.id === id)!, l.heroes, l.gear, 0).heroBase;
  assert.equal(hunt(['aurelia'], 'ankylosaurus'), Math.round(base('aurelia', l) * 2.05));
  assert.equal(hunt(['aurelia'], 'velociraptor'), base('aurelia', l));
  assert.equal(hunt(['zara'], 'velociraptor'), Math.round(base('zara', l) * 2.34));
  assert.equal(huntSquadPower(['aurelia'], {}, null, l.heroes, l.gear, 0).heroBase, base('aurelia', l), 'ohne Dino kein Zuschlag');
  assert.equal(volcanoSquadParts(['aurelia'], {}, { aurelia: { ...l.heroes.aurelia, unlocked: false } }, l.gear).heroBase, 0);
});

test('Soldaten: Rexar stärkt im PvP nur die Dinoreiter, am Vulkan, in der Besatzung, bei Siedlungen und in der Rallye', () => {
  const l = ledger({ rexar: hero() });
  const plain = ledger();
  const troops = only({ slinger: 100, dinorider: 100 });
  const want = 100 * TROOP_RULES.slinger.powerPerUnit + 100 * TROOP_RULES.dinorider.powerPerUnit * 1.14;
  assert.equal(volcanoSquadParts(['rexar'], troops, l.heroes, l.gear, [], l.troops.tiers).troopBase, want);
  assert.equal(garrisonContribution(l, { uid: 'x', name: 'x', heroIds: ['rexar'], heroNames: [], troops }, 0).troopBase, want);
  assert.equal(pvpForce(l, troops, ['rexar']).troopBase, want);
  assert.equal(ok(evaluateVolcanoSquad(l, ['rexar'], troops, NONE, false)).power, Math.round(want + base('rexar', l)));
  const rally = (book: any, heroIds: string[]) => ok(evaluateRallySquad(book, { slinger: 100, rider: 100, clubber: 0 }, NONE, volcanoTarget(5000), heroIds)).power;
  assert.equal(rally(l, ['rexar']), Math.round(want + base('rexar', l)));
  assert.equal(rally(plain, []), 100 * TROOP_RULES.slinger.powerPerUnit + 100 * TROOP_RULES.dinorider.powerPerUnit);
  const hunt = huntSquadPower(['rexar'], troops, null, l.heroes, l.gear, 0);
  assert.equal(hunt.troopBase, 100 * TROOP_RULES.slinger.powerPerUnit + 100 * TROOP_RULES.dinorider.powerPerUnit, 'nicht gegen Dinos');
});

test('Angriff und Verteidigung: Brak greift Siedlungen stärker an, Valkor verteidigt stärker', () => {
  const l = ledger({ brak: hero(), valkor: hero(6) });
  const troops = only({ slinger: 100 });
  assert.equal(pvpForce(l, troops, ['brak'], 'attack').bonusPct, 12);
  assert.equal(pvpForce(l, troops, ['valkor'], 'attack').bonusPct, 3 * 5 * 2.5, 'nur die Stufen, keine Verteidigung');
  assert.equal(pvpForce(l, troops, ['valkor'], 'defense').bonusPct, 3 * 5 * 2.5 + 26);
  assert.equal(pvpForce(l, troops, ['brak']).bonusPct, 0, 'Dino-Höhle: weder noch');
  const home = pvpDefender(l, NONE);
  assert.deepEqual([...home.heroIds].sort(), ['brak', 'valkor']);
  assert.equal(home.bonusPct, 37.5 + 26 + 11);
  assert.ok(powerOf(home) > 0);
  // Der Angriff auf eine Siedlung geht wirklich mit dem Angriffs-Zuschlag los
  const ledgers: any = { a: l, b: ledger() };
  const ctx: PvpContext = {
    attacks: new Map(), ledger: (uid) => ledgers[uid], putLedger: () => {}, sameAlliance: () => false, reserved: () => NONE as never,
    settlement: () => ({ tileX: 10, tileY: 10, tribeName: 'x' }) as never, travelSec: () => 60, mail: () => {}, rand: () => 0.5,
  };
  const sent = ok(startPvpAttack(ctx, { attackerUid: 'a', targetUid: 'b', heroIds: ['brak'], troops, acceptShieldLoss: true }, T0));
  assert.equal(sent.attack.force.bonusPct, 12);
});

test('Verluste: Helden senken sie, im PvP und gegen Dinos getrennt und zusammen höchstens um 60 %', () => {
  const l = ledger({ rexar: hero(), krag: hero(), aurelia: hero(6), sera: hero(6) });
  assert.equal(squadLossFactor(l, ['rexar'], 'pvp'), 0.75);
  assert.equal(squadLossFactor(l, ['rexar'], 'pve'), 0.86);
  assert.equal(squadLossFactor(l, ['rexar', 'krag'], 'pvp').toFixed(4), (0.75 * 0.93).toFixed(4));
  assert.equal(squadLossFactor(undefined, ['rexar'], 'pvp'), 1);
  assert.equal(skillLossFactor(['rexar'], { rexar: { ...hero(), unlocked: false } } as any, 'pvp'), 1, 'gesperrte Helden helfen nicht');
  assert.equal(skillLossFactor(['rexar', 'aurelia', 'krag'], { rexar: hero(6), aurelia: hero(6), krag: hero(6) } as any, 'pvp'), 0.4);
  const lost = (heroIds: string[]) => {
    const job = ok(startHunt(ledger({ rexar: hero() }), { marchId: 'm', dinoId: 'd', speciesId: 'triceratops', dinoLevel: 15, heroIds, troops: only({ slinger: 300 }) }, T0, () => 0.9)).job;
    assert.equal(job.victory, false);
    return job.losses.slinger;
  };
  assert.deepEqual([lost([]), lost(['rexar'])], [75, Math.floor(75 * 0.86)]);
  assert.equal(pvpForce(l, only({ slinger: 10 }), ['rexar']).lossFactor, 0.75);
  const delve = (heroIds: string[]) => ok(startDelve(ledger({ rexar: hero() }), { ok: true, caveId: 'cave_west', fight: 1, easy: false } as const,
    { marchId: 'm', depth: 10, heroIds, troops: only({ dinorider: 300 }) }, T0, () => 0.99)).job.wounded.dinorider;
  assert.ok(delve(['rexar']) < delve([]), 'auch in den Kammern einer Dino-Höhle');
  // Rallye: am Vulkan die PvP-Fähigkeit, gegen einen Boss die gegen Dinos
  const rally = (target: any) => ok(evaluateRallySquad(l, { slinger: 100, rider: 0, clubber: 0 }, NONE, target, ['rexar'])).lossFactor;
  assert.deepEqual([rally(volcanoTarget(5000)), rally({ ...volcanoTarget(5000), type: 'dino_boss', targetId: 'boss_obsidian_stego_1', icon: 'stegosaurus' })], [0.75, 0.86]);
});

test('Jagdbeute: Kaya bringt mehr Fleisch und Fell, Steine bleiben gleich', () => {
  const run = (heroIds: string[]) => ok(startHunt(ledger({ kaya: hero(6) }), { marchId: 'm', dinoId: 'd', speciesId: 'compsognathus', dinoLevel: 1, heroIds, troops: only({ dinorider: 300 }) }, T0, () => 0.3)).job.resources;
  const [plain, kaya] = [run([]), run(['kaya'])];
  assert.equal(kaya.meat, Math.round(plain.meat! * 1.32));
  assert.equal(kaya.fur, Math.round(plain.fur! * 1.32));
});

/** Trupp zu einer Stelle mit 300 Stein: Auftrag nach der Ankunft. */
function gather(heroes: Record<string, unknown>, heroIds: string[], resource = 'stone') {
  const l = ledger(heroes);
  const nodes: any = { n1: { id: 'n1', xPct: 40, yPct: 40, resource, level: 4, capacity: 300, remaining: 300, spawnVersion: 1, updatedAt: T0 } };
  ok(startGather(l, nodes, 'a', { marchId: 'm', nodeId: 'n1', heroIds, troops: { slinger: 200 }, travelSec: 100 }, T0, () => 0.99));
  resolveNodeArrivals(nodes, T0 + 100_000, [], () => 0.5, { get: () => l, put: () => {} });
  const job = l.world.gathers[0];
  assert.ok(job.resolved && job.amount > 0);
  return { ...job, left: nodes.n1.remaining, gatherMs: job.gatherEndsAt - job.arriveAt, homeMs: job.returnAt - job.gatherEndsAt };
}

test('Sammeln: Krag holt mehr Stein und ist schneller, beim Holz hilft er nicht', () => {
  const heroes = { krag: hero(6), zara: hero() };
  const [krag, zara] = [gather(heroes, ['krag']), gather(heroes, ['zara'])];
  assert.deepEqual([zara.amount, krag.amount], [300, 396]);
  assert.deepEqual([zara.left, krag.left], [0, 0], 'aus der Stelle kommt gleich viel');
  assert.ok(krag.gatherMs < zara.gatherMs);
  assert.deepEqual([gather(heroes, ['krag'], 'wood').amount, gather(heroes, ['krag'], 'wood').gatherMs], [300, gather(heroes, ['zara'], 'wood').gatherMs]);
  // Die Vorschau im Browser rechnet dasselbe Tempo
  const preview = (resource: string) => (BrowserModule as any).calcGatherSquadSpeedMult({ resource, heroIds: ['krag'], troops: { slinger: 20 }, heroes });
  assert.equal(preview('stone'), gatherSpeedMult('stone', 1, 20, 0, [], 0.32));
  assert.equal(preview('wood'), gatherSpeedMult('wood', 1, 20, 0, []));
});

test('Sammeln: Wird der Trupp zur Halbzeit vertrieben, behält er die Hälfte mit Zuschlag, und die Stelle bekommt den Rest ohne Zuschlag zurück', () => {
  const krag = { ...hero(), skills: { pvp: [1, 1, 1], pve: [1, 1, 6] } };
  const books: any = { a: ledger({ krag }), b: ledger() };
  const nodes: any = { n1: { id: 'n1', xPct: 40, yPct: 40, resource: 'stone', level: 4, capacity: 300, remaining: 300, spawnVersion: 1, updatedAt: T0 } };
  const settle = (now: number) => resolveNodeArrivals(nodes, now, [], () => 0.5, { get: (uid: string) => books[uid], put: () => {} } as never);
  ok(startGather(books.a, nodes, 'a', { marchId: 'm1', nodeId: 'n1', heroIds: ['krag'], troops: { slinger: 60 }, travelSec: 100 }, T0, () => 0.99));
  settle(T0 + 100_000);
  const job = books.a.world.gathers[0];
  assert.deepEqual([job.amount, nodes.n1.remaining], [396, 0]);
  const half = (job.gatherEndsAt - job.arriveAt) / 2;
  ok(startGather(books.b, nodes, 'b', { marchId: 'm2', nodeId: 'n1', heroIds: [], troops: { slinger: 300 }, travelSec: 100, acceptShieldLoss: true }, job.arriveAt + half - 100_000, () => 0.99));
  settle(job.arriveAt + half);
  assert.equal(job.contest.won, false);
  assert.equal(job.amount, 198, '150 aus der Stelle, dazu 32 %');
  assert.equal(books.b.world.gathers[0].amount + nodes.n1.remaining, 150, 'die andere Hälfte gehört wieder der Stelle');
});

test('Marsch: Kaya kürzt den Weg zu Dinos, Mira zu Sammelstellen, Brak alles, Zara nur den Rückweg', () => {
  const heroes: any = { kaya: hero(6), mira: hero(6), brak: hero(6), zara: hero(6) };
  const cut = (id: string) => (['hunt', 'gather', 'home'] as const).map((way) => skillMarchCut([id], heroes, way));
  assert.deepEqual(cut('kaya'), [0.16, 0, 0]);
  assert.deepEqual(cut('mira'), [0, 0.24, 0]);
  assert.deepEqual(cut('brak'), [0.24, 0.24, 0]);
  assert.deepEqual(cut('zara'), [0, 0, 0.24]);
  const l = ledger({ zara: hero(6), brak: hero(6) });
  const way = (c?: number) => serverMarchSec(l, { tileX: 100, tileY: 100 }, { xPct: 60, yPct: 60 }, 0, c);
  assert.equal(way(0.24), Math.round(way() * 0.76));
  const home = gather({ zara: hero(6) }, ['zara']);
  assert.equal(home.homeMs, 76_000);
  assert.equal(gather({ brak: hero(6) }, ['brak']).homeMs, 100_000);
  const chunk = ok(startFireChunk(ledger({ zara: hero(6) }), { startsAt: T0, endsAt: T0 + HOUR, chunks: [{ id: 'fire_1', xPct: 10, yPct: 80 }] },
    { marchId: 'm', nodeId: 'fire_1', heroIds: ['zara'], troops: {}, travelSec: 100 }, T0, () => 0.5)).job;
  assert.equal(chunk.returnAt - chunk.gatherEndsAt, 76_000, 'auch vom Glutbrocken');
  const job = ok(startHunt(l, { marchId: 'h', dinoId: 'd', speciesId: 'compsognathus', dinoLevel: 1, heroIds: ['zara'], troops: only({ dinorider: 300 }), travelSec: 100 }, T0, () => 0.5)).job;
  assert.deepEqual([job.arriveAt - T0, job.returnAt - job.arriveAt], [100_000, 76_000]);
  assert.equal(ok(prepareSquad(ledger({ zara: hero(6) }), { heroIds: ['zara'], troops: { slinger: 1 }, travelSec: 100 }, T0 + HOUR)).squad.arriveAt, T0 + HOUR + 100_000);
});

test('Browser: Jagd, Vulkan und Rallye zeigen mit Helden dieselbe Kraft wie der Server', () => {
  const { calcHuntSquadPower, calcGatherSquadPower } = BrowserModule as any;
  const l = ledger({ rexar: hero(2), aurelia: hero(4), brak: hero(3) });
  const heroIds = ['rexar', 'aurelia', 'brak'];
  const troops = { slinger: 60, clubman: 40, dinorider: 80 };
  const species = DINO_SPECIES.find((s) => s.id === 'triceratops')!;
  const roles: any = { rexar: 'Tank', aurelia: 'Fernkampf', brak: 'Nahkampf' };
  const args = {
    heroIds, troops, species, state: { heroes: l.heroes, troopTiers: l.troops.tiers, completedTechs: ['war_rider_1'] },
    heroesList: heroIds.map((id) => ({ id, role: roles[id] })), troopDefs: Object.fromEntries(Object.entries(TROOP_RULES).map(([k, r]) => [k, { powerPerUnit: r.powerPerUnit }])),
    getHeroPower: (def: any) => base(def.id, l),
  };
  assert.deepEqual(calcHuntSquadPower(args), huntSquadPower(heroIds, troops, species, l.heroes, l.gear, 0, ['war_rider_1'], l.troops.tiers));
  l.inputs.completedTechs = ['war_rider_1'];
  assert.equal(calcGatherSquadPower(args).total, ok(evaluateVolcanoSquad(l, heroIds, troops, NONE, false)).power);
  assert.equal(calcGatherSquadPower({ ...args, side: 'attack' }).total, Math.round(powerOf(pvpForce(l, troops, heroIds, 'attack'))));

  const snap: any = { unitPower: averageUnitPower(l.troops.tiers, ['war_rider_1']), vipPowerPct: 0, volcanoPowerPct: 0, heroState: l.heroes, completedTechs: ['war_rider_1'], troopTiers: l.troops.tiers, heroes: heroIds.map((id) => ({ id, power: base(id, l) })) };
  const boss: any = { ...volcanoTarget(5000), type: 'dino_boss', targetId: 'boss_obsidian_stego_1', icon: 'stegosaurus' };
  for (const target of [volcanoTarget(5000), boss]) {
    const sent = { slinger: 60, clubber: 40, rider: 80 };
    assert.equal(previewSquad(target, sent, heroIds, snap).power, ok(evaluateRallySquad(l, sent, NONE, target, heroIds)).power, target.type);
  }
  const alone = (id: string, target: any) => ok(evaluateRallySquad(l, { slinger: 1, rider: 0, clubber: 0 }, NONE, target, [id])).heroBase;
  assert.equal(alone('aurelia', boss), Math.round(base('aurelia', l) * 3.1), 'gepanzerter Boss');
  assert.equal(alone('aurelia', { ...boss, icon: 'velociraptor' }), base('aurelia', l));
});
