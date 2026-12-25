import React, { useEffect, useState } from 'react';
import type { LeftDrawerQueuesSnapshot } from '../game/gameRuntime';
import { tm } from '../shared/mailI18n';

type Mission = NonNullable<LeftDrawerQueuesSnapshot['mission']>;

interface MissionBarProps {
  visible: boolean;
  mission: Mission | null | undefined;
  onOpenBuilding: (buildingId: string) => void;
  onOpenResearch: () => void;
  onOpenBarracks: (troopType: 'slinger' | 'clubman' | 'dinorider') => void;
  onOpenWorldMap: () => void;
  onOpenAlliance: () => void;
}

const HIDE_KEY = 'ashvale_missions_hidden_v1';

/** Aus dem deutschen Text mit eingesetzter Zahl wird wieder ein übersetzbarer Text. tm() erkennt {num}-Muster selbst. */
const missionText = (m: Mission) => tm(m.text);

/**
 * "Nächstes Ziel": zeigt immer genau ein Einsteiger-Ziel. Ein Tipp führt zum passenden Gebäude oder Fenster.
 * Der Fortschritt wird aus dem Spielstand berechnet (src/shared/missionRules.ts), hier wird nichts gespeichert
 * außer dem Wunsch, die Leiste auszublenden.
 */
export const MissionBar: React.FC<MissionBarProps> = ({ visible, mission, onOpenBuilding, onOpenResearch, onOpenBarracks, onOpenWorldMap, onOpenAlliance }) => {
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(HIDE_KEY, hidden ? '1' : '0');
    } catch {
      /* ignorieren */
    }
  }, [hidden]);

  if (!visible || hidden || !mission) return null;

  const go = () => {
    const t = mission.target;
    if (t.kind === 'building') onOpenBuilding(t.buildingId);
    else if (t.kind === 'research') onOpenResearch();
    else if (t.kind === 'train') onOpenBarracks(t.troopType);
    else if (t.kind === 'worldmap') onOpenWorldMap();
    else if (t.kind === 'alliance') onOpenAlliance();
  };

  return (
    <div
      className="mission-bar fixed top-[92px] z-[60] pointer-events-none"
      style={{ left: 'max(8px, calc(50% - 205px))', width: 'min(calc(100vw - 104px), 270px)' }}
      aria-label={tm('Nächstes Ziel')}
    >
      <div className="pointer-events-auto flex items-stretch gap-1.5 rounded-xl border border-amber-500/50 bg-gradient-to-b from-[#2a1d12]/95 to-[#17100b]/95 shadow-[0_4px_14px_rgba(0,0,0,0.55)]">
        <button type="button" onClick={go} className="flex-1 min-w-0 text-left px-3 py-1.5">
          <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-400">
            {`${tm('Nächstes Ziel')} · ${mission.index + 1}/${mission.total}`}
          </span>
          <span className="block text-[13px] font-semibold leading-snug text-amber-50">{missionText(mission)}</span>
        </button>
        <button
          type="button"
          onClick={() => setHidden(true)}
          title={tm('Ziele ausblenden')}
          aria-label={tm('Ziele ausblenden')}
          className="px-2.5 text-amber-300/70 hover:text-amber-200 text-base leading-none"
        >
          ×
        </button>
      </div>
    </div>
  );
};
