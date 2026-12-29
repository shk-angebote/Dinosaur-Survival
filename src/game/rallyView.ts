/** Was das Rallye-Fenster zum Ausgang sagt. Reine Funktionen. */
import type { RallyTroopSnapshot } from './gameRuntime';
import { isCaveId } from '../shared/caveSpots.ts';
import { companionAttackPct, type CompanionBonus } from '../shared/companionRules.ts';
import { t } from '../shared/i18n.ts';
import { sumRallyTroops, type RallyDTO, type RallyParticipantDTO, type RallyTargetDTO, type RallyTroopsDTO } from '../shared/rallyEngine.ts';
import { rallyCombatPower, rallyHeroInfo, rallySkillPct } from '../shared/rallyHeroes.ts';
import { isLateJoiner, onTimeParticipants, powerSharePct, settledAtBattle } from '../shared/rallyJoin.ts';
import { fortressUnitPower, isFortress, isVolcanoGoal, rallySquadPower } from '../shared/rallyPower.ts';

type SquadSnapshot = Pick<RallyTroopSnapshot, 'unitPower' | 'troopTiers' | 'vipPowerPct' | 'volcanoPowerPct' | 'heroes' | 'heroState' | 'completedTechs'>;
const ME = 'ich';

/** Kraft je Soldat gegen dieses Ziel. */
export const squadUnitPower = (target: RallyTargetDTO, snap: SquadSnapshot): RallyTroopsDTO =>
  isFortress(target) ? fortressUnitPower(snap.completedTechs, snap.troopTiers) : snap.unitPower;

/** Prozent auf die Kampfkraft gegen dieses Ziel (VIP, Skin, Allianz). */
export const squadBonusPct = (target: RallyTargetDTO, snap: SquadSnapshot): number => (isVolcanoGoal(target) ? snap.volcanoPowerPct : snap.vipPowerPct);

/** Der eigene Trupp, so wie ihn der Server nach dem Losschicken in die Rallye schreibt. */
export function previewSquad(target: RallyTargetDTO, troops: RallyTroopsDTO, heroIds: string[], snap: SquadSnapshot, companion?: CompanionBonus): RallyParticipantDTO {
  const info = rallyHeroInfo(heroIds, snap.heroState, undefined, snap.completedTechs, isFortress(target) ? 'pvp' : 'pve',
    (id) => snap.heroes.find((h) => h.id === id)?.power ?? 0, target.icon);
  // Wie auf dem Server (rallyTroops.ts): An Vulkan, Nest und Höhle gehört der Begleiter zu den Zuschlägen
  const pct = squadBonusPct(target, snap) + companionAttackPct(companion, isFortress(target) ? 'fortress' : 'dinos');
  const vipPct = isFortress(target) ? pct : squadBonusPct(target, snap);
  const power = rallySquadPower(target, troops, { unitPower: snap.unitPower, heroBase: info.heroBase, vipPct: pct, completed: snap.completedTechs, tiers: snap.troopTiers, heroIds, heroes: snap.heroState });
  return { playerId: ME, name: '', troops, totalTroops: sumRallyTroops(troops), power, joinedAt: 0, claimed: false, vipPct, ...info };
}

/** Kampfkraft und Fähigkeiten-Bonus, wenn der eigene Trupp mitzieht; ohne `rally` ist er der Starter. */
export function projectedRally(target: RallyTargetDTO, rally: RallyDTO | null | undefined, own: RallyParticipantDTO): { power: number; skillPct: number } {
  const list = rally ? [...onTimeParticipants(rally), own] : [own];
  const leaderId = rally ? rally.leaderId : own.playerId;
  return { power: rallyCombatPower(list, leaderId, isFortress(target)), skillPct: rallySkillPct(list, leaderId) };
}

/** Kampfkraft einer laufenden Rallye mit allen, die rechtzeitig ankommen. */
export const rallyPowerNow = (rally: RallyDTO): number => rallyCombatPower(onTimeParticipants(rally), rally.leaderId, isFortress(rally.target));

/** Warum es keinen Kampf gab. Bei einer Dino-Höhle kommen mehrere Gründe in Frage, der Server nennt ihn im Bericht. */
export function noFightText(target: Pick<RallyTargetDTO, 'targetId' | 'type'>): string {
  if (isCaveId(target.targetId)) return 'Kein Kampf. Den Grund nennt der Bericht im Postfach.';
  return target.type === 'volcano' ? 'Zu spät: Der Kampf war schon vorbei.' : t('boss.missed');
}

/** Anteil eines Teilnehmers an der Kampfkraft der Rallye. */
export const powerShare = (rally: RallyDTO, p: RallyParticipantDTO): string => (isLateJoiner(rally, p) ? t('boss.lateShort') : `${powerSharePct(rally, p)}%`);

/** So lange bleibt eine neue Bindung stehen: Eine Antwort des Servers kann noch vor dem Losschicken entstanden sein. */
const NEW_BINDING_MS = 30_000;

/** Bindungen im Dorf, die der Server nicht mehr kennt: Die Rallye ist abgerechnet, auch wenn man die Allianz verlassen hat. */
export function staleRallies(bound: Record<string, { kept?: boolean; at?: number }> | undefined, serverRallies: string[] | undefined, nowMs: number): string[] {
  if (!serverRallies) return [];
  return Object.entries(bound ?? {}).filter(([id, e]) => e.kept && !serverRallies.includes(id) && nowMs - (e.at ?? 0) > NEW_BINDING_MS).map(([id]) => id);
}

/** Wo ein abgerechneter Trupp geblieben ist: in Vulkan, Nest oder Höhle oder wieder im Dorf. */
export const squadFate = (rally: RallyDTO, p: RallyParticipantDTO): string =>
  rally.battleResult?.victory && settledAtBattle(rally, p) ? 'Als Besatzung eingezogen' : 'Wieder zu Hause';

/** Ausgang, der weder Sieg noch Niederlage ist. */
export function specialResult(rally: RallyDTO): string | null {
  const fight = rally.battleResult;
  if (fight?.cancelled) return t('boss.cancelled');
  if (fight?.missed) return noFightText(rally.target);
  if (fight?.reinforced) return 'Besatzung verstärkt';
  return rally.target.type === 'dodo' ? 'Dodo-Rallye beendet' : null;
}
