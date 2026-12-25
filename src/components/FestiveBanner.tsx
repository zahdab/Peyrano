import React from 'react';
import { useStore } from '../context/StoreContext';
import { FESTIVE_THEMES } from '../styles/themes';
import type { FestiveThemeId } from '../types';
import { tLoc } from '../utils/calculations';

const BANNER_GRADIENTS: Record<FestiveThemeId, string> = {
  classic: 'linear-gradient(90deg, #241610, #3A251B, #241610)',
  christmas: 'linear-gradient(90deg, #163829 0%, #204E3A 35%, #6B1D23 70%, #163829 100%)',
  ramadan: 'linear-gradient(90deg, #121D36 0%, #1E2E52 50%, #121D36 100%)',
  easter: 'linear-gradient(90deg, #375442 0%, #52735B 50%, #375442 100%)',
  eid_fitr: 'linear-gradient(90deg, #103D31 0%, #1C5D4B 50%, #103D31 100%)',
  eid_adha: 'linear-gradient(90deg, #382113 0%, #613A20 50%, #382113 100%)',
  valentine: 'linear-gradient(90deg, #5B1427 0%, #8C223E 50%, #5B1427 100%)',
  mothers_day: 'linear-gradient(90deg, #653340 0%, #8E4B5C 50%, #653340 100%)',
};

const FestiveMotif: React.FC<{ theme: FestiveThemeId }> = ({ theme }) => {
  switch (theme) {
    case 'ramadan':
    case 'eid_fitr':
    case 'eid_adha':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0 text-[#F5D78E]">
          <path
            d="M15.5 3.5a8.5 8.5 0 1 0 5 14.9A7 7 0 0 1 15.5 3.5Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M18.5 6.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z" fill="currentColor" />
        </svg>
      );
    case 'christmas':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0 text-[#F5E7C8]">
          <path
            d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.2" fill="#E6C27A" />
        </svg>
      );
    case 'valentine':
    case 'mothers_day':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0 text-[#FFD0DC]">
          <path
            d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.8 4.8 7.2 4.8c2 0 3.7 1.1 4.8 2.8 1.1-1.7 2.8-2.8 4.8-2.8 3.4 0 5.6 3.2 4.4 6.5-1.7 4.5-9.2 9.2-9.2 9.2Z"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'easter':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0 text-[#F4E3B2]">
          <path d="M12 3c-3.8 0-7 5.5-7 10.5A7 7 0 0 0 19 13.5C19 8.5 15.8 3 12 3Z" stroke="currentColor" strokeWidth="1.7" />
          <path d="M6.2 12.5c2 1.2 3.9 1.2 5.8 0 1.9-1.2 3.8-1.2 5.8 0" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    default:
      return null;
  }
};

export const FestiveBanner: React.FC = () => {
  const { data, lang } = useStore();
  const themeId = data.settings.activeTheme;
  if (themeId === 'classic') return null;

  const theme = FESTIVE_THEMES[themeId];
  const customText = tLoc(data.settings.customFestiveBanner, lang).trim();
  const displayText = customText || tLoc(theme.ribbonText, lang);

  return (
    <div
      style={{ background: BANNER_GRADIENTS[themeId], color: 'var(--banner-ink)' }}
      className="relative w-full py-2.5 px-4 text-center border-b border-white/15 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-2.5 text-xs sm:text-sm font-semibold tracking-wide">
        <FestiveMotif theme={themeId} />
        <span>{displayText}</span>
        <FestiveMotif theme={themeId} />
      </div>
    </div>
  );
};
