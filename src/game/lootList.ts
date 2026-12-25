/** Name eines Gegenstands in der Sprache des Spielers. */
export type NameOf = (itemId: string) => string;

/** Beute als Text, z. B. „8× PvE-Malerei“. Das feste Leerzeichen hält Menge und Name in einer Zeile. */
export const lootList = (items: Record<string, number>, nameOf: NameOf): string[] =>
  Object.entries(items).map(([id, n]) => `${n}×\u00A0${nameOf(id)}`);
