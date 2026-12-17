import { SHOP_FREE } from '../shared/offersCatalog';
import { gameNow } from '../game/gameClock';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LeftDrawerSecondBuildQueueSnapshot } from '../game/gameRuntime';
import { useI18n } from '../shared/i18n';

interface SecondBuildQueueModalProps {
  open: boolean;
  sapphires: number;
  status: LeftDrawerSecondBuildQueueSnapshot | null;
  onClose: () => void;
  onUnlockWithSapphires: () => { ok: boolean; message: string };
  onOpenPermanentOffer: () => void;
}

const SAPPHIRE_COST = 1500;

function formatCountdownLong(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (days > 0) return `${days}T ${hh}:${mm}:${ss}`;
  return `${hh}:${mm}:${ss}`;
}

export const SecondBuildQueueModal: React.FC<SecondBuildQueueModalProps> = ({
  open,
  sapphires,
  status,
  onClose,
  onUnlockWithSapphires,
  onOpenPermanentOffer,
}) => {
  const { t } = useI18n();
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => gameNow());
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const host = document.querySelector<HTMLElement>('.phone-shell') || document.body;
    setPortalHost(host);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setFeedback(null);
      return;
    }
    setNowMs(gameNow());
    const id = window.setInterval(() => setNowMs(gameNow()), 1000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !portalHost) return null;

  const isPermanent = Boolean(status?.isPermanent);
  const unlockedUntil = status?.unlockedUntil ?? null;
  const isTimedActive = !isPermanent && Boolean(unlockedUntil && unlockedUntil > nowMs);
  const remainingMs = isTimedActive && unlockedUntil ? Math.max(0, unlockedUntil - nowMs) : 0;
  const canAffordSapphires = Math.floor(sapphires) >= SAPPHIRE_COST;

  const handleTimedUnlock = () => {
    const res = onUnlockWithSapphires();
    if (res.ok) {
      setFeedback({ ok: true, text: res.message });
      window.setTimeout(() => {
        onClose();
      }, 650);
    } else {
      setFeedback({ ok: false, text: res.message });
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('queue2.modalTitle', undefined, '2. Bauschleife freischalten')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ui-window w-full max-w-[360px] overflow-hidden rounded-2xl border border-amber-500/45 bg-gradient-to-b from-[#241b15] via-[#19130f] to-[#110d0a] text-stone-100 shadow-[0_24px_60px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(254,243,199,0.16)]">
        {/* Kopfzeile */}
        <div className="flex items-start justify-between gap-3 border-b border-amber-500/20 bg-gradient-to-r from-amber-950/50 via-[#1f1712] to-[#1a130f] px-4 py-3.5">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-amber-400">
              {t('nav.village', undefined, 'Siedlungsausbau')}
            </div>
            <h2 className="mt-0.5 text-base font-black tracking-tight text-amber-50">
              {t('queue2.modalTitle', undefined, '2. Bauschleife freischalten')}
            </h2>
            <p className="mt-0.5 text-[11.5px] text-stone-300/90">
              {t('queue2.modalSub', undefined, 'Errichte und verbessere zwei Gebäude gleichzeitig im Dorf.')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('battle.closeBtn', undefined, 'Dialog schließen')}
            className="ui-close flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-amber-400/60 hover:text-amber-100 transition"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Inhalt */}
        <div className="space-y-3 p-4">
          {isPermanent && (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/45 px-3 py-2.5 text-xs font-bold text-emerald-200">
              {t('queue2.permTitle', undefined, 'Die 2. Bauschleife ist dauerhaft freigeschaltet.')}
            </div>
          )}

          {isTimedActive && (
            <div className="flex items-center justify-between rounded-xl border border-amber-400/45 bg-amber-950/35 px-3 py-2 text-xs">
              <span className="font-bold text-amber-200">{t('queue2.rent2dTitle', undefined, 'Zeitlich aktiv')}</span>
              <span className="font-mono font-extrabold text-amber-100">
                {t('queue2.activeUntil', { time: formatCountdownLong(remainingMs) }, `Restzeit: ${formatCountdownLong(remainingMs)}`)}
              </span>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                feedback.ok
                  ? 'border-emerald-500/50 bg-emerald-950/55 text-emerald-200'
                  : 'border-red-500/50 bg-red-950/55 text-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Option 1: Zeitliche Aktivierung (1.500 Saphire / 3 Tage) */}
          {!isPermanent && (
            <div className="rounded-xl border border-sky-400/35 bg-gradient-to-b from-[#1d2229]/90 to-[#14171c]/95 p-3.5 shadow-inner">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    {t('queue2.rent2dTitle', undefined, 'Zeitliche Aktivierung')}
                  </span>
                  <h3 className="text-sm font-black text-stone-100">
                    72h
                  </h3>
                </div>
                <div className="rounded-lg border border-sky-400/45 bg-sky-950/60 px-2.5 py-1 font-mono text-xs font-black text-sky-200">
                  💎 1.500
                </div>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-stone-300">
                {t('queue2.rent2dDesc', undefined, 'Schaltet Bauschleife 2 sofort frei.')}
              </p>
              <div className="mt-2 flex items-center justify-between text-[11px] text-stone-400">
                <span>💎:</span>
                <span className={`font-mono font-bold ${canAffordSapphires ? 'text-sky-300' : 'text-red-400'}`}>
                  {Math.max(0, Math.floor(sapphires)).toLocaleString('de-DE')} / 1.500
                </span>
              </div>
              <button
                type="button"
                disabled={!canAffordSapphires}
                onClick={handleTimedUnlock}
                className={`mt-2.5 w-full rounded-xl border px-3 py-2 text-xs font-extrabold tracking-wide transition ${
                  canAffordSapphires
                    ? 'border-sky-300/65 bg-gradient-to-b from-sky-500/80 to-sky-700/90 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] hover:from-sky-400/85 hover:to-sky-600/95 active:scale-[0.98]'
                    : 'cursor-not-allowed border-stone-700/80 bg-stone-900/70 text-stone-500'
                }`}
              >
                {t('queue2.rentBtn', { cost: '1.500' }, 'Für 1.500 Saphire aktivieren (72 Std.)')}
              </button>
            </div>
          )}

          {/* Option 2: Dauerhafte Freischaltung (3,49 € über Angebote) */}
          {!isPermanent && (
            <div className="rounded-xl border border-amber-400/50 bg-gradient-to-b from-[#2e1e12]/95 via-[#22160e]/95 to-[#18100a]/95 p-3.5 shadow-[inset_0_1px_0_rgba(254,243,199,0.16)]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    {t('queue2.permTitle', undefined, 'Dauerhafte Freischaltung')}
                  </span>
                  <h3 className="text-sm font-black text-amber-50">
                    Permanent
                  </h3>
                </div>
                <div className="rounded-lg border border-amber-400/60 bg-amber-950/70 px-2.5 py-1 font-mono text-xs font-black text-amber-200">
                  {SHOP_FREE ? t('offers.freeTag') : '3,49 €'}
                </div>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-stone-300">
                {t('queue2.permDesc', undefined, 'Bauschleife 2 bleibt dauerhaft aktiv — inklusive 2× 1h Bau-Beschleuniger.')}
              </p>
              <button
                type="button"
                onClick={onOpenPermanentOffer}
                className="mt-2.5 w-full rounded-xl border border-amber-300/75 bg-gradient-to-b from-amber-500 via-orange-600 to-amber-800 px-3 py-2.5 text-xs font-black tracking-wide text-amber-50 shadow-[inset_0_1px_0_rgba(254,243,199,0.4),0_6px_18px_rgba(234,88,12,0.35)] hover:from-amber-400 hover:to-orange-700 active:scale-[0.98] transition"
              >
                {t('queue2.permTitle', undefined, 'Dauerhaft freischalten')} · {SHOP_FREE ? t('offers.freeTag') : '3,49 €'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, portalHost);
};
