/** Prüft gerenderte Fenster darauf, ob beim Umschalten der Sprache deutscher Text stehen bleibt. */
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { getLanguage, setLanguage } from '../../src/shared/i18n.ts';
import { tm } from '../../src/shared/mailI18n.ts';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&lt;': '<', '&gt;': '>' };

/** Textstücke und Beschriftungen, so wie die Übersetzung im Spiel sie sieht. Namen von Spielern (data-no-i18n) zählen nicht. */
export function visibleTexts(html: string): string[] {
  const own = html.replace(/<(\w+)[^>]*\bdata-no-i18n\b[^>]*>[\s\S]*?<\/\1>/g, '');
  const labels = [...own.matchAll(/\b(?:title|aria-label|placeholder|alt)="([^"]+)"/g)].map((m) => m[1]);
  return [...labels, ...own.split(/<[^>]*>/)]
    .map((s) => s.replace(/&(?:amp|quot|#x27|lt|gt);/g, (e) => ENTITIES[e]).replace(/\s+/g, ' ').trim())
    .filter((s) => /\p{L}{2}/u.test(s));
}

/** Was im koreanischen Spiel noch genauso dasteht wie im deutschen. */
export function staysGerman(render: () => ReactElement): string[] {
  const before = getLanguage();
  try {
    setLanguage('ko');
    const korean = new Set(visibleTexts(renderToString(render())).map((s) => tm(s, 'ko')));
    setLanguage('de');
    return [...new Set(visibleTexts(renderToString(render())))].filter((s) => korean.has(s));
  } finally {
    setLanguage(before);
  }
}
