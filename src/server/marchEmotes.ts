/** Emote über einem eigenen Trupp: Der Server prüft Trupp, Zeichen und Pause und sagt es allen weiter. Gespeichert wird nichts. */
import { buildMarches, type BuildAlliance } from '../game/buildMarches.ts';
import type { MarchEmoteDTO, WorldMarchDTO } from '../shared/apiTypes.ts';
import { EMOTE_COOLDOWN_MS, marchEmote } from '../shared/marchEmotes.ts';

type Result = { ok: true; event: MarchEmoteDTO } | { ok: false; code: string; error: string };
const no = (code: string, error: string): Result => ({ ok: false, code, error });

export function sendMarchEmote(
  last: Map<string, number>,
  req: { uid: string; marchId: unknown; emote: unknown },
  marches: ReadonlyMap<string, WorldMarchDTO>,
  alliances: Iterable<BuildAlliance>,
  nowMs: number,
): Result {
  const emote = marchEmote(req.emote);
  if (!emote) return no('invalid_emote', 'Unbekanntes Emote.');
  if (typeof req.marchId !== 'string' || !ownMoving(req.uid, req.marchId, marches, alliances, nowMs)) {
    return no('no_march', 'Dieser Marsch ist nicht (mehr) unterwegs.');
  }
  if (nowMs - (last.get(req.uid) ?? -Infinity) < EMOTE_COOLDOWN_MS) return no('wait', 'Bitte warte kurz bis zum nächsten Emote.');
  // Abgelaufene Pausen aufräumen, damit die Liste klein bleibt
  for (const [uid, at] of last) if (nowMs - at >= EMOTE_COOLDOWN_MS) last.delete(uid);
  last.set(req.uid, nowMs);
  return { ok: true, event: { marchId: req.marchId, emote: emote.id } };
}

function ownMoving(uid: string, marchId: string, marches: ReadonlyMap<string, WorldMarchDTO>, alliances: Iterable<BuildAlliance>, nowMs: number): boolean {
  const m = marches.get(marchId);
  if (m) return m.uid === uid && m.status === 'active' && m.endsAt > nowMs;
  // Bautrupps stehen nicht in der Marschliste, sondern bei ihrer Allianz
  for (const ali of alliances) {
    if (buildMarches(ali, nowMs).some((b) => b.id === marchId && b.uid === uid && (b.phase === 'out' || b.phase === 'back'))) return true;
  }
  return false;
}
