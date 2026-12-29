import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Gift,
  Home,
  Info,
  LayoutGrid,
  Mail,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  User,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { computeCartSubtotalUsd, computeCartWeightGrams, formatUsd, formatWeight } from '../utils/calculations';
import { BrandEmblem } from './BrandEmblem';
import { HeaderFestiveOverlay } from './HeaderFestiveOverlay';

interface NavbarProps {
  onOpenCart: () => void;
}

const NAV_LINKS = [
  { path: '/', en: 'Boutique', ar: 'الرئيسية' },
  { path: '/build-box', en: 'Build a Box', ar: 'صمّم علبتك' },
  { path: '/catalog', en: 'Catalog', ar: 'الكتالوج' },
  { path: '/about', en: 'About Us', ar: 'من نحن' },
  { path: '/contact', en: 'Contact', ar: 'اتصل بنا' },
];

export const Navbar: React.FC<NavbarProps> = ({ onOpenCart }) => {
  const { data, lang, toggleLang, colorMode, toggleColorMode, cart, currentUser } = useStore();
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);
  const location = useLocation();
  const navigate = useNavigate();
  const totalItems = cart.reduce((acc, item) => acc + (item.type === 'unit_bar' ? item.quantity : 1), 0);
  const totalGrams = computeCartWeightGrams(cart);
  const subtotalUsd = computeCartSubtotalUsd(cart);
  const showPrices = data.settings.showPrices;
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isBuildBoxRoute = location.pathname.startsWith('/build-box');
  const showFloatingMobileCheckout =
    !catalogOnly && totalItems > 0 && !isAdminRoute && !isBuildBoxRoute;
  const visibleNavLinks = catalogOnly
    ? NAV_LINKS.filter((item) => item.path !== '/build-box')
    : NAV_LINKS.filter((item) => item.path !== '/catalog');

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <>
      <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[var(--bg-surface)]/92 border-b border-[var(--border-subtle)] overflow-visible">
        <HeaderFestiveOverlay theme={data.settings.activeTheme} />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 min-h-[54px] flex items-center justify-between gap-3">
          {/* Brand Identity (Start) */}
          <Link
            to="/"
            className="flex items-center gap-2 text-start group shrink-0"
          >
            <BrandEmblem
              logoUrl={data.settings.siteMedia.logoUrl}
              size={34}
              activeTheme={data.settings.activeTheme}
            />
            <div className="leading-tight">
              <span className="block font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition">
                {lang === 'ar' ? 'بيرانو' : 'Peyrano'}
              </span>
              <span className="hidden xl:block text-[9px] uppercase tracking-[0.2em] text-[var(--ink-muted)] font-semibold">
                {lang === 'ar' ? 'بيروت · منذ 1996' : 'Beirut · Est. 1996'}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation (Center — Clean Customer Routes Only) */}
          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1 flex-wrap justify-center">
            {visibleNavLinks.map((item) => {
              const active = isActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`px-3 py-1.5 rounded-full text-xs lg:text-[13px] font-medium transition ${
                    active
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-soft)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {lang === 'ar' ? item.ar : item.en}
                </Link>
              );
            })}
          </nav>

          {/* Actions (End) — Search (Catalogue Mode), Account, Theme Mode, EN/AR + Cart badge */}
          <div className="flex items-center gap-1.5 shrink-0">
            {catalogOnly && (
              <button
                type="button"
                onClick={() => navigate('/catalog')}
                aria-label={lang === 'ar' ? 'بحث في الكتالوج' : 'Search catalog'}
                className="hidden sm:inline-flex items-center justify-center p-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}

            <Link
              to="/account"
              aria-label={lang === 'ar' ? 'حسابي وتتبع الطلبات' : 'My Account & Orders'}
              title={
                currentUser
                  ? `${currentUser.name} — ${lang === 'ar' ? 'طلباتي' : 'My Orders'}`
                  : lang === 'ar'
                    ? 'حسابي وتتبع الطلبات'
                    : 'Sign In / Track Orders'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-semibold transition ${
                isActive('/account')
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] border-[var(--ink-primary)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent)]'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline max-w-[90px] truncate">
                {currentUser
                  ? currentUser.name.split(' ')[0]
                  : lang === 'ar'
                    ? 'حسابي'
                    : 'Account'}
              </span>
              {currentUser && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              )}
            </Link>

            <button
              type="button"
              onClick={toggleColorMode}
              aria-label={
                colorMode === 'dark'
                  ? lang === 'ar'
                    ? 'التبديل إلى الوضع الفاتح'
                    : 'Switch to light mode'
                  : lang === 'ar'
                    ? 'التبديل إلى الوضع الداكن'
                    : 'Switch to dark mode'
              }
              title={colorMode === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="inline-flex items-center justify-center p-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
            >
              {colorMode === 'dark' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleLang}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              {lang === 'en' ? 'عربي' : 'EN'}
            </button>

            {catalogOnly ? (
              <Link
                to="/catalog"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/35 text-[var(--ink-primary)] text-xs font-bold"
              >
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">
                  {lang === 'ar' ? 'وضع الكتالوج' : 'Catalogue'}
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onOpenCart}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full transition cursor-pointer ${
                  totalItems > 0
                    ? 'bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] font-extrabold shadow-md shadow-[#A6722E]/30 ring-1 ring-[#F4DBA4]/60'
                    : 'bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:bg-[var(--accent)] hover:text-[#170D08] shadow-xs'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline text-xs font-bold">
                  {totalGrams > 0
                    ? `${formatWeight(totalGrams, lang)}${showPrices ? ` · ${formatUsd(subtotalUsd)}` : ''}`
                    : lang === 'ar'
                      ? 'السلة'
                      : 'Cart'}
                </span>
                {totalItems > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded-full text-[10px] font-black bg-[#170D08] text-[#FAF4EC]">
                    {totalItems}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* FLOATING THUMB-ZONE MOBILE CHECKOUT BAR (Visible whenever cart has items) */}
      {showFloatingMobileCheckout && (
        <div className="md:hidden fixed bottom-[66px] inset-x-3 z-40 animate-card-in">
          <button
            type="button"
            onClick={onOpenCart}
            className="w-full px-4 py-3 rounded-2xl bg-gradient-to-r from-[#180E09] via-[#26160F] to-[#180E09] text-[#FAF4EC] border border-[#D9AA5C]/65 shadow-[0_10px_28px_rgba(23,13,8,0.45)] flex items-center justify-between gap-3 active:scale-[0.985] transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#D9AA5C] text-[#170D08] font-black text-xs flex items-center justify-center shrink-0">
                {totalItems}
              </span>
              <div className="text-start min-w-0">
                <span className="block text-xs font-extrabold text-[#FAF4EC] truncate">
                  {formatWeight(totalGrams, lang)}
                  {showPrices ? ` · ${formatUsd(subtotalUsd)}` : ''}
                </span>
                <span className="block text-[10px] text-[#E5C282] truncate">
                  {lang === 'ar' ? 'جاهز لإتمام الطلب' : 'Ready in your cart'}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] text-xs font-black shrink-0 shadow-sm">
              <span>{lang === 'ar' ? 'إتمام الطلب' : 'Checkout'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation (3 clean tabs in E-Shop Mode; 4 tabs in Catalogue Mode) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-elevated)]/96 backdrop-blur-md border-t border-[var(--border-subtle)] shadow-[0_-8px_24px_rgba(36,22,16,0.12)]">
        <div
          className={`grid ${catalogOnly ? 'grid-cols-4' : 'grid-cols-3'} gap-1 px-2 ${
            isBuildBoxRoute ? 'py-1' : 'py-2'
          }`}
        >
          <Link
            to="/"
            className={`flex flex-col items-center justify-center rounded-xl font-semibold transition ${
              isBuildBoxRoute ? 'gap-0.5 py-1 px-1 text-[10px]' : 'gap-1 py-1.5 px-1 text-[11px]'
            } ${
              isActive('/') ? 'text-[var(--accent)] bg-[var(--accent-soft)]/70' : 'text-[var(--ink-muted)]'
            }`}
          >
            <Home className={isBuildBoxRoute ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
            <span className="leading-tight text-center">{lang === 'ar' ? 'الرئيسية' : 'Home'}</span>
          </Link>

          {!catalogOnly && (
            <Link
              to="/build-box"
              className={`flex flex-col items-center justify-center rounded-xl font-extrabold transition ${
                isBuildBoxRoute ? 'gap-0.5 py-1 px-1 text-[10px]' : 'gap-1 py-1.5 px-1 text-[11px]'
              } ${
                isActive('/build-box')
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-sm'
                  : 'bg-gradient-to-r from-[#C89B4F] to-[#DFB975] text-[#170D08] shadow-sm ring-1 ring-[#F4DBA4]/60'
              }`}
            >
              <Gift className={isBuildBoxRoute ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
              <span className="leading-tight text-center">{lang === 'ar' ? 'صمّم علبة' : 'Build Box'}</span>
            </Link>
          )}

          {catalogOnly && (
            <Link
              to="/catalog"
              className={`flex flex-col items-center justify-center rounded-xl font-semibold transition ${
                isBuildBoxRoute ? 'gap-0.5 py-1 px-1 text-[10px]' : 'gap-1 py-1.5 px-1 text-[11px]'
              } ${
                isActive('/catalog')
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]/70'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              <LayoutGrid className={isBuildBoxRoute ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
              <span className="leading-tight text-center">{lang === 'ar' ? 'الكتالوج' : 'Catalog'}</span>
            </Link>
          )}

          {catalogOnly ? (
            <>
              <Link
                to="/about"
                className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition ${
                  isActive('/about')
                    ? 'text-[var(--accent)] bg-[var(--accent-soft)]/70'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <Info className="w-5 h-5 shrink-0" />
                <span className="leading-tight text-center">{lang === 'ar' ? 'من نحن' : 'About'}</span>
              </Link>
              <Link
                to="/contact"
                className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition ${
                  isActive('/contact')
                    ? 'text-[var(--accent)] bg-[var(--accent-soft)]/70'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <Mail className="w-5 h-5 shrink-0" />
                <span className="leading-tight text-center">{lang === 'ar' ? 'اتصل بنا' : 'Contact'}</span>
              </Link>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenCart}
              className={`relative flex flex-col items-center justify-center rounded-xl font-bold transition cursor-pointer ${
                isBuildBoxRoute ? 'gap-0.5 py-1 px-1 text-[10px]' : 'gap-1 py-1.5 px-1 text-[11px]'
              } ${
                totalItems > 0
                  ? 'bg-emerald-600/15 text-emerald-700 ring-1 ring-emerald-500/40'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              <div className="relative">
                <ShoppingBag className={isBuildBoxRoute ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
                {totalItems > 0 && (
                  <span className="absolute -top-1.5 -end-2.5 min-w-[16px] px-1 rounded-full text-[9px] font-black bg-emerald-600 text-white text-center shadow-xs">
                    {totalItems}
                  </span>
                )}
              </div>
              <span className="leading-tight text-center">
                {totalItems > 0 ? (lang === 'ar' ? 'الدفع' : 'Checkout') : lang === 'ar' ? 'السلة' : 'Cart'}
              </span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
};
