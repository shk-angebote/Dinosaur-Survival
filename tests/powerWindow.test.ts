/** Kampfkraft-Fenster: Unter „Aktuelle Spielerwerte & Limits“ stehen nur Werte, mit denen der Server wirklich rechnet. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlayerPowerStatsModal } from '../src/components/PlayerPowerStatsModal.tsx';
import { reconcileEconomy } from '../src/server/economyAuthority.ts';
import { squadLossFactor } from '../src/server/economyCombat.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import { serverMarchSec } from '../src/server/marchTime.ts';
import { pvpDefencePower } from '../src/server/pvpCombat.ts';
import { NO_ALLIANCE_BONUS } from '../src/shared/allianceEconomy.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';
import * as HealRules from '../src/shared/healRules.ts';
import { createInitialHeroState, HERO_ROSTER } from '../src/shared/heroRules.ts';
import { SUPPORTED_LANGUAGES, setLanguage, t as translate } from '../src/shared/i18n.ts';
import { heroMarchPct, marchSpeedPct } from '../src/shared/marchRules.ts';
import { tavernLevel, marchCapacity, maxMarchCapacity, rallyCapacity } from '../src/shared/marchSize.ts';
import { troopBonusPct } from '../src/shared/powerRules.ts';
import { pvpBarricade } from '../src/shared/pvpRules.ts';
import { lossFactor, researchBonus } from '../src/shared/researchTree.ts';
import { getVipRule } from '../src/shared/vipRules.ts';
import { fn } from './fixtures/gameRuntime.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const hero = (level: number, stars: number) => ({ ...createInitialHeroState(), unlocked: true, level, stars });
const TECHS = ['nets', 'set_march_1', 'set_march_2', 'set_rally_1', 'set_heal_speed_1', 'war_losses_1', 'war_losses_2', 'war_march_1'];
const ALLIANCE = { ...NO_ALLIANCE_BONUS, powerPct: 12, healingPct: 15 };
const VIP_POINTS = 60_000;

function playerLedger(over: Record<string, unknown> = {}): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 }, ember: 80, morale: 100,
    pop: { total: 10, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 20, workers: 0 }, barricade: { level: 12, workers: 0 }, infirmary: { level: 10, workers: 4 } },
    economyInputs: { ...structuredClone(NEUTRAL_INPUTS), completedTechs: TECHS }, sapphires: 0, vipPoints: VIP_POINTS, inventory: {},
    troopTiers: { slinger: { 1: 10 }, clubman: { 1: 5 }, dinorider: { 1: 2 } },
    heroes: { rexar: hero(22, 2), valkor: hero(30, 4), aurelia: hero(30, 3), mira: hero(10, 2), brak: hero(5, 1) },
    equipmentBag: [], exploration: { highestCleared: 0, idleSince: T0, battles: 0, wins: 0 }, ...over,
  }, [], 'guest_limits', T0, { authoritative: true });
  assert.ok(r.ok);
  return { ...r.ledger, inputs: { ...r.ledger.inputs, completedTechs: TECHS, alliance: ALLIANCE } };
}

/** Der Abschnitt so, wie ihn das Spiel im Browser füllt. */
function limitsOf(ledger: EconomyLedgerDTO, volcanoPct = 0, auraPct = 0) {
  const state = { buildings: ledger.buildings, heroes: ledger.heroes, completedTechs: ledger.inputs.completedTechs };
  const env: Record<string, unknown> = {
    tavernLevel,
    state, HealRules, lossFactor, marchSpeedPct, maxMarchCapacity, pvpBarricade, rallyCapacity, researchBonus,
    hasTech: (id: string) => state.completedTechs.includes(id),
    getVipBonuses: () => getVipRule(ledger.vip?.points ?? 0),
    getAllianceEconomyBonus: () => ledger.inputs.alliance ?? NO_ALLIANCE_BONUS,
    getHeroBonuses: () => ({ march: heroMarchPct(ledger.heroes) }),
    getAuraPct: () => auraPct,
    getActiveVolcanoAllianceBuffs: () => ({ active: volcanoPct > 0, troopSpeedPct: volcanoPct }),
    isOwnFireLordSkinActive: () => false,
    FIRE_LORD_SKIN_LETHALITY_PCT: 5,
    getMaxWorldMarches: () => 5,
    isSecondBuildQueueActive: () => true,
  };
  return new Function(...Object.keys(env), `${fn('getAreaSpeedBonus')}\n${fn('troopBonusParts')}\n${fn('getTroopBonusPct')}\n${fn('getPlayerLimits')}\nreturn getPlayerLimits();`)(...Object.values(env));
}

test('Kampfkraft-Bonus, Verluste und Dorfverteidigung sind die Werte aus dem Kampf', () => {
  const ledger = playerLedger();
  const limits = limitsOf(ledger);
  assert.equal(limits.powerBonusPct, troopBonusPct(ledger));
  assert.ok(limits.powerBonusPct > ALLIANCE.powerPct, 'VIP und Allianz zählen zusammen');
  assert.equal(limits.lossCutPct, Math.round((1 - squadLossFactor(ledger, [], 'pvp')) * 100));
  assert.ok(limits.lossCutPct > 0);
  // Eine große Besatzung, damit der feste Anteil der Barrikade nicht ins Gewicht fällt
  const force = { heroIds: [], troops: { slinger: 0, clubman: 0, dinorider: 0 }, heroBase: 0, troopBase: 1e9, bonusPct: 0, lossFactor: 1 };
  assert.equal(limits.villageDefensePct, Math.round((pvpDefencePower(force, 12) / 1e9 - 1) * 100));
});

test('Marschgröße: der größte Trupp aus drei Helden, dazu die echte Rallye-Größe', () => {
  const ledger = playerLedger();
  const has = (id: string) => TECHS.includes(id);
  const ids = Object.keys(HERO_ROSTER);
  let best = 0;
  for (const a of ids) for (const b of ids) for (const c of ids) best = Math.max(best, marchCapacity([a, b, c], ledger.heroes!, has, tavernLevel(ledger.buildings)));
  const limits = limitsOf(ledger);
  assert.equal(limits.maxMarchSize, best);
  assert.equal(limits.maxRallySize, rallyCapacity(has, tavernLevel(ledger.buildings)));
  assert.equal(limits.maxMarchCount, 5);
  assert.equal(limits.maxBuildQueues, 2);
  const rookie = limitsOf(playerLedger({ heroes: { zara: { unlocked: true, level: 1, stars: 1 } } }));
  assert.equal(rookie.maxMarchSize, marchCapacity(['zara'], { zara: { unlocked: true, level: 1, stars: 1 } }, has, tavernLevel(ledger.buildings)));
});

test('Marschtempo: so viel schneller läuft der Trupp auch auf dem Server', () => {
  const ledger = playerLedger();
  const home = { tileX: 10, tileY: 10 };
  const far = { xPct: 98, yPct: 98 };
  const slow = serverMarchSec(undefined, home, far, 0);
  for (const volcanoPct of [0, 20]) {
    const fast = serverMarchSec(ledger, home, far, volcanoPct / 100);
    const { marchSpeedPct: shown } = limitsOf(ledger, volcanoPct);
    assert.ok(Math.abs((slow / fast - 1) * 100 - shown) <= 2, `${volcanoPct}: ${shown} statt ${(slow / fast - 1) * 100}`);
  }
  assert.ok(limitsOf(ledger, 20).marchSpeedPct > limitsOf(ledger).marchSpeedPct);
  // Umkreis des Obsidianvulkans: so viel wie 5 % vom Vulkan, dazu schnellere Heilung
  assert.equal(limitsOf(ledger, 0, 5).marchSpeedPct, limitsOf(ledger, 5).marchSpeedPct);
  assert.ok(limitsOf(ledger, 0, 5).healingSpeedPct > limitsOf(ledger).healingSpeedPct);
});

test('Heiltempo: mit Forschung und Allianz, wie im Krankenzelt gerechnet', () => {
  const ledger = playerLedger();
  const sec = (level: number, workers: number, techs: string[], alliancePct: number) => {
    // Auslastung herausrechnen: gleiche Betten, nur das Tempo ändert sich
    const beds = HealRules.calcInfirmaryCapacity(level, techs, 0);
    return HealRules.calcHealing(beds, level, workers, techs, alliancePct).durationSec / beds;
  };
  const shown = limitsOf(ledger).healingSpeedPct;
  const real = (sec(1, 0, [], 0) / sec(10, 4, TECHS, ALLIANCE.healingPct)) * 100;
  assert.ok(Math.abs(shown - real) <= 1, `${shown} statt ${real}`);
});

const stats = {
  powerBreakdown: { total: 1000, heroes: 400, heroGear: 60, companions: 40, buildings: 200, troops: 200, research: 100 },
  combatStats: { battlesWon: 3, battlesLost: 1, scoutAttempts: 2, scoutsSucceeded: 2 },
  percentagesAndLimits: { powerBonusPct: 17, lossCutPct: 9, villageDefensePct: 26, marchSpeedPct: 43, maxRallySize: 21_500, maxMarchSize: 4071, maxMarchCount: 5, maxBuildQueues: 2 },
  troopsAndHealing: { totalTroops: 17, troopsByType: { slinger: 10, clubman: 5, dinorider: 2 }, totalLosses: 0, fallenTroops: 0, injuredTroops: 0, infirmaryCapacity: 90, infirmaryLevel: 10, infirmaryWorkers: 4, healingSpeedPct: 275 },
};

test('Das Fenster zeigt sie, ohne erfundene Werte und in allen Sprachen', (t) => {
  t.after(() => setLanguage('de'));
  const show = () => renderToStaticMarkup(createElement(PlayerPowerStatsModal, { open: true, stats, onClose: () => undefined } as any)).replace(/(?:<[^>]*>)+/g, ' | ');
  setLanguage('de');
  const german = show();
  for (const value of ['Kampfkraft-Bonus | +17 %', 'Verluste im Kampf | −9 %', 'Verteidigung im Dorf | +26 %', 'Marschtempo | +43 %', '21.500', '4.071', '275 %', 'Krankenzelt Stufe 10', '| Begleiter |']) {
    assert.ok(german.includes(value), `${value} fehlt: ${german}`);
  }
  assert.doesNotMatch(german, /Krit|Block|Tödlich|Truppengesundheit|NaN|undefined|power\./);
  const seen = new Set<string>();
  for (const { code } of SUPPORTED_LANGUAGES) {
    setLanguage(code);
    const text = show();
    assert.doesNotMatch(text, /NaN|undefined|power\./, code);
    if (code !== 'de') assert.doesNotMatch(text, /Kampfkraft|Verluste|Marschtempo|Krankenzelt/, code);
    seen.add(text);
  }
  assert.equal(seen.size, 8);
});

test('Die drei schmalen Kästen unten haben kurze Überschriften, die nicht mitten im Wort abbrechen', (t) => {
  t.after(() => setLanguage('de'));
  for (const { code } of SUPPORTED_LANGUAGES) {
    setLanguage(code);
    for (const key of ['power.stat.totalTroops', 'power.stat.totalLosses', 'power.stat.healingSpeed']) {
      const longest = Math.max(...translate(key).split(/[\s-]/).map((word) => word.length));
      assert.ok(longest <= 14, `${code} ${key}: ${translate(key)}`);
    }
  }
});

test('Ohne Forschung, Allianz und Barrikade stehen dort Nullen statt Fantasiewerte', () => {
  const bare = playerLedger({ buildings: { bonfire: { level: 3, workers: 0 } }, vipPoints: 0, heroes: { zara: { unlocked: true, level: 1, stars: 1 } } });
  bare.inputs = { ...bare.inputs, completedTechs: [], alliance: undefined };
  const limits = limitsOf(bare);
  assert.equal(limits.lossCutPct, 0);
  assert.equal(limits.villageDefensePct, 0);
  assert.equal(limits.marchSpeedPct, getVipRule(0).marchSpeedPct);
  assert.equal(limits.powerBonusPct, getVipRule(0).troopPowerPct);
  assert.equal(limits.healingSpeedPct, 100);
});
