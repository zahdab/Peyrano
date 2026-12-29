import React, { useEffect, useRef, useState } from 'react';
import { BrandEmblem } from './BrandEmblem';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = '',
  loading = 'lazy',
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setFailed(false);
    // If browser already cached the image, mark loaded immediately
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#2B1C14] via-[#3E281C] to-[#241610] text-[#E8D5B7] p-4 text-center ${className}`}
      >
        <BrandEmblem size={42} className="opacity-90 mb-2" />
        <span className="font-display text-xs tracking-widest uppercase opacity-80">Peyrano</span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Warm luxury shimmer placeholder until image paints */}
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 atelier-shimmer flex items-center justify-center"
        >
          <div className="w-8 h-8 rounded-full border border-[#967D59]/25 bg-white/40" />
        </div>
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={loading}
        fetchPriority={loading === 'eager' ? 'high' : undefined}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${className} transition-opacity duration-300 ease-out ${
          loaded || loading === 'eager' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};
