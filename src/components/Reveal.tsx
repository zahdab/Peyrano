import React, { useEffect, useRef, useState } from 'react';

interface RevealProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}

export const Reveal: React.FC<RevealProps> = ({ children, delayMs = 0, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: '180px 0px', threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${Math.min(delayMs, 360)}ms` }}
      className={`transition-all duration-700 ease-out will-change-transform ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-6 scale-[0.985]'
      } ${className}`}
    >
      {children}
    </div>
  );
};

export const CardSkeleton: React.FC<{ aspect?: string }> = ({ aspect = 'aspect-[4/3]' }) => (
  <div className="atelier-card rounded-2xl overflow-hidden flex flex-col">
    <div className={`${aspect} w-full atelier-shimmer`} />
    <div className="p-4 space-y-2.5">
      <div className="h-4 w-3/4 rounded-md atelier-shimmer" />
      <div className="h-3 w-full rounded-md atelier-shimmer" />
      <div className="h-8 w-full rounded-xl atelier-shimmer mt-2" />
    </div>
  </div>
);
