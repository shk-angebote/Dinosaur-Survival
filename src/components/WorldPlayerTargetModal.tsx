import { companionAttackPct, withCompanionCapacity } from '../shared/companionRules';
import { CompanionRow, useCompanion } from './CompanionRow';
import { gameNow } from '../game/gameClock';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { RallyTroopSnapshot, WorldPlayerTarget } from '../game/gameRuntime';
import {
  formatSettlementShareMessage,
} from '../game/worldHuntAndCombat';
import type { AllianceDTO } from '../shared/apiTypes';
import { useI18n } from '../shared/i18n';
import { ForeignProfileModal } from './ForeignProfileModal';
import { PlayerAvatar } from './PlayerAvatar';
import { MagnifierIcon } from './ProfileView';
import type { AvatarDTO } from '../shared/apiTypes';
import { tm } from '../shared/mailI18n';
import { fitTroops, marchCapacity } from '../shared/marchSize';
import { MAX_SQUAD_HEROES } from '../shared/combatPower';
import { pvpTargetCheck } from '../shared/pvpRules';
import {
  computeRallyTroopPower,
  RALLY_TROOP_KEYS,
  RALLY_TROOP_META,
  sumRallyTroops,
  type RallyTargetDTO,
  type RallyTroopsDTO,
} from '../shared/rallyEngine';

const BOOKMARKS_STORAGE_KEY = 'glut_basalt_world_bookmarks_v1';

export type SettlementTargetAction = 'scout' | 'reinforce' | 'attack';

export interface WorldPlayerTargetModalProps {
  open: boolean;
  target: WorldPlayerTarget | null;
  myAlliance: AllianceDTO | null;
  homeTile: { x: number; y: number };
  bonfireLevel: number;
  troopSnapshot: RallyTroopSnapshot;
  onClose: () => void;
  onStartRally: (rallyTarget: RallyTargetDTO) => void;
  onDispatchAction: (
    action: SettlementTargetAction,
    target: WorldPlayerTarget,
    troops?: RallyTroopsDTO
  ) => { ok: boolean; message: string };
  /** Spähen: Der Server nimmt die Kosten und schreibt den Bericht. */
  onScout: (target: WorldPlayerTarget) => Promise<{ ok: boolean; message?: string }>;
  /** Angriff: Der Server prüft und führt ihn aus. */
  onAttack: (target: WorldPlayerTarget, troops: RallyTroopsDTO, heroIds: string[]) => Promise<{ ok: boolean; message?: string }>;
  onShareToWorldChat: (message: string, bonfireLevel: number) => Promise<{ ok: boolean; error?: string }>;
  onShareToAllianceChat: (message: string) => Promise<{ ok: boolean; error?: string }>;
}

interface StoredBookmark {
  uid: string;
  playerName: string;
  allianceTag: string | null;
  x: number;
  y: number;
  savedAt: number;
}

export function readBookmarks(): Record<string, StoredBookmark> {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeBookmarks(map: Record<string, StoredBookmark>): void {
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function formatGermanNumber(value: number): string {
  return Math.max(0, Math.round(Number(value || 0))).toLocaleString('de-DE');
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Urzeitliches Stammes-Wappen als deterministischer Avatar (kein Risiko gebrochener Bilder).
 */
const TribalAvatarPortrait: React.FC<{
  seed: string;
  name: string;
  bonfireLevel: number;
  accentColor: string;
  isAlly: boolean;
}> = ({ seed, name, bonfireLevel, accentColor, isAlly }) => {
  const h = hashSeed(seed || name);
  const initial = (name.trim()[0] || 'S').toUpperCase();
  const variant = h % 3;

  return (
    <div className="relative h-20 w-20 shrink-0 select-none">
      {/* Geschmiedeter Basalt-/Bronze-Rahmen */}
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border-2 bg-[#1a130f] shadow-[0_8px_22px_rgba(0,0,0,0.65)]"
        style={{
          borderColor: isAlly ? '#10b981' : accentColor || '#d97706',
          background:
            'radial-gradient(circle at 50% 28%, rgba(245, 158, 11, 0.24) 0%, rgba(44, 24, 15, 0.94) 58%, rgba(18, 13, 10, 0.98) 100%)',
        }}
      >
        <svg
          width="66"
          height="66"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="opacity-95"
        >
          {/* Vulkanischer Hintergrund-Bogen */}
          <path
            d="M10 52 L24 22 L32 33 L40 20 L54 52 Z"
            fill="rgba(255, 115, 29, 0.14)"
            stroke="rgba(251, 191, 36, 0.22)"
            strokeWidth="1.2"
          />
          {/* Häuptlings-Maske / Urzeit-Silhouette */}
          {variant === 0 ? (
            <>
              <path
                d="M17 24 C17 15 24 10 32 10 C40 10 47 15 47 24 L45 38 C43 46 38 51 32 51 C26 51 21 46 19 38 Z"
                fill="#2c1d15"
                stroke="#f59e0b"
                strokeWidth="1.8"
              />
              <path
                d="M13 18 L20 22 M51 18 L44 22 M21 12 L25 18 M43 12 L39 18"
                stroke="#fbbf24"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M24 30 L29 31.5 M40 30 L35 31.5"
                stroke="#fde68a"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M27 40 Q32 43.5 37 40"
                stroke="#f97316"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>
          ) : variant === 1 ? (
            <>
              {/* Saurier-Schädel-Helm */}
              <path
                d="M16 26 C18 14 25 10 32 10 C39 10 46 14 48 26 L44 43 L32 50 L20 43 Z"
                fill="#291b14"
                stroke="#fb923c"
                strokeWidth="1.8"
              />
              <path
                d="M14 21 C10 15 13 9 20 12 M50 21 C54 15 51 9 44 12"
                stroke="#fde68a"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <circle cx="26" cy="30" r="2.2" fill="#f59e0b" />
              <circle cx="38" cy="30" r="2.2" fill="#f59e0b" />
              <path d="M26 40 H38" stroke="#ea580c" strokeWidth="2" strokeLinecap="round" />
            </>
          ) : (
            <>
              {/* Flammen-Totem-Wappen */}
              <path
                d="M32 9 C38 17 46 22 46 33 C46 43 40 50 32 52 C24 50 18 43 18 33 C18 22 26 17 32 9 Z"
                fill="#2b1b13"
                stroke="#f59e0b"
                strokeWidth="1.8"
              />
              <path
                d="M32 18 C35 23 39 27 39 33 C39 38.5 36 42.5 32 44 C28 42.5 25 38.5 25 33 C25 27 29 23 32 18 Z"
                fill="rgba(234, 88, 12, 0.35)"
                stroke="#fbbf24"
                strokeWidth="1.4"
              />
            </>
          )}
        </svg>

        {/* Subtiles Stammes-Initial unten links */}
        <span className="pointer-events-none absolute bottom-1 left-1.5 text-[10px] font-bold tracking-wider text-amber-200/80">
          {initial}
        </span>
      </div>

      {/* Signalfeuer-Stufe als kompakter Eck-Index */}
      <span
        className="mono absolute -bottom-1.5 -right-1.5 flex h-6 min-w-6 items-center justify-center rounded-md border border-amber-400/70 bg-[#2a170c] px-1.5 text-[11px] font-bold text-amber-200 shadow-md tabular-nums"
        title={`Signalfeuer Stufe ${bonfireLevel}`}
      >
        {bonfireLevel}
      </span>
    </div>
  );
};

export const WorldPlayerTargetModal: React.FC<WorldPlayerTargetModalProps> = ({
  open,
  target,
  myAlliance,
  homeTile,
  bonfireLevel,
  troopSnapshot,
  onClose,
  onStartRally,
  onDispatchAction,
  onAttack,
  onScout,
  onShareToWorldChat,
  onShareToAllianceChat,
}) => {
  const { t, lang } = useI18n();
  const [heroIds, setHeroIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const [marchComposer, setMarchComposer] = useState<'reinforce' | 'attack' | null>(null);
  const [troops, setTroops] = useState<RallyTroopsDTO>({ slinger: 0, rider: 0, clubber: 0 });
  const [avatar, setAvatar] = useState<AvatarDTO | null>(null);
  const [showProfile, setShowProfile] = useState(false);

  const targetUid = open ? target?.uid : undefined;
  useEffect(() => {
    setAvatar(null);
    setShowProfile(false);
    if (!targetUid) return;
    let stale = false;
    void window.DinoMultiplayer?.getPlayerProfile(targetUid).then((p) => {
      if (!stale && p) setAvatar(p.avatar);
    });
    return () => {
      stale = true;
    };
  }, [targetUid]);

  useEffect(() => {
    if (!open || !target) return;
    setShareMenuOpen(false);
    setFeedback(null);
    setMarchComposer(null);
    setSending(false);
    setHeroIds(troopSnapshot.heroes.slice(0, MAX_SQUAD_HEROES).map((h) => h.id));
    const saved = readBookmarks();
    setBookmarked(Boolean(saved[target.uid]));
    setTroops({
      slinger: Math.max(0, troopSnapshot.available.slinger || 0),
      rider: Math.max(0, troopSnapshot.available.rider || 0),
      clubber: Math.max(0, troopSnapshot.available.clubber || 0),
    });
    // Nur beim Öffnen oder Wechsel des Ziels zurücksetzen, damit laufende Hintergrund-Ticks den Angriffs-Composer nicht schließen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target?.uid]);

  useEffect(() => {
    if (!open) return;
    setTroops((prev) => ({
      slinger: Math.min(prev.slinger, Math.max(0, troopSnapshot.available.slinger || 0)),
      rider: Math.min(prev.rider, Math.max(0, troopSnapshot.available.rider || 0)),
      clubber: Math.min(prev.clubber, Math.max(0, troopSnapshot.available.clubber || 0)),
    }));
  }, [
    open,
    troopSnapshot.available.slinger,
    troopSnapshot.available.rider,
    troopSnapshot.available.clubber,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (shareMenuOpen) {
          setShareMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, shareMenuOpen, onClose]);

  const companion = useCompanion();
  const companionPct = marchComposer === 'attack' ? companionAttackPct(companion?.bonus, 'players') : 0;
  const distanceTiles = useMemo(() => {
    if (!target) return 0;
    return Math.round(
      Math.hypot((target.tileX || 0) - (homeTile.x || 0), (target.tileY || 0) - (homeTile.y || 0))
    );
  }, [target, homeTile.x, homeTile.y]);

  const selectedTotal = sumRallyTroops(troops);
  const selectedPower = useMemo(
    () =>
      computeRallyTroopPower(troops, {
        unitPower: troopSnapshot.unitPower,
        bonusPct: troopSnapshot.vipPowerPct + companionPct,
      }),
    [troops, troopSnapshot.unitPower, troopSnapshot.vipPowerPct, companionPct]
  );

  if (!open || !target) return null;

  const isAlly = Boolean(target.isAlly);
  const allianceDisplay = target.allianceTag
    ? `[${target.allianceTag}] ${target.allianceName || ''}`.trim()
    : t('target.noAlliance', undefined, 'Keine Allianz');

  const handleToggleBookmark = () => {
    const map = readBookmarks();
    if (map[target.uid]) {
      delete map[target.uid];
      writeBookmarks(map);
      setBookmarked(false);
      setFeedback({ kind: 'ok', text: 'Lesezeichen entfernt.' });
    } else {
      map[target.uid] = {
        uid: target.uid,
        playerName: target.playerName,
        allianceTag: target.allianceTag,
        x: target.tileX,
        y: target.tileY,
        savedAt: gameNow(),
      };
      writeBookmarks(map);
      setBookmarked(true);
      setFeedback({
        kind: 'ok',
        text: `Lesezeichen für [X:${target.tileX} Y:${target.tileY}] gespeichert.`,
      });
    }
  };

  const handleShare = async (channel: 'alliance' | 'world') => {
    if (shareBusy) return;
    if (channel === 'alliance' && !myAlliance) {
      setFeedback({
        kind: 'warn',
        text: 'Du bist noch keiner Allianz beigetreten.',
      });
      setShareMenuOpen(false);
      return;
    }
    setShareBusy(true);
    setFeedback(null);
    const msg = formatSettlementShareMessage(target);
    try {
      const res =
        channel === 'alliance'
          ? await onShareToAllianceChat(msg)
          : await onShareToWorldChat(msg, bonfireLevel);
      if (res.ok) {
        setFeedback({
          kind: 'ok',
          text:
            channel === 'alliance'
              ? 'Koordinaten im Allianz-Chat geteilt.'
              : 'Koordinaten im Welt-Chat geteilt.',
        });
        setShareMenuOpen(false);
      } else {
        setFeedback({
          kind: 'err',
          text: res.error || 'Teilen fehlgeschlagen.',
        });
      }
    } finally {
      setShareBusy(false);
    }
  };

  const comingSoon = t('target.comingSoon', undefined, 'kommt später');
  const showComingSoon = () => {
    setShareMenuOpen(false);
    setFeedback({ kind: 'warn', text: t('target.comingSoonHint', undefined, 'Verstärkung und Rallye gegen andere Siedlungen kommen später.') });
  };

  const handleScoutClick = async () => {
    setShareMenuOpen(false);
    if (sending) return;
    setSending(true);
    const res = await onScout(target);
    setSending(false);
    if (res.ok) onClose();
    else setFeedback({ kind: 'warn', text: tm(res.message || 'Der Server ist nicht erreichbar.', lang) });
  };

  const marchLimit = withCompanionCapacity(marchCapacity(heroIds, troopSnapshot.heroState, (id) => troopSnapshot.completedTechs.includes(id), troopSnapshot.tavernLevel), companion?.bonus);
  const toggleHero = (id: string) =>
    setHeroIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < MAX_SQUAD_HEROES ? [...prev, id] : prev));

  /** Sofort sagen, warum ein Angriff nicht geht; verbindlich prüft der Server. */
  const handleAttackClick = () => {
    setShareMenuOpen(false);
    const check = pvpTargetCheck({
      attackerUid: 'me',
      targetUid: target.uid,
      attackerBonfire: bonfireLevel,
      targetBonfire: target.bonfireLevel,
      sameAlliance: target.isAlly,
      targetShieldUntil: undefined,
      nowMs: gameNow(),
      minBonfire: troopSnapshot.pvpMinBonfire,
    });
    if (check.ok === false) {
      setFeedback({ kind: 'warn', text: tm(check.error, lang) });
      return;
    }
    setFeedback(null);
    setTroops((prev) => {
      const fit = fitTroops({ slinger: prev.slinger, clubman: prev.clubber, dinorider: prev.rider }, marchLimit);
      return { slinger: fit.slinger, clubber: fit.clubman, rider: fit.dinorider };
    });
    setMarchComposer('attack');
  };

  const handleConfirmTroopMarch = async () => {
    if (!marchComposer || sending) return;
    if (selectedTotal <= 0) {
      setFeedback({
        kind: 'warn',
        text: 'Wähle mindestens 1 Einheit für den Marsch aus.',
      });
      return;
    }
    if (marchComposer === 'attack') {
      if (selectedTotal > marchLimit) {
        setFeedback({ kind: 'warn', text: tm(`Höchstens ${marchLimit.toLocaleString('de-DE')} Soldaten mit diesen Helden.`, lang) });
        return;
      }
      setSending(true);
      const sent = await onAttack(target, troops, heroIds);
      setSending(false);
      if (sent.ok) onClose();
      else setFeedback({ kind: 'warn', text: tm(sent.message || 'Der Server ist nicht erreichbar.', lang) });
      return;
    }
    const res = onDispatchAction(marchComposer, target, troops);
    if (res.ok) {
      onClose();
    } else {
      setFeedback({ kind: 'warn', text: res.message });
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[1260] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Siedlung von ${target.playerName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ui-window relative w-full max-w-[368px] overflow-visible rounded-2xl border border-amber-500/35 bg-[#19130f] text-stone-100 shadow-[0_22px_54px_rgba(0,0,0,0.85)]">
        {/* Obere rechte Aktions-Icons (Lesezeichen, Teilen, Schließen) angelehnt an die Vorlage */}
        <div className="absolute -top-3.5 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-pressed={bookmarked}
            title={bookmarked ? 'Lesezeichen entfernen' : 'Lesezeichen setzen'}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-transform active:scale-95 ${
              bookmarked
                ? 'border-amber-300 bg-gradient-to-b from-amber-400 to-amber-600 text-stone-950 shadow-[0_4px_12px_rgba(245,158,11,0.45)]'
                : 'border-amber-500/45 bg-[#2a1e16] text-amber-200 hover:bg-[#38271c]'
            }`}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill={bookmarked ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShareMenuOpen((prev) => !prev)}
              aria-expanded={shareMenuOpen}
              aria-haspopup="menu"
              title="Koordinaten teilen"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-transform active:scale-95 ${
                shareMenuOpen
                  ? 'border-orange-300 bg-gradient-to-b from-orange-500 to-orange-700 text-white shadow-[0_4px_12px_rgba(234,88,12,0.45)]'
                  : 'border-amber-500/45 bg-[#2a1e16] text-amber-200 hover:bg-[#38271c]'
              }`}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
            </button>

            {shareMenuOpen && (
              <div
                role="menu"
                aria-label="Koordinaten teilen"
                className="absolute right-0 top-11 z-30 w-56 overflow-hidden rounded-xl border border-amber-500/40 bg-[#1e1611] p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.85)]"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-stone-400">
                  Teilen: <span className="mono text-amber-300">X:{target.tileX} Y:{target.tileY}</span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  disabled={shareBusy}
                  onClick={() => void handleShare('alliance')}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    myAlliance
                      ? 'text-emerald-200 hover:bg-emerald-500/15'
                      : 'text-stone-500 hover:bg-stone-800/60'
                  }`}
                >
                  <span>Im Allianz-Chat teilen</span>
                  {myAlliance && (
                    <span className="mono text-[10px] text-emerald-400">[{myAlliance.tag}]</span>
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={shareBusy}
                  onClick={() => void handleShare('world')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/15"
                >
                  <span>Im Welt-Chat teilen</span>
                  <span className="text-[10px] text-amber-400">Welt</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="ui-close flex h-9 w-9 items-center justify-center rounded-lg border border-stone-700/80 bg-[#221914] text-stone-300 transition-colors hover:bg-stone-800 hover:text-white"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Vulkanischer Kopf-Banner mit Avatar & Koordinaten */}
        <div
          className="relative overflow-hidden rounded-t-2xl border-b border-amber-500/25 px-5 pb-4 pt-6"
          style={{
            background: isAlly
              ? 'linear-gradient(180deg, rgba(16, 72, 48, 0.72) 0%, rgba(25, 20, 16, 0.96) 100%)'
              : 'linear-gradient(180deg, rgba(120, 42, 16, 0.72) 0%, rgba(28, 19, 15, 0.96) 100%)',
          }}
        >
          <div className="flex flex-col items-center">
            <button type="button" className="prof-lens" aria-label={tm('Profil ansehen')} onClick={() => setShowProfile(true)}>
              {avatar ? (
                <span className="prof-face"><PlayerAvatar avatar={avatar} name={target.playerName} /></span>
              ) : (
                <TribalAvatarPortrait
                  seed={target.uid}
                  name={target.playerName}
                  bonfireLevel={target.bonfireLevel}
                  accentColor={target.allianceColor || (isAlly ? '#10b981' : '#ea580c')}
                  isAlly={isAlly}
                />
              )}
              <i><MagnifierIcon /></i>
            </button>

            <div className="mt-3 flex w-full items-center justify-between text-xs text-stone-300">
              <span className="mono font-semibold text-amber-200 tabular-nums">
                X:{target.tileX} Y:{target.tileY}
              </span>
              <span className="text-[11px] font-medium text-stone-400 tabular-nums">
                {t('target.distanceLabel', { dist: distanceTiles }, `${distanceTiles} Kacheln entfernt`)}
              </span>
            </div>
          </div>
        </div>

        {/* Hauptbereich: Spielername, Kennzahlen & dynamische Aktionen */}
        <div className="px-5 pb-5 pt-4">
          <div className="text-center">
            <h2 className="truncate text-lg font-bold tracking-tight text-amber-50">
              {target.playerName}
            </h2>
            <p className="mt-0.5 text-xs text-stone-400">
              {isAlly ? tm('Verbündeter Stamm', lang) : t('target.modalTitle', undefined, 'Fremder Stamm')}
              <span aria-hidden="true"> · </span>
              <span>{t('scout.bonfireLv', { lv: target.bonfireLevel }, `Signalfeuer St. ${target.bonfireLevel}`)}</span>
            </p>
          </div>

          {/* Strukturierte Stat-Zeilen ohne verschachtelte Karten */}
          <div className="mt-4 divide-y divide-stone-800/90 border-y border-stone-800/90 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-stone-400">{t('report.totalPower', undefined, 'Kraft')}</span>
              <span className="mono font-bold text-amber-200 tabular-nums">
                {formatGermanNumber(target.power)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="shrink-0 text-stone-400">{t('target.allianceLabel', undefined, 'Allianz')}</span>
              <span
                className={`truncate font-semibold ${
                  isAlly ? 'text-emerald-300' : target.allianceTag ? 'text-orange-200' : 'text-stone-500'
                }`}
              >
                {allianceDisplay}
              </span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-stone-400">Koordinaten</span>
              <span className="mono font-medium text-stone-200 tabular-nums">
                [X:{target.tileX} Y:{target.tileY}]
              </span>
            </div>
            {target.aura && (
              <div className="py-2.5" style={{ color: '#d9c2ff' }}>
                Obsidianvulkan: 5 % schneller ausbilden, heilen und marschieren im Umkreis von 10 Feldern
              </div>
            )}
          </div>

          {/* Inline-Feedback (Bookmark / Share / Warnungen) */}
          {feedback && (
            <div
              role="status"
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                feedback.kind === 'ok'
                  ? 'border-emerald-500/35 bg-emerald-950/50 text-emerald-200'
                  : feedback.kind === 'warn'
                    ? 'border-amber-500/40 bg-amber-950/50 text-amber-200'
                    : 'border-red-500/40 bg-red-950/50 text-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Optionaler kompakter Truppen-Auswahlbereich für Verstärken oder Angreifen */}
          {marchComposer ? (
            <div className="mt-4 space-y-3 border-t border-stone-800/80 pt-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-200">
                  {marchComposer === 'reinforce'
                    ? t('world.selectTroops', undefined, 'Truppen zur Verstärkung wählen')
                    : t('target.selectAttackTroops', undefined, 'Angriffstrupp zusammenstellen')}
                </span>
                <button
                  type="button"
                  onClick={() => setMarchComposer(null)}
                  aria-label={tm('Zurück', lang)}
                  className="shrink-0 rounded-lg border border-stone-600 bg-stone-800/90 px-3 py-1 text-sm font-semibold text-stone-200 hover:border-amber-400/60"
                >
                  ←
                </button>
              </div>

              {marchComposer === 'attack' && troopSnapshot.heroes.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                    {tm(`Helden (${heroIds.length}/${MAX_SQUAD_HEROES})`, lang)}
                  </span>
                  <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                    {troopSnapshot.heroes.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        aria-pressed={heroIds.includes(h.id)}
                        onClick={() => toggleHero(h.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                          heroIds.includes(h.id) ? 'border-amber-400 bg-amber-500/15 text-amber-200' : 'border-stone-800 bg-stone-900/80 text-stone-300'
                        }`}
                      >
                        {h.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {RALLY_TROOP_KEYS.map((key) => {
                  const meta = RALLY_TROOP_META[key];
                  const avail = Math.max(0, troopSnapshot.available[key] || 0);
                  const current = Math.min(avail, troops[key] || 0);
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-200">
                          {meta.label}{' '}
                          <span className="font-normal text-stone-500">({meta.role})</span>
                        </span>
                        <span className="mono font-semibold text-amber-200 tabular-nums">
                          {formatGermanNumber(current)} / {formatGermanNumber(avail)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={avail}
                        value={current}
                        disabled={avail <= 0}
                        onChange={(e) => {
                          const nextVal = Math.max(0, Math.min(avail, Number(e.target.value) || 0));
                          setTroops((prev) => ({ ...prev, [key]: nextVal }));
                        }}
                        className="h-1.5 w-full cursor-pointer accent-amber-500"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs text-stone-400">
                <span>
                  <strong className="mono text-stone-100 tabular-nums">
                    {formatGermanNumber(selectedTotal)}
                  </strong>
                </span>
                <span>
                  {t('world.totalPower', { power: formatGermanNumber(selectedPower) }, `Truppkraft: ${formatGermanNumber(selectedPower)}`)}
                </span>
              </div>

              {marchComposer === 'attack' && <CompanionRow use="squad" />}

              {marchComposer === 'attack' && (
                <div className="space-y-1 text-[11px] text-stone-400">
                  <div className={selectedTotal > marchLimit ? 'font-semibold text-rose-400' : ''}>
                    {tm(`Höchstens ${marchLimit.toLocaleString('de-DE')} Soldaten mit diesen Helden.`, lang)}
                  </div>
                  <div>{tm('Ein Teil deiner Verluste fällt, je überlegener du bist, desto weniger. Der Rest kommt ins Krankenzelt, bei voller Belegung auf den Friedhof. Dein Feuerring erlischt beim Angriff.', lang)}</div>
                </div>
              )}

              <button
                type="button"
                disabled={selectedTotal <= 0 || sending}
                onClick={handleConfirmTroopMarch}
                className={`w-full rounded-xl border px-4 py-2.5 text-sm font-bold tracking-wide text-white shadow-lg transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 ${
                  marchComposer === 'reinforce'
                    ? 'border-emerald-400/60 bg-gradient-to-b from-emerald-600 to-emerald-800 hover:brightness-110'
                    : 'border-orange-400/70 bg-gradient-to-b from-orange-600 to-red-800 hover:brightness-110'
                }`}
              >
                {marchComposer === 'reinforce' ? t('rally.confirmSendBtn', undefined, 'Verstärkung entsenden') : t('target.launchMarchBtn', undefined, 'Angriff starten')}
              </button>
            </div>
          ) : (
            /* Dynamische Aktions-Buttons je nach Beziehung (KEIN "Insel besuchen" / "Geschenk") */
            <div className="mt-4">
              {isAlly ? (
                <button
                  type="button"
                  onClick={showComingSoon}
                  aria-disabled="true"
                  className="opacity-55 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/55 bg-gradient-to-b from-emerald-600 to-emerald-800 px-4 py-2.5 text-sm font-bold text-white shadow-[0_6px_18px_rgba(16,185,129,0.28)] transition-transform hover:brightness-110 active:scale-[0.98]"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                    <path d="M12 8v8M8 12h8" />
                  </svg>
                  <span>{t('rally.confirmSendBtn', undefined, 'Verstärken')} · {comingSoon}</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleScoutClick}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/55 bg-gradient-to-b from-amber-600 to-amber-800 px-4 py-2.5 text-sm font-bold text-amber-50 shadow-[0_6px_16px_rgba(217,119,6,0.28)] transition-transform hover:brightness-110 active:scale-[0.98]"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    <span>{t('target.scoutBtn', { cost: 20 }, 'Spähen')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={showComingSoon}
                    aria-disabled="true"
                    className="opacity-55 flex items-center justify-center gap-1.5 rounded-xl border border-orange-400/65 bg-gradient-to-b from-orange-600 to-orange-800 px-4 py-2.5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(234,88,12,0.3)] transition-transform hover:brightness-110 active:scale-[0.98]"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1Z" />
                      <line x1="4" y1="22" x2="4" y2="15" />
                    </svg>
                    <span>{t('target.rallyBtn', undefined, 'Rally')} · {comingSoon}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAttackClick}
                    className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-red-400/60 bg-gradient-to-b from-red-600 to-red-800 px-4 py-2.5 text-sm font-bold text-white shadow-[0_6px_18px_rgba(220,38,38,0.32)] transition-transform hover:brightness-110 active:scale-[0.98]"
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
                      <line x1="13" y1="19" x2="19" y2="13" />
                      <line x1="16" y1="16" x2="20" y2="20" />
                      <line x1="19" y1="21" x2="21" y2="19" />
                    </svg>
                    <span>{t('target.attackBtn', undefined, 'Angreifen')}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {createPortal(modalContent, document.body)}
      {showProfile ? <ForeignProfileModal uid={target.uid} name={target.playerName} onClose={() => setShowProfile(false)} /> : null}
    </>
  );
};
