/** Bilder und Namen der Rucksack-Gegenstände für React-Fenster. Die Zeichnungen stehen in gameRuntime.js und werden beim Start angemeldet. */
let art = { icon: (_id: string) => '', name: (id: string) => id };
export const connectItemArt = (source: typeof art): void => { art = source; };
export const itemIcon = (id: string): string => art.icon(id);
export const itemName = (id: string): string => art.name(id);
