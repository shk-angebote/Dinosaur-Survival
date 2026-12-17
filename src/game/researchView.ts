/** Aufbau des Forschungsfensters (17.12.2026): Baum, Empfehlung und erhaltene Boni. */

import { BASE_RESEARCH_IDS, RESEARCH_GREAT, RESEARCH_LINES, researchBonus, researchTreeOf, type ResearchEffect, type ResearchTreeId } from '../shared/researchTree.ts';
import { RESEARCH_RULES } from '../shared/researchRules.ts';

const MAX_PER_ROW = 5;

/** "eco_wood_3" -> "eco_wood"; alte und große Forschungen bleiben, wie sie sind. */
export function familyOf(id: string): string {
  return RESEARCH_LINES.find((l) => id.startsWith(`${l.key}_`))?.key ?? id;
}

/** Reihen (von oben nach unten) und Verbindungslinien eines Baums. */
export function treeLayout(tree: ResearchTreeId): { rows: string[][]; edges: [string, string][] } {
  const keys = [
    ...BASE_RESEARCH_IDS.filter((id) => researchTreeOf(id) === tree),
    ...RESEARCH_LINES.filter((l) => l.tree === tree).map((l) => l.key),
    ...RESEARCH_GREAT.filter((g) => g.tree === tree).map((g) => g.key),
  ];
  const parents = new Map<string, string[]>();
  for (const key of keys) {
    const firstId = RESEARCH_RULES[key] ? key : `${key}_1`;
    const gate = RESEARCH_RULES[firstId].reqTechs.map(familyOf);
    parents.set(key, [...new Set(gate)].filter((p) => keys.includes(p)));
  }
  const depth = (key: string): number => Math.max(0, ...parents.get(key)!.map((p) => depth(p) + 1));
  const edges: [string, string][] = keys.flatMap((key) => parents.get(key)!.map((p): [string, string] => [p, key]));

  const rows: string[][] = [];
  const position = new Map<string, number>();
  const maxDepth = Math.max(...keys.map(depth));
  for (let d = 0; d <= maxDepth; d++) {
    // Unter den Eltern einsortieren, damit sich die Linien wenig kreuzen
    const center = (key: string) => {
      const ps = parents.get(key)!;
      return ps.length ? ps.reduce((sum, p) => sum + position.get(p)!, 0) / ps.length : 0.5;
    };
    const level = keys.filter((k) => depth(k) === d).sort((a, b) => center(a) - center(b));
    // Forschungen ohne Nachfolger zuerst: so führen Linien seltener durch andere Knoten
    const leadsDown = (k: string) => (edges.some(([from]) => from === k) ? 1 : 0);
    const groups = level.length > MAX_PER_ROW ? [level.filter((k) => !leadsDown(k)), level.filter(leadsDown)] : [level];
    for (const group of groups) {
      for (let i = 0; i < group.length; i += MAX_PER_ROW) {
        const row = group.slice(i, i + MAX_PER_ROW);
        row.forEach((k, n) => position.set(k, (n + 0.5) / row.length));
        rows.push(row);
      }
    }
  }
  return { rows, edges };
}

/** Die kürzeste Forschung, die sofort gestartet werden kann. */
export function recommendResearch(items: { id: string; canStart: boolean; duration: number }[]): string | null {
  return items.filter((i) => i.canStart).sort((a, b) => a.duration - b.duration)[0]?.id ?? null;
}

export function activeBonuses(completed: readonly string[]): { effect: ResearchEffect; value: number; percent: boolean; sign: '+' | '−' }[] {
  const bonus = researchBonus((id) => completed.includes(id));
  return (Object.keys(bonus) as ResearchEffect[])
    .filter((effect) => bonus[effect] > 0)
    .map((effect) => {
      const percent = effect !== 'rally';
      return {
        effect,
        value: percent ? Math.round(bonus[effect] * 100) : bonus[effect],
        percent,
        sign: effect === 'trainCost' || effect === 'lossCut' ? '−' : '+',
      };
    });
}
