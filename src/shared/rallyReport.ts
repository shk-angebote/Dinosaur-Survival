/**
 * Bericht zur Rückkehr aus einer Rallye, mit den echten Zahlen aus dem Kampf.
 * Geschrieben wird er vom Server, nur ohne Server-Wirtschaft (Notschalter, Offline-Fassung) vom Browser.
 */
import { fightCompanions, mailCompanions, type FightCompanion } from './companionReport.ts';
import type { MailEntry, MailReportStat } from './mailboxStore.ts';
import { sumRallyTroops, type RallyDTO, type RallyParticipantDTO, type RallyParticipantOutcomeDTO } from './rallyEngine.ts';
import { rankingFor } from './rallyRanking.ts';
import { onTimeParticipants, participantReturnAt, powerSharePct, settledAtBattle } from './rallyJoin.ts';

const num = (n: number) => Math.round(n).toLocaleString('de-DE');
export const LOOT_LABELS: [string, string][] = [
  ['meat', 'Fleisch'], ['wood', 'Holz'], ['stone', 'Stein'], ['fur', 'Fell'], ['goldenBones', 'Goldene Knochen'], ['heroXp', 'Helden-Erfahrung'],
];
const HOME = 'Deine Truppen sind wieder zu Hause.';
const paragraphs = (...parts: string[]) => parts.join('\n\n');

/** `null`: Die Rallye hat gekämpft. */
function noFightReason(rally: RallyDTO, outcome: RallyParticipantOutcomeDTO): string | null {
  if (outcome.late) return 'Dein Trupp kam erst nach der Sammelzeit beim Starter an und ist wieder zu Hause.';
  if (rally.battleResult?.cancelled) return paragraphs('Außer dem Starter war niemand rechtzeitig da, deshalb ist die Rallye abgesagt.', HOME);
  if (!rally.battleResult?.missed) return null;
  return paragraphs(rally.target.type === 'volcano' ? 'Der Kampf war schon vorbei, als eure Rallye ankam.' : 'Der Boss war bei eurer Ankunft schon besiegt.', HOME);
}

/** Begleiter beider Seiten; ein Boss hat keinen. */
export const rallyCompanions = (rally: RallyDTO): FightCompanion[] =>
  rally.battleResult?.companions ?? fightCompanions(onTimeParticipants(rally).map(({ playerId: uid, name, companion }) => ({ uid, name, companion })), []);

/** Nachricht an ein Mitglied, das jemand aus der Rallye entfernt hat. */
export function rallyKickMail(rally: RallyDTO, actorName: string, nowMs: number): MailEntry {
  const { target } = rally;
  return {
    id: `srv_rally_${rally.rallyId}`,
    category: 'combat',
    title: `Rallye gegen „${target.targetName}“: entfernt`,
    sender: 'Allianz-Kriegsrat',
    summary: `Ziel: ${target.targetName}`,
    body: paragraphs(`„${actorName}“ hat deinen Trupp aus der Rallye entfernt.`, 'Alle deine Soldaten kehren unverletzt nach Hause zurück.'),
    createdAt: nowMs,
    read: false,
    starred: false,
    coordinates: { x: target.x, y: target.y, label: target.targetName },
    outcome: 'info',
  };
}

export function rallyReturnMail(rally: RallyDTO, p: RallyParticipantDTO, outcome: RallyParticipantOutcomeDTO): MailEntry {
  const { target, battleResult: fight } = rally;
  const mail = (title: string, body: string, result: MailEntry['outcome'], stats?: MailReportStat[]): MailEntry => ({
    id: `srv_rally_${rally.rallyId}`,
    category: 'combat',
    title,
    sender: 'Allianz-Kriegsrat',
    summary: `Ziel: ${target.targetName}`,
    body,
    createdAt: participantReturnAt(rally, p) ?? rally.gatherEndsAt,
    read: false,
    starred: false,
    combatRole: 'attacker',
    coordinates: { x: target.x, y: target.y, label: target.targetName },
    outcome: result,
    // Nur Berichte über einen Kampf haben einen Ausgang mit Zahlen
    ...(stats ? { stats, ...(fight?.reinforced ? {} : mailCompanions(rallyCompanions(rally), p.playerId)) } : {}),
  });
  const reason = noFightReason(rally, outcome);
  if (reason || !fight) return mail(`Rallye gegen „${target.targetName}“: kein Kampf`, reason ?? HOME, 'info');
  const sent: MailReportStat = { label: 'Entsandte Soldaten', value: num(p.totalTroops) };
  if (fight.reinforced) {
    return mail(`Verstärkung für „${target.targetName}“ ist da`,
      `Eure Rallye hat „${target.targetName}“ verstärkt. Wer in der Besatzung keinen Platz mehr hatte, ist wieder zu Hause.`, 'info', [sent]);
  }

  const wounded = sumRallyTroops(outcome.wounded);
  const dead = sumRallyTroops(outcome.dead);
  const stats: MailReportStat[] = [sent];
  // In der Besatzung entscheiden die freien Betten, wer von den Verletzten stirbt. Das steht erst beim nächsten Abgleich fest.
  const garrison = fight.victory && settledAtBattle(rally, p);
  if (wounded > 0 && !garrison) stats.push({ label: 'Verletzt im Krankenzelt', value: num(wounded), tone: 'warn' });
  if (dead > 0) stats.push({ label: 'Gefallen', value: num(dead), tone: 'bad' });
  if (target.type === 'dodo') {
    const report = mail('Dodo-Rallye beendet', paragraphs(`Dein Trupp hat ${num(p.power)} Schaden gemacht. Die Belohnung kommt, sobald die Dodo-Jagd vorbei ist.`, HOME), 'info', stats);
    return fight.ranking ? { ...report, ranking: rankingFor(fight.ranking, p.playerId) } : report;
  }

  const loot: Record<string, number> = { ...outcome.loot, ...outcome.items };
  const lootStats = LOOT_LABELS.filter(([key]) => loot[key] > 0).map(([key, label]): MailReportStat => ({ label, value: `+${num(loot[key])}`, tone: 'good' }));
  const parts = [`Eure Rallye hat gekämpft (Kampfkraft ${num(fight.totalRallyPower)} gegen ${num(fight.targetPower)}).`];
  if (garrison) {
    if (wounded > 0) parts.push(`${num(wounded)} Soldaten sind verletzt (Krankenzelt, bei voller Belegung Friedhof).`);
    parts.push('Dein Trupp bleibt als Besatzung dort.');
  } else if (!fight.victory) parts.push('Der Rest deines Trupps ist wieder zu Hause.');
  else parts.push(lootStats.length > 0 ? 'Deine Truppen sind mit der Beute wieder zu Hause.' : HOME);
  return mail(
    `Rallye gegen „${target.targetName}“ ${fight.victory ? 'gewonnen' : 'verloren'}`,
    paragraphs(...parts),
    fight.victory ? 'victory' : 'defeat',
    [{ label: 'Dein Anteil an der Kampfkraft', value: `${powerSharePct(rally, p)} %` }, ...stats, ...lootStats],
  );
}
