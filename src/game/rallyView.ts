/** Was das Rallye-Fenster zum Ausgang sagt. Reine Funktionen. */
import { isCaveId } from '../shared/caveSpots.ts';
import { t } from '../shared/i18n.ts';
import type { RallyDTO, RallyParticipantDTO, RallyTargetDTO } from '../shared/rallyEngine.ts';
import { isLateJoiner, settledAtBattle } from '../shared/rallyJoin.ts';

/** Warum es keinen Kampf gab. Bei einer Dino-Höhle kommen mehrere Gründe in Frage, der Server nennt ihn im Bericht. */
export function noFightText(target: Pick<RallyTargetDTO, 'targetId' | 'type'>): string {
  if (isCaveId(target.targetId)) return 'Kein Kampf. Den Grund nennt der Bericht im Postfach.';
  return target.type === 'volcano' ? 'Zu spät: Der Kampf war schon vorbei.' : t('boss.missed');
}

/** Anteil eines Teilnehmers an der Kampfkraft der Rallye. Wer zu spät kam, zählt in der Summe nicht mit. */
export function powerShare(rally: RallyDTO, p: RallyParticipantDTO): string {
  if (isLateJoiner(rally, p)) return t('boss.lateShort');
  const total = rally.battleResult?.totalRallyPower ?? 0;
  return `${total > 0 ? Math.round((p.power / total) * 100) : 0}%`;
}

/** Wo der Trupp nach dem Kampf um Vulkan, Nest oder Höhle geblieben ist. Sonst null, dann läuft er heim und wird abgeholt. */
export function squadFate(rally: RallyDTO, p: RallyParticipantDTO): string | null {
  if (!rally.battleResult || !settledAtBattle(rally, p)) return null;
  return rally.battleResult.victory ? 'Als Besatzung eingezogen' : 'Wieder zu Hause';
}
