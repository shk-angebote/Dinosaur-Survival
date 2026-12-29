import React, { useEffect, useState } from 'react';
import { COMPANIONS_EVENT, companionRowHtml, currentCompanion, type CompanionUse } from '../game/companionStore';
import type { CompanionMarchDTO } from '../shared/companionRules';

/** Der im Stall gewählte Begleiter; das Fenster zeichnet sich neu, wenn sich die Wahl oder der Stand ändert. */
export function useCompanion(): CompanionMarchDTO | undefined {
  const [, redraw] = useState(0);
  useEffect(() => {
    const onChange = () => redraw((n) => n + 1);
    window.addEventListener(COMPANIONS_EVENT, onChange);
    return () => window.removeEventListener(COMPANIONS_EVENT, onChange);
  }, []);
  return currentCompanion();
}

/** Dieselbe Zeile wie in den Fenstern der Weltkarte (companionStore.ts, dort steht auch der Klick). */
export const CompanionRow: React.FC<{ use: CompanionUse }> = ({ use }) => {
  useCompanion();
  const html = companionRowHtml(use);
  return html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : null;
};
