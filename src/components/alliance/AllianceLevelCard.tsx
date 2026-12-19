import React from 'react';
import { useI18n } from '../../shared/i18n';
import {
  ALLIANCE_EP_SOURCES,
  ALLIANCE_MAX_LEVEL,
  allianceLevelBonuses,
  allianceLevelProgress,
  type AllianceLevelBonuses,
} from '../../shared/allianceLevel';

/** Die Boni als Textzeilen; Werte von 0 werden weggelassen. */
function bonusLines(b: AllianceLevelBonuses, t: (key: string, params?: Record<string, string | number>) => string): string[] {
  const lines: string[] = [];
  if (b.memberSlots > 0) lines.push(t('ali.lvl.bMembers', { n: b.memberSlots }));
  if (b.warehouseCapacityPct > 0) lines.push(t('ali.lvl.bWarehouse', { n: b.warehouseCapacityPct }));
  if (b.extraTotems > 0) lines.push(t('ali.lvl.bTotems', { n: b.extraTotems }));
  if (b.territoryRadius > 0) lines.push(t('ali.lvl.bTerritory', { n: b.territoryRadius }));
  if (b.memberBonusPct > 0) lines.push(t('ali.lvl.bProd', { n: b.memberBonusPct }));
  return lines;
}

/** Zusätzliche Boni des nächsten Levels gegenüber dem aktuellen (nur der Unterschied). */
function nextStepBonuses(level: number): AllianceLevelBonuses {
  const cur = allianceLevelBonuses(level);
  const next = allianceLevelBonuses(level + 1);
  return {
    memberSlots: next.memberSlots - cur.memberSlots,
    warehouseCapacityPct: next.warehouseCapacityPct - cur.warehouseCapacityPct,
    extraTotems: next.extraTotems - cur.extraTotems,
    territoryRadius: next.territoryRadius - cur.territoryRadius,
    memberBonusPct: next.memberBonusPct - cur.memberBonusPct,
  };
}

export function AllianceLevelCard({ ep }: { ep: number | undefined }) {
  const { t } = useI18n();
  const total = Math.max(0, Math.floor(Number(ep) || 0));
  const p = allianceLevelProgress(total);
  const now = bonusLines(allianceLevelBonuses(p.level), t);
  const next = p.level < ALLIANCE_MAX_LEVEL ? bonusLines(nextStepBonuses(p.level), t) : [];
  const num = (n: number) => n.toLocaleString();
  const pct = Math.round(p.ratio * 100);

  return (
    <div className="ali-section ali-level-card">
      <div className="ali-section-head">
        <h3 className="ali-section-title">{t('ali.lvl.title')}</h3>
        <span className="ali-level-badge mono">{t('ali.lvl.level', { level: p.level })}</span>
      </div>

      <div className="ali-level-progress">
        <div
          className="alidash-wh-bar ali-level-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={t('ali.lvl.title')}
        >
          <div className="alidash-wh-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="ali-level-numbers mono">
          <span>{p.maxed ? t('ali.lvl.max') : t('ali.lvl.progress', { cur: num(p.epIntoLevel), need: num(p.epForLevel) })}</span>
          <span>{t('ali.lvl.total', { ep: num(total) })}</span>
        </div>
      </div>

      <div className="ali-level-cols">
        <div className="ali-level-col">
          <strong className="ali-level-sub">{t('ali.lvl.bonusTitle')}</strong>
          {now.length > 0 ? (
            <ul className="ali-level-list">
              {now.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="ali-level-note">{t('ali.lvl.bNone')}</p>
          )}
          {next.length > 0 && (
            <>
              <strong className="ali-level-sub">{t('ali.lvl.nextTitle')}</strong>
              <ul className="ali-level-list is-next">
                {next.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="ali-level-col">
          <strong className="ali-level-sub">{t('ali.lvl.howTitle')}</strong>
          <ul className="ali-level-list">
            <li>{t('ali.lvl.srcDonate')}</li>
            <li>{t('ali.lvl.srcResearch', { n: num(ALLIANCE_EP_SOURCES.research.unitEp) })}</li>
            <li>{t('ali.lvl.srcBuild', { n: num(ALLIANCE_EP_SOURCES.structure.unitEp) })}</li>
            <li>{t('ali.lvl.srcBoss', { n: num(ALLIANCE_EP_SOURCES.boss.unitEp) })}</li>
            <li>{t('ali.lvl.srcVolcano', { n: num(ALLIANCE_EP_SOURCES.volcano.unitEp) })}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
