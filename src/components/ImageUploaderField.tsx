import React, { useRef, useState } from 'react';
import { Link2, RotateCcw, Upload } from 'lucide-react';
import { compressImageFile } from '../utils/calculations';
import { SmartImage } from './SmartImage';

interface ImageUploaderFieldProps {
  label: string;
  value: string;
  defaultValue?: string;
  onChange: (nextUrl: string) => void;
  lang: 'en' | 'ar';
}

export const ImageUploaderField: React.FC<ImageUploaderFieldProps> = ({
  label,
  value,
  defaultValue,
  onChange,
  lang,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [showUrl, setShowUrl] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageFile(file, 800, 0.82);
      onChange(compressed);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[var(--bg-soft)]/70 border border-[var(--border-subtle)]">
        <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 border border-[var(--border-subtle)] bg-white">
          <SmartImage src={value} alt={label} className="w-full h-full object-cover" />
        </div>
        <div className="flex-1 min-w-[180px] space-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--ink-primary)] text-[#FAF6F0] hover:opacity-90 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {busy
                ? lang === 'ar'
                  ? 'جاري الضغط...'
                  : 'Compressing...'
                : lang === 'ar'
                  ? 'رفع صورة'
                  : 'Upload Photo'}
            </button>
            <button
              type="button"
              onClick={() => setShowUrl((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              {lang === 'ar' ? 'رابط' : 'URL'}
            </button>
            {defaultValue !== undefined && value !== defaultValue && (
              <button
                type="button"
                onClick={() => onChange(defaultValue)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-red-700 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {lang === 'ar' ? 'استعادة الافتراضي' : 'Reset'}
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={handleFile}
            className="hidden"
          />
          {showUrl && (
            <input
              type="url"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
            />
          )}
        </div>
      </div>
    </div>
  );
};
