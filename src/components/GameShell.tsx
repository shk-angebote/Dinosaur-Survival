import React, { useEffect, useRef } from 'react';
import { GAME_SHELL_HTML } from '../game/gameShellMarkup';
import { startGameClockResync, syncGameClock } from '../game/gameClock';
import {
  initGameRuntime,
  type GameRuntimeHandle,
  type GameRuntimeSnapshot,
  type WorldPlayerTarget,
} from '../game/gameRuntime';

import type { RallyTargetDTO } from '../shared/rallyEngine';

interface GameShellProps {
  onSnapshot?: (snapshot: GameRuntimeSnapshot) => void;
  onRuntimeReady?: (handle: GameRuntimeHandle) => void;
  onRequestStartRallyFromMap?: (target: RallyTargetDTO) => void;
  onRequestSquadAttack?: (target: RallyTargetDTO, own: boolean) => void;
  onSelectPlayerSettlement?: (target: WorldPlayerTarget) => void;
  onOpenProfileModal?: () => void;
  onOpenPowerStatsModal?: () => void;
  onOpenSecondBuildQueueModal?: () => void;
}

/**
 * Bindet die bestehende, vollständige Spieloberfläche (3D-Dorf, Weltkarte, Bestiarium,
 * Marschwarteschlangen, Helden & Kampf-Animationen) sauber in den React-Lebenszyklus ein.
 * Memoized mit eigenem ref-Container, damit React-Re-Renders das aktive 3D-Canvas und
 * DOM-Bindings niemals zurücksetzen.
 */
export const GameShell: React.FC<GameShellProps> = React.memo(
  ({
    onSnapshot,
    onRuntimeReady,
    onRequestStartRallyFromMap,
    onRequestSquadAttack,
    onSelectPlayerSettlement,
    onOpenProfileModal,
    onOpenPowerStatsModal,
    onOpenSecondBuildQueueModal,
  }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const onSnapshotRef = useRef(onSnapshot);
    const onReadyRef = useRef(onRuntimeReady);
    const onRallyFromMapRef = useRef(onRequestStartRallyFromMap);
    const onSelectPlayerRef = useRef(onSelectPlayerSettlement);
    const onSquadAttackRef = useRef(onRequestSquadAttack);
    const onOpenProfileRef = useRef(onOpenProfileModal);
    const onOpenPowerStatsRef = useRef(onOpenPowerStatsModal);
    const onOpenSecondQueueRef = useRef(onOpenSecondBuildQueueModal);
    onSnapshotRef.current = onSnapshot;
    onReadyRef.current = onRuntimeReady;
    onRallyFromMapRef.current = onRequestStartRallyFromMap;
    onSquadAttackRef.current = onRequestSquadAttack;
    onSelectPlayerRef.current = onSelectPlayerSettlement;
    onOpenProfileRef.current = onOpenProfileModal;
    onOpenPowerStatsRef.current = onOpenPowerStatsModal;
    onOpenSecondQueueRef.current = onOpenSecondBuildQueueModal;

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      if (!el.dataset.shellMounted) {
        el.innerHTML = GAME_SHELL_HTML;
        el.dataset.shellMounted = '1';
      }

      let cancelled = false;
      let stopResync: (() => void) | null = null;

      void (async () => {
        // Vor dem Spielstart die Uhr mit dem Server abgleichen (höchstens 1,5 Sekunden warten),
        // damit der Offline-Fortschritt nach Serverzeit statt nach Geräteuhr berechnet wird.
        await syncGameClock(1500);
        if (cancelled) return;
        stopResync = startGameClockResync();

        const handle = initGameRuntime({
          onSnapshot: (snap) => {
            onSnapshotRef.current?.(snap);
          },
          onRequestStartRallyFromMap: (target) => {
            onRallyFromMapRef.current?.(target);
          },
          onRequestSquadAttack: (target, own) => {
            onSquadAttackRef.current?.(target, own);
          },
          onSelectPlayerSettlement: (target) => {
            onSelectPlayerRef.current?.(target);
          },
          onOpenProfileModal: () => {
            onOpenProfileRef.current?.();
          },
          onOpenPowerStatsModal: () => {
            onOpenPowerStatsRef.current?.();
          },
          onOpenSecondBuildQueueModal: () => {
            onOpenSecondQueueRef.current?.();
          },
        });
        onReadyRef.current?.(handle);
      })();

      return () => {
        cancelled = true;
        stopResync?.();
      };
    }, []);

    return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
  }
);

GameShell.displayName = 'GameShell';
