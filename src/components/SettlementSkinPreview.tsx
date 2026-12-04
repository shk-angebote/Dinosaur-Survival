import React, { useEffect, useState } from 'react';
import { renderGlbThumbnailDataUrl } from '../services/buildingModelLoader';
import type { SettlementSkinId } from '../shared/settlementSkins';

interface SettlementSkinPreviewProps {
  skinId: SettlementSkinId;
  modelUrl: string;
  name: string;
  accentHex: string;
}

export const SettlementSkinPreview: React.FC<SettlementSkinPreviewProps> = ({
  skinId,
  modelUrl,
  name,
  accentHex,
}) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setThumbUrl(null);
    void renderGlbThumbnailDataUrl(modelUrl).then((url) => {
      if (!cancelled && url) {
        setThumbUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [modelUrl]);

  const bgGradient =
    skinId === 'lavatown'
      ? 'radial-gradient(circle at 50% 48%, rgba(249,115,22,0.22), rgba(20,12,10,0.96) 74%)'
      : skinId === 'ghosttown'
      ? 'radial-gradient(circle at 50% 48%, rgba(167,139,250,0.22), rgba(14,13,22,0.96) 74%)'
      : 'radial-gradient(circle at 50% 48%, rgba(56,189,248,0.22), rgba(11,16,24,0.96) 74%)';

  return (
    <div
      className="relative mb-3 flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border border-stone-800/90 p-2"
      style={{ background: bgGradient }}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={name}
          className="h-full w-auto max-w-full object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.85)]"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <svg
            width="64"
            height="64"
            viewBox="0 0 96 96"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="48"
              cy="48"
              r="40"
              fill="rgba(20,16,14,0.85)"
              stroke={accentHex}
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            <path
              d="M24 64 L36 38 L48 26 L60 38 L72 64 Z"
              fill="rgba(36,30,26,0.95)"
              stroke={accentHex}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M42 64 V48 H54 V64"
              fill={accentHex}
              fillOpacity="0.28"
              stroke={accentHex}
              strokeWidth="1.6"
            />
            <circle cx="48" cy="36" r="4" fill={accentHex} />
          </svg>
          <span className="text-[11px] font-semibold text-stone-300">
            {name} · 3D
          </span>
        </div>
      )}
    </div>
  );
};
