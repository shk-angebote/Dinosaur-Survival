/** Truppenauswahl für den Beitritt zu einer Rallye: im Allianz-Fenster und hinter dem Rallye-Knopf dieselbe. */
import React from 'react';
import bridge from '../multiplayerBridge';
import type { RallyTroopSnapshot } from '../game/gameRuntime';
import { bossMarchMs } from '../shared/bossRules';
import type { RallyDTO, RallyTroopsDTO } from '../shared/rallyEngine';
import { RallyTroopModal } from './RallyTroopModal';

export type JoinRally = (params: { rally: RallyDTO; troops: RallyTroopsDTO; heroIds?: string[]; heroNames?: string[] }) => Promise<{ ok: boolean; error?: string }>;

/** Weg vom eigenen Dorf zum Starter, wie ihn der Server rechnet. */
export function rallyTravelMs(rally: Pick<RallyDTO, 'gatherTile'> | null, marchSpeed: number): number | undefined {
  if (!rally?.gatherTile) return undefined;
  const uid = bridge.getSession().uid;
  const village = bridge.getWorldData().settlements.find((s) => s.uid === uid);
  return bossMarchMs(village, { x: rally.gatherTile.tileX, y: rally.gatherTile.tileY }) / marchSpeed;
}

export const RallyJoinModal: React.FC<{
  rally: RallyDTO | null;
  nowMs: number;
  busyId: string | null;
  troopSnapshot: RallyTroopSnapshot;
  onClose: () => void;
  onJoinRally: JoinRally;
}> = ({ rally, nowMs, busyId, troopSnapshot, onClose, onJoinRally }) => (
  <RallyTroopModal
    open={Boolean(rally)}
    mode="join"
    target={rally?.target || null}
    rally={rally}
    travelMs={rallyTravelMs(rally, troopSnapshot.marchSpeed)}
    gatherLeftMs={rally ? Math.max(0, rally.gatherEndsAt - nowMs) : 0}
    troopSnapshot={troopSnapshot}
    busy={Boolean(rally && busyId === `join:${rally.rallyId}`)}
    onClose={onClose}
    onConfirmJoin={async (payload) => {
      const res = await onJoinRally(payload);
      if (!res.ok) return res.error;
      onClose();
    }}
  />
);
