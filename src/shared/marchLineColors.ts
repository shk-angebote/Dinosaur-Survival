/**
 * Farben der Marschlinien auf der Weltkarte. Sie zeigen nur, wem ein Trupp gehört,
 * nie den gewählten Marschskin: eigene grün, Allianzmitglieder blau, alle anderen rot.
 */
export const MARCH_LINE_COLORS = {
  own: '#4ade80',
  ally: '#38bdf8',
  other: '#f87171',
  /** Dinoschwärme gehören keinem Spieler */
  swarm: '#a855f7',
} as const;

export type MarchSide = keyof typeof MARCH_LINE_COLORS;

interface AllianceRoster {
  memberUids?: string[];
  members?: { uid: string }[];
}

export function marchLineSide(
  march: { uid?: string | null; kind?: string },
  ownUid: string | null | undefined,
  myAlliance: AllianceRoster | null | undefined
): MarchSide {
  if (march.kind === 'swarm') return 'swarm';
  if (ownUid && march.uid === ownUid) return 'own';
  const uid = march.uid;
  if (uid && myAlliance) {
    if (myAlliance.memberUids?.includes(uid)) return 'ally';
    if (myAlliance.members?.some((m) => m.uid === uid)) return 'ally';
  }
  return 'other';
}
