import React from 'react';
import { Gift, Home, LayoutGrid, Search, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { computeCartWeightGrams, formatWeight } from '../utils/calculations';
import { BrandEmblem } from './BrandEmblem';
import { HeaderFestiveOverlay } from './HeaderFestiveOverlay';

export type ActivePage = 'home' | 'builder' | 'catalog' | 'about' | 'contact' | 'admin';

interface NavbarProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  onOpenCart: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activePage, onNavigate, onOpenCart }) => {
  const { data, lang, toggleLang, cart } = useStore();
  const totalItems = cart.reduce((acc, item) => acc + (item.type === 'unit_bar' ? item.quantity : 1), 0);
  const totalGrams = computeCartWeightGrams(cart);

  return (
    <>
      <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[var(--bg-surface)]/92 border-b border-[var(--border-subtle)] overflow-visible">
        <HeaderFestiveOverlay theme={data.settings.activeTheme} />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 min-h-[64px] flex items-center justify-between gap-3">
          {/* Brand Identity (Start) */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-start group cursor-pointer shrink-0"
          >
            <BrandEmblem
              logoUrl={data.settings.siteMedia.logoUrl}
              size={40}
              activeTheme={data.settings.activeTheme}
            />
            <div className="leading-tight">
              <span className="block font-display text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition">
                {lang === 'ar' ? 'بيرانو' : 'Peyrano'}
              </span>
              <span className="hidden xl:block text-[10px] uppercase tracking-[0.22em] text-[var(--ink-muted)] font-semibold">
                {lang === 'ar' ? 'مصنع الشوكولا · منذ 1996' : 'Chocolate Factory · Est. 1996'}
              </span>
            </div>
          </button>

          {/* Desktop Navigation (Center — Single sleek row) */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-1.5 flex-wrap justify-center">
            {[
              { id: 'home' as const, en: 'Boutique', ar: 'الرئيسية' },
              { id: 'builder' as const, en: 'Build a Box', ar: 'صمّم علبتك' },
              { id: 'catalog' as const, en: 'Catalog', ar: 'الكتالوج' },
              { id: 'about' as const, en: 'About Us', ar: 'من نحن' },
              { id: 'contact' as const, en: 'Contact', ar: 'اتصل بنا' },
            ].map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`px-3 py-2 rounded-full text-xs lg:text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--ink-primary)] text-[#FAF6F0] shadow-sm'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {lang === 'ar' ? item.ar : item.en}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs lg:text-sm font-medium transition cursor-pointer ${
                activePage === 'admin'
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              {lang === 'ar' ? 'الإدارة' : 'Admin'}
            </button>
          </nav>

          {/* Actions (End) — Mobile stays compact: EN/AR + Cart badge */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              aria-label={lang === 'ar' ? 'بحث في الكتالوج' : 'Search catalog'}
              className="hidden sm:inline-flex items-center justify-center p-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink-primary)] transition cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="px-3 py-2 rounded-full text-xs sm:text-sm font-semibold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              {lang === 'en' ? 'عربي' : 'EN'}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--ink-primary)] text-[#FAF6F0] hover:bg-[var(--ink-secondary)] transition shadow-sm cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-semibold">
                {totalGrams > 0
                  ? formatWeight(totalGrams, lang)
                  : lang === 'ar'
                    ? 'السلة'
                    : 'Cart'}
              </span>
              {totalItems > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent)] text-white">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Fixed 4-Tab Fluid Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-elevated)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] shadow-[0_-8px_24px_rgba(36,22,16,0.08)]">
        <div className="grid grid-cols-4 gap-1 px-2 py-2">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
              activePage === 'home' ? 'text-[var(--accent)] bg-[var(--accent-soft)]/70' : 'text-[var(--ink-muted)]'
            }`}
          >
            <Home className="w-5 h-5 shrink-0" />
            <span className="leading-tight text-center">{lang === 'ar' ? 'الرئيسية' : 'Home'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('builder')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
              activePage === 'builder' ? 'text-[var(--accent)] bg-[var(--accent-soft)]/70' : 'text-[var(--ink-muted)]'
            }`}
          >
            <Gift className="w-5 h-5 shrink-0" />
            <span className="leading-tight text-center">{lang === 'ar' ? 'صمّم علبة' : 'Build Box'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold text-[var(--ink-muted)] transition cursor-pointer"
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5 shrink-0" />
              {totalItems > 0 && (
                <span className="absolute -top-1.5 -end-2.5 min-w-[18px] px-1 rounded-full text-[10px] font-bold bg-[var(--accent)] text-white text-center">
                  {totalItems}
                </span>
              )}
            </div>
            <span className="leading-tight text-center">{lang === 'ar' ? 'السلة' : 'Cart'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(activePage === 'admin' ? 'catalog' : 'admin')}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
              activePage === 'admin' ? 'text-[var(--accent)] bg-[var(--accent-soft)]/70' : 'text-[var(--ink-muted)]'
            }`}
          >
            {activePage === 'admin' ? (
              <LayoutGrid className="w-5 h-5 shrink-0" />
            ) : (
              <ShieldCheck className="w-5 h-5 shrink-0" />
            )}
            <span className="leading-tight text-center">
              {activePage === 'admin'
                ? lang === 'ar'
                  ? 'الكتالوج'
                  : 'Catalog'
                : lang === 'ar'
                  ? 'الإدارة'
                  : 'Admin'}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
