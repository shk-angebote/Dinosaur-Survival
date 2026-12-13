/**
 * Allianz-Wappen (Symbol in Allianzfarbe) und die Auswahl dafür.
 */
import React from 'react';
import { ALLIANCE_EMBLEM_COLORS, ALLIANCE_EMBLEM_SYMBOLS, emblemPath, sanitizeEmblemSymbol } from '../../shared/allianceConfig';
import { useI18n } from '../../shared/i18n';

export const AllianceEmblem: React.FC<{ symbol?: string; size?: number }> = ({ symbol, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={emblemPath(symbol)} />
  </svg>
);

interface EmblemPickerProps {
  symbol?: string;
  color: string;
  onSymbolChange: (symbol: string) => void;
  onColorChange: (color: string) => void;
}

export const EmblemPicker: React.FC<EmblemPickerProps> = ({ symbol, color, onSymbolChange, onColorChange }) => {
  const { t } = useI18n();
  const active = sanitizeEmblemSymbol(symbol);
  return (
    <>
      <div className="ali-field">
        <span>{t('emblem.symbolLabel')}</span>
        <div className="ali-symbol-row" style={{ '--ali-swatch': color } as React.CSSProperties}>
          {ALLIANCE_EMBLEM_SYMBOLS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`ali-symbol-btn${active === s.id ? ' active' : ''}`}
              aria-pressed={active === s.id}
              aria-label={t(`emblem.${s.id}`)}
              title={t(`emblem.${s.id}`)}
              onClick={() => onSymbolChange(s.id)}
            >
              <AllianceEmblem symbol={s.id} size={22} />
            </button>
          ))}
        </div>
      </div>

      <div className="ali-field">
        <span>{t('ali.dash.colorLabel')}</span>
        <div className="ali-color-row">
          {ALLIANCE_EMBLEM_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`ali-color-btn${color === c.hex ? ' active' : ''}`}
              style={{ '--ali-swatch': c.hex } as React.CSSProperties}
              onClick={() => onColorChange(c.hex)}
            >
              <span className="ali-color-dot" />
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
};
