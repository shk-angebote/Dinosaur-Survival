/**
 * Profilbild-Regeln: Heldenbild oder kleines eigenes Bild (vom Browser verkleinert).
 * Andere Spieler sehen das Bild, deshalb keine fremden Adressen und kein SVG.
 */
import type { AvatarDTO } from './apiTypes.ts';
import { HERO_ROSTER } from './heroRules.ts';

export const AVATAR_PIXELS = 96;
export const AVATAR_MAX_CHARS = 20_000;
const DATA_IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function sanitizeAvatar(raw: unknown): AvatarDTO | null {
  const a = raw as { type?: unknown; heroId?: unknown; src?: unknown } | null | undefined;
  if (a?.type === 'hero' && typeof a.heroId === 'string' && Object.hasOwn(HERO_ROSTER, a.heroId)) {
    return { type: 'hero', heroId: a.heroId };
  }
  if (a?.type === 'upload' && typeof a.src === 'string' && a.src.length <= AVATAR_MAX_CHARS && DATA_IMAGE.test(a.src)) {
    return { type: 'upload', src: a.src };
  }
  return null;
}
