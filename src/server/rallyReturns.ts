/**
 * Rückkehr aus einer Rallye: Ist ein Trupp zu Hause, bucht der Server Verluste und Beute und schreibt den Bericht.
 * Dafür muss niemand online sein oder ein bestimmtes Fenster offen haben. Reine Logik, ohne Netzwerk und Postfach.
 */
import type { EconomyLedgerDTO } from '../shared/apiTypes.ts';
import type { MailEntry } from '../shared/mailboxStore.ts';
import { canPlayerClaimRally, emptyRallyTroops, sanitizeRallyTroops, type RallyDTO, type RallyParticipantDTO, type RallyParticipantOutcomeDTO } from '../shared/rallyEngine.ts';
import { isLateJoiner, settledAtBattle } from '../shared/rallyJoin.ts';
import { rallyReturnMail } from '../shared/rallyReport.ts';
import type { BattleReport } from '../shared/battleReport.ts';
import { withBattle } from './battleFighters.ts';
import { addRallyParcel } from './economyCompanions.ts';
import { bookRallyReturn } from './rallyTroops.ts';

/** Was aus dem Trupp geworden ist. Wer zu spät beim Starter war, bekommt alle Soldaten zurück. */
export function returnOutcome(rally: RallyDTO, p: RallyParticipantDTO): RallyParticipantOutcomeDTO {
  const late = isLateJoiner(rally, p);
  const result = late
    ? { surviving: sanitizeRallyTroops(p.troops), wounded: emptyRallyTroops(), dead: emptyRallyTroops(), loot: { meat: 0, wood: 0, stone: 0, fur: 0 } }
    : rally.battleResult!.participantOutcomes[p.playerId];
  const fight = late ? null : rally.battleResult;
  return { ...result, troopsStayed: p.reserved === true, late, missed: fight?.missed === true, cancelled: fight?.cancelled === true };
}

/**
 * Rechnet alle Trupps ab, die inzwischen zu Hause sind, und liefert die geänderte Rallye und die Berichte dazu.
 * `null` heißt nichts zu tun. Ganz alte Rallyes ohne `reserved` holt weiter der Browser ab: Dort sind die Soldaten vom Bestand abgezogen.
 */
export function settleReturns(
  rally: RallyDTO,
  nowMs: number,
  getLedger: (uid: string) => EconomyLedgerDTO | undefined,
  putLedger: (uid: string, ledger: EconomyLedgerDTO) => void,
  /** Ausführlicher Bericht zum Kampf, falls es einen gab. */
  battle?: (rally: RallyDTO) => BattleReport | undefined,
): { rally: RallyDTO; mails: { uid: string; mail: MailEntry }[] } | null {
  const mails: { uid: string; mail: MailEntry }[] = [];
  let settled = false;
  let report: BattleReport | undefined | null = null;
  const participants = rally.participants.map((p) => {
    if (!p.reserved || !canPlayerClaimRally(rally, p.playerId, nowMs)) return p;
    settled = true;
    const ledger = getLedger(p.playerId);
    // Ohne Buch gibt es das Konto nicht mehr
    if (ledger) {
      const outcome = returnOutcome(rally, p);
      // Vulkan, Nest, Dino-Höhle: Verluste und Beute sind schon beim Kampf gebucht
      if (!settledAtBattle(rally, p)) {
        bookRallyReturn(ledger, rally.rallyId, p.playerId, outcome);
        if (rally.target.type !== 'dodo' && rally.battleResult?.victory && !outcome.late && !outcome.missed) addRallyParcel(ledger, p.totalTroops, nowMs);
        putLedger(p.playerId, ledger);
      }
      // Wer entfernt wurde, hat seine Nachricht schon bekommen
      if (!outcome.reported && p.kickedAt === undefined) {
        if (report === null) report = battle?.(rally);
        const fought = !outcome.late && !outcome.missed && !outcome.cancelled;
        mails.push({ uid: p.playerId, mail: withBattle(rallyReturnMail(rally, p, outcome), fought ? report : undefined, p.playerId, 'attacker') });
      }
    }
    return { ...p, claimed: true };
  });
  return settled ? { rally: { ...rally, participants }, mails } : null;
}
