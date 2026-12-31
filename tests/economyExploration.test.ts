import test from 'node:test';
import assert from 'node:assert/strict';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { sanitizeExplorationState } from '../src/server/economyExploration.ts';
import { calcExplorationIdle, getExplorationStage } from '../src/shared/explorationConfig.ts';
import { activeCompanion, companionAttackPct } from '../src/shared/companionRules.ts';
import { huntSquadPower } from '../src/shared/combatPower.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';
import { withHunt } from './fixtures/ledger.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const UID = 'guest_expl1';

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 5, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10, inventory: { bones: 1 }, vipPoints: 0,
    exploration: { season: 2, highestCleared: 0, idleSince: T0, battles: 0, wins: 0 },
    // Die Kampfkraft kommt aus den Helden im Buch, die vielen Soldaten dürfen nichts ausmachen
    troopTiers: { slinger: { 1: 100000 }, clubman: {}, dinorider: {} },
    heroes: { zara: { unlocked: true, level: 20 } },
    ...over,
  };
}
function first(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(over), [], UID, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}
const cmd = (l: EconomyLedgerDTO, c: any, now = T0 + 1000) => executeEconomyCommand(l, UID, c, {}, now) as any;
const hero = { id: 'h1', name: 'Held', shortName: 'H', role: 'tank', rarity: 'rare', color: '#fff', level: 3, skillName: 'Hieb' };

test('Übernahme: Stand wird einmalig übernommen und begrenzt, Browser kann danach nichts mehr setzen', () => {
  const l = first({ exploration: { season: 2, highestCleared: 9999, idleSince: T0 + 99999999, battles: 5, wins: 99 } });
  assert.equal(l.exploration!.highestCleared, 200);
  assert.equal(l.exploration!.idleSince, T0, 'Zukunft auf jetzt begrenzt');
  assert.equal(l.exploration!.wins, 99);
  assert.ok(l.exploration!.battles >= l.exploration!.wins);
  const r: any = reconcileEconomy(l, blob({ resources: l.resources, exploration: { season: 2, highestCleared: 1, idleSince: 1, battles: 0, wins: 0 } }), [], UID, T0 + 10_000, { authoritative: true });
  assert.equal(r.ledger.exploration.highestCleared, 200);
  assert.equal(r.response.exploration.highestCleared, 200);
});

test('Kampf: nur Helden, die im Dorf sind, wie im Fenster angezeigt; Soldaten zählen nicht', () => {
  const heroes = { zara: { unlocked: true, level: 10 }, mira: { unlocked: true, level: 1 }, brak: { unlocked: true, level: 1 } };
  const l = first({ troopTiers: { slinger: { 1: 100 }, clubman: { 1: 50 }, dinorider: {} }, heroes });
  const fight = (ledger: EconomyLedgerDTO, reserved?: unknown) =>
    (executeEconomyCommand(structuredClone(ledger), UID, { type: 'exploration_fight', squadPower: 1, heroes: [] } as any, { reserved } as any, T0 + 1000) as any).response;
  const power = (heroIds: string[]) =>
    huntSquadPower(heroIds, {}, { id: getExplorationStage(1).speciesId, counterRole: getExplorationStage(1).counterRole }, l.heroes!, l.gear, 0).total;
  assert.equal(fight(l).explorationResult.squadPower, power(['zara', 'brak']));
  // Zara ist auf der Jagd: Mira rückt nach
  const hunting = withHunt(l, T0, { slinger: 80 }, ['zara']);
  assert.equal(fight(hunting).explorationResult.squadPower, power(['mira', 'brak']));
  // Dazu Brak in einer Rallye
  const reserved = { heroIds: ['brak'], troops: { slinger: 0, clubman: 50, dinorider: 0 } };
  assert.equal(fight(hunting, reserved).explorationResult.squadPower, power(['mira']));
  assert.equal(fight(hunting, { heroIds: ['brak', 'mira'], troops: { slinger: 0, clubman: 0, dinorider: 0 } }).code, 'no_squad', 'Soldaten allein genügen nicht');
});

test('Kampf: Sieg schaltet die nächste Stufe frei und schreibt Erstbelohnung gut', () => {
  const l = first();
  const r = cmd(l, { type: 'exploration_fight', squadPower: 1_000_000, heroes: [hero] });
  assert.equal(r.response.ok, true);
  assert.equal(r.response.explorationResult.victory, true);
  assert.equal(r.response.explorationResult.stage, 1);
  assert.equal(r.ledger.exploration.highestCleared, 1);
  assert.equal(r.ledger.exploration.wins, 1);
  const rw = getExplorationStage(1).rewards;
  assert.ok(Math.abs(r.ledger.resources.wood - l.resources.wood - rw.resources.wood!) < 1, 'Holz-Belohnung');
  assert.equal(r.ledger.inventory.bones, 1 + rw.items.bones);
  assert.equal(r.ledger.inventory.heroXp, rw.items.heroXp);
  assert.equal(r.response.explorationRewards.items.heroXp, rw.items.heroXp);
});

test('Kampf: Niederlage bringt keine Belohnung und keine neue Stufe (auch nicht nach vielen Versuchen)', () => {
  let defeats = 0;
  for (let i = 0; i < 40; i++) {
    const l = first({ exploration: { season: 2, highestCleared: 60, idleSince: T0, battles: 0, wins: 0 } });
    const r = cmd(l, { type: 'exploration_fight', squadPower: 1_000_000_000, heroes: [] });
    assert.equal(r.response.ok, true);
    assert.equal(r.ledger.exploration.battles, 1);
    if (!r.response.explorationResult.victory) {
      defeats++;
      assert.equal(r.ledger.exploration.highestCleared, 60);
      assert.equal(r.ledger.inventory.bones, 1);
      assert.equal(r.response.explorationRewards, undefined);
    }
  }
  assert.equal(defeats, 40, 'Ein zu schwacher Held verliert immer, auch wenn der Browser eine riesige Kraft behauptet und es oft versucht');
});

test('Kampf: Stufe bestimmt der Server, nicht der Browser; ohne Trupp keine Anfrage', () => {
  const l = first();
  const r = cmd(l, { type: 'exploration_fight', squadPower: 1_000_000, stage: 50, heroes: [] } as any);
  assert.equal(r.response.explorationResult.stage, 1);
  const empty = first({ heroes: {} });
  assert.equal(cmd(empty, { type: 'exploration_fight', squadPower: 1e9 }).response.code, 'no_squad');
  const max = first({ exploration: { season: 2, highestCleared: 200, idleSince: T0, battles: 0, wins: 0 } });
  assert.equal(cmd(max, { type: 'exploration_fight', squadPower: 1e6 }).response.code, 'max_stage');
});

test('Idle-Beute: nach Serverzeit, gedeckelt, einmal abholbar', () => {
  const l = first({ exploration: { season: 2, highestCleared: 20, idleSince: T0, battles: 20, wins: 20 } });
  assert.equal(cmd(l, { type: 'exploration_claim_idle' }, T0).response.code, 'no_loot');
  const later = T0 + 30 * 3_600_000; // 30 h, Deckel 12 h
  const exp = calcExplorationIdle(20, T0, later);
  const r = cmd(l, { type: 'exploration_claim_idle' }, later);
  assert.equal(r.response.ok, true);
  assert.equal(r.response.explorationRewards.resources.meat, exp.resources.meat);
  assert.equal(exp.hours, 12);
  assert.equal(r.ledger.inventory.heroXp, exp.items.heroXp);
  assert.equal(r.ledger.exploration.idleSince, later);
  assert.equal(cmd(r.ledger, { type: 'exploration_claim_idle' }, later).response.code, 'no_loot');
});

test('Speichern/Laden übersteht', () => {
  const l = first();
  const r = cmd(l, { type: 'exploration_fight', squadPower: 1_000_000, heroes: [hero] });
  const back = sanitizeLedger(JSON.parse(JSON.stringify(r.ledger)));
  assert.equal(back!.exploration!.highestCleared, 1);
  assert.deepEqual(sanitizeExplorationState(null, T0), { season: 2, highestCleared: 0, idleSince: T0, battles: 0, wins: 0 });
});

test('Kampf: der gewählte Begleiter zählt mit wie bei der Jagd und wie in der Anzeige', () => {
  const l = first();
  const { speciesId, counterRole } = getExplorationStage(1);
  const powerOf = (ledger: EconomyLedgerDTO) => cmd(ledger, { type: 'exploration_fight', squadPower: 1, heroes: [] }).response.explorationResult.squadPower;
  const expected = (pct: number) => huntSquadPower(['zara'], {}, { id: speciesId, counterRole }, l.heroes!, l.gear, pct).total;
  const pets = { sabertooth: { level: 25, stars: 5, gear: {} } };
  const withPet = (active?: string) => ({ ...structuredClone(l), companions: { pets, ...(active ? { active } : {}) } }) as unknown as EconomyLedgerDTO;
  const pct = companionAttackPct(activeCompanion(withPet('sabertooth').companions, T0 + 1000)?.bonus, 'dinos');
  assert.ok(pct > 5, `Der Säbelzahntiger bringt Angriff (${pct})`);
  assert.equal(powerOf(withPet('sabertooth')), expected(pct));
  assert.equal(powerOf(withPet()), expected(0), 'nicht gewählt: kein Zuschlag');
});
