/**
 * Zeichnet eine Liste neu, ohne unveränderte Einträge anzufassen. Alles jede Sekunde wegzuwerfen und neu zu bauen
 * belastet Handys stark: Auf der Weltkarte hat jedes Schild eine eigene Grafikebene.
 */
const shown = new WeakMap<Element, Map<Element, string>>();

/** Ein Eintrag je Text in `parts`. Gleicher Text heißt gleicher Eintrag, der bleibt dann samt Ebene stehen. */
export function patchList(container: Element, parts: string[], make: (html: string) => Element): void {
  const free = new Map<string, Element[]>();
  for (const [el, html] of shown.get(container) ?? []) {
    const same = free.get(html);
    if (same) same.push(el);
    else free.set(html, [el]);
  }
  const next = new Map<Element, string>();
  for (const html of parts) next.set(free.get(html)?.shift() ?? make(html), html);
  // Erst aufräumen: Sonst müsste ein geänderter Eintrag vorn alle dahinter verschieben
  for (const rest of free.values()) for (const el of rest) el.remove();
  let at = container.firstElementChild;
  for (const el of next.keys()) {
    if (el === at) at = at.nextElementSibling;
    else container.insertBefore(el, at);
  }
  shown.set(container, next);
}

/** Zerlegt `html` in seine obersten Elemente. `start` trifft den Anfang jedes Elements, sie dürfen nicht verschachtelt sein. */
const split = (html: string, start: RegExp) => html.split(start).map((s) => s.trim()).filter((s) => s.startsWith('<'));

export function patchButtons(container: Element, html: string): void {
  patchList(container, split(html, /(?=<button\b)/), (part) => {
    const box = document.createElement('template');
    box.innerHTML = part;
    return box.content.firstElementChild!;
  });
}

/** Linien und Gruppen in einer SVG-Fläche. */
export function patchSvg(container: Element, html: string): void {
  patchList(container, split(html, /(?=<(?:line|g)\b)/), (part) => {
    const box = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    box.innerHTML = part;
    return box.firstElementChild!;
  });
}
