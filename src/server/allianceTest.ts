import { ALLIANCE_HQ2_MIN_MEMBERS, ALLIANCE_HQ_MIN_MEMBERS } from '../shared/allianceConfig.ts';

/** Mindestmitglieder für einen Hauptstützpunkt (`hq2` = zweites HQ im toten Land). Nur außerhalb des Livebetriebs per ALLIANCE_TEST_MIN_MEMBERS senkbar (zum Testen). */
export function hqMinMembers(kind: 'hq' | 'hq2' = 'hq', env: Record<string, string | undefined> = process.env): number {
  const normal = kind === 'hq2' ? ALLIANCE_HQ2_MIN_MEMBERS : ALLIANCE_HQ_MIN_MEMBERS;
  if (env.NODE_ENV === 'production') return normal;
  const n = Math.floor(Number(env.ALLIANCE_TEST_MIN_MEMBERS));
  return Number.isFinite(n) && n >= 1 ? n : normal;
}
