/**
 * Übersetzt die angezeigten Texte und Beschriftungen beim Anzeigen (Fenster aus gameRuntime.js
 * und React-Fenster). Der deutsche Ausgangstext wird je Stelle gemerkt, damit auch ein
 * Sprachwechsel mitten im Spiel funktioniert. Von Spielern geschriebene Texte (Chat, Namen)
 * liegen in Bereichen mit data-no-i18n und bleiben unverändert.
 */
import { getLanguage, subscribeLanguage } from './i18n.ts';
import { tm } from './mailI18n.ts';
import { localizeNumbers } from './numberFormat.ts';

const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
const SKIP = 'script, style, textarea, [data-no-i18n]';

// Die Fenster werden laufend neu gezeichnet: Ergebnisse merken, statt jedes Mal alle Muster zu prüfen.
const cache = new Map<string, string>();

function translated(text: string): string {
  // Reine Zahlen (Zähler, Uhren) brauchen keine Mustersuche.
  if (!/\p{L}/u.test(text)) return localizeNumbers(text);
  const key = getLanguage() + '|' + text;
  let out = cache.get(key);
  if (out === undefined) {
    if (cache.size > 4000) cache.clear();
    cache.set(key, (out = localizeNumbers(tm(text))));
  }
  return out;
}

export interface Remembered {
  original: string;
  applied: string;
}

/** Steht noch unsere Übersetzung da, gilt der gemerkte Ausgangstext, sonst der neue Text. */
export function remember(known: Remembered | undefined, current: string, translate: (s: string) => string): Remembered {
  const original = known && known.applied === current ? known.original : current;
  return { original, applied: translate(original) };
}

const texts = new WeakMap<Node, Remembered>();
const labels = new WeakMap<Element, Record<string, Remembered>>();

function translateText(node: Node): void {
  const raw = node.nodeValue || '';
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean || node.parentElement?.closest(SKIP)) return;
  const next = remember(texts.get(node), clean, translated);
  texts.set(node, next);
  // Nur schreiben, wenn sich etwas ändert (sonst ruft der Beobachter sich selbst immer wieder).
  if (next.applied !== clean) node.nodeValue = raw.replace(raw.trim(), () => next.applied);
}

function translateElement(el: Element): void {
  if (el.closest(SKIP)) return;
  const known = labels.get(el) || {};
  for (const name of ATTRS) {
    const value = el.getAttribute(name);
    if (!value) continue;
    known[name] = remember(known[name], value, translated);
    if (known[name].applied !== value) el.setAttribute(name, known[name].applied);
    labels.set(el, known);
  }
}

function translateTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root);
  if (!(root instanceof Element)) return;
  for (const el of [root, ...root.querySelectorAll('*')]) {
    translateElement(el);
    el.childNodes.forEach((child) => child.nodeType === Node.TEXT_NODE && translateText(child));
  }
}

let watching = false;

/** Übersetzt die ganze Seite jetzt, bei jeder späteren Änderung und bei jedem Sprachwechsel. */
export function watchTranslation(): void {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  const root = document.body;
  translateTree(root);
  subscribeLanguage(() => translateTree(root));
  new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === 'childList') change.addedNodes.forEach(translateTree);
      else if (change.type === 'characterData') translateText(change.target);
      else translateElement(change.target as Element);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
