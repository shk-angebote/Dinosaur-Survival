import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HUD_ICONS } from '../game/hudIcons';
import { createPortal } from 'react-dom';
import type { MailRewardGrantPayload } from '../game/gameRuntime';
import { useTabSwipe } from '../hooks/useTabSwipe';
import {
  executeOfferTestPurchase,
  getAvailableStarterOfferCount,
  getOfferPurchaseCounts,
  getOfferRemainingCount,
  hasUnseenOffersCatalog,
  isOfferPackageSoldOut,
  markOffersCatalogSeen,
  OFFER_PACKAGES,
  SECOND_BUILD_QUEUE_OFFER_ID,
  SHOP_FREE,
  OFFER_TABS,
  type OfferPackageDefinition,
  type OfferTabId,
} from '../shared/offersCatalog';
import { SwipeableTabStrip, type SwipeableTabItem } from './SwipeableTabStrip';
import { getHeroDisplayShortName, getResourceDisplayLabel, useI18n } from '../shared/i18n';

export interface OffersExternalOpenRequest {
  tab?: OfferTabId;
  highlightPackageId?: string;
  nonce: number;
}

export interface ShopState {
  /** Server führt das Konto: Er bucht Käufe und zählt die Kaufgrenzen. */
  managed: boolean;
  enabled: boolean;
  purchases: Record<string, number>;
  ownsPermanentQueue: boolean;
}

interface OffersShopWidgetProps {
  /** Im Laden öffnet ein Reiter das Fenster, der Knopf am Rand entfällt. */
  hideHudButton?: boolean;
  getShopState?: () => ShopState | undefined;
  onBuyOffer?: (offerId: string) => Promise<{ ok: boolean; code?: string; error?: string } | undefined>;
  visible?: boolean;
  playerId?: string | null;
  externalOpenRequest?: OffersExternalOpenRequest | null;
  onGrantRewards: (payload: MailRewardGrantPayload) => void;
  onPermanentSecondQueueUnlocked?: () => void;
}

const RESOURCE_DISPLAY: Array<{ key: 'meat' | 'wood' | 'stone' | 'fur'; color: string }> = [
  { key: 'meat', color: '#f87171' },
  { key: 'wood', color: '#d97706' },
  { key: 'stone', color: '#a8a29e' },
  { key: 'fur', color: '#e2b07e' },
];

function formatNumDe(n: number): string {
  return Math.max(0, Math.floor(n)).toLocaleString('de-DE');
}

export const OffersShopWidget: React.FC<OffersShopWidgetProps> = ({
  hideHudButton = false,
  visible = true,
  playerId,
  externalOpenRequest = null,
  onGrantRewards,
  onPermanentSecondQueueUnlocked,
  getShopState,
  onBuyOffer,
}) => {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<OfferTabId>('starter');
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const [purchaseCounts, setPurchaseCounts] = useState<Record<string, number>>(() =>
    getOfferPurchaseCounts(playerId)
  );
  const [hasUnseen, setHasUnseen] = useState<boolean>(() => hasUnseenOffersCatalog());
  const [confirmPkg, setConfirmPkg] = useState<OfferPackageDefinition | null>(null);
  const [highlightedPkgId, setHighlightedPkgId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [shopEnabled, setShopEnabled] = useState(true);
  const [buying, setBuying] = useState(false);

  /** Mit Server zählen dessen Käufe, sonst die im Browser gespeicherten. */
  const refreshShop = useCallback(() => {
    const shop = getShopState?.();
    if (!shop?.managed) {
      setShopEnabled(true);
      setPurchaseCounts(getOfferPurchaseCounts(playerId));
      return;
    }
    setShopEnabled(shop.enabled);
    setPurchaseCounts({ ...shop.purchases, ...(shop.ownsPermanentQueue ? { [SECOND_BUILD_QUEUE_OFFER_ID]: 1 } : {}) });
  }, [getShopState, playerId]);

  useEffect(() => {
    refreshShop();
  }, [refreshShop, open, activeTab]);

  useEffect(() => {
    if (!visible) {
      setConfirmPkg(null);
      setOpen(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!externalOpenRequest || !externalOpenRequest.nonce) return;
    if (externalOpenRequest.tab) {
      setActiveTab(externalOpenRequest.tab);
    }
    setHighlightedPkgId(externalOpenRequest.highlightPackageId || null);
    setFeedback(null);
    setConfirmPkg(null);
    setOpen(true);
  }, [externalOpenRequest]);

  useEffect(() => {
    let rafId = 0;
    const findHost = () => {
      const host = document.querySelector<HTMLElement>('.phone-shell');
      if (host) {
        setPortalHost(host);
      } else {
        rafId = window.requestAnimationFrame(findHost);
      }
    };
    findHost();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [visible]);

  useEffect(() => {
    if (!open) return;
    if (hasUnseen) {
      markOffersCatalogSeen();
      setHasUnseen(false);
    }
  }, [open, hasUnseen]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmPkg) {
          setConfirmPkg(null);
        } else {
          setOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, confirmPkg]);

  const tabItems: SwipeableTabItem<OfferTabId>[] = useMemo(
    () =>
      OFFER_TABS.map((tab) => {
        const pkgs = OFFER_PACKAGES.filter((p) => p.tab === tab.id);
        const availableCount = pkgs.filter((p) => !isOfferPackageSoldOut(p, purchaseCounts)).length;
        return {
          id: tab.id,
          label: tab.label,
          leading: (
            <span
              className="events-tab-dot"
              style={{
                background: tab.accentColor,
                boxShadow: `0 0 8px ${tab.accentColor}99`,
              }}
            />
          ),
          trailing: (
            <span className="events-tab-timer mono">
              {availableCount}/{pkgs.length}
            </span>
          ),
        };
      }),
    [purchaseCounts, lang]
  );

  const tabSwipe = useTabSwipe<OfferTabId>({
    tabs: OFFER_TABS.map((tDef) => tDef.id),
    activeId: activeTab,
    onSelect: setActiveTab,
    enabled: open && !confirmPkg,
  });

  const activeTabDef = useMemo(
    () => OFFER_TABS.find((tDef) => tDef.id === activeTab) || OFFER_TABS[0],
    [activeTab, lang]
  );

  const visiblePackages = useMemo(
    () => OFFER_PACKAGES.filter((p) => p.tab === activeTab),
    [activeTab, lang]
  );

  const starterAvailableCount = useMemo(
    () => getAvailableStarterOfferCount(purchaseCounts),
    [purchaseCounts]
  );
  const showHudBadge = hasUnseen || starterAvailableCount > 0;

  const handleConfirmPurchase = async () => {
    if (!confirmPkg || buying) return;
    if (getShopState?.()?.managed && onBuyOffer) {
      const pkg = confirmPkg;
      setBuying(true);
      const res = await onBuyOffer(pkg.id);
      setBuying(false);
      setConfirmPkg(null);
      refreshShop();
      if (res?.ok) {
        const sap = pkg.sapphires ?? 0;
        // Das Bauschleifen-Paket enthält keine Saphire: dort reicht die Freischalt-Meldung
        const text = pkg.unlocksSecondBuildQueue && sap === 0
          ? t('offers.slot2Active')
          : `„${pkg.title}“${t(pkg.unlocksSecondBuildQueue ? 'offers.feedback.successSlot2' : 'offers.feedback.successNormal', { sap })}`;
        setFeedback({ tone: 'ok', text });
        if (pkg.unlocksSecondBuildQueue) onPermanentSecondQueueUnlocked?.();
      } else {
        const text =
          res?.code === 'shop_unavailable' ? t('offers.unavailable')
          : res?.code === 'sold_out' ? t('offers.feedback.limitReached', { title: pkg.title })
          : res?.error || t('offers.unavailable');
        setFeedback({ tone: 'err', text });
      }
      return;
    }
    const result = executeOfferTestPurchase({
      playerId,
      packageId: confirmPkg.id,
    });
    setPurchaseCounts(result.nextCounts);
    if (!result.ok) {
      setFeedback({ tone: 'err', text: result.message });
      setConfirmPkg(null);
      return;
    }
    if (result.rewardPayload) {
      onGrantRewards({
        sapphires: result.rewardPayload.sapphires,
        resources: result.rewardPayload.resources,
        items: result.rewardPayload.items,
      });
    }
    if (result.unlocksSecondBuildQueue) {
      onPermanentSecondQueueUnlocked?.();
    }
    setFeedback({ tone: 'ok', text: result.message });
    setConfirmPkg(null);
  };

  if (!visible || !portalHost) return null;

  const content = (
    <>
      {!hideHudButton && <button
        type="button"
        className={`events-hud-btn offers-hud-btn${open ? ' is-open' : ''}${showHudBadge ? ' has-badge' : ''}`}
        aria-expanded={open}
        aria-controls="offers-shop-modal"
        aria-label={t('offers.hudAria')}
        onClick={() => {
          setFeedback(null);
          setHighlightedPkgId(null);
          setOpen((prev) => !prev);
        }}
      >
        <span className="events-hud-icon-wrap" aria-hidden="true">
          <svg className="gi" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: HUD_ICONS.offers }} />
          {showHudBadge && (
            <span className="offers-hud-badge mono">
              {hasUnseen ? t('hud.new') : starterAvailableCount}
            </span>
          )}
        </span>
        <span className="events-hud-label">{t('hud.offers')}</span>
      </button>}

      {open && (
        <div
          className="events-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('offers.title')}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setConfirmPkg(null);
              setOpen(false);
            }
          }}
        >
          <aside id="offers-shop-modal" className="events-modal offers-modal">
            <div className="volc-hud-header">
              <div className="volc-hud-heading-block">
                <h2 className="volc-hud-title">{t('offers.title')}</h2>
                <p className="volc-hud-meta">
                  <span>{activeTabDef.subtitle}</span>
                </p>
              </div>
              <div className="volc-hud-head-actions">
                <button
                  type="button"
                  className="volc-hud-icon-btn"
                  aria-label={t('offers.closeAria')}
                  onClick={() => {
                    setConfirmPkg(null);
                    setOpen(false);
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <SwipeableTabStrip
              tabs={tabItems}
              activeId={activeTab}
              onSelect={(id) => {
                setActiveTab(id);
                setFeedback(null);
              }}
              ariaLabel={t('offers.categoriesAria')}
              variant="events"
            />

            {feedback && (
              <div
                className={`offers-feedback-banner ${feedback.tone === 'ok' ? 'is-ok' : 'is-err'}`}
                role="status"
              >
                <span>{feedback.text}</span>
                <button
                  type="button"
                  className="offers-feedback-close"
                  aria-label={t('offers.dismissNoticeAria')}
                  onClick={() => setFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}

            <div
              key={activeTab}
              className={`events-swipe-pane${tabSwipe.isSwiping ? ' is-swiping' : ''}`}
              {...tabSwipe.bind()}
              style={
                tabSwipe.dragOffsetX !== 0
                  ? { transform: `translate3d(${tabSwipe.dragOffsetX}px, 0, 0)` }
                  : undefined
              }
            >
              <div className="volc-hud-body offers-list-body">
                {visiblePackages.map((pkg) => {
                  const bought = purchaseCounts[pkg.id] || 0;
                  const soldOut = isOfferPackageSoldOut(pkg, purchaseCounts);
                  const remaining = getOfferRemainingCount(pkg, purchaseCounts);

                  return (
                    <article
                      key={pkg.id}
                      className={`offers-card is-${pkg.accentTone}${soldOut ? ' is-soldout' : ''}`}
                      style={
                        highlightedPkgId === pkg.id
                          ? {
                              boxShadow:
                                '0 0 0 2px rgba(251, 191, 36, 0.85), 0 12px 28px rgba(234, 88, 12, 0.35)',
                            }
                          : undefined
                      }
                    >
                      <div className="offers-card-head">
                        <div className="offers-card-title-wrap">
                          <div className="offers-card-badges">
                            {pkg.highlight && (
                              <span className="offers-highlight-tag">{pkg.highlight}</span>
                            )}
                            {pkg.valueBadge && (
                              <span className="offers-value-tag mono">{pkg.valueBadge}</span>
                            )}
                          </div>
                          <h3 className="offers-card-title">{pkg.title}</h3>
                          <p className="offers-card-sub">{pkg.subtitle}</p>
                        </div>
                        <div className="offers-card-limit-box">
                          <span className="offers-limit-label">{pkg.limitLabel}</span>
                          {pkg.purchaseLimit !== null && (
                            <span className={`offers-limit-count mono${soldOut ? ' is-done' : ''}`}>
                              {soldOut
                                ? t('offers.limitReached', {
                                    bought,
                                    max: pkg.purchaseLimit,
                                  })
                                : t('offers.limitLeft', { left: remaining ?? 0, max: pkg.purchaseLimit })}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="offers-rewards-grid">
                        {pkg.unlocksSecondBuildQueue && (
                          <div className="offers-reward-chip is-item">
                            <span className="offers-reward-dot" style={{ background: '#fb923c' }} />
                            <span className="offers-reward-name">{t('offers.slot2Tag')}</span>
                            <strong className="offers-reward-qty mono">{t('offers.confirmPermanent')}</strong>
                          </div>
                        )}
                        {pkg.sapphires && pkg.sapphires > 0 && (
                          <div className="offers-reward-chip is-sapphire">
                            <span className="offers-reward-dot" style={{ background: '#38bdf8' }} />
                            <span className="offers-reward-name">{t('offers.sapphires')}</span>
                            <strong className="offers-reward-qty mono">
                              +{formatNumDe(pkg.sapphires)}
                            </strong>
                          </div>
                        )}
                        {pkg.resources &&
                          RESOURCE_DISPLAY.map((res) => {
                            const amount = pkg.resources?.[res.key] || 0;
                            if (amount <= 0) return null;
                            return (
                              <div key={res.key} className="offers-reward-chip is-resource">
                                <span
                                  className="offers-reward-dot"
                                  style={{ background: res.color }}
                                />
                                <span className="offers-reward-name">
                                  {getResourceDisplayLabel(res.key)}
                                </span>
                                <strong className="offers-reward-qty mono">
                                  +{formatNumDe(amount)}
                                </strong>
                              </div>
                            );
                          })}
                        {Object.entries(pkg.heroShards || {}).map(([heroId, qty]) => (
                          <div key={`shards-${heroId}`} className="offers-reward-chip is-item">
                            <span className="offers-reward-dot" style={{ background: '#facc15' }} />
                            <span className="offers-reward-name">{t('offers.heroShards', { hero: getHeroDisplayShortName({ id: heroId }) })}</span>
                            <strong className="offers-reward-qty mono">{formatNumDe(qty)}×</strong>
                          </div>
                        ))}
                        {(pkg.items || []).map((item) => (
                          <div key={item.id} className="offers-reward-chip is-item">
                            <span className="offers-reward-dot" style={{ background: '#fbbf24' }} />
                            <span className="offers-reward-name">{item.label}</span>
                            <strong className="offers-reward-qty mono">
                              {formatNumDe(item.quantity)}×
                            </strong>
                          </div>
                        ))}
                      </div>

                      <div className="offers-card-footer">
                        <span className="offers-proto-hint">{t('offers.directCreditHint')}</span>
                        <button
                          type="button"
                          className={`offers-buy-btn${soldOut || !shopEnabled ? ' is-disabled' : ''}`}
                          disabled={soldOut || !shopEnabled}
                          onClick={() => {
                            setFeedback(null);
                            setConfirmPkg(pkg);
                          }}
                        >
                          {soldOut
                            ? t('offers.alreadyBought')
                            : !shopEnabled
                              ? t('offers.unavailable')
                              : SHOP_FREE ? t('offers.freeBtn') : t('offers.buyBtn', { price: pkg.priceLabel })}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Bestätigungsdialog / Prototyp-Testkauf */}
            {confirmPkg && (
              <div
                className="offers-confirm-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label={t('offers.confirmPurchaseAria')}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setConfirmPkg(null);
                }}
              >
                <div className="offers-confirm-dialog">
                  <div className="offers-confirm-head">
                    <span className="offers-confirm-kicker">{t('offers.confirmBadge')}</span>
                    <h3 className="offers-confirm-title">{confirmPkg.title}</h3>
                    <div className="offers-confirm-price mono">{SHOP_FREE ? t('offers.freeTag') : confirmPkg.priceLabel}</div>
                  </div>

                  <p className="offers-confirm-notice">{t('offers.confirmSub')}</p>

                  <div className="offers-confirm-summary">
                    {confirmPkg.unlocksSecondBuildQueue && (
                      <div className="offers-confirm-row">
                        <span>{t('offers.slot2Tag')}</span>
                        <strong className="mono" style={{ color: '#fbbf24' }}>
                          {t('offers.confirmPermanent')}
                        </strong>
                      </div>
                    )}
                    {confirmPkg.sapphires && confirmPkg.sapphires > 0 && (
                      <div className="offers-confirm-row">
                        <span>{t('offers.sapphires')}</span>
                        <strong className="mono" style={{ color: '#38bdf8' }}>
                          +{formatNumDe(confirmPkg.sapphires)}
                        </strong>
                      </div>
                    )}
                    {confirmPkg.resources &&
                      RESOURCE_DISPLAY.map((res) => {
                        const qty = confirmPkg.resources?.[res.key] || 0;
                        if (qty <= 0) return null;
                        return (
                          <div key={res.key} className="offers-confirm-row">
                            <span>{getResourceDisplayLabel(res.key)}</span>
                            <strong className="mono">+{formatNumDe(qty)}</strong>
                          </div>
                        );
                      })}
                    {Object.entries(confirmPkg.heroShards || {}).map(([heroId, qty]) => (
                      <div key={`shards-${heroId}`} className="offers-confirm-row">
                        <span>{t('offers.heroShards', { hero: getHeroDisplayShortName({ id: heroId }) })}</span>
                        <strong className="mono">{formatNumDe(qty)}×</strong>
                      </div>
                    ))}
                    {(confirmPkg.items || []).map((item) => (
                      <div key={item.id} className="offers-confirm-row">
                        <span>{item.label}</span>
                        <strong className="mono">{formatNumDe(item.quantity)}×</strong>
                      </div>
                    ))}
                  </div>

                  <div className="offers-confirm-meta mono">
                    <span>
                      {t('offers.limitMeta', { limit: confirmPkg.limitLabel })}
                    </span>
                    {confirmPkg.purchaseLimit !== null && (
                      <span>
                        {t('offers.purchasesMeta', {
                          bought: purchaseCounts[confirmPkg.id] || 0,
                          limit: confirmPkg.purchaseLimit,
                        })}
                      </span>
                    )}
                  </div>

                  <div className="offers-confirm-actions">
                    <button
                      type="button"
                      className="offers-confirm-cancel"
                      onClick={() => setConfirmPkg(null)}
                    >
                      {t('offers.cancelBtn')}
                    </button>
                    <button
                      type="button"
                      className="offers-confirm-submit"
                      onClick={handleConfirmPurchase}
                    >
                      {SHOP_FREE ? t('offers.freeBtn') : t('offers.buyNowBtn', { price: confirmPkg.priceLabel })}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );

  return createPortal(content, portalHost);
};
