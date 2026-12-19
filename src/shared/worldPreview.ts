/**
 * Ansehen-Modus für andere Welten (nur lesen).
 * Wandelt den öffentlichen Zustand einer anderen Welt (`/world/state`, `/world/zones`) in die Objekte um,
 * die die 3D-Weltkarte zeichnet. Es gibt nichts Eigenes: keine eigene Siedlung, keine Märsche, keine Geister.
 */
import type { WorldMapEntitiesPayload } from '../worldmap3d.ts';
import { fireLordSettlementSkin } from './volcanoLord.ts';

const FOOTPRINT_HALF = 3; // Siedlung = 6x6 Felder
const FIELD_TOTEM = 25;
const FIELD_HQ = 35;

type Loose = Record<string, unknown>;

export interface PreviewSnapshot {
  settlements?: Loose[];
  alliances?: Loose[];
  allianceNodes?: Loose[];
  volcano?: Loose | null;
}

export interface PreviewZones {
  openZones?: unknown[];
}

const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' && v ? v : fallback);

export function buildPreviewPayload(snap: PreviewSnapshot | null | undefined, zones: PreviewZones | null | undefined, now: number): WorldMapEntitiesPayload {
  const settlements: WorldMapEntitiesPayload['settlements'] = [];
  for (const raw of snap?.settlements ?? []) {
    if (!isObj(raw)) continue;
    const uid = str(raw.uid);
    const tx = num(raw.tileX);
    const ty = num(raw.tileY);
    if (!uid || tx === null || ty === null) continue;
    settlements.push({
      id: uid,
      isOwn: false,
      wx: tx + FOOTPRINT_HALF,
      wy: ty + FOOTPRINT_HALF,
      bonfireLevel: Math.max(1, num(raw.bonfireLevel) ?? 1),
      tribeName: str(raw.tribeName, '?'),
      skinId: fireLordSettlementSkin(snap?.volcano as never, uid),
      shieldUntil: num(raw.shieldUntil) ?? 0,
    });
  }

  const allianceStructures: NonNullable<WorldMapEntitiesPayload['allianceStructures']> = [];
  for (const ali of snap?.alliances ?? []) {
    if (!isObj(ali)) continue;
    const allianceId = str(ali.allianceId);
    if (!allianceId) continue;
    const tag = str(ali.tag);
    const color = str(ali.emblemColor, '#ea580c');
    const add = (id: string, kind: 'hq' | 'totem', spot: unknown) => {
      if (!isObj(spot)) return;
      const tx = num(spot.tileX);
      const ty = num(spot.tileY);
      if (tx === null || ty === null) return;
      allianceStructures.push({ id, kind, allianceId, tag, color, wx: tx + 0.5, wy: ty + 0.5, fieldSize: kind === 'totem' ? FIELD_TOTEM : FIELD_HQ });
    };
    add(`hq:${allianceId}`, 'hq', ali.hq);
    add(`hq2:${allianceId}`, 'hq', ali.hq2);
    if (isObj(ali.construction)) add(`con:${allianceId}|${str(ali.construction.id, 'c')}`, ali.construction.kind === 'totem' ? 'totem' : 'hq', ali.construction);
    for (const t of Array.isArray(ali.totems) ? ali.totems : []) {
      if (isObj(t)) add(`${allianceId}|${str(t.totemId, 't')}`, 'totem', t);
    }
  }

  const allianceNodes: NonNullable<WorldMapEntitiesPayload['allianceNodes']> = [];
  for (const an of snap?.allianceNodes ?? []) {
    if (!isObj(an)) continue;
    const tx = num(an.tileX);
    const ty = num(an.tileY);
    if (tx === null || ty === null) continue;
    allianceNodes.push({ id: str(an.nodeId, `an${allianceNodes.length}`), resource: str(an.resource, 'wood'), wx: tx + 0.5, wy: ty + 0.5, ownerColor: str(an.ownerEmblemColor) || null });
  }

  const payload: WorldMapEntitiesPayload = {
    settlements,
    nodes: [],
    dinos: [],
    teleportGhost: { active: false, anchorX: 0, anchorY: 0, valid: false },
    allianceStructures,
    allianceNodes,
    allianceBuildGhost: { active: false, kind: 'hq', cx: 0, cy: 0, fieldSize: FIELD_HQ, valid: false },
    marches: [],
  };
  const volcano = snap?.volcano;
  if (isObj(volcano)) {
    let phase: 'battle' | 'peace' = volcano.phase === 'battle' ? 'battle' : 'peace';
    const battleEndsAt = num(volcano.battleEndsAt);
    const nextBattleAt = num(volcano.nextBattleStartAt) ?? num(volcano.nextBattleAt);
    if (phase === 'battle' && battleEndsAt !== null && now >= battleEndsAt) phase = 'peace';
    else if (phase === 'peace' && nextBattleAt !== null && now >= nextBattleAt) phase = 'battle';
    payload.volcano = { phase, holderStatus: str(volcano.holderUid) ? 'enemy' : 'neutral' };
  }
  if (zones && Array.isArray(zones.openZones)) payload.openZones = zones.openZones as never;
  return payload;
}
