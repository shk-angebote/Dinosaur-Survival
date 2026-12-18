/**
 * Mehrere Welten (18.12.2026): Jede Welt ist ein eigener Server-Prozess mit eigenem Datenordner.
 * Welt 1 liegt unter `/`, weitere unter einem Pfad wie `/w/2` (Caddy leitet den Pfad weiter und entfernt ihn).
 * Reine Funktionen, damit sie ohne laufenden Server getestet werden können.
 */
import path from 'node:path';

export interface WorldConfig {
  id: string;
  name: string;
  /** '' für Welt 1, sonst z. B. '/w/2' (ohne Schrägstrich am Ende). */
  basePath: string;
  dataDir: string;
}

export interface WorldListEntry { id: string; name: string; path: string }

const ID_PATTERN = /^[a-z0-9_-]{2,24}$/;
const PATH_PATTERN = /^\/[a-z0-9_\-/]{0,38}$/;
const MAX_WORLDS = 20;
const MAX_NAME = 32;

/** Einstellungen aus den Umgebungsvariablen. Ungültiges bricht den Start ab, statt still etwas anderes zu tun (Meldungen englisch: sie gehen an den Betreiber, nicht an Spieler). */
export function readWorldConfig(env: Record<string, string | undefined>, defaultDataDir: string): WorldConfig {
  const id = (env.WORLD_ID ?? 'caldera_s1').trim();
  if (!ID_PATTERN.test(id)) throw new Error('WORLD_ID is invalid (2 to 24 characters: a-z, 0-9, _ and -).');
  const name = (env.WORLD_NAME ?? 'Caldera 1').trim();
  if (name.length < 1 || name.length > MAX_NAME) throw new Error(`WORLD_NAME is invalid (1 to ${MAX_NAME} characters).`);
  let basePath = (env.WORLD_BASE_PATH ?? '').trim();
  if (basePath === '/') basePath = '';
  basePath = basePath.replace(/\/+$/, '');
  if (basePath && !PATH_PATTERN.test(basePath)) throw new Error('WORLD_BASE_PATH is invalid (for example /w/2).');
  const dataDir = env.DATA_DIR && env.DATA_DIR.trim() ? path.resolve(env.DATA_DIR.trim()) : defaultDataDir;
  return { id, name, basePath, dataDir };
}

/** Liste aller Welten (aus einer Datei). Nur gültige Einträge, höchstens 20, jede Kennung einmal. */
export function parseWorldsRegistry(raw: unknown): WorldListEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: WorldListEntry[] = [];
  const seen = new Set<string>();
  for (const e of raw) {
    if (out.length >= MAX_WORLDS) break;
    const o = e as { id?: unknown; name?: unknown; path?: unknown } | null;
    if (!o || typeof o !== 'object') continue;
    const id = typeof o.id === 'string' ? o.id.trim() : '';
    const name = typeof o.name === 'string' ? o.name.trim() : '';
    let p = typeof o.path === 'string' ? o.path.trim() : '';
    if (p === '/') p = '';
    p = p.replace(/\/+$/, '');
    if (!ID_PATTERN.test(id) || seen.has(id)) continue;
    if (name.length < 1 || name.length > MAX_NAME) continue;
    if (p && !PATH_PATTERN.test(p)) continue;
    seen.add(id);
    out.push({ id, name, path: p });
  }
  return out;
}

/** Trägt Welt-Kennung und Pfad in die Startseite ein, damit der Browser mit der richtigen Welt spricht. */
export function injectWorldIntoHtml(html: string, world: WorldConfig): string {
  if (!html.includes('</head>')) return html;
  const parts = [`window.__WORLD_ID__=${JSON.stringify(world.id)};`];
  if (world.basePath) parts.unshift(`window.__GAME_API_BASE__=${JSON.stringify(world.basePath)};`);
  return html.replace('</head>', `<script>${parts.join('')}</script></head>`);
}
