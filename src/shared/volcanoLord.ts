/**
 * Feuerfürst (docs/vulkan.md): Am Schlachtende bekommt die Siegerseite den Titel und ihre besten Boni,
 * die Truppen gehen heim. Bei einer Allianz wählt der Anführer einmal ein Mitglied.
 */
import type { VolcanoAllianceBuffsDTO } from './apiTypes.ts';
import type { VolcanoContribution } from './volcanoGarrison.ts';

export interface VolcanoLordState {
  phase: 'battle' | 'peace' | string;
  holderUid?: string | null;
  holderTribeName?: string | null;
  contributions?: VolcanoContribution[];
  garrisonPower: number;
  garrisonHeroIds?: string[];
  garrisonHeroNames?: string[];
  garrisonTroops: { slinger: number; clubman: number; dinorider: number };
  peakBuffs?: Record<string, VolcanoAllianceBuffsDTO>;
  lordUid?: string | null;
  lordName?: string | null;
  lordAllianceId?: string | null;
  lordChosen?: boolean;
  lordBuffs?: VolcanoAllianceBuffsDTO | null;
}

type LordAlliance = { allianceId: string; members: { uid: string; tribeName: string; rank: number }[] };

const LEADER_RANK = 5;
const strength = (b: VolcanoAllianceBuffsDTO) => b.resourceProdPct + b.troopSpeedPct;

export function recordPeakBuffs(v: VolcanoLordState, sideKey: string, buffs: VolcanoAllianceBuffsDTO): void {
  v.peakBuffs ??= {};
  const best = v.peakBuffs[sideKey];
  if (!best || strength(buffs) > strength(best)) v.peakBuffs[sideKey] = { ...buffs };
}

function setLord(v: VolcanoLordState, uid: string | null, name: string | null): void {
  v.lordUid = uid;
  v.lordName = name;
  v.holderUid = uid;
  v.holderTribeName = name;
}

export function crownWinner(v: VolcanoLordState, winner: { key: string; name: string } | null, alliance: LordAlliance | null): void {
  const leader = winner?.key.startsWith('a:') ? alliance?.members.find((m) => m.rank === LEADER_RANK) : undefined;
  if (leader) setLord(v, leader.uid, leader.tribeName);
  else if (winner?.key.startsWith('u:')) setLord(v, winner.key.slice(2), winner.name);
  else setLord(v, null, null);
  v.lordAllianceId = leader ? alliance!.allianceId : null;
  v.lordChosen = false;
  v.lordBuffs = winner ? v.peakBuffs?.[winner.key] ?? null : null;
  v.contributions = [];
  v.garrisonHeroIds = [];
  v.garrisonHeroNames = [];
  v.garrisonTroops = { slinger: 0, clubman: 0, dinorider: 0 };
  v.garrisonPower = 0;
}

export function chooseLord(
  v: VolcanoLordState,
  callerUid: string,
  alliance: LordAlliance | null | undefined,
  targetUid: string,
): { ok: true } | { ok: false; error: string } {
  if (v.phase === 'battle' || !v.lordAllianceId || alliance?.allianceId !== v.lordAllianceId) {
    return { ok: false, error: 'Deine Allianz hat gerade keinen Feuerfürsten zu vergeben.' };
  }
  if (alliance.members.find((m) => m.uid === callerUid)?.rank !== LEADER_RANK) {
    return { ok: false, error: 'Nur der Allianzanführer wählt den Feuerfürsten.' };
  }
  if (v.lordChosen) return { ok: false, error: 'Der Feuerfürst wurde bereits gewählt.' };
  const target = alliance.members.find((m) => m.uid === targetUid);
  if (!target) return { ok: false, error: 'Dieser Spieler ist nicht in deiner Allianz.' };
  setLord(v, target.uid, target.tribeName);
  v.lordChosen = true;
  return { ok: true };
}

/** Marschfigur des Feuerfürsten: für alle sichtbar, von der Krönung bis der nächste Fürst feststeht. */
export function fireLordMarchSkin(volcano: { lordUid?: string | null } | null | undefined, uid: string | null | undefined): 'fire_lord' | undefined {
  return uid && volcano?.lordUid === uid ? 'fire_lord' : undefined;
}
