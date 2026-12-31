import { participantReturnAt, settledAtBattle } from '../shared/rallyJoin';
import { gameNow } from '../game/gameClock';
import { squadBonusPct } from '../game/rallyView';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import bridge from '../multiplayerBridge';
import type { RallyReservationResult, RallyTroopSnapshot } from '../game/gameRuntime';
import { rallyReturnMessage,
  canPlayerClaimRally,
  computeRallyTroopPower,
  DEFAULT_ACTIVE_SERVER_ID,
  isRallyDueForResolution,
  sumRallyTroops,
  type RallyDTO,
  type RallyParticipantDTO,
  type RallyParticipantOutcomeDTO,
  type RallyTargetDTO,
  type RallyTroopsDTO,
} from '../shared/rallyEngine';
import {
  claimOwnRallyReturn,
  evaluateAndResolveRallyIfDue,
  joinAllianceRally,
  kickFromAllianceRally,
  startAllianceRally,
  subscribeAllianceRallies,
} from '../services/rallyService';

export interface UseAllianceRalliesOptions {
  serverId?: string;
  allianceId: string | null;
  playerId: string;
  playerName: string;
  autoClaimEnabled: boolean; // true, sobald das Spiel läuft. Ein bestimmtes Fenster muss dafür nicht offen sein
  getTroopSnapshot: () => RallyTroopSnapshot;
  reserveTroops: (rallyId: string, troops: RallyTroopsDTO, heroIds?: string[]) => RallyReservationResult;
  rollbackReservation: (rallyId: string) => void;
  /** Soldaten freigeben, die der Server schon heimgeholt hat. `false`: Es war nichts mehr gebunden. */
  releaseReturned: (rallyId: string) => boolean;
  /** Der Server hat einen eigenen Trupp per Autobeitritt losgeschickt. */
  bindAuto: (rallyId: string, troops: RallyTroopsDTO, heroIds?: string[]) => void;
  applyReturnOutcome: (rally: RallyDTO, me: RallyParticipantDTO, outcome: RallyParticipantOutcomeDTO) => void;
}

export function useAllianceRallies(opts: UseAllianceRalliesOptions) {
  const {
    serverId = DEFAULT_ACTIVE_SERVER_ID,
    allianceId,
    playerId,
    playerName,
    autoClaimEnabled,
    getTroopSnapshot,
    reserveTroops,
    rollbackReservation,
    releaseReturned,
    bindAuto,
    applyReturnOutcome,
  } = opts;

  const [rallies, setRallies] = useState<RallyDTO[]>([]);
  const [source, setSource] = useState<'server' | 'local'>('local');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => gameNow());

  const applyReturnRef = useRef(applyReturnOutcome);
  applyReturnRef.current = applyReturnOutcome;

  // 1. Genau 1 ereignisgesteuerter Listener pro Allianz/Server (KEIN Polling!)
  useEffect(() => {
    let active = true;
    let unsub: (() => void) | null = null;

    void (async () => {
      const token = await bridge.getAuthToken().catch(() => null);
      if (!active) return;
      unsub = subscribeAllianceRallies({
        serverId,
        allianceId,
        authToken: token,
        onUpdate: (list, src) => {
          if (!active) return;
          setRallies(list);
          setSource(src);
        },
        onError: (msg) => {
          if (!active) return;
          setFeedback({ kind: 'err', text: `Rally-Sync-Hinweis: ${msg}` });
        },
      });
    })();

    return () => {
      active = false;
      if (unsub) {
        try {
          unsub();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [serverId, allianceId]);

  // 2. Rein lokaler 1-Sekunden-Ticker für Countdowns & lokale Phasenübergänge 
  const hasTimedRallies = useMemo(
    () =>
      rallies.some(
        (r) =>
          r.status !== 'resolved' ||
          (r.battleResult && gameNow() < r.battleResult.returnEndsAt + 2000) ||
          // Eigener Heimweg vom Starter dauert länger als der der Rallye
          r.participants.some((p) => p.playerId === playerId && !p.claimed && gameNow() < (participantReturnAt(r, p) ?? 0) + 2000)
      ),
    [rallies, playerId]
  );

  useEffect(() => {
    if (!hasTimedRallies) return;
    setNowMs(gameNow());
    const id = window.setInterval(() => {
      setNowMs(gameNow());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasTimedRallies]);

  // 3. Phase B: Einmalige Kampfauswertung sobald gameNow() >= (gatherEndsAt + marchDurationMs)
  useEffect(() => {
    if (!allianceId || rallies.length === 0) return;
    const dueRallies = rallies.filter((r) => isRallyDueForResolution(r, nowMs));
    if (dueRallies.length === 0) return;

    void (async () => {
      const token = await bridge.getAuthToken().catch(() => null);
      for (const due of dueRallies) {
        const res = await evaluateAndResolveRallyIfDue(due, token);
        if (res.ok && res.rally && !res.alreadyHandled) {
          setRallies((prev) =>
            prev.map((item) => (item.rallyId === res.rally!.rallyId ? res.rally! : item))
          );
        }
      }
    })();
  }, [rallies, nowMs, allianceId]);

  const noteReturn = useCallback((rally: RallyDTO, me: RallyParticipantDTO, loot: RallyParticipantOutcomeDTO['loot'] | undefined) => {
    const stayed = rally.battleResult?.victory === true && settledAtBattle(rally, me);
    setFeedback({ kind: 'ok', text: rallyReturnMessage(loot, rally.target.targetName, stayed) });
  }, []);

  // 4. Phase C: Truppenrückkehr des eigenen Spielers. Der Server bucht sie selbst, spätestens nach drei Sekunden, das Nachfragen beschleunigt es nur
  const claimRally = useCallback(
    async (rally: RallyDTO): Promise<boolean> => {
      if (!canPlayerClaimRally(rally, playerId, gameNow())) return false;
      setBusyId(`claim:${rally.rallyId}`);
      try {
        const token = await bridge.getAuthToken().catch(() => null);
        const res = await claimOwnRallyReturn({
          rally,
          playerId,
          authToken: token,
        });
        if (res.ok && res.outcome) {
          // Ohne Server-Wirtschaft rechnet das Spiel selbst ab, sonst gibt es unten nur noch die Soldaten frei
          if (!res.outcome.reported) {
            const me = rally.participants.find((p) => p.playerId === playerId)!;
            applyReturnRef.current(rally, me, res.outcome);
            noteReturn(rally, me, res.outcome.loot);
          }
          if (res.rally) {
            setRallies((prev) =>
              prev.map((item) => (item.rallyId === res.rally!.rallyId ? res.rally! : item))
            );
          }
          return true;
        }
        if (res.error) {
          setFeedback({ kind: 'err', text: res.error });
        }
        return false;
      } finally {
        setBusyId((cur) => (cur === `claim:${rally.rallyId}` ? null : cur));
      }
    },
    [playerId, noteReturn]
  );

  useEffect(() => {
    if (!autoClaimEnabled || !allianceId || !playerId || rallies.length === 0) return;
    const claimable = rallies.filter((r) => canPlayerClaimRally(r, playerId, nowMs));
    if (claimable.length === 0) return;

    void (async () => {
      for (const r of claimable) {
        await claimRally(r);
      }
    })();
  }, [autoClaimEnabled, allianceId, playerId, rallies, nowMs, claimRally]);

  // Autobeitritt: Der Server hat losgeschickt, ohne dass hier jemand etwas gedrückt hat
  useEffect(() => {
    if (!autoClaimEnabled) return;
    for (const r of rallies) {
      const me = r.participants.find((p) => p.playerId === playerId);
      if (me?.auto && me.reserved && !me.claimed) bindAuto(r.rallyId, me.troops, me.heroIds);
    }
  }, [rallies, playerId, autoClaimEnabled, bindAuto]);

  // Der Server hat den Trupp heimgeholt: Soldaten freigeben, Verluste und Beute gleich abgleichen
  useEffect(() => {
    for (const r of rallies) {
      const me = r.participants.find((p) => p.playerId === playerId);
      if (!me?.reserved || !me.claimed || !releaseReturned(r.rallyId)) continue;
      void bridge.requestEconomySync();
      noteReturn(r, me, r.battleResult?.participantOutcomes[playerId]?.loot);
    }
  }, [rallies, playerId, releaseReturned, noteReturn]);

  // 5. Phase A: Rally starten (1 Write Rally-Doc + 1 Write Spieler-Truppenbindung)
  const startRally = useCallback(
    async (params: {
      target: RallyTargetDTO;
      troops: RallyTroopsDTO;
      heroIds?: string[];
      heroNames?: string[];
      gatherDurationMs: number;
    }): Promise<{ ok: boolean; rally?: RallyDTO; error?: string }> => {
      if (!allianceId) {
        const msg = 'Du musst einer Allianz angehören, um eine Rally zu starten.';
        setFeedback({ kind: 'err', text: msg });
        return { ok: false, error: msg };
      }

      const snap = getTroopSnapshot();
      const total = sumRallyTroops(params.troops);
      if (total <= 0) {
        const msg = 'Bitte mindestens 1 Einheit auswählen.';
        setFeedback({ kind: 'err', text: msg });
        return { ok: false, error: msg };
      }

      const power = computeRallyTroopPower(params.troops, {
        unitPower: snap.unitPower,
        bonusPct: squadBonusPct(params.target, snap),
        target: params.target,
      });

      setBusyId('start');
      try {
        await bridge.requestEconomySync();
        const token = await bridge.getAuthToken().catch(() => null);
        // Erst Rally-Dokument schreiben (1 Write)
        const res = await startAllianceRally({
          serverId,
          allianceId,
          leaderId: playerId,
          leaderName: playerName,
          target: params.target,
          troops: params.troops,
          heroIds: params.heroIds,
          heroNames: params.heroNames,
          power,
          gatherDurationMs: params.gatherDurationMs,
          authToken: token,
        });

        if (!res.ok || !res.rally) {
          // Leer: Der Spieler behält lieber seinen Feuerring, das ist kein Fehler
          const msg = res.error ?? 'Rally konnte nicht gestartet werden.';
          if (msg) setFeedback({ kind: 'err', text: msg });
          return { ok: false, error: msg };
        }

        // Danach genau 1 Spieler-Reserve-Write ausführen
        const reserved = reserveTroops(res.rally.rallyId, params.troops, params.heroIds);
        if (!reserved.ok) {
          setFeedback({
            kind: 'err',
            text: reserved.message || 'Truppenbindung fehlgeschlagen.',
          });
          return { ok: false, error: reserved.message };
        }

        setRallies((prev) => {
          if (prev.some((item) => item.rallyId === res.rally!.rallyId)) return prev;
          return [res.rally!, ...prev];
        });
        setFeedback({
          kind: 'ok',
          text: `Allianz-Rally gegen ${params.target.targetName} gestartet (${total.toLocaleString('de-DE')} Truppen).`,
        });
        return { ok: true, rally: res.rally };
      } finally {
        setBusyId((cur) => (cur === 'start' ? null : cur));
      }
    },
    [allianceId, serverId, playerId, playerName, getTroopSnapshot, reserveTroops]
  );

  // 6. Phase A: Rally beitreten (arrayUnion + increment = 1 Write + 1 Spieler-Reserve-Write)
  const joinRally = useCallback(
    async (params: {
      rally: RallyDTO;
      troops: RallyTroopsDTO;
      heroIds?: string[];
      heroNames?: string[];
    }): Promise<{ ok: boolean; rally?: RallyDTO; error?: string }> => {
      const snap = getTroopSnapshot();
      const total = sumRallyTroops(params.troops);
      if (total <= 0) {
        const msg = 'Bitte mindestens 1 Einheit auswählen.';
        setFeedback({ kind: 'err', text: msg });
        return { ok: false, error: msg };
      }

      const power = computeRallyTroopPower(params.troops, {
        unitPower: snap.unitPower,
        bonusPct: squadBonusPct(params.rally.target, snap),
        target: params.rally.target,
      });

      setBusyId(`join:${params.rally.rallyId}`);
      // Vorab Truppen lokal prüfen & reservieren; bei Schreibfehler sauber zurückrollen
      const reserved = reserveTroops(params.rally.rallyId, params.troops, params.heroIds);
      if (!reserved.ok) {
        setBusyId(null);
        const msg = reserved.message || 'Nicht genügend freie Truppen verfügbar.';
        setFeedback({ kind: 'err', text: msg });
        return { ok: false, error: msg };
      }

      try {
        await bridge.requestEconomySync();
        const token = await bridge.getAuthToken().catch(() => null);
        const res = await joinAllianceRally({
          rally: params.rally,
          playerId,
          playerName,
          troops: params.troops,
          heroIds: params.heroIds,
          heroNames: params.heroNames,
          power,
          authToken: token,
        });

        if (!res.ok || !res.rally) {
          rollbackReservation(params.rally.rallyId);
          const msg = res.error ?? 'Beitritt zur Rally fehlgeschlagen.';
          if (msg) setFeedback({ kind: 'err', text: msg });
          return { ok: false, error: msg };
        }

        setRallies((prev) =>
          prev.map((item) => (item.rallyId === res.rally!.rallyId ? res.rally! : item))
        );
        setFeedback({
          kind: 'ok',
          text: `Du bist der Rally gegen ${params.rally.target.targetName} mit ${total.toLocaleString('de-DE')} Truppen beigetreten.`,
        });
        return { ok: true, rally: res.rally };
      } catch (err) {
        rollbackReservation(params.rally.rallyId);
        const msg = err instanceof Error ? err.message : 'Beitritt fehlgeschlagen.';
        setFeedback({ kind: 'err', text: msg });
        return { ok: false, error: msg };
      } finally {
        setBusyId((cur) => (cur === `join:${params.rally.rallyId}` ? null : cur));
      }
    },
    [playerId, playerName, getTroopSnapshot, reserveTroops, rollbackReservation]
  );

  // Liefert den Grund, wenn es nicht geklappt hat; angezeigt wird er in der Teilnehmerliste
  const kickMember = useCallback(async (rally: RallyDTO, uid: string): Promise<string | undefined> => {
    setBusyId(`kick:${rally.rallyId}`);
    try {
      const res = await kickFromAllianceRally(rally.rallyId, uid, await bridge.getAuthToken().catch(() => null));
      if (res.rally) setRallies((prev) => prev.map((item) => (item.rallyId === res.rally!.rallyId ? res.rally! : item)));
      return res.error;
    } finally {
      setBusyId((cur) => (cur === `kick:${rally.rallyId}` ? null : cur));
    }
  }, []);

  const activeCount = useMemo(
    () =>
      rallies.filter(
        (r) =>
          r.status !== 'resolved' ||
          canPlayerClaimRally(r, playerId, nowMs) ||
          (r.battleResult && nowMs < r.battleResult.returnEndsAt)
      ).length,
    [rallies, playerId, nowMs]
  );

  return {
    rallies,
    activeCount,
    source,
    nowMs,
    busyId,
    feedback,
    clearFeedback: () => setFeedback(null),
    startRally,
    joinRally,
    kickMember,
    claimRally,
  };
}
