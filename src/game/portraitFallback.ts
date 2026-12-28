/**
 * Lädt ein Heldenbild nicht, erscheint die gezeichnete Figur daneben.
 * Als Lauscher statt als `onerror` im HTML: Skripte direkt an Elementen verbietet die Schutzregel des Servers (deploy/Caddyfile).
 */
type El = { classList?: { contains(c: string): boolean }; style?: { display: string }; nextElementSibling?: El | null };

export function showPortraitFallback(target: unknown): void {
  const img = target as El | null;
  if (!img?.classList?.contains('hl-portrait-img') || !img.style) return;
  img.style.display = 'none';
  const drawn = img.nextElementSibling;
  if (drawn?.style && drawn.classList?.contains('hl-portrait-fallback')) drawn.style.display = 'flex';
}

/** Ladefehler steigen nicht auf, deshalb wird in der Fangphase gelauscht. */
export function watchPortraits(doc: Pick<Document, 'addEventListener'>): void {
  doc.addEventListener('error', (e) => showPortraitFallback(e.target), true);
}
