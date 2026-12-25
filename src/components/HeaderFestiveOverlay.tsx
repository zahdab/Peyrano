import React from 'react';
import type { FestiveThemeId } from '../types';

interface HeaderFestiveOverlayProps {
  theme: FestiveThemeId;
}

const SNOWFLAKES = [
  { left: '4%', size: 11, dur: '6.2s', delay: '0s' },
  { left: '12%', size: 8, dur: '7.4s', delay: '1.2s' },
  { left: '21%', size: 13, dur: '5.8s', delay: '0.5s' },
  { left: '31%', size: 9, dur: '6.8s', delay: '2.1s' },
  { left: '42%', size: 12, dur: '7.1s', delay: '0.8s' },
  { left: '53%', size: 8, dur: '5.5s', delay: '1.7s' },
  { left: '64%', size: 13, dur: '6.6s', delay: '0.3s' },
  { left: '74%', size: 9, dur: '7.3s', delay: '2.4s' },
  { left: '84%', size: 12, dur: '6.0s', delay: '1.0s' },
  { left: '93%', size: 10, dur: '6.9s', delay: '1.8s' },
];

const PARTICLES = [
  { left: '7%', dur: '5.4s', delay: '0s' },
  { left: '19%', dur: '6.2s', delay: '1.1s' },
  { left: '34%', dur: '5.8s', delay: '2.0s' },
  { left: '51%', dur: '6.6s', delay: '0.6s' },
  { left: '68%', dur: '5.9s', delay: '1.6s' },
  { left: '82%', dur: '6.4s', delay: '0.9s' },
  { left: '94%', dur: '5.5s', delay: '2.2s' },
];

export const HeaderFestiveOverlay: React.FC<HeaderFestiveOverlayProps> = ({ theme }) => {
  if (theme === 'classic') return null;

  // CHRISTMAS: Soft falling snowflakes + frosted scalloped snow trim along the bottom of the header
  if (theme === 'christmas') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        {/* Subtle frosty winter tint */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#EBF4F8]/45 via-transparent to-[#FFFFFF]/55" />

        {/* Gently falling SVG snowflakes */}
        {SNOWFLAKES.map((flake, i) => (
          <svg
            key={i}
            width={flake.size}
            height={flake.size}
            viewBox="0 0 24 24"
            fill="none"
            style={
              {
                left: flake.left,
                '--dur': flake.dur,
                '--delay': flake.delay,
              } as React.CSSProperties
            }
            className="absolute -top-3 text-[#7BA7BC] animate-snow"
          >
            <path
              d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" />
          </svg>
        ))}

        {/* Frosted snowdrift lace resting neatly along the header's bottom border */}
        <svg
          viewBox="0 0 1200 22"
          preserveAspectRatio="none"
          className="absolute bottom-0 inset-x-0 w-full h-3.5 text-white drop-shadow-[0_1px_2px_rgba(123,167,188,0.28)]"
        >
          <path
            d="M0,22 L0,11 Q45,2 90,11 T180,10 T270,12 T360,8 T450,12 T540,9 T630,13 T720,8 T810,12 T900,9 T990,12 T1080,8 T1200,11 L1200,22 Z"
            fill="currentColor"
          />
        </svg>
      </div>
    );
  }

  // RAMADAN: Hanging golden Fanous lanterns gently swaying from both ends + twinkling stars
  if (theme === 'ramadan') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        <div className="absolute inset-0 bg-gradient-to-r from-[#17233E]/10 via-transparent to-[#17233E]/10" />
        {[
          { left: '16%', h: 38, dur: '4.4s', delay: '0s' },
          { left: '84%', h: 42, dur: '4.9s', delay: '0.7s' },
          { left: '26%', h: 28, dur: '3.9s', delay: '1.2s' },
          { left: '74%', h: 30, dur: '4.2s', delay: '0.4s' },
        ].map((l, i) => (
          <div
            key={i}
            style={
              {
                left: l.left,
                '--dur': l.dur,
                '--delay': l.delay,
              } as React.CSSProperties
            }
            className="hidden sm:block absolute top-0 animate-sway opacity-80"
          >
            <svg width="20" height={l.h} viewBox="0 0 24 46" fill="none">
              <line x1="12" y1="0" x2="12" y2="14" stroke="#B3893E" strokeWidth="1.3" />
              <path
                d="M12 14L17 19L16 33L12 38L8 33L7 19L12 14Z"
                fill="url(#lanternGlow)"
                stroke="#9C7125"
                strokeWidth="1.2"
              />
              <circle cx="12" cy="25" r="2.8" fill="#FFF7D6" className="animate-twinkle" />
              <defs>
                <linearGradient id="lanternGlow" x1="12" y1="14" x2="12" y2="38" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#F5D78E" />
                  <stop offset="1" stopColor="#B8872E" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        ))}
        {/* Subtle twinkling golden stars */}
        {['9%', '38%', '62%', '91%'].map((left, idx) => (
          <svg
            key={idx}
            width="10"
            height="10"
            viewBox="0 0 20 20"
            style={{ left, top: idx % 2 === 0 ? '18%' : '60%', '--delay': `${idx * 0.6}s` } as React.CSSProperties}
            className="absolute text-[#C79A43] animate-twinkle"
          >
            <path d="M10 1l2 6.5L18.5 10 12 12l-2 6.5L8 12 1.5 10 8 7.5 10 1Z" fill="currentColor" />
          </svg>
        ))}
      </div>
    );
  }

  // EID AL-FITR & EID AL-ADHA: Twinkling gilded crescent stars & subtle festive sparkle
  if (theme === 'eid_fitr' || theme === 'eid_adha') {
    const starColor = theme === 'eid_fitr' ? '#1B5E4B' : '#9E6A32';
    const goldColor = '#C99B3E';
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === 'eid_fitr'
                ? 'linear-gradient(90deg, rgba(27,94,75,0.08), transparent 30%, transparent 70%, rgba(27,94,75,0.08))'
                : 'linear-gradient(90deg, rgba(158,106,50,0.09), transparent 30%, transparent 70%, rgba(158,106,50,0.09))',
          }}
        />
        {PARTICLES.map((p, i) => (
          <svg
            key={i}
            width={i % 2 === 0 ? 12 : 9}
            height={i % 2 === 0 ? 12 : 9}
            viewBox="0 0 24 24"
            style={
              {
                left: p.left,
                top: `${16 + (i % 3) * 22}%`,
                '--dur': `${2.4 + (i % 3) * 0.7}s`,
                '--delay': p.delay,
              } as React.CSSProperties
            }
            className="absolute animate-twinkle"
          >
            <path
              d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z"
              fill={i % 2 === 0 ? goldColor : starColor}
              fillOpacity="0.65"
            />
          </svg>
        ))}
      </div>
    );
  }

  // VALENTINE'S DAY: Softly rising ruby & blush hearts
  if (theme === 'valentine') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        <div className="absolute inset-0 bg-gradient-to-r from-[#9B2D49]/8 via-transparent to-[#9B2D49]/8" />
        {PARTICLES.map((p, i) => (
          <svg
            key={i}
            width={i % 2 === 0 ? 12 : 9}
            height={i % 2 === 0 ? 12 : 9}
            viewBox="0 0 24 24"
            style={
              {
                left: p.left,
                '--dur': p.dur,
                '--delay': p.delay,
              } as React.CSSProperties
            }
            className="absolute top-0 animate-float-up"
          >
            <path
              d="M12 21s-7.5-4.7-9.2-9.2C1.6 8.5 3.8 5.2 7.2 5.2c2 0 3.7 1.1 4.8 2.8 1.1-1.7 2.8-2.8 4.8-2.8 3.4 0 5.6 3.3 4.4 6.6-1.7 4.5-9.2 9.2-9.2 9.2Z"
              fill={i % 2 === 0 ? '#C83B5E' : '#E7A1B3'}
              fillOpacity="0.55"
            />
          </svg>
        ))}
      </div>
    );
  }

  // MOTHER'S DAY & EASTER: Drifting blush rose petals / spring pastel blossoms
  const isEaster = theme === 'easter';
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-0">
      <div
        className="absolute inset-0"
        style={{
          background: isEaster
            ? 'linear-gradient(90deg, rgba(93,128,102,0.08), transparent 35%, transparent 65%, rgba(93,128,102,0.08))'
            : 'linear-gradient(90deg, rgba(166,93,109,0.08), transparent 35%, transparent 65%, rgba(166,93,109,0.08))',
        }}
      />
      {PARTICLES.map((p, i) => (
        <svg
          key={i}
          width="13"
          height="13"
          viewBox="0 0 24 24"
          style={
            {
              left: p.left,
              '--dur': p.dur,
              '--delay': p.delay,
            } as React.CSSProperties
          }
          className="absolute -top-2 animate-petal"
        >
          {isEaster ? (
            <ellipse
              cx="12"
              cy="12"
              rx="6"
              ry="8"
              fill={i % 3 === 0 ? '#8AB094' : i % 3 === 1 ? '#F2C97D' : '#EAB4C0'}
              fillOpacity="0.55"
            />
          ) : (
            <path
              d="M12 4C16 4 20 8 18 14C16 19 11 21 8 19C5 17 5 11 8 7C9.5 5 10.8 4 12 4Z"
              fill={i % 2 === 0 ? '#D98296' : '#F3C6D0'}
              fillOpacity="0.55"
            />
          )}
        </svg>
      ))}
    </div>
  );
};
