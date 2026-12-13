/**
 * Profilbilder der Chat-Verfasser. Die Bilder hängen nicht an den Nachrichten
 * (sonst würde jedes Bild hundertfach gespeichert und verschickt), sondern werden getrennt geholt.
 */
import type { AvatarDTO } from '../shared/apiTypes.ts';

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
