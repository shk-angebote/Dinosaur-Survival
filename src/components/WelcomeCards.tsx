import React, { useState } from 'react';
import { tm } from '../shared/mailI18n';

interface WelcomeCardsProps {
  /** Spiel ist gestartet und der Spieler hat das Signalfeuer noch nicht gebaut (neuer Stamm). */
  visible: boolean;
}

const SEEN_KEY = 'ashvale_welcome_seen_v1';

const CARDS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Willkommen bei Ashvale Tribes',
    body: 'Du führst einen Stamm der Urzeit. Dein Dorf liegt am Großen Signalfeuer. Es hält die Glut am Leben und schaltet mit jeder Stufe neue Gebäude und Funktionen frei.',
  },
  {
    title: 'Rohstoffe und Bewohner',
    body: 'Fleisch, Holz, Stein und Fell brauchst du zum Bauen. Jagdhütte, Holzfäller und Steinbruch liefern sie, wenn Bewohner dort arbeiten. Wohnhütten schaffen Platz für mehr Bewohner.',
  },
  {
    title: 'Dein erstes Ziel',
    body: 'Oben im Dorf zeigt dir die Leiste „Nächstes Ziel“ immer den nächsten Schritt. Tippe darauf, und du kommst direkt zum richtigen Gebäude.',
  },
];

const wasSeen = (): boolean => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
};

/** Drei kurze Erklär-Karten beim allerersten Start eines neuen Stammes. Erscheint nur einmal pro Gerät. */
export const WelcomeCards: React.FC<WelcomeCardsProps> = ({ visible }) => {
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState<boolean>(wasSeen);
  if (!visible || seen) return null;

  const finish = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignorieren */
    }
    setSeen(true);
  };
  const card = CARDS[step];
  const last = step === CARDS.length - 1;

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label={tm(card.title)}>
      <div className="w-[min(92vw,360px)] rounded-2xl border border-amber-500/60 bg-gradient-to-b from-[#2a1d12] to-[#17100b] p-5 shadow-2xl">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400">{`${step + 1}/${CARDS.length}`}</p>
        <h2 className="mt-1 text-lg font-extrabold text-amber-100">{tm(card.title)}</h2>
        <p className="mt-2 text-sm leading-relaxed text-amber-50/90">{tm(card.body)}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button type="button" onClick={finish} className="text-xs text-amber-300/70 hover:text-amber-200">
            {tm('Überspringen')}
          </button>
          <button
            type="button"
            onClick={() => (last ? finish() : setStep(step + 1))}
            className="rounded-lg bg-gradient-to-b from-orange-500 to-orange-700 px-5 py-2 text-sm font-extrabold text-white shadow"
          >
            {last ? tm("Los geht's") : tm('Weiter')}
          </button>
        </div>
      </div>
    </div>
  );
};
