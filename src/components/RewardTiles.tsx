/** Belohnung als Reihe von Kacheln: Bild, Menge und, für Vorleser und beim Draufzeigen, der Name. */
import React from 'react';
import { HUD_ICONS } from '../game/hudIcons';
import { itemIcon, itemName } from '../game/itemArt';
import { ALLIANCE_RESOURCE_LABELS } from '../shared/allianceConfig';
import { useI18n } from '../shared/i18n';
import { tm } from '../shared/mailI18n';

const RES = [['meat', 'meat'], ['wood', 'wood'], ['stone', 'stone'], ['fur', 'pelt']] as const;
const TONES: Record<string, string> = { dodoEssence: 'orange', goldenBones: 'orange', companionTicket: 'orange', companionFragment: 'purple', heroXp: 'blue' };

export const RewardTiles: React.FC<{ resources?: Partial<Record<'meat' | 'wood' | 'stone' | 'fur', number>>; items?: Record<string, number> }> = ({ resources = {}, items = {} }) => {
  const { lang } = useI18n();
  const short = (n: number) => (n < 10_000 ? n.toLocaleString(lang) : n.toLocaleString(lang, { notation: 'compact', maximumFractionDigits: 1 }));
  const tile = (id: string, tone: string, name: string, svg: string, n: number) => n > 0 && (
    <li key={id} className={`rt is-${tone}`} title={name} aria-label={`${n.toLocaleString(lang)} ${name}`}>
      <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      <b aria-hidden="true">{short(n)}</b>
    </li>
  );
  return (
    <ul className="rts">
      {Object.entries(items).map(([id, n]) => tile(id, TONES[id] ?? 'green', tm(itemName(id)), itemIcon(id), n))}
      {RES.map(([k, icon]) => tile(k, 'grey', tm(ALLIANCE_RESOURCE_LABELS[k]), `<svg viewBox="0 0 24 24">${HUD_ICONS[icon]}</svg>`, resources[k] ?? 0))}
    </ul>
  );
};
