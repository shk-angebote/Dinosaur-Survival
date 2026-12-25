/** Was das Rallye-Fenster zum Ausgang sagt. Reine Funktionen. */
import { isCaveId } from '../shared/caveSpots.ts';
import { t } from '../shared/i18n.ts';
import type { RallyDTO, RallyParticipantDTO, RallyTargetDTO } from '../shared/rallyEngine.ts';
import { settledAtBattle } from '../shared/rallyJoin.ts';

/** Warum es keinen Kampf gab. Bei einer Dino-Höhle kommen mehrere Gründe in Frage, der Server nennt ihn im Bericht. */
export function noFightText(target: Pick<RallyTargetDTO, 'targetId' | 'type'>): string {
  if (isCaveId(target.targetId)) return 'Kein Kampf. Den Grund nennt der Bericht im Postfach.';
  return target.type === 'volcano' ? 'Zu spät: Der Kampf war schon vorbei.' : t('boss.missed');
}

/** Wo der Trupp nach dem Kampf um Vulkan, Nest oder Höhle geblieben ist. Sonst null, dann läuft er heim und wird abgeholt. */
export function squadFate(rally: RallyDTO, p: RallyParticipantDTO): string | null {
  if (!rally.battleResult || !settledAtBattle(rally, p)) return null;
  return rally.battleResult.victory ? 'Als Besatzung eingezogen' : 'Wieder zu Hause';
}
