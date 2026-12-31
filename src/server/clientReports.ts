/** Absturz- und Verbindungsmeldungen der Geräte: prüfen, kürzen, in eine begrenzte Datei schreiben. */
import fs from 'node:fs';
import path from 'node:path';
import { CLIENT_REPORT_KINDS, TRAIL_MAX, type ClientReport, type ClientReportKind } from '../shared/clientReport.ts';

const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, max) : '';

export function sanitizeClientReport(body: unknown): (ClientReport & { note: string }) | null {
  const b = body as Partial<Record<keyof ClientReport, unknown>> | null;
  if (!b || !CLIENT_REPORT_KINDS.includes(b.kind as ClientReportKind)) return null;
  const trail = Array.isArray(b.trail) ? b.trail.slice(-TRAIL_MAX).map((s) => clean(s, 120)) : [];
  const duration = typeof b.durationMs === 'number' && Number.isFinite(b.durationMs) ? Math.max(0, Math.round(b.durationMs)) : 0;
  return { kind: b.kind as ClientReportKind, trail, note: clean(b.note, 200), durationMs: duration };
}

/** Eine Zeile je Meldung in data/client-reports.log; bei voller Datei bleibt genau eine ältere als .1 liegen. */
export function createClientReportSink(dataDir: string, maxBytes = 1_000_000) {
  const file = path.join(dataDir, 'client-reports.log');
  return (entry: Record<string, unknown>): void => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      if (fs.existsSync(file) && fs.statSync(file).size >= maxBytes) fs.renameSync(file, `${file}.1`);
      fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
    } catch (err) {
      console.warn('[client-report] Schreiben fehlgeschlagen:', (err as Error).message);
    }
  };
}
