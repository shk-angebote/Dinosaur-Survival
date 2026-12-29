/** Begleiter im Kampfbericht: So sah er im Kampf aus, mit Stufe, Sternen und Ausrüstung. */
import { cleanCompanionLook, isCompanionId, type CompanionId, type CompanionLook, type CompanionMarchDTO } from './companionRules.ts';

export interface CompanionReport extends CompanionLook {
  id: CompanionId;
  /** Seine Spezialfähigkeit hat gewirkt. */
  skill: boolean;
}
export type FightSide = 'attacker' | 'defender';
/** Ein Begleiter im Bericht zu einem Kampf mit mehreren Beteiligten. */
export interface FightCompanion extends CompanionReport {
  side: FightSide;
  uid: string;
  /** Wem er gehört. */
  name: string;
}
export type MailCompanion = Omit<FightCompanion, 'uid'>;

/** Mehr zeigt ein Bericht je Seite nicht: Zu große Briefe nimmt das Postfach nicht an. */
export const REPORT_COMPANIONS_PER_SIDE = 6;

export const companionReport = (c: CompanionMarchDTO | undefined): CompanionReport | undefined =>
  c?.look ? { id: c.id, skill: c.skill, ...c.look } : undefined;

/** Geteilte Berichte kommen von anderen Spielern, deshalb wird vor dem Anzeigen geprüft. */
export function cleanCompanionReport(raw: unknown): CompanionReport | undefined {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return isCompanionId(r.id) ? { id: r.id, skill: r.skill === true, ...cleanCompanionLook(r) } : undefined;
}

type Party = { uid: string; name: string; companion?: CompanionMarchDTO };

/** Alle Begleiter eines Kampfs, je Spieler einer. */
export function fightCompanions(attackers: readonly Party[], defenders: readonly Party[]): FightCompanion[] {
  const pick = (side: FightSide, list: readonly Party[]): FightCompanion[] => {
    const seen = new Set<string>();
    return list.flatMap(({ uid, name, companion }) => {
      const report = companionReport(companion);
      if (!report || seen.has(uid)) return [];
      seen.add(uid);
      return [{ side, uid, name, ...report }];
    });
  };
  return [...pick('attacker', attackers), ...pick('defender', defenders)];
}

/** Zusatz für den Brief an `uid`: sein eigener Begleiter zuerst. Leer, wenn niemand einen dabeihatte. */
export function mailCompanions(list: readonly FightCompanion[] | undefined, uid: string): { companions?: MailCompanion[] } {
  if (!list?.length) return {};
  const own = [...list].sort((a, b) => Number(b.uid === uid) - Number(a.uid === uid));
  const side = (s: FightSide) => own.filter((c) => c.side === s).slice(0, REPORT_COMPANIONS_PER_SIDE);
  return { companions: [...side('attacker'), ...side('defender')].map(({ uid: _uid, ...c }) => c) };
}
