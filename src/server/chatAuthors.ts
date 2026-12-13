/**
 * Profilbilder der Chat-Verfasser. Die Bilder hängen nicht an den Nachrichten
 * (sonst würde jedes Bild hundertfach gespeichert und verschickt), sondern werden getrennt geholt.
 */
import type { AvatarDTO } from '../shared/apiTypes.ts';
import { getVipRule } from '../shared/vipRules.ts';

export function chatAvatars(
  messages: ReadonlyArray<{ uid: string; isSystem?: boolean }>,
  getAvatar: (uid: string) => AvatarDTO | undefined
): Record<string, AvatarDTO> {
  const result: Record<string, AvatarDTO> = {};
  for (const message of messages) {
    const avatar = message.isSystem ? undefined : getAvatar(message.uid);
    if (avatar) result[message.uid] = avatar;
  }
  return result;
}

/** VIP-Stufe je Verfasser, aus den Punkten im Server-Buch. Wer sie ausblendet, fehlt. */
export function chatVipLevels(
  messages: ReadonlyArray<{ uid: string; isSystem?: boolean }>,
  getPoints: (uid: string) => number | undefined,
  isHidden: (uid: string) => boolean
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const message of messages) {
    if (message.isSystem || isHidden(message.uid)) continue;
    const points = getPoints(message.uid);
    if (points !== undefined) result[message.uid] = getVipRule(points).level;
  }
  return result;
}
