import React, { useEffect, useState } from 'react';
import { COMPANIONS_EVENT, companionRowHtml, currentCompanion, type CompanionPick } from '../game/companionStore';
import type { CompanionUse } from '../shared/companionRules';

/** Begleiter dieser Unternehmung; das Fenster zeichnet sich neu, wenn sich die Auswahl oder der Stand ändert. */
export function useCompanion(use: CompanionUse | null): CompanionPick | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    const onChange = () => redraw((n) => n + 1);
    window.addEventListener(COMPANIONS_EVENT, onChange);
    return () => window.removeEventListener(COMPANIONS_EVENT, onChange);
  }, []);
  return use ? currentCompanion(use) : null;
}

/** Dieselbe Auswahlzeile wie in den Fenstern der Weltkarte (companionStore.ts, dort stehen auch die Klicks). */
export const CompanionRow: React.FC<{ use: CompanionUse }> = ({ use }) => {
  useCompanion(use);
  const html = companionRowHtml(use);
  return html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : null;
};
