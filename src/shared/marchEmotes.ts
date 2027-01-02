/** Emotes über einem Trupp auf der Weltkarte. Feste Liste: Der Server nimmt nur diese Kennungen an, freier Text ist nicht möglich. */
export const MARCH_EMOTES = [
  { id: 'wave', icon: '👋', label: 'Winken' },
  { id: 'laugh', icon: '😂', label: 'Lachen' },
  { id: 'angry', icon: '😡', label: 'Wütend' },
  { id: 'cry', icon: '😭', label: 'Weinen' },
  { id: 'heart', icon: '❤️', label: 'Herz' },
  { id: 'thumbs', icon: '👍', label: 'Daumen hoch' },
  { id: 'skull', icon: '💀', label: 'Totenkopf' },
  { id: 'dino', icon: '🦖', label: 'Dino' },
] as const;

/** So lange steht ein Emote über dem Trupp. */
export const EMOTE_SHOW_MS = 6000;
/** Pause zwischen zwei Emotes eines Spielers. */
export const EMOTE_COOLDOWN_MS = 5000;

export const marchEmote = (id: unknown) => MARCH_EMOTES.find((e) => e.id === id);
