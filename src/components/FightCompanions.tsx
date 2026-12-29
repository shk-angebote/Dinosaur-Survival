/** Begleiter und ihre Ausrüstung im Kampfbericht (Postfach, geteilter Bericht, Rallye). */
import React from 'react';
import { companionReportHtml } from '../game/companionStore';
import type { CompanionReport, MailCompanion } from '../shared/companionReport';
import { useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';

/** Die gleiche Karte wie im Jagdbericht. companionReportHtml prüft die Daten und setzt nur eigene Texte ein. */
export const CompanionCard: React.FC<{ companion?: CompanionReport }> = ({ companion }) => (
  <div className="companion-card" dangerouslySetInnerHTML={{ __html: companionReportHtml(companion) }} />
);

export const FightCompanions: React.FC<{ list: readonly MailCompanion[] }> = ({ list }) => {
  const { t } = useI18n();
  if (list.length === 0) return null;
  return (
    <section className="fight-companions">
      <h4>{tm('Begleiter')}</h4>
      {(['attacker', 'defender'] as const).map((side) => {
        const own = list.filter((c) => c?.side === side);
        return own.length > 0 && (
          <div key={side} className={`is-${side}`}>
            <h5>{side === 'attacker' ? t('report.roleAttacker', undefined, 'Angreifer') : t('report.roleDefender', undefined, 'Verteidiger')}</h5>
            {own.map((c, i) => (
              <div key={i}>
                <span className="fight-companion-owner" data-no-i18n>{String(c.name)}</span>
                <CompanionCard companion={c} />
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
};
