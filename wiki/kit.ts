/** Bausteine, die alle Bereiche des Wikis benutzen. Die Funktionen selbst baut wiki.ts. */
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const slug = (s: string): string =>
  s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export interface PageOptions { title: string; lead?: string; body: string; section?: string; crumbs?: [string, string][]; q?: string; bigSearch?: boolean; desc?: string }
export interface ListRow { url: string; title: string; info: string; icon?: string }

export interface Kit {
  /** Adresse des Wikis, z. B. '/w/2/wiki'. */
  root: string;
  /** Legt eine Seite unter `url` an. */
  add: (url: string, page: PageOptions) => void;
  /** Eintrag für die Suche. `more`: weitere Wörter, die zum Treffer führen. */
  entry: (title: string, kind: string, url: string, info: string, more?: string) => void;
  /** Erste Spalte ist die Zeilenüberschrift; `textCol` ist die Spalte mit Text statt Zahlen. Zellen sind fertiges HTML. */
  table: (caption: string, heads: string[], rows: string[][], textCol?: number) => string;
  list: (rows: ListRow[]) => string;
  facts: (rows: [string, string][]) => string;
  notes: (rows: string[]) => string;
  itemLink: (id: string, label?: string) => string;
  buildingLink: (id: string, label?: string) => string;
}

export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

export const RES: [string, string][] = [['meat', 'Fleisch'], ['wood', 'Holz'], ['stone', 'Stein'], ['fur', 'Fell']];
/** „200 Fleisch, 400 Holz“: ausgeschrieben, ohne das, was es nicht gibt. */
export const resText = (amounts: Partial<Record<string, number>>): string =>
  RES.filter(([k]) => amounts[k]).map(([k, label]) => `${amounts[k]!.toLocaleString('de-DE')} ${label}`).join(', ');
