/**
 * Ansehen-Modus für andere Welten (nur lesen).
 * Wandelt den öffentlichen Zustand einer anderen Welt (`/world/state`, `/world/zones`) in die Objekte um,
 * die die 3D-Weltkarte zeichnet. Es gibt nichts Eigenes: keine eigene Siedlung, keine Märsche, keine Geister.
 */
import type { WorldMapEntitiesPayload } from '../worldmap3d.ts';
import { visibleFireChunks, type FireRainDTO } from './fireRain.ts';
import { fireLordMarchSkin, fireLordSettlementSkin } from './volcanoLord.ts';

const GRID = 1200;

const FOOTPRINT_HALF = 3; // Siedlung = 6x6 Felder
const FIELD_TOTEM = 25;
const FIELD_HQ = 35;

type Loose = Record<string, unknown>;

export interface PreviewSnapshot {
  settlements?: Loose[];
  alliances?: Loose[];
  allianceNodes?: Loose[];
  volcano?: Loose | null;
  dynamicSpawns?: Loose[];
  nodeOccupants?: Loose[];
  marches?: Loose[];
  fireRain?: Loose;
}

export interface PreviewZones {
  openZones?: unknown[];
}

const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' && v ? v : fallback);

export interface PreviewOptions {
  /** Farbe eines Dinos nach Art (Anzeige); ohne Angabe eine Standardfarbe. */
  accentOf?: (speciesId: string) => string | undefined;
}

/** Glutbrocken als Punkte der Karte, auch für die eigene Welt. */
export const fireChunkItems = (rain: FireRainDTO | null | undefined, now: number) =>
  visibleFireChunks(rain, now).map((c) => ({ id: c.id, wx: (c.xPct / 100) * GRID, wy: (c.yPct / 100) * GRID, taken: Boolean(c.takenUntil) }));

export function buildPreviewPayload(snap: PreviewSnapshot | null | undefined, zones: PreviewZones | null | undefined, now: number, opts: PreviewOptions = {}): WorldMapEntitiesPayload {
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
      skinId: fireLordSettlementSkin(snap?.volcano as never, uid) ?? (raw.skin === 'obsidian_volcano' ? raw.skin : undefined),
      aura: raw.skin === 'obsidian_volcano',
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

  const occupied = new Set<string>();
  for (const o of snap?.nodeOccupants ?? []) if (isObj(o) && str(o.nodeId)) occupied.add(str(o.nodeId));
  const nodes: WorldMapEntitiesPayload['nodes'] = [];
  const dinos: WorldMapEntitiesPayload['dinos'] = [];
  for (const sp of snap?.dynamicSpawns ?? []) {
    if (!isObj(sp)) continue;
    const id = str(sp.id);
    const xp = num(sp.xPct);
    const yp = num(sp.yPct);
    if (!id || xp === null || yp === null) continue;
    const wx = (xp / 100) * GRID;
    const wy = (yp / 100) * GRID;
    const level = Math.max(1, num(sp.level) ?? 1);
    if (sp.kind === 'node') {
      nodes.push({ id, resource: str(sp.resource, 'wood'), level, wx, wy, depleted: (num(sp.remaining) ?? 1) <= 0, activeGather: false, enemyOccupied: occupied.has(id) });
    } else if (sp.kind === 'dino') {
      const speciesId = str(sp.speciesId);
      if (!speciesId) continue;
      dinos.push({ id, speciesId, level, accent: opts.accentOf?.(speciesId) ?? '#ef4444', wx, wy, respawning: false, activeHunt: sp.busy === true });
    }
  }

  const marches: NonNullable<WorldMapEntitiesPayload['marches']> = [];
  const rulers = new Set((snap?.settlements ?? []).filter((x) => isObj(x) && x.marchSkin === 'ruler_march').map((x) => str((x as Record<string, unknown>).uid)));
  for (const m of snap?.marches ?? []) {
    if (!isObj(m) || m.status !== 'active') continue;
    const endsAt = num(m.endsAt);
    const fx = num(m.fromX), fy = num(m.fromY), tx = num(m.toX), ty = num(m.toY);
    if (endsAt === null || endsAt <= now || fx === null || fy === null || tx === null || ty === null) continue;
    const kind = str(m.kind);
    marches.push({
      id: `mp:${str(m.marchId, str(m.uid, String(marches.length)))}`,
      fromWx: (fx / 100) * GRID,
      fromWy: (fy / 100) * GRID,
      toWx: (tx / 100) * GRID,
      toWy: (ty / 100) * GRID,
      startedAt: num(m.startedAt) ?? now,
      endsAt,
      color: kind === 'swarm' ? '#a855f7' : kind === 'rally' ? '#f59e0b' : '#38bdf8',
      marchSkinId: kind === 'swarm' ? 'red_dragon_swarm' : fireLordMarchSkin((snap?.volcano ?? null) as never, str(m.uid)) ?? (rulers.has(str(m.uid)) ? 'ruler_march' : undefined),
    });
  }

  const rain = Array.isArray(snap?.fireRain?.chunks) ? (snap.fireRain as unknown as FireRainDTO) : null;
  const payload: WorldMapEntitiesPayload = {
    settlements,
    nodes,
    dinos,
    fireChunks: fireChunkItems(rain, now),
    teleportGhost: { active: false, anchorX: 0, anchorY: 0, valid: false },
    allianceStructures,
    allianceNodes,
    allianceBuildGhost: { active: false, kind: 'hq', cx: 0, cy: 0, fieldSize: FIELD_HQ, valid: false },
    marches,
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
