/**
 * Allianz-Rally-Engine (geteilt zwischen Client, Firestore-Transaktionen und Server-Fallback).
 * Enthält strikte Datenstrukturen, Truppentyp-Mapping, Weltkarten-Bossziele und
 * die deterministische Kampf-, Verlust- und Beuteaufteilungsformel.
 */

import type { ResourceKey, TroopKey } from './apiTypes';

export const DEFAULT_ACTIVE_SERVER_ID = 'caldera_s1';
export const DEFAULT_RALLY_MAX_CAPACITY = 150000;
export const DEFAULT_RALLY_MARCH_MS = 60000;
export const DEFAULT_RALLY_RETURN_MS = 60000;

export type RallyStatus = 'gathering' | 'marching' | 'evaluating' | 'resolved';
export type RallyTroopKey = 'slinger' | 'rider' | 'clubber';
export type RallyTargetType = 'dino_boss' | 'titan' | 'nest';

export interface RallyTroopsDTO {
  slinger: number; // Steinschleuderer (Fernkampf / Ranged)
  rider: number;   // Dinoreiter (Tank)
  clubber: number; // Keulenschwinger (Nahkampf / Melee)
}

export interface RallyTargetDTO {
  targetId: string;
  targetName: string;
  type: RallyTargetType;
  icon: string;
  x: number;
  y: number;
  level: number;
  power: number;
  hpMax: number;
  hpCurrent: number;
  rewardResources: Record<ResourceKey, number>;
}

export interface RallyParticipantDTO {
  playerId: string;
  name: string;
  troops: RallyTroopsDTO;
  totalTroops: number;
  power: number;
  joinedAt: number;
  claimed: boolean;
}

export interface RallyParticipantOutcomeDTO {
  surviving: RallyTroopsDTO;
  wounded: RallyTroopsDTO;
  dead: RallyTroopsDTO;
  loot: Record<ResourceKey, number>;
}

export interface RallyBattleResultDTO {
  victory: boolean;
  totalRallyPower: number;
  targetPower: number;
  lossRate: number;
  battleTimestamp: number;
  returnEndsAt: number;
  participantOutcomes: Record<string, RallyParticipantOutcomeDTO>;
}

export interface RallyDTO {
  rallyId: string;
  serverId: string;
  allianceId: string;
  leaderId: string;
  leaderName: string;
  target: RallyTargetDTO;
  status: RallyStatus;
  createdAt: number;
  gatherEndsAt: number;
  marchDurationMs: number;
  returnDurationMs: number;
  maxTroopCapacity: number;
  currentTroopCount: number;
  participants: RallyParticipantDTO[];
  battleResult: RallyBattleResultDTO | null;
}

export const RALLY_TROOP_META: Record<
  RallyTroopKey,
  {
    key: RallyTroopKey;
    runtimeKey: TroopKey;
    label: string;
    role: string;
    basePower: number;
    accent: string;
  }
> = {
  slinger: {
    key: 'slinger',
    runtimeKey: 'slinger',
    label: 'Steinschleuderer',
    role: 'Fernkampf',
    basePower: 10,
    accent: '#38bdf8',
  },
  rider: {
    key: 'rider',
    runtimeKey: 'dinorider',
    label: 'Dinoreiter',
    role: 'Tank',
    basePower: 22,
    accent: '#f59e0b',
  },
  clubber: {
    key: 'clubber',
    runtimeKey: 'clubman',
    label: 'Keulenschwinger',
    role: 'Nahkampf',
    basePower: 12,
    accent: '#f97316',
  },
};

export const RALLY_TROOP_KEYS: RallyTroopKey[] = ['slinger', 'rider', 'clubber'];

export const RALLY_GATHER_PRESETS: Array<{ label: string; durationMs: number; hint: string }> = [
  { label: '1 Min', durationMs: 60 * 1000, hint: 'Schnellangriff' },
  { label: '3 Min', durationMs: 3 * 60 * 1000, hint: 'Standard-Rally' },
  { label: '5 Min', durationMs: 5 * 60 * 1000, hint: 'Großangriff' },
];

/**
 * Kuratierte Weltkarten-Rally-Ziele (Dino-Bosse & Urzeit-Titanen) passend zum 1200x1200-Raster.
 */
export const WORLD_RALLY_TARGETS: RallyTargetDTO[] = [
  {
    targetId: 'boss_alpha_raptor',
    targetName: 'Alpha-Raptor-Rudel',
    type: 'dino_boss',
    icon: 'velociraptor',
    x: 412,
    y: 785,
    level: 10,
    power: 900,
    hpMax: 4500,
    hpCurrent: 4500,
    rewardResources: { meat: 1600, wood: 900, stone: 700, fur: 550 },
  },
  {
    targetId: 'boss_obsidian_stego',
    targetName: 'Obsidian-Stegosaurus',
    type: 'dino_boss',
    icon: 'stegosaurus',
    x: 648,
    y: 842,
    level: 15,
    power: 2400,
    hpMax: 12000,
    hpCurrent: 12000,
    rewardResources: { meat: 3200, wood: 2100, stone: 2400, fur: 1200 },
  },
  {
    targetId: 'boss_magma_ankylo',
    targetName: 'Magma-Ankylosaurus',
    type: 'dino_boss',
    icon: 'ankylosaurus',
    x: 915,
    y: 342,
    level: 20,
    power: 5800,
    hpMax: 28000,
    hpCurrent: 28000,
    rewardResources: { meat: 6500, wood: 4800, stone: 6200, fur: 2800 },
  },
  {
    targetId: 'titan_spino_caldera',
    targetName: 'Caldera-Spinosaurus',
    type: 'titan',
    icon: 'spinosaurus',
    x: 736,
    y: 238,
    level: 25,
    power: 14500,
    hpMax: 75000,
    hpCurrent: 75000,
    rewardResources: { meat: 15000, wood: 11000, stone: 13500, fur: 7500 },
  },
  {
    targetId: 'titan_ash_rex',
    targetName: 'Urzeit-Titan Tyrannosaurus',
    type: 'titan',
    icon: 'tyrannosaurus',
    x: 600,
    y: 372,
    level: 30,
    power: 36000,
    hpMax: 180000,
    hpCurrent: 180000,
    rewardResources: { meat: 36000, wood: 26000, stone: 30000, fur: 18000 },
  },
];

export function emptyRallyTroops(): RallyTroopsDTO {
  return { slinger: 0, rider: 0, clubber: 0 };
}

export function sanitizeRallyTroops(raw: Partial<RallyTroopsDTO> | null | undefined): RallyTroopsDTO {
  return {
    slinger: Math.max(0, Math.floor(Number(raw?.slinger || 0))),
    rider: Math.max(0, Math.floor(Number(raw?.rider || 0))),
    clubber: Math.max(0, Math.floor(Number(raw?.clubber || 0))),
  };
}

export function sumRallyTroops(troops: RallyTroopsDTO): number {
  return (
    Math.max(0, Math.floor(troops.slinger || 0)) +
    Math.max(0, Math.floor(troops.rider || 0)) +
    Math.max(0, Math.floor(troops.clubber || 0))
  );
}

/**
 * Konvertiert Rally-Truppenkeys ({ slinger, rider, clubber }) in Runtime-Keys ({ slinger, clubman, dinorider }).
 */
export function rallyTroopsToRuntime(troops: RallyTroopsDTO): Record<TroopKey, number> {
  const clean = sanitizeRallyTroops(troops);
  return {
    slinger: clean.slinger,
    clubman: clean.clubber,
    dinorider: clean.rider,
  };
}

/**
 * Konvertiert Runtime-Truppenkeys ({ slinger, clubman, dinorider }) in Rally-Keys ({ slinger, rider, clubber }).
 */
export function runtimeTroopsToRally(troops: Partial<Record<TroopKey, number>> | null | undefined): RallyTroopsDTO {
  return {
    slinger: Math.max(0, Math.floor(Number(troops?.slinger || 0))),
    rider: Math.max(0, Math.floor(Number(troops?.dinorider || 0))),
    clubber: Math.max(0, Math.floor(Number(troops?.clubman || 0))),
  };
}

/**
 * Berechnet die gewichtete Kampfkraft einer Truppenauswahl inkl. optionaler Einheitenkraft / Boni.
 */
export function computeRallyTroopPower(
  troops: RallyTroopsDTO,
  opts?: {
    unitPower?: Partial<RallyTroopsDTO>;
    bonusPct?: number;
  }
): number {
  const clean = sanitizeRallyTroops(troops);
  const pSlinger = Math.max(1, Number(opts?.unitPower?.slinger || RALLY_TROOP_META.slinger.basePower));
  const pRider = Math.max(1, Number(opts?.unitPower?.rider || RALLY_TROOP_META.rider.basePower));
  const pClubber = Math.max(1, Number(opts?.unitPower?.clubber || RALLY_TROOP_META.clubber.basePower));
  const rawPower = clean.slinger * pSlinger + clean.rider * pRider + clean.clubber * pClubber;
  const mult = 1 + Math.max(0, Number(opts?.bonusPct || 0)) / 100;
  return Math.max(0, Math.round(rawPower * mult));
}

/**
 * Bestimmt die visuelle Phase einer Rally rein lokal aus den Zeitstempeln (ohne Firestore-Writes).
 */
export type RallyVisualPhase = 'gathering' | 'marching' | 'evaluating' | 'returning' | 'completed';

export function getRallyVisualPhase(rally: RallyDTO, nowMs = Date.now()): RallyVisualPhase {
  if (rally.status === 'resolved' && rally.battleResult) {
    return nowMs < rally.battleResult.returnEndsAt ? 'returning' : 'completed';
  }
  if (rally.status === 'evaluating') {
    return 'evaluating';
  }
  if (nowMs < rally.gatherEndsAt) {
    return 'gathering';
  }
  if (nowMs < rally.gatherEndsAt + rally.marchDurationMs) {
    return 'marching';
  }
  return 'evaluating';
}

/**
 * Prüft, ob die Rally lokal bereit für die einmalige atomare Kampfauswertung (Phase B) ist.
 */
export function isRallyDueForResolution(rally: RallyDTO, nowMs = Date.now()): boolean {
  if (rally.status !== 'gathering' && rally.status !== 'marching') return false;
  return nowMs >= rally.gatherEndsAt + rally.marchDurationMs;
}

/**
 * Prüft, ob ein Teilnehmer nach Rückkehr (Phase C) noch eine nicht abgeholte Belohnung/Rückkehr hat.
 */
export function canPlayerClaimRally(rally: RallyDTO, playerId: string, nowMs = Date.now()): boolean {
  if (rally.status !== 'resolved' || !rally.battleResult) return false;
  if (nowMs < rally.battleResult.returnEndsAt) return false;
  const participant = rally.participants.find((p) => p.playerId === playerId);
  if (!participant || participant.claimed) return false;
  return Boolean(rally.battleResult.participantOutcomes[playerId]);
}

/**
 * Deterministische Kampfauswertung für Phase B (wird genau einmal in einer atomaren Transaktion ausgeführt).
 *
 * Formel:
 * - P_rally = Summe aller Teilnehmerstärken (Fallback über Truppengewichte)
 * - r = P_rally / Math.max(target.power, 1)
 * - victory = r >= 1.0
 * - lossRate: Sieg 0.05..0.15, Niederlage 0.35..0.60, strikt geklemmt auf [0.0, 1.0]
 * - Pro Teilnehmer: Gewicht w_i = participant.power / P_rally
 *   - Pro Truppentyp: totalLoss = Math.min(sent, Math.floor(sent * lossRate))
 *   - wounded = Math.floor(totalLoss * 0.70) (Krankenzelt)
 *   - dead = totalLoss - wounded (Friedhof)
 *   - surviving = sent - totalLoss
 *   - Beute bei Sieg: Math.floor(target.rewardResources[res] * w_i)
 */
export function evaluateRallyCombat(
  rally: RallyDTO,
  nowMs = Date.now()
): {
  battleResult: RallyBattleResultDTO;
  updatedTarget: RallyTargetDTO;
} {
  const targetPower = Math.max(1, Math.round(Number(rally.target.power || 1)));

  let totalRallyPower = 0;
  const normalizedPowers = rally.participants.map((p) => {
    const pwr =
      Number(p.power) > 0
        ? Math.round(Number(p.power))
        : computeRallyTroopPower(sanitizeRallyTroops(p.troops));
    totalRallyPower += pwr;
    return pwr;
  });

  const ratio = totalRallyPower / targetPower;
  const victory = ratio >= 1.0;

  // Gesamtverlustrate deterministisch und fair skaliert
  let rawLossRate: number;
  if (victory) {
    // r = 1.0 -> 0.15, r >= 2.0 -> 0.05
    const t = Math.min(1, Math.max(0, ratio - 1.0));
    rawLossRate = 0.15 - t * 0.1;
  } else {
    // r -> 1.0 -> 0.35, r <= 0.25 -> 0.60
    const t = Math.min(1, Math.max(0, (1.0 - ratio) / 0.75));
    rawLossRate = 0.35 + t * 0.25;
  }
  const lossRate = Math.min(1.0, Math.max(0.0, Math.round(rawLossRate * 1000) / 1000));

  const participantOutcomes: Record<string, RallyParticipantOutcomeDTO> = {};
  const rewardBase = rally.target.rewardResources || { meat: 0, wood: 0, stone: 0, fur: 0 };

  rally.participants.forEach((participant, idx) => {
    const sent = sanitizeRallyTroops(participant.troops);
    const pPower = normalizedPowers[idx] || 0;
    const weight = totalRallyPower > 0 ? pPower / totalRallyPower : 0;

    const surviving = emptyRallyTroops();
    const wounded = emptyRallyTroops();
    const dead = emptyRallyTroops();

    for (const tk of RALLY_TROOP_KEYS) {
      const sentCount = sent[tk];
      const totalLoss = Math.min(sentCount, Math.floor(sentCount * lossRate));
      const woundedCount = Math.floor(totalLoss * 0.7);
      const deadCount = totalLoss - woundedCount;
      const survivingCount = sentCount - totalLoss;

      surviving[tk] = survivingCount;
      wounded[tk] = woundedCount;
      dead[tk] = deadCount;
    }

    const loot: Record<ResourceKey, number> = {
      meat: victory ? Math.max(0, Math.floor((rewardBase.meat || 0) * weight)) : 0,
      wood: victory ? Math.max(0, Math.floor((rewardBase.wood || 0) * weight)) : 0,
      stone: victory ? Math.max(0, Math.floor((rewardBase.stone || 0) * weight)) : 0,
      fur: victory ? Math.max(0, Math.floor((rewardBase.fur || 0) * weight)) : 0,
    };

    participantOutcomes[participant.playerId] = {
      surviving,
      wounded,
      dead,
      loot,
    };
  });

  const returnEndsAt = nowMs + Math.max(5000, Math.round(Number(rally.returnDurationMs || DEFAULT_RALLY_RETURN_MS)));

  const hpMax = Math.max(100, Math.round(Number(rally.target.hpMax || targetPower * 5)));
  const hpCurrent = victory
    ? 0
    : Math.max(1, Math.round(hpMax * Math.max(0.12, 1 - ratio * 0.82)));

  const updatedTarget: RallyTargetDTO = {
    ...rally.target,
    hpMax,
    hpCurrent,
  };

  const battleResult: RallyBattleResultDTO = {
    victory,
    totalRallyPower,
    targetPower,
    lossRate,
    battleTimestamp: nowMs,
    returnEndsAt,
    participantOutcomes,
  };

  return { battleResult, updatedTarget };
}

/**
 * Formatiert eine lokale Restzeit in Millisekunden als MM:SS (oder HH:MM:SS).
 */
export function formatRallyCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
