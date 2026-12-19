/**
 * Patchnotes für den Discord-Bot (docs/bot-schnittstelle.md).
 * Je Veröffentlichung eine Datei im Ordner `patchnotes/` (z. B. `0.2.0.json`). Der Server liest sie nur, schreibt nie.
 * Nummerierung: Ergänzung = Patch (mittlere Zahl +1, letzte 0), kleine Anpassung = Hotfix (letzte Zahl +1).
 */
import fs from 'node:fs';
import path from 'node:path';

export type PatchKind = 'patch' | 'hotfix';

export interface PatchNote {
  version: string;
  kind: PatchKind;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  points: string[];
  commit?: string;
}

const VERSION_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function parseVersion(v: string): [number, number, number] | null {
  const m = VERSION_RE.exec(String(v ?? '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a) ?? [0, 0, 0];
  const y = parseVersion(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** Nächste Nummer: Patch = mittlere Zahl +1, Hotfix = letzte Zahl +1. Ohne bisherige Einträge beginnt es bei 0.1.0. */
export function nextVersion(existing: string[], kind: PatchKind): string {
  const latest = existing.filter((v) => parseVersion(v)).sort(compareVersions).pop();
  const p = latest ? parseVersion(latest)! : null;
  if (!p) return '0.1.0';
  return kind === 'patch' ? `${p[0]}.${p[1] + 1}.0` : `${p[0]}.${p[1]}.${p[2] + 1}`;
}

/** Prüft einen Eintrag; ungültige liefern null. Texte werden gekürzt (Discord-Grenzen). */
export function sanitizePatchNote(raw: unknown): PatchNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const version = String(o.version ?? '').trim();
  if (!parseVersion(version)) return null;
  const kind: PatchKind | null = o.kind === 'patch' || o.kind === 'hotfix' ? o.kind : null;
  const date = String(o.date ?? '');
  const title = String(o.title ?? '').trim().slice(0, 100);
  if (!kind || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return null;
  const points = (Array.isArray(o.points) ? o.points : [])
    .map((p) => String(p ?? '').trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 25);
  if (points.length === 0) return null;
  const commit = typeof o.commit === 'string' && /^[0-9a-f]{7,40}$/i.test(o.commit) ? o.commit : undefined;
  return { version, kind, date, title, points, ...(commit ? { commit } : {}) };
}

/** Alle gültigen Einträge des Ordners, älteste zuerst. Kaputte Dateien und doppelte Nummern werden übersprungen. */
export function loadPatchNotes(dir: string): PatchNote[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const seen = new Set<string>();
  const out: PatchNote[] = [];
  for (const name of names) {
    try {
      const note = sanitizePatchNote(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
      if (!note || seen.has(note.version)) continue;
      seen.add(note.version);
      out.push(note);
    } catch {
      /* kaputte Datei überspringen */
    }
  }
  return out.sort((a, b) => compareVersions(a.version, b.version));
}

/** Nur Einträge, die neuer sind als `after` (ohne `after`: alle). */
export function patchNotesAfter(notes: PatchNote[], after?: string): PatchNote[] {
  if (!after || !parseVersion(after)) return notes;
  return notes.filter((n) => compareVersions(n.version, after) > 0);
}
