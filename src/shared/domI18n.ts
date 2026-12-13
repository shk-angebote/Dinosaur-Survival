/**
 * Übersetzt die aus gameRuntime.js als HTML erzeugten Fenster beim Anzeigen (Texte und
 * Beschriftungen). Nur für die genannten Bereiche, nie für Chat oder Spielernamen-Listen.
 */
import { getLanguage } from './i18n.ts';
import { tm } from './mailI18n.ts';

const ATTRS = ['title', 'aria-label', 'placeholder'];

// Die Fenster werden laufend neu gezeichnet: Ergebnisse merken, statt jedes Mal alle Muster zu prüfen.
const cache = new Map<string, string>();

function translated(text: string): string {
  const key = getLanguage() + '|' + text;
  let out = cache.get(key);
  if (out === undefined) {
    if (cache.size > 4000) cache.clear();
    cache.set(key, (out = tm(text)));
  }
  return out;
}

function translateText(node: Node): void {
  const raw = node.nodeValue || '';
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return;
  const out = translated(clean);
  // Nur schreiben, wenn sich etwas ändert (sonst ruft der Beobachter sich selbst immer wieder).
  if (out !== clean) node.nodeValue = raw.replace(raw.trim(), () => out);
}

function translateTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root);
  if (!(root instanceof Element)) return;
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const name of ATTRS) {
      const value = el.getAttribute(name);
      if (!value) continue;
      const out = translated(value);
      if (out !== value) el.setAttribute(name, out);
    }
    el.childNodes.forEach((child) => child.nodeType === Node.TEXT_NODE && translateText(child));
  }
}

const watched = new WeakSet<Element>();

/** Übersetzt die Bereiche mit diesen Kennungen jetzt und bei jeder späteren Änderung. */
export function watchTranslation(ids: string[]): void {
  for (const id of ids) {
    const root = document.getElementById(id);
    if (!root || watched.has(root)) continue;
    watched.add(root);
    translateTree(root);
    new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'childList') change.addedNodes.forEach(translateTree);
        else translateTree(change.target);
      }
    }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
}
