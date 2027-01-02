/**
 * Kampf um den Vulkan mit mehreren Angreifern (Allianz-Rally, docs/vulkan.md). Gleiche Regeln wie beim Einzelangriff.
 */
import type { WorldVolcanoStateDTO } from '../shared/apiTypes.ts';
import { fightCompanions, type FightCompanion } from '../shared/companionReport.ts';
import { takeHold, type VolcanoSide } from '../shared/volcanoControl.ts';
import {
  applyGarrisonLosses, garrisonContributions, garrisonPowerOf, garrisonTroopsOf, mergeContribution, type VolcanoContribution,
} from '../shared/volcanoGarrison.ts';
import { applyGarrison } from './volcanoApply.ts';

type Troops = { slinger: number; clubman: number; dinorider: number };
const KEYS = ['slinger', 'clubman', 'dinorider'] as const;
const MAX_HEROES_PER_PLAYER = 3;

export interface AssaultOptions {
  leaderUid: string;
  side: VolcanoSide;
  /** Platz in der Besatzung nach einer Eroberung. */
  capacity: number;
  lossFactorOf: (uid: string, heroIds: readonly string[]) => number;
  rand: () => number;
  nowMs: number;
  guardianName?: string;
}

export interface AssaultResult {
  won: boolean;
  attackerPower: number;
  defenderPower: number;
  defenderUid: string | null;
  defenderName: string;
  attackerLossRate: number;
  defenderLossRate: number;
  attackerLost: Record<string, Troops>;
  defenderLost: Record<string, Troops>;
  /** Begleiter beider Seiten für die Berichte. */
  companions: FightCompanion[];
  /** Die Besatzung vor dem Kampf, für die Berichte. */
  garrison: VolcanoContribution[];
}

/** Was Vulkan und Dinonest gemeinsam haben. */
export type Fortress = Pick<WorldVolcanoStateDTO, 'holderUid' | 'holderTribeName' | 'holderSince' | 'contributions' | 'garrisonPower' | 'garrisonCapacity'> & { lordUid?: string | null };

export interface FortressRules<T extends Fortress> {
  apply: (f: T, list: VolcanoContribution[]) => void;
  capture: (f: T, side: VolcanoSide, nowMs: number) => void;
}

/** Verlustquoten nach Kräfteverhältnis: je klarer der Sieg, desto weniger verliert der Sieger. */
export function lossRates(won: boolean, attackerPower: number, defenderPower: number): { attacker: number; defender: number } {
  const ratio = won ? attackerPower / defenderPower : defenderPower / attackerPower;
  const winner = Number(Math.max(0.06, Math.min(0.2, 0.18 - (ratio - 1) * 0.08)).toFixed(3));
  const loser = Number(Math.max(0.16, Math.min(0.32, 0.24 + (ratio - 1) * 0.08)).toFixed(3));
  return won ? { attacker: winner, defender: loser } : { attacker: loser, defender: winner };
}

const VOLCANO_RULES: FortressRules<WorldVolcanoStateDTO> = { apply: applyGarrison, capture: takeHold };

export function assaultVolcano<T extends Fortress = WorldVolcanoStateDTO>(
  v: T,
  attackers: VolcanoContribution[],
  o: AssaultOptions,
  rules: FortressRules<T> = VOLCANO_RULES as unknown as FortressRules<T>,
): AssaultResult {
  const garrison = garrisonContributions(v);
  const defenderUid = v.holderUid || null;
  const defenderName = v.holderTribeName || o.guardianName || 'Vulkan-Wächter';
  const defenderPower = Math.max(80, v.garrisonPower || 0);
  const attackerPower = Math.max(10, garrisonPowerOf(attackers, o.leaderUid, v.lordUid ?? null));

  // ±10% Schlachtglück
  const won = attackerPower * (0.9 + o.rand() * 0.2) >= defenderPower * (0.9 + o.rand() * 0.2);
  const { attacker: attackerLossRate, defender: defenderLossRate } = lossRates(won, attackerPower, defenderPower);

  const attack = applyGarrisonLosses(attackers, (uid, heroIds) => attackerLossRate * o.lossFactorOf(uid, heroIds));
  const defence = applyGarrisonLosses(
    garrison,
    (uid, heroIds) => (won ? defenderLossRate : Math.max(0.08, defenderLossRate * 0.85)) * o.lossFactorOf(uid, heroIds),
    true,
  );

  if (won) {
    v.holderUid = o.leaderUid;
    v.holderTribeName = attackers.find((c) => c.uid === o.leaderUid)?.name ?? o.side.name;
    v.holderSince = o.nowMs;
    rules.capture(v, o.side, o.nowMs);
    v.garrisonCapacity = o.capacity;
    rules.apply(v, attack.next);
  } else if (defenderUid) {
    rules.apply(v, defence.next);
  }

  return { won, attackerPower, defenderPower, defenderUid, defenderName, attackerLossRate, defenderLossRate, attackerLost: attack.lost, defenderLost: defence.lost, companions: fightCompanions(attackers, garrison), garrison };
}

/** Eigene Seite hält den Vulkan: auffüllen, so weit Platz ist. */
export function refillVolcano<T extends Fortress = WorldVolcanoStateDTO>(
  v: T,
  arrivals: VolcanoContribution[],
  apply: FortressRules<T>['apply'] = VOLCANO_RULES.apply as unknown as FortressRules<T>['apply'],
): void {
  let list = garrisonContributions(v);
  for (const add of arrivals) {
    const inside = garrisonTroopsOf(list);
    let free = Math.max(0, (v.garrisonCapacity ?? Infinity) - (inside.slinger + inside.clubman + inside.dinorider));
    const troops: Troops = { slinger: 0, clubman: 0, dinorider: 0 };
    let sent = 0;
    for (const t of KEYS) {
      sent += add.troops[t];
      troops[t] = Math.min(add.troops[t], free);
      free -= troops[t];
    }
    const taken = troops.slinger + troops.clubman + troops.dinorider;
    const heroesFit = (list.find((c) => c.uid === add.uid)?.heroIds.length ?? 0) + add.heroIds.length <= MAX_HEROES_PER_PLAYER;
    const heroes = heroesFit ? add : { ...add, heroIds: [], heroNames: [], heroBase: 0, pvpPct: 0, leadSkillPct: 0, leadHeroPower: 0 };
    if (taken === 0 && heroes.heroIds.length === 0) continue;
    list = mergeContribution(list, { ...heroes, troops, troopBase: sent > 0 ? Math.round((add.troopBase * taken) / sent) : 0 });
  }
  apply(v, list);
}
