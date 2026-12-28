import React, { useEffect, useState } from 'react';

interface VolcanoTroopSliderProps {
  value: number;
  max: number;
  label: string;
  /** Wird erst beim Loslassen gerufen, damit nicht jede Zwischenstufe gespeichert wird. */
  onCommit: (value: number) => void;
  /** Zahl neben dem Regler, während er bewegt wird (null = losgelassen). */
  onPreview: (value: number | null) => void;
}

export function VolcanoTroopSlider({ value, max, label, onCommit, onPreview }: VolcanoTroopSliderProps) {
  const [draft, setDraft] = useState<number | null>(null);
  useEffect(() => setDraft(null), [value]);
  const commit = () => {
    if (draft === null) return;
    if (draft !== value) onCommit(draft);
    setDraft(null);
    onPreview(null);
  };
  return (
    <input
      type="range"
      className="barracks-qty-slider volc-troop-slider"
      min={0}
      max={Math.max(1, max)}
      step={1}
      value={draft ?? value}
      disabled={max <= 0}
      aria-label={label}
      onChange={(e) => { const n = Number(e.target.value); setDraft(n); onPreview(n); }}
      onPointerUp={commit}
      onKeyUp={commit}
      onBlur={commit}
    />
  );
}
