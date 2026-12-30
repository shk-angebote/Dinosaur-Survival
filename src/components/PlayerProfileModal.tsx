import React, { useEffect, useRef, useState } from 'react';
import { MARCH_LINE_COLORS } from '../shared/marchLineColors';
import type {
  NeighborActionResult,
  PlayerProfileSnapshot,
  ProfileAvatarUpdateInput,
} from '../game/gameRuntime';
import {
  DEFAULT_MARCH_SKIN_ID,
  MARCH_SKINS,
  SETTLEMENT_SKINS,
  getMarchSkinById,
  getSettlementSkinById,
  normalizeMarchSkinId,
  normalizeSettlementSkinId,
  type MarchSkinId,
  type SettlementSkinId,
} from '../shared/settlementSkins';
import { IcyDragonPreview } from './IcyDragonPreview';
import { SUPPORTED_LANGUAGES, type LanguageCode, useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';

interface PlayerProfileModalProps {
  open: boolean;
  profile: PlayerProfileSnapshot | null;
  onClose: () => void;
  onUpdateAvatar: (avatar: ProfileAvatarUpdateInput) => NeighborActionResult;
  onChangeDisplayName: (
    newName: string,
    paymentMethod: 'sapphires' | 'token'
  ) => NeighborActionResult;
  onSelectSettlementSkin: (skinId: SettlementSkinId) => NeighborActionResult;
  onSelectMarchSkin: (skinId: MarchSkinId) => NeighborActionResult;
  onOpenSettings?: () => void;
}

type ProfileModalTab = 'profile' | 'skins';
type SkinSubTab = 'settlement' | 'march';

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  open,
  profile,
  onClose,
  onUpdateAvatar,
  onChangeDisplayName,
  onSelectSettlementSkin,
  onSelectMarchSkin,
  onOpenSettings,
}) => {
  const { lang, setLanguage, t } = useI18n();
  const [activeTab, setActiveTab] = useState<ProfileModalTab>('profile');
  const [skinSubTab, setSkinSubTab] = useState<SkinSubTab>('settlement');
  const [nameDraft, setNameDraft] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'token' | 'sapphires'>('token');
  const [showPresetPicker, setShowPresetPicker] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<boolean>(false);
  const [brokenSkinImages, setBrokenSkinImages] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && profile) {
      setNameDraft(profile.displayName || 'Glutstamm');
      setPaymentMethod(profile.nameTokens > 0 ? 'token' : 'sapphires');
      setFeedback(null);
      setCopiedId(false);
    }
  }, [open, profile?.displayName, profile?.nameTokens]);

  useEffect(() => {
    if (!open) {
      setActiveTab('profile');
      setSkinSubTab('settlement');
    }
  }, [open]);

  if (!open || !profile) return null;

  const activeSkinId = normalizeSettlementSkinId(profile.activeSettlementSkin);
  const activeSkinDef = getSettlementSkinById(activeSkinId);
  const activeMarchSkinId = normalizeMarchSkinId(profile.activeMarchSkin);
  const activeMarchSkinDef = getMarchSkinById(activeMarchSkinId);

  const handleSelectSkin = (skinId: SettlementSkinId) => {
    if (skinId === activeSkinId) return;
    const res = onSelectSettlementSkin(skinId);
    setFeedback({ tone: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleSelectMarch = (skinId: MarchSkinId) => {
    if (skinId === activeMarchSkinId) return;
    const res = onSelectMarchSkin(skinId);
    setFeedback({ tone: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleCopyPlayerId = async () => {
    try {
      await navigator.clipboard.writeText(profile.playerId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      setFeedback({
        tone: 'err',
        text: t('profile.err.invalidImage'),
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({
        tone: 'err',
        text: t('profile.err.imageSize'),
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 160;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const minSide = Math.min(img.width, img.height);
          const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
          const sy = Math.max(0, Math.floor((img.height - minSide) / 2));
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
          const res = onUpdateAvatar({ type: 'upload', src: dataUrl });
          setFeedback({ tone: res.ok ? 'ok' : 'err', text: res.message });
        } catch {
          setFeedback({ tone: 'err', text: t('profile.err.imageProcess') });
        }
      };
      img.onerror = () => {
        setFeedback({ tone: 'err', text: t('profile.err.imageLoad') });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSelectHeroPreset = (heroId: string) => {
    const res = onUpdateAvatar({ type: 'hero', heroId });
    setFeedback({ tone: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleDeleteAvatar = () => {
    const res = onUpdateAvatar(null);
    setFeedback({ tone: res.ok ? 'ok' : 'err', text: res.message });
  };

  const trimmedDraft = nameDraft.trim();
  const isNameUnchanged = trimmedDraft === profile.displayName;
  const canAffordToken = profile.nameTokens >= 1;
  const canAffordSapphires = profile.sapphires >= profile.renameSapphireCost;
  const canAffordSelected =
    paymentMethod === 'token' ? canAffordToken : canAffordSapphires;

  const handleConfirmNameChange = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onChangeDisplayName(trimmedDraft, paymentMethod);
    setFeedback({ tone: res.ok ? 'ok' : 'err', text: res.message });
  };

  return (
    <div
      className="fixed inset-0 z-[1350] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3"
      onClick={onClose}
    >
      <div
        className="ui-window w-full max-w-md rounded-2xl border border-amber-500/35 bg-gradient-to-b from-[#1c1613] via-[#15110f] to-[#0f0c0a] text-stone-100 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-500/20 bg-gradient-to-r from-amber-950/50 via-stone-900/80 to-stone-950 px-4 py-3.5">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400/90">
              {t('profile.role')}
            </div>
            <h3 className="text-base font-extrabold tracking-tight text-amber-100">
              {t('profile.title')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ui-close flex h-8 w-8 items-center justify-center rounded-lg border border-stone-700/80 bg-stone-900/80 text-stone-300 hover:border-amber-500/50 hover:text-white transition"
            aria-label={t('profile.title')}
          >
            ✕
          </button>
        </div>

        {/* Reiter-Leiste: Profil | Skins */}
        <div
          role="tablist"
          aria-label="Profil-Bereiche"
          className="grid grid-cols-2 border-b border-stone-800/90 bg-stone-950/85 px-4 pt-2 gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            onClick={() => {
              setActiveTab('profile');
              setFeedback(null);
            }}
            className={`pb-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition ${
              activeTab === 'profile'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-stone-400 hover:text-stone-200'
            }`}
          >
            {t('profile.tab.profile')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'skins'}
            onClick={() => {
              setActiveTab('skins');
              setFeedback(null);
            }}
            className={`pb-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition ${
              activeTab === 'skins'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-stone-400 hover:text-stone-200'
            }`}
          >
            {t('profile.tab.skins')}
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-4 space-y-4">
          {activeTab === 'profile' ? (
            <>
          {/* 1. Unveränderliche PlayerID */}
          <div className="rounded-xl border border-amber-500/25 bg-stone-950/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                {t('profile.playerId')}
              </div>
              <div className="font-mono text-sm font-bold text-amber-300 tracking-wide">
                {profile.playerId}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyPlayerId}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 transition"
            >
              {copiedId ? t('profile.copied') : t('profile.copyId')}
            </button>
          </div>

          {/* 2. Aktuelles Profilbild + Ändern / Hochladen / Löschen */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/60 p-3.5 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
              {t('profile.avatar')}
            </div>

            <div className="flex items-center gap-3.5">
              <div className="relative h-20 w-20 shrink-0 rounded-2xl border-2 border-amber-500/50 bg-stone-950 overflow-hidden flex items-center justify-center shadow-inner">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <svg
                    viewBox="0 0 48 48"
                    width="44"
                    height="44"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="24"
                      cy="18"
                      r="8"
                      fill="#d97706"
                      fillOpacity="0.28"
                      stroke="#fbbf24"
                      strokeWidth="2"
                    />
                    <path
                      d="M11 39c1.8-6.8 6.5-10.5 13-10.5S35.2 32.2 37 39"
                      fill="#ea580c"
                      fillOpacity="0.24"
                      stroke="#fbbf24"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M18 11.5 24 6l6 5.5"
                      stroke="#fde68a"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="truncate text-sm font-bold text-stone-100">
                  {profile.allianceTag ? `[${profile.allianceTag}] ` : ''}
                  {profile.displayName}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowPresetPicker((prev) => !prev)}
                    className="rounded-lg border border-amber-500/40 bg-amber-600/20 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-600/30 transition"
                  >
                    {showPresetPicker ? t('profile.avatar.close') : t('profile.avatar.change')}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-amber-500/35 bg-stone-800/80 px-2.5 py-1.5 text-xs font-semibold text-amber-100 hover:bg-stone-700/80 transition"
                  >
                    {t('profile.avatar.upload')}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAvatar}
                    disabled={profile.avatarType === 'default'}
                    className="rounded-lg border border-rose-500/35 bg-rose-950/40 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-40 disabled:pointer-events-none transition"
                  >
                    {t('profile.avatar.delete')}
                  </button>
                </div>
              </div>
            </div>

            {showPresetPicker && (
              <div className="pt-2 border-t border-stone-800/80 space-y-2">
                <div className="text-[11px] font-medium text-stone-400">
                  {t('profile.avatar.pickHero')}
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {profile.heroPresets.map((hero) => {
                    const isSelected =
                      profile.avatarType === 'hero' && profile.selectedHeroId === hero.id;
                    return (
                      <button
                        key={hero.id}
                        type="button"
                        onClick={() => handleSelectHeroPreset(hero.id)}
                        title={hero.name}
                        className={`group relative aspect-square rounded-xl overflow-hidden border-2 transition ${
                          isSelected
                            ? 'border-amber-400 ring-2 ring-amber-400/30'
                            : 'border-stone-700/80 hover:border-amber-500/60'
                        }`}
                      >
                        <img
                          src={hero.portraitUrl}
                          alt={hero.name}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. Anzeigename ändern (Kosten: 500 Saphire oder 1 Namens-Token) */}
          <form
            onSubmit={handleConfirmNameChange}
            className="rounded-xl border border-stone-800 bg-stone-900/60 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
                {t('profile.rename.title')}
              </span>
              <span className="text-[11px] text-stone-400">{t('profile.rename.chars')}</span>
            </div>

            <input
              type="text"
              maxLength={28}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder={t('profile.rename.placeholder')}
              className="w-full rounded-xl border border-stone-700 bg-stone-950/90 px-3 py-2 text-sm font-semibold text-stone-100 placeholder-stone-500 focus:border-amber-500 focus:outline-none"
            />

            {/* Zahlungsart: 1 Namens-Token ODER 500 Saphire */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('token')}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  paymentMethod === 'token'
                    ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                    : 'border-stone-800 bg-stone-950/60 text-stone-300 hover:border-stone-700'
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-stone-400">
                  {t('profile.rename.opt1')}
                </div>
                <div className="text-xs font-bold">{t('profile.rename.token')}</div>
                <div
                  className={`text-[11px] font-mono ${
                    canAffordToken ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {t('profile.rename.owned', { count: profile.nameTokens })}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('sapphires')}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  paymentMethod === 'sapphires'
                    ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                    : 'border-stone-800 bg-stone-950/60 text-stone-300 hover:border-stone-700'
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-stone-400">
                  {t('profile.rename.opt2')}
                </div>
                <div className="text-xs font-bold">
                  {t('profile.rename.sapphires', { cost: profile.renameSapphireCost })}
                </div>
                <div
                  className={`text-[11px] font-mono ${
                    canAffordSapphires ? 'text-amber-300' : 'text-rose-400'
                  }`}
                >
                  {t('profile.rename.owned', { count: profile.sapphires.toLocaleString('de-DE') })}
                </div>
              </button>
            </div>

            <button
              type="submit"
              disabled={
                trimmedDraft.length < 2 || isNameUnchanged || !canAffordSelected
              }
              className="w-full rounded-xl bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-md hover:from-amber-500 hover:to-orange-500 disabled:opacity-40 disabled:pointer-events-none transition"
            >
              {paymentMethod === 'token'
                ? t('profile.rename.submitToken')
                : t('profile.rename.submitSapphires', { cost: profile.renameSapphireCost })}
            </button>
          </form>

          {feedback && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                feedback.tone === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-950/50 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* 4. Zugang zu den Einstellungen + Direkte Sprachauswahl */}
          <div className="rounded-xl border border-amber-500/25 bg-stone-900/70 p-3 space-y-2.5">
            {onOpenSettings && (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-950/50 text-amber-300">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="3" />
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-100">
                      {t('settings.title')}
                    </div>
                    <div className="text-[11px] text-stone-400">
                      {t('settings.subtitle')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="shrink-0 rounded-xl border border-amber-500/45 bg-gradient-to-b from-amber-700/40 to-amber-900/50 px-3 py-2 text-xs font-bold text-amber-100 hover:border-amber-400 hover:from-amber-600/50 hover:to-amber-800/60 transition"
                >
                  {t('settings.openBtn')}
                </button>
              </div>
            )}

            <a
              href={lang === 'de' ? 'wiki' : `wiki/${lang}`}
              target="_blank"
              rel="noopener"
              className="flex min-h-11 items-center justify-between gap-2 border-t border-stone-800/80 pt-2 text-xs font-bold text-amber-100 hover:text-amber-300"
            >
              <span>{tm('Wiki: Alles zum Nachschlagen')}</span>
              <span className="shrink-0 rounded-xl border border-amber-500/45 bg-stone-950/90 px-3 py-2">{tm('Öffnen')}</span>
            </a>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-800/80">
              <label
                htmlFor="profileLanguageSelect"
                className="text-[11px] font-bold uppercase tracking-wider text-amber-300/90"
              >
                {t('settings.language.label')}
              </label>
              <select
                id="profileLanguageSelect"
                value={lang}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="rounded-lg border border-amber-500/45 bg-stone-950/90 px-2.5 py-1.5 text-xs font-bold text-amber-100 focus:border-amber-400 focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((item) => (
                  <option key={item.code} value={item.code} className="bg-stone-950 text-stone-100">
                    {item.nativeName} ({item.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          </div>
            </>
          ) : (
            <div className="space-y-3.5">
              {/* Unter-Reiter unter "Skins": Siedlung | Marschskin */}
              <div
                role="tablist"
                aria-label="Skin-Kategorien"
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-stone-800/90 bg-stone-950/90 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={skinSubTab === 'settlement'}
                  onClick={() => {
                    setSkinSubTab('settlement');
                    setFeedback(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-extrabold tracking-wide transition ${
                    skinSubTab === 'settlement'
                      ? 'bg-gradient-to-b from-amber-600/40 to-amber-900/55 text-amber-100 border border-amber-400/50 shadow-sm'
                      : 'text-stone-400 hover:text-stone-200 border border-transparent'
                  }`}
                >
                  {t('profile.skins.settlement')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={skinSubTab === 'march'}
                  onClick={() => {
                    setSkinSubTab('march');
                    setFeedback(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-extrabold tracking-wide transition ${
                    skinSubTab === 'march'
                      ? 'bg-gradient-to-b from-amber-600/40 to-amber-900/55 text-amber-100 border border-amber-400/50 shadow-sm'
                      : 'text-stone-400 hover:text-stone-200 border border-transparent'
                  }`}
                >
                  {t('profile.skins.march')}
                </button>
              </div>

              {skinSubTab === 'settlement' ? (
                <>
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
                        {t('profile.skins.settlementTitle')}
                      </div>
                      <div className="text-[11px] text-stone-400">
                        {t('profile.skins.activeLabel')}:{' '}
                        <span className="font-semibold text-emerald-300">
                          {activeSkinDef.name}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-400">
                      {t('profile.skins.settlementHint')}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {SETTLEMENT_SKINS.map((skin) => {
                      const isActive = skin.id === activeSkinId;
                      const isLocked = skin.id === 'lava_citadel' && !profile.fireLordUnlocked;
                      const showImage = Boolean(skin.imageUrl && !brokenSkinImages[skin.id]);
                      return (
                        <div
                          key={skin.id}
                          className={`rounded-xl border p-3.5 transition ${
                            isActive
                              ? 'border-emerald-400/60 bg-gradient-to-b from-emerald-950/25 via-stone-900/80 to-stone-950/90 shadow-[0_0_24px_rgba(16,185,129,0.12)]'
                              : 'border-stone-800 bg-stone-900/65 hover:border-amber-500/35'
                          }`}
                        >
                          <div className="relative mb-3 flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-stone-800/90 bg-[radial-gradient(circle_at_50%_46%,rgba(245,158,11,0.16),rgba(17,13,11,0.96)_72%)] p-2">
                            {showImage && skin.imageUrl ? (
                              <img
                                src={skin.imageUrl}
                                alt={skin.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenSkinImages((prev) => ({ ...prev, [skin.id]: true }))
                                }
                                className={`h-full w-auto max-w-full object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.85)] ${isLocked ? 'opacity-60 grayscale' : ''}`}
                              />
                            ) : (
                              <div className="flex flex-col items-center justify-center gap-2 text-center">
                                <svg
                                  width="64"
                                  height="64"
                                  viewBox="0 0 96 96"
                                  fill="none"
                                  aria-hidden="true"
                                >
                                  <circle
                                    cx="48"
                                    cy="48"
                                    r="40"
                                    fill="rgba(20,16,14,0.85)"
                                    stroke="rgba(245,158,11,0.45)"
                                    strokeWidth="1.5"
                                  />
                                  <path
                                    d="M48 18C57 30 65 40 65 53a17 17 0 1 1-34 0c0-13 8-23 17-35Z"
                                    fill="#ea580c"
                                    opacity="0.92"
                                  />
                                  <path
                                    d="M48 31C53 39 57 45 57 54a9 9 0 1 1-18 0c0-9 4-15 9-23Z"
                                    fill="#fbbf24"
                                  />
                                  <path
                                    d="M29 72 L48 64 L67 72"
                                    stroke="#d6cfc2"
                                    strokeWidth="3"
                                    strokeLinecap="round"
                                  />
                                </svg>
                                <span className="text-[11px] font-semibold text-stone-400">
                                  {t('profile.skins.classicBonfire')}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-amber-100">
                                {skin.name}
                              </div>
                              <div className="text-[11px] text-amber-300/80">
                                {skin.subtitle}
                              </div>
                            </div>
                            <div
                              className={`shrink-0 text-[11px] font-bold uppercase tracking-wider ${
                                isActive ? 'text-emerald-400' : 'text-amber-300/90'
                              }`}
                            >
                              {isActive ? t('profile.skins.activeLabel') : isLocked ? t('profile.skins.locked') : t('profile.skins.freeAvailable')}
                            </div>
                          </div>

                          <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                            {skin.description}
                          </p>

                          <button
                            type="button"
                            disabled={isActive || isLocked}
                            style={isLocked ? { background: '#44403c', color: '#8f8781', border: '1px solid #57534e' } : undefined}
                            onClick={() => handleSelectSkin(skin.id)}
                            className={`mt-3 w-full rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                              isActive
                                ? 'border border-emerald-500/40 bg-emerald-950/50 text-emerald-300 cursor-default'
                                : 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 text-white shadow-md hover:from-amber-500 hover:to-orange-500'
                            }`}
                          >
                            {isActive
                              ? t('profile.skins.selected')
                              : skin.id === 'default'
                              ? t('profile.skins.switchToDefault')
                              : t('profile.skins.activateSkin')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
                        {t('profile.skins.marchTitle')}
                      </div>
                      <div className="text-[11px] text-stone-400">
                        {t('profile.skins.activeLabel')}:{' '}
                        <span className="font-semibold text-emerald-300">
                          {activeMarchSkinDef.name}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-400">
                      {t('profile.skins.marchHint')}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {MARCH_SKINS.map((mSkin) => {
                      const isActive = mSkin.id === activeMarchSkinId;
                      const isLocked = mSkin.id === 'fire_lord' && !profile.fireLordUnlocked;
                      const primaryCol = `#${mSkin.raptorPrimaryHex.toString(16).padStart(6, '0')}`;
                      const crestCol = `#${mSkin.raptorCrestHex.toString(16).padStart(6, '0')}`;
                      const routeCol = MARCH_LINE_COLORS.own;
                      return (
                        <div
                          key={mSkin.id}
                          className={`rounded-xl border p-3.5 transition ${
                            isActive
                              ? 'border-emerald-400/60 bg-gradient-to-b from-emerald-950/25 via-stone-900/80 to-stone-950/90 shadow-[0_0_24px_rgba(16,185,129,0.12)]'
                              : 'border-stone-800 bg-stone-900/65 hover:border-amber-500/35'
                          }`}
                        >
                          {mSkin.id === 'fire_lord' ? (
                            <div className="relative mb-3 flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-orange-500/30 bg-[radial-gradient(circle_at_50%_50%,rgba(249,115,22,0.22),rgba(16,10,8,0.96)_76%)]">
                              <img
                                src="./assets/images/fire_lord_skin.webp"
                                alt=""
                                className={`h-full w-full object-contain ${isLocked ? 'opacity-60 grayscale' : ''}`}
                              />
                            </div>
                          ) : mSkin.id === 'sabertooth_pack' || mSkin.id === 'xmas_raptor' ? (
                            <div className="relative mb-3 flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-amber-500/30 bg-[radial-gradient(circle_at_50%_50%,rgba(240,168,60,0.22),rgba(18,13,8,0.96)_76%)]">
                              <img
                                src={`./assets/images/${mSkin.id === 'xmas_raptor' ? 'xmas_raptor' : 'sabertooth'}_skin.webp`}
                                alt=""
                                className="h-full w-full object-contain"
                              />
                            </div>
                          ) : mSkin.id === 'icy_dragon' ? (
                            <div className="relative mb-3 flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-sky-500/30 bg-[radial-gradient(circle_at_50%_46%,rgba(56,189,248,0.2),rgba(10,16,26,0.96)_76%)]">
                              <IcyDragonPreview
                                accentHex={mSkin.accentHex}
                                routeColor={routeCol}
                                dashArray={mSkin.lineDashArray || '10 5'}
                              />
                            </div>
                          ) : (
                            <div className="relative mb-3 flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-stone-800/90 bg-[radial-gradient(circle_at_50%_50%,rgba(28,22,19,0.92),rgba(12,10,8,0.98)_78%)] px-4">
                              <svg
                                viewBox="0 0 280 90"
                                className="h-full w-full"
                                fill="none"
                                aria-hidden="true"
                              >
                                {/* Marschroute */}
                                <line
                                  x1="20"
                                  y1="56"
                                  x2="255"
                                  y2="34"
                                  stroke={routeCol}
                                  strokeWidth="3.5"
                                  strokeLinecap="round"
                                  strokeDasharray={mSkin.lineDashArray || '7 6'}
                                  opacity="0.9"
                                />
                                <circle cx="26" cy="55" r="5" fill="#4ade80" opacity="0.85" />
                                <circle cx="254" cy="34" r="6" fill={mSkin.accentHex} opacity="0.9" />
                                {/* Raptoren-Rudel V-Formation */}
                                {mSkin.trailRingHex !== null && (
                                  <ellipse
                                    cx="148"
                                    cy="49"
                                    rx="42"
                                    ry="16"
                                    stroke={routeCol}
                                    strokeWidth="2"
                                    opacity="0.45"
                                  />
                                )}
                                {/* Flanken-Raptor links */}
                                <g transform="translate(116 30)">
                                  <path
                                    d="M0 10 L14 6 L22 10 L12 15 Z"
                                    fill={primaryCol}
                                    stroke={crestCol}
                                    strokeWidth="1.2"
                                  />
                                  <circle cx="19" cy="8" r="2.2" fill={crestCol} />
                                </g>
                                {/* Flanken-Raptor rechts */}
                                <g transform="translate(120 50)">
                                  <path
                                    d="M0 10 L14 6 L22 10 L12 15 Z"
                                    fill={primaryCol}
                                    stroke={crestCol}
                                    strokeWidth="1.2"
                                  />
                                  <circle cx="19" cy="8" r="2.2" fill={crestCol} />
                                </g>
                                {/* Alpha-Leitraptor vorne */}
                                <g transform="translate(148 37)">
                                  <path
                                    d="M0 12 L20 6 L31 11 L17 18 Z"
                                    fill={primaryCol}
                                    stroke={mSkin.accentHex}
                                    strokeWidth="1.6"
                                  />
                                  <path d="M12 6 L19 1 L22 7 Z" fill={crestCol} />
                                  <rect
                                    x="10"
                                    y="9"
                                    width="8"
                                    height="4"
                                    rx="1.5"
                                    fill={mSkin.accentHex}
                                  />
                                </g>
                              </svg>
                            </div>
                          )}

                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-amber-100">
                                {mSkin.name}
                              </div>
                              <div className="text-[11px] text-amber-300/80">
                                {mSkin.subtitle}
                              </div>
                            </div>
                            <div
                              className={`shrink-0 text-[11px] font-bold uppercase tracking-wider ${
                                isActive ? 'text-emerald-400' : 'text-amber-300/90'
                              }`}
                            >
                              {isActive ? t('profile.skins.activeLabel') : isLocked ? t('profile.skins.locked') : mSkin.id === 'fire_lord' ? '+1,5 %' : t('profile.skins.free')}
                            </div>
                          </div>

                          <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                            {mSkin.description}
                          </p>

                          {isActive && mSkin.id !== DEFAULT_MARCH_SKIN_ID ? (
                            <div className="mt-3 grid grid-cols-2 gap-2">
                              <div className="flex items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                                {t('profile.skins.activated')}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSelectMarch(DEFAULT_MARCH_SKIN_ID)}
                                className="rounded-xl border border-stone-700 bg-stone-900/90 px-3 py-2 text-xs font-extrabold uppercase tracking-wider text-stone-200 hover:border-amber-500/50 hover:text-amber-100 transition"
                              >
                                {t('profile.skins.deactivate')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isActive || isLocked}
                              // Als Stil, weil eine allgemeine Knopf-Regel des Spiels die Farbklassen überschreibt
                              style={isLocked ? { background: '#44403c', color: '#8f8781', border: '1px solid #57534e' } : undefined}
                              onClick={() => handleSelectMarch(mSkin.id)}
                              className={`mt-3 w-full rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                                isActive
                                  ? 'border border-emerald-500/40 bg-emerald-950/50 text-emerald-300 cursor-default'
                                  : isLocked
                                  ? 'border border-stone-600 bg-stone-700 text-stone-400 cursor-not-allowed'
                                  : 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 text-white shadow-md hover:from-amber-500 hover:to-orange-500'
                              }`}
                            >
                              {isActive
                                ? t('profile.skins.selected')
                                : mSkin.id === DEFAULT_MARCH_SKIN_ID
                                ? t('profile.skins.switchToDefault')
                                : t('profile.skins.activateMarchSkin')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {feedback && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    feedback.tone === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-950/50 text-rose-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
