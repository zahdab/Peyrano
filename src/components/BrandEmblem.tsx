import React from 'react';
import type { FestiveThemeId } from '../types';

interface BrandEmblemProps {
  logoUrl?: string;
  size?: number;
  className?: string;
  activeTheme?: FestiveThemeId;
}

const EmblemSeasonalTopper: React.FC<{ theme?: FestiveThemeId }> = ({ theme }) => {
  if (!theme || theme === 'classic') return null;

  switch (theme) {
    case 'christmas':
      // Plush crimson Santa hat with fluffy cream cuff & golden-white pom-pom perched on emblem
      return (
        <svg
          viewBox="0 0 64 46"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -top-3.5 -end-2.5 w-9 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)]"
        >
          {/* Main crimson cap sweeping gracefully to the right */}
          <path
            d="M12 31C15 16 28 7 42 10C48 11.4 53 16 55 23C49 20 43 19 36 22C29 25 23 29 12 31Z"
            fill="url(#santaRed)"
            stroke="#73161B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Subtle velvet highlight */}
          <path
            d="M21 20C26 14 34 11 42 13"
            stroke="#F47C7F"
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Fluffy cream fur cuff */}
          <rect
            x="8"
            y="27"
            width="36"
            height="8.5"
            rx="4.25"
            transform="rotate(-8 8 27)"
            fill="#FFFDF9"
            stroke="#E5DAC8"
            strokeWidth="1.1"
          />
          {/* Pom-pom */}
          <circle cx="55.5" cy="24.5" r="5" fill="#FFFDF9" stroke="#E5DAC8" strokeWidth="1.1" />
          <circle cx="54" cy="23" r="1.5" fill="#FFFFFF" />
          <defs>
            <linearGradient id="santaRed" x1="14" y1="10" x2="54" y2="28" gradientUnits="userSpaceOnUse">
              <stop stopColor="#C92A32" />
              <stop offset="1" stopColor="#8E1A20" />
            </linearGradient>
          </defs>
        </svg>
      );

    case 'ramadan':
      // Golden Crescent Moon & miniature twinkling star crowning the emblem
      return (
        <svg
          viewBox="0 0 48 40"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 -end-2 w-8 h-7 drop-shadow-[0_2px_6px_rgba(212,175,55,0.5)]"
        >
          <path
            d="M28 6a12 12 0 1 0 12 16.2A9.8 9.8 0 0 1 28 6Z"
            fill="url(#ramadanGold)"
            stroke="#7D5B1C"
            strokeWidth="1"
          />
          <path
            d="M35 8l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2L35 8Z"
            fill="#FDE8B0"
            className="animate-twinkle"
          />
          <defs>
            <linearGradient id="ramadanGold" x1="16" y1="6" x2="39" y2="29" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F9E3A1" />
              <stop offset="1" stopColor="#B8872E" />
            </linearGradient>
          </defs>
        </svg>
      );

    case 'easter':
      // Playful pastel bunny ears & tiny spring blossom tucked atop emblem
      return (
        <svg
          viewBox="0 0 56 36"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -top-4 inset-x-0 mx-auto w-9 h-6 drop-shadow-xs"
        >
          <ellipse cx="20" cy="17" rx="5.5" ry="13" transform="rotate(-14 20 17)" fill="#FFFBF5" stroke="#D9CBB8" strokeWidth="1.2" />
          <ellipse cx="20.5" cy="17.5" rx="2.6" ry="8.5" transform="rotate(-14 20.5 17.5)" fill="#F3C1C6" />
          <ellipse cx="36" cy="17" rx="5.5" ry="13" transform="rotate(14 36 17)" fill="#FFFBF5" stroke="#D9CBB8" strokeWidth="1.2" />
          <ellipse cx="35.5" cy="17.5" rx="2.6" ry="8.5" transform="rotate(14 35.5 17.5)" fill="#F3C1C6" />
          <circle cx="28" cy="27" r="3.2" fill="#84A98C" />
          <circle cx="28" cy="27" r="1.4" fill="#F8E29D" />
        </svg>
      );

    case 'eid_fitr':
      // Radiant 8-pointed emerald & gold Eid star crest
      return (
        <svg
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 -end-2 w-7 h-7 drop-shadow-[0_2px_6px_rgba(27,94,75,0.45)]"
        >
          <path
            d="M20 3l4.2 8.2 8.8-1.4-4.6 7.8 6.6 6.2-8.8 1.4-1.4 8.8-6.8-5.8-6.8 5.8-1.4-8.8-8.8-1.4 6.6-6.2-4.6-7.8 8.8 1.4L20 3Z"
            fill="url(#eidStar)"
            stroke="#15473A"
            strokeWidth="1.1"
          />
          <circle cx="20" cy="20" r="4" fill="#15473A" />
          <circle cx="20" cy="20" r="2" fill="#F7E7C4" />
          <defs>
            <linearGradient id="eidStar" x1="8" y1="6" x2="32" y2="34" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F5DC9B" />
              <stop offset="1" stopColor="#B88E38" />
            </linearGradient>
          </defs>
        </svg>
      );

    case 'eid_adha':
      // Regal desert-gold crescent crown
      return (
        <svg
          viewBox="0 0 48 34"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 inset-x-0 mx-auto w-8 h-6 drop-shadow-sm"
        >
          <path
            d="M8 26L13 11L24 19L35 11L40 26H8Z"
            fill="url(#adhaCrown)"
            stroke="#69421B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="13" cy="9" r="2.2" fill="#F8E2A8" />
          <circle cx="24" cy="14" r="2.5" fill="#F8E2A8" />
          <circle cx="35" cy="9" r="2.2" fill="#F8E2A8" />
          <defs>
            <linearGradient id="adhaCrown" x1="8" y1="10" x2="40" y2="26" gradientUnits="userSpaceOnUse">
              <stop stopColor="#E6BA6A" />
              <stop offset="1" stopColor="#9E6A32" />
            </linearGradient>
          </defs>
        </svg>
      );

    case 'valentine':
      // Twin ruby & rose-gold hearts perched on the corner
      return (
        <svg
          viewBox="0 0 44 38"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 -end-2 w-7 h-6 drop-shadow-[0_2px_4px_rgba(155,45,73,0.4)]"
        >
          <path
            d="M25 32s-10-6.2-12.2-12.2C11.2 15.2 14 11 18.4 11c2.7 0 4.9 1.5 6.6 3.7 1.7-2.2 3.9-3.7 6.6-3.7 4.4 0 7.2 4.2 5.6 8.8C35 25.8 25 32 25 32Z"
            fill="#C8284D"
            stroke="#73122A"
            strokeWidth="1.1"
          />
          <path
            d="M11 19s-4.6-2.9-5.6-5.7c-.7-2.1.6-4 2.6-4 1.3 0 2.3.7 3 1.7.7-1 1.7-1.7 3-1.7 2 0 3.3 1.9 2.6 4-1 2.8-5.6 5.7-5.6 5.7Z"
            fill="#F4A5B8"
          />
        </svg>
      );

    case 'mothers_day':
      // Delicate blush rose & golden leaf sprig crowning the emblem
      return (
        <svg
          viewBox="0 0 52 34"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 -end-2 w-8 h-6 drop-shadow-xs"
        >
          <path d="M10 24C16 17 24 15 32 18" stroke="#8CA683" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="17" cy="21" rx="5" ry="2.6" transform="rotate(-24 17 21)" fill="#8CA683" />
          <ellipse cx="38" cy="20" rx="5" ry="2.6" transform="rotate(24 38 20)" fill="#8CA683" />
          <circle cx="28" cy="15" r="7.5" fill="#D97A8F" stroke="#9B4559" strokeWidth="1" />
          <path
            d="M25 14c1.2-2.2 4.8-2.2 5.5 0 .7 2.2-1.8 4-3.8 3.2-1.6-.6-1.9-2.2-.8-3.1"
            stroke="#FDECEF"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      );

    default:
      return null;
  }
};

export const BrandEmblem: React.FC<BrandEmblemProps> = ({
  logoUrl,
  size = 40,
  className = '',
  activeTheme,
}) => {
  return (
    <div className={`relative inline-flex shrink-0 ${className}`} style={{ width: size, height: size }}>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt="Peyrano Chocolate Factory"
          style={{ width: size, height: size }}
          className="rounded-full object-cover ring-1 ring-[#967D59]/40 shadow-sm shrink-0"
        />
      ) : (
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Peyrano Emblem"
          className="shrink-0"
        >
          <circle cx="32" cy="32" r="30.5" fill="#241610" stroke="#B79A6B" strokeWidth="1.8" />
          <circle
            cx="32"
            cy="32"
            r="26.5"
            stroke="#B79A6B"
            strokeOpacity="0.45"
            strokeWidth="0.9"
            strokeDasharray="2 2"
          />
          <path
            d="M23 44V20H33.5C38.8 20 42.5 23 42.5 27.6C42.5 32.3 38.8 35.2 33.5 35.2H27.4V44H23ZM27.4 31.6H33.1C36.1 31.6 38 30.1 38 27.6C38 25.2 36.1 23.6 33.1 23.6H27.4V31.6Z"
            fill="#E5CFA6"
          />
          <path d="M18 49.5H46" stroke="#B79A6B" strokeOpacity="0.65" strokeWidth="0.9" />
          <text
            x="32"
            y="55.5"
            textAnchor="middle"
            fill="#C9AE7E"
            fontSize="5.8"
            fontWeight="600"
            letterSpacing="1.8"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            1996
          </text>
        </svg>
      )}
      <EmblemSeasonalTopper theme={activeTheme} />
    </div>
  );
};
