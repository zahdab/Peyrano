import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Shield,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import { buildWhatsappUrl, formatUsd, formatWeight, tLoc } from '../utils/calculations';
import { Reveal } from './Reveal';
import { SmartImage } from './SmartImage';

interface StorefrontProps {
  onStartBoxBuilder: (subcategoryId?: string, weightKg?: number) => void;
  onOpenFullCatalog: (subcategoryId?: string) => void;
  onOpenAbout: () => void;
  onOpenContact: () => void;
}

const FEATURED_COLLECTION_IDS = [
  'sub-belgian',
  'sub-peyrano',
  'sub-transparent',
  'sub-verdi',
  'sub-dates',
  'sub-ashta',
];

const QUICK_WEIGHTS = [
  { kg: 0.5, en: '0.5 kg', ar: '0.5 كغ' },
  { kg: 1, en: '1 kg', ar: '1 كغ' },
  { kg: 1.5, en: '1.5 kg', ar: '1.5 كغ' },
  { kg: 2, en: '2 kg', ar: '2 كغ' },
];

export const Storefront: React.FC<StorefrontProps> = ({
  onStartBoxBuilder,
  onOpenFullCatalog,
  onOpenAbout,
  onOpenContact,
}) => {
  const { data, lang, cart, updateUnitBarQuantity } = useStore();
  const [showAllCollections, setShowAllCollections] = useState(false);
  const [selectedMainCat, setSelectedMainCat] = useState<string>('all');
  const [unitTab, setUnitTab] = useState<'bars' | 'plates'>('bars');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;
  const showPrices = data.settings.showPrices;
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  const boxCategories = useMemo(
    () =>
      data.categories
        .filter((c) => c.id !== 'cat-bars-plates')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [data.categories],
  );

  const allBoxSubcategories = useMemo(
    () =>
      data.subcategories
        .filter((s) => s.defaultSellingMode === 'box_filling')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [data.subcategories],
  );

  const featuredCollections = useMemo(() => {
    const picked = FEATURED_COLLECTION_IDS.map((id) =>
      allBoxSubcategories.find((s) => s.id === id),
    ).filter((s): s is NonNullable<typeof s> => Boolean(s));
    return picked.length >= 6 ? picked : allBoxSubcategories.slice(0, 6);
  }, [allBoxSubcategories]);

  const filteredAllCollections = useMemo(() => {
    if (selectedMainCat === 'all') return allBoxSubcategories;
    return allBoxSubcategories.filter((s) => s.categoryId === selectedMainCat);
  }, [allBoxSubcategories, selectedMainCat]);

  const productCountBySub = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of data.products) {
      if (p.status !== 'inactive') map[p.subcategoryId] = (map[p.subcategoryId] || 0) + 1;
    }
    return map;
  }, [data.products]);

  const barProducts = useMemo(
    () =>
      data.products.filter(
        (p) =>
          p.sellingMode === 'unit_bar' &&
          p.subcategoryId === 'sub-bars' &&
          p.status !== 'inactive',
      ),
    [data.products],
  );

  const plateProducts = useMemo(
    () =>
      data.products.filter(
        (p) =>
          p.sellingMode === 'unit_bar' &&
          p.subcategoryId === 'sub-plates' &&
          p.status !== 'inactive',
      ),
    [data.products],
  );

  const displayedUnitItems =
    unitTab === 'bars' ? barProducts.slice(0, 8) : plateProducts.slice(0, 8);

  const getCartQty = (product: Product) => {
    const variant = selectedVariants[product.id] || product.variants?.[0] || '';
    const found = cart.find(
      (item) =>
        item.type === 'unit_bar' &&
        item.productId === product.id &&
        (item.variant || '') === variant,
    );
    return found && found.type === 'unit_bar' ? found.quantity : 0;
  };

  const wholesaleWhatsapp = buildWhatsappUrl(
    data.settings.whatsappNumber,
    lang === 'ar'
      ? 'مرحباً مصنع بيرانو للشوكولا، أرغب بالاستفسار عن طلبات الجملة، المناسبات، أو التصنيع الخاص (Private Label).'
      : 'Hello Peyrano Chocolate Factory, I would like to inquire about Wholesale, Corporate Events, or Private Label chocolate orders.',
  );

  return (
    <div className="pb-16 md:pb-0">
      {/* =================================================================== */}
      {/* 1. EDITORIAL SPLIT HERO — MOBILE-FIRST ABOVE-THE-FOLD VISUAL HERO   */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-7 pb-5 sm:pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-7 lg:gap-10 items-center">
          {/* Editorial Copy Column (Below visual hero on mobile, Left on desktop) */}
          <div className="lg:col-span-5 order-2 lg:order-1 space-y-3 sm:space-y-5 animate-card-in">
            <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--accent)]">
              <span className="w-6 sm:w-8 h-[2px] bg-[var(--accent)]" />
              <span>
                {lang === 'ar'
                  ? 'دار بيرانو · بيروت منذ 1996'
                  : 'Beirut Maison · Est. 1996'}
              </span>
            </div>

            <h1 className="font-display text-[1.95rem] sm:text-5xl lg:text-[3.45rem] font-semibold tracking-tight leading-[1.04] text-[var(--ink-primary)]">
              {lang === 'ar' ? (
                <>
                  فنّ الشوكولا{' '}
                  <span className="sm:block font-normal text-[var(--accent)] sm:mt-1">
                    من قلب بيروت
                  </span>
                </>
              ) : (
                <>
                  Beirut’s Art of{' '}
                  <span className="italic font-normal text-[var(--accent)] sm:block">
                    Fine Chocolate
                  </span>
                </>
              )}
            </h1>

            <p className="text-[13px] sm:text-[15px] text-[var(--ink-secondary)] leading-relaxed max-w-md">
              {catalogOnly
                ? lang === 'ar'
                  ? 'تصفح أكثر من 215 صنفاً حرفياً من الكوفرتور البلجيكي والملبن والتمور الفاخرة — متوفرة في صالة عرض الطيونة، بيروت.'
                  : 'Explore 215 handcrafted creations — Belgian couverture, Lebanese malban, stuffed dates & celebration platters at our Beirut atelier.'
                : lang === 'ar'
                  ? 'صمّم علبتك الخاصة بوزن القطعة الفعلي من أكثر من 215 صنفاً — كوفرتور بلجيكي، ملبن، وتمور فاخرة.'
                  : 'Compose a bespoke box by real piece weight from 215 handcrafted creations — Belgian couverture, Lebanese malban & stuffed dates.'}
            </p>

            {/* Primary CTA + Crisp Secondary Link */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-5 pt-1">
              <button
                type="button"
                onClick={() => (catalogOnly ? onOpenFullCatalog() : onStartBoxBuilder())}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] text-sm sm:text-[15px] font-extrabold tracking-wide transition shadow-lg shadow-[#A6722E]/30 ring-1 ring-[#F4DBA4]/60 active:scale-[0.98] cursor-pointer"
              >
                <span>
                  {catalogOnly
                    ? lang === 'ar'
                      ? 'تصفح الكتالوج الكامل'
                      : 'Explore Full Catalogue'
                    : lang === 'ar'
                      ? 'صمّم علبتك الخاصة الآن'
                      : 'Build Your Custom Box'}
                </span>
                <ArrowIcon className="w-4 h-4 shrink-0" />
              </button>

              {catalogOnly ? (
                <button
                  type="button"
                  onClick={onOpenContact}
                  className="inline-flex items-center justify-center sm:justify-start gap-1.5 py-2 sm:py-0 text-xs sm:text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] border-b-0 sm:border-b-2 border-[var(--accent)]/60 hover:border-[var(--accent)] sm:pb-0.5 transition cursor-pointer"
                >
                  <span>{lang === 'ar' ? 'زيارة صالة العرض / تواصل معنا' : 'Showroom & Contact'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenFullCatalog()}
                  className="inline-flex items-center justify-center sm:justify-start gap-1.5 py-2 sm:py-0 text-xs sm:text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] border-b-0 sm:border-b-2 border-[var(--accent)]/60 hover:border-[var(--accent)] sm:pb-0.5 transition cursor-pointer"
                >
                  <span>
                    {lang === 'ar'
                      ? `تصفح الكتالوج الكامل (${data.products.length})`
                      : `Browse All ${data.products.length} Creations`}
                  </span>
                </button>
              )}
            </div>

            {/* Compact Single-Line Metrics on Mobile; Architectural 3-Col Strip on Tablet/Desktop */}
            <p className="sm:hidden text-[11px] font-medium text-[var(--ink-muted)] pt-1 flex items-center gap-2">
              <strong className="text-[var(--ink-primary)]">1996</strong>
              <span>·</span>
              <strong className="text-[var(--ink-primary)]">{data.products.length}</strong>{' '}
              {lang === 'ar' ? 'صنفاً' : 'Creations'}
              <span>·</span>
              <strong className="text-[var(--accent)]">
                {lang === 'ar' ? 'وزن القطعة الفعلي' : 'Real Piece Weight'}
              </strong>
            </p>

            <div className="hidden sm:grid pt-5 border-t border-[var(--border-subtle)] grid-cols-3 gap-4 max-w-md">
              <div>
                <p className="font-display text-2xl sm:text-[1.7rem] font-semibold text-[var(--ink-primary)]">
                  1996
                </p>
                <p className="text-[11px] font-medium text-[var(--ink-muted)] mt-0.5">
                  {lang === 'ar' ? 'تأسيس بيروت' : 'Beirut Atelier'}
                </p>
              </div>
              <div className="border-s border-[var(--border-subtle)] ps-4">
                <p className="font-display text-2xl sm:text-[1.7rem] font-semibold text-[var(--ink-primary)]">
                  {data.products.length}
                </p>
                <p className="text-[11px] font-medium text-[var(--ink-muted)] mt-0.5">
                  {lang === 'ar' ? 'صنفاً حرفياً' : 'House Creations'}
                </p>
              </div>
              <div className="border-s border-[var(--border-subtle)] ps-4">
                <p className="font-display text-2xl sm:text-[1.7rem] font-semibold text-[var(--accent)]">
                  ~100g
                </p>
                <p className="text-[11px] font-medium text-[var(--ink-muted)] mt-0.5">
                  {lang === 'ar' ? 'وزن القطعة الفعلي' : 'Real Piece Mix'}
                </p>
              </div>
            </div>
          </div>

          {/* Asymmetric 3-Frame Hero Visual (First & Compact Above-the-Fold on Mobile, Right on Desktop) */}
          <div className="lg:col-span-7 order-1 lg:order-2 grid grid-cols-12 grid-rows-2 gap-2.5 sm:gap-4 h-[210px] sm:h-[340px] lg:h-[520px]">
            <button
              type="button"
              onClick={() => onStartBoxBuilder('sub-belgian')}
              className="col-span-7 row-span-2 min-w-0 min-h-0 group relative rounded-2xl overflow-hidden bg-[#1D120D] ring-1 ring-black/15 shadow-xl shadow-black/12 text-start cursor-pointer"
            >
              <SmartImage
                src="/media/ChatGPT_Image_Jan_22_2026_05_26_05_AM_1776b6.webp"
                alt="Peyrano Signature Champagne Ribbon Chocolate Arrangement"
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-700"
              />
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 bg-gradient-to-t from-[#120A06]/90 via-[#120A06]/40 to-transparent">
                <span className="text-[10px] uppercase tracking-[0.22em] text-[#E8C584] font-bold">
                  {lang === 'ar' ? 'تشكيلة الهدايا' : 'Signature Gifting'}
                </span>
                <p className="text-sm sm:text-base font-semibold text-white mt-0.5">
                  {lang === 'ar' ? 'صمّم علبتك بالشريط الفاخر' : 'Ribbon Keepsake Boxes'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onStartBoxBuilder('sub-belgian')}
              className="col-span-5 row-span-1 min-w-0 min-h-0 group relative rounded-2xl overflow-hidden bg-[#1D120D] ring-1 ring-black/15 shadow-lg shadow-black/10 text-start cursor-pointer"
            >
              <SmartImage
                src="/media/ChatGPT_Image_Apr_25_2026_06_43_23_AM_8d1b9e.webp"
                alt="Belgian Couverture Pralines with Roasted Nuts"
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-700"
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-[#120A06]/85 via-[#120A06]/25 to-transparent">
                <p className="text-xs sm:text-sm font-semibold text-white">
                  {lang === 'ar' ? 'البلجيكي الفاخر' : 'Belgian Couverture'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onStartBoxBuilder('sub-transparent')}
              className="col-span-5 row-span-1 min-w-0 min-h-0 group relative rounded-2xl overflow-hidden bg-[#1D120D] ring-1 ring-black/15 shadow-lg shadow-black/10 text-start cursor-pointer"
            >
              <SmartImage
                src="/media/ch_aef72a.webp"
                alt="Handcrafted Open-Faced Nut and Rose Petal Chocolates"
                loading="eager"
                className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-700"
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-[#120A06]/85 via-[#120A06]/25 to-transparent">
                <p className="text-xs sm:text-sm font-semibold text-white">
                  {lang === 'ar' ? 'الشوكولا المكشوفة' : 'Artisan Jewels'}
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. HIGH-CONTRAST DEEP CACAO BAR (QUICK-START OR CATALOGUE BANNER)   */}
      {/* =================================================================== */}
      <section className="bg-[#180E09] text-[#FAF4EC] border-y border-[#D9AA5C]/30 shadow-md">
        {catalogOnly ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D9AA5C]/20 border border-[#D9AA5C]/45 text-[11px] font-bold uppercase tracking-wider text-[#E5C282]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'وضع الكتالوج للعرض فقط' : 'Showroom Catalogue Mode'}</span>
              </span>
              <span className="text-xs sm:text-sm text-[#FAF4EC]/90">
                {lang === 'ar'
                  ? 'الطلب الإلكتروني متوقف حالياً — تصفح الكتالوج الكامل وتفضل بزيارتنا في الطيونة، بيروت.'
                  : 'Online ordering is paused — browse all creations online and visit our Tayyouneh, Beirut showroom or inquire via WhatsApp.'}
              </span>
            </div>

            <a
              href={buildWhatsappUrl(
                data.settings.whatsappNumber,
                'Hello Peyrano Chocolate Factory, I am browsing your catalogue and would like to inquire.',
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] text-xs font-bold shrink-0 self-start md:self-auto transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'واتساب صالة العرض' : 'WhatsApp Showroom'}</span>
            </a>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#E5C282]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'ابدأ علبتك بالوزن:' : 'Quick-Start Box:'}</span>
              </span>
              <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-2">
                {QUICK_WEIGHTS.map((w) => (
                  <button
                    key={w.kg}
                    type="button"
                    onClick={() => onStartBoxBuilder(undefined, w.kg)}
                    className="px-3 sm:px-4 py-2 sm:py-1.5 rounded-full text-xs font-bold text-[#FAF4EC] bg-white/12 hover:bg-[#D9AA5C] hover:text-[#170D08] border border-[#D9AA5C]/35 hover:border-[#D9AA5C] transition cursor-pointer text-center"
                  >
                    {lang === 'ar' ? w.ar : w.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#DFCFC0]/85">
              <span>{lang === 'ar' ? 'ويش موني أو عند الاستلام' : 'Whish Money & Cash'}</span>
              <span className="text-[#D9AA5C]">·</span>
              <span>{lang === 'ar' ? 'توصيل لكافة لبنان' : 'Lebanon Delivery'}</span>
              <span className="text-[#D9AA5C]">·</span>
              <span>{lang === 'ar' ? 'استلام مجاني من الطيونة' : 'Free Tayyouneh Pickup'}</span>
            </div>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* 3. CURATED SIGNATURE COLLECTIONS (HIGH-CONTRAST EDITORIAL BENTO)    */}
      {/* =================================================================== */}
      <section id="collections" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-10">
        <Reveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
            <div className="space-y-1.5 max-w-xl">
              <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--accent)]">
                {lang === 'ar' ? 'التشكيلات المختارة' : 'Signature Collections'}
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)] tracking-tight">
                {lang === 'ar' ? 'اختر نكهاتك بالـ 100 غرام' : 'Curated by the 100g'}
              </h2>
            </div>

            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => setShowAllCollections((v) => !v)}
                className="text-xs sm:text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] border-b-2 border-[var(--ink-primary)]/30 hover:border-[var(--accent)] pb-0.5 transition cursor-pointer"
              >
                {showAllCollections
                  ? lang === 'ar'
                    ? 'عرض المختارات فقط'
                    : 'Show Curated 6'
                  : lang === 'ar'
                    ? `عرض جميع التشكيلات (${allBoxSubcategories.length})`
                    : `Explore All ${allBoxSubcategories.length} Collections`}
              </button>

              <button
                type="button"
                onClick={() => onStartBoxBuilder()}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--accent)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              >
                <span>{lang === 'ar' ? 'امزج بحرية' : 'Mix Freely'}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </Reveal>

        {!showAllCollections ? (
          /* Asymmetric 6-Tile Editorial Bento Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-6 sm:gap-7">
            {featuredCollections.map((sub, idx) => {
              const count = productCountBySub[sub.id] || 0;
              const isWide = idx === 0 || idx === 3;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onStartBoxBuilder(sub.id)}
                  style={{ animationDelay: `${idx * 60}ms` }}
                  className={`group animate-card-in text-start flex flex-col gap-3 cursor-pointer ${
                    isWide ? 'lg:col-span-6' : 'lg:col-span-3'
                  }`}
                >
                  <div
                    className={`w-full overflow-hidden rounded-2xl bg-[var(--bg-soft)] ring-1 ring-[var(--border-subtle)] group-hover:ring-[var(--accent)] shadow-sm group-hover:shadow-lg transition duration-500 ${
                      isWide ? 'aspect-[16/10]' : 'aspect-[4/5]'
                    }`}
                  >
                    <SmartImage
                      src={sub.imageUrl}
                      alt={tLoc(sub.name, lang)}
                      className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-700"
                    />
                  </div>
                  <div className="flex items-start justify-between gap-3 px-0.5">
                    <div>
                      <h3 className="font-semibold text-sm sm:text-base text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition">
                        {tLoc(sub.name, lang)}
                      </h3>
                      <p className="text-xs text-[var(--ink-muted)] line-clamp-1 mt-0.5">
                        {tLoc(sub.description, lang)}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                      {lang === 'ar' ? `${count} صنف` : `${count}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          /* Expanded All-21 Grid with Crisp Category Tabs */
          <div className="space-y-6 animate-card-in">
            <div className="flex flex-wrap items-center gap-5 border-b border-[var(--border-subtle)] pb-3">
              <button
                type="button"
                onClick={() => setSelectedMainCat('all')}
                className={`text-xs sm:text-sm font-semibold pb-1 border-b-2 transition cursor-pointer ${
                  selectedMainCat === 'all'
                    ? 'border-[var(--accent)] text-[var(--ink-primary)]'
                    : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {lang === 'ar'
                  ? `الكل (${allBoxSubcategories.length})`
                  : `All (${allBoxSubcategories.length})`}
              </button>
              {boxCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedMainCat(cat.id)}
                  className={`text-xs sm:text-sm font-semibold pb-1 border-b-2 transition cursor-pointer ${
                    selectedMainCat === cat.id
                      ? 'border-[var(--accent)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {tLoc(cat.name, lang)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-8">
              {filteredAllCollections.map((sub, idx) => {
                const count = productCountBySub[sub.id] || 0;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onStartBoxBuilder(sub.id)}
                    style={{ animationDelay: `${(idx % 8) * 35}ms` }}
                    className="group animate-card-in text-start flex flex-col gap-2.5 cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[var(--bg-soft)] ring-1 ring-[var(--border-subtle)] group-hover:ring-[var(--accent)] transition">
                      <SmartImage
                        src={sub.imageUrl}
                        alt={tLoc(sub.name, lang)}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-500"
                      />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-semibold text-xs sm:text-sm text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition">
                        {tLoc(sub.name, lang)}
                      </h3>
                      <span className="text-[11px] font-bold text-[var(--accent)] shrink-0">
                        {count}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* 4. READY TO GIFT: BARS & EVENT PLATES (CRISP ELEVATED CONTRAST)     */}
      {/* =================================================================== */}
      <section className="border-y border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <Reveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--accent)]">
                  {lang === 'ar' ? 'جاهزة للطلب المباشر' : 'Ready to Gift'}
                </span>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)] tracking-tight">
                  {lang === 'ar' ? 'ألواح الشوكولا وصواني المناسبات' : 'Artisan Bars & Event Plates'}
                </h2>
              </div>

              {/* Minimal Underlined Tab Switcher */}
              <div className="flex items-center gap-6 border-b border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setUnitTab('bars')}
                  className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 -mb-px transition cursor-pointer ${
                    unitTab === 'bars'
                      ? 'border-[var(--accent)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {lang === 'ar'
                    ? `ألواح الشوكولا (${barProducts.length})`
                    : `Chocolate Bars (${barProducts.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setUnitTab('plates')}
                  className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 -mb-px transition cursor-pointer ${
                    unitTab === 'plates'
                      ? 'border-[var(--accent)] text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {lang === 'ar'
                    ? `صواني الضيافة (${plateProducts.length})`
                    : `Event Plates (${plateProducts.length})`}
                </button>
              </div>
            </div>
          </Reveal>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-9">
            {displayedUnitItems.map((item, idx) => {
              const isOutOfStock = !item.inStock || item.status === 'out_of_stock';
              const chosenVariant = selectedVariants[item.id] || item.variants?.[0];
              const qty = getCartQty(item);
              return (
                <div
                  key={`${unitTab}-${item.id}`}
                  style={{ animationDelay: `${(idx % 8) * 45}ms` }}
                  className={`group animate-card-in flex flex-col justify-between gap-3 ${isOutOfStock ? 'opacity-70' : ''}`}
                >
                  <div className="space-y-3">
                    <div className="relative aspect-square rounded-2xl overflow-hidden bg-[var(--bg-soft)] ring-1 ring-[var(--border-subtle)] group-hover:ring-[var(--accent)] transition">
                      <SmartImage
                        src={item.imageUrl}
                        alt={tLoc(item.name, lang)}
                        className={`w-full h-full object-cover group-hover:scale-[1.04] transition duration-500 ${isOutOfStock ? 'grayscale-[45%]' : ''}`}
                      />
                      {item.unitWeightGrams && (
                        <span className="absolute top-2.5 start-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#170D08]/85 text-[#FAF4EC] backdrop-blur-xs">
                          {formatWeight(item.unitWeightGrams, lang)}
                        </span>
                      )}
                      {isOutOfStock && (
                        <span className="absolute top-2.5 end-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                          {lang === 'ar' ? 'نفد' : 'Out of Stock'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <h3 className="font-semibold text-xs sm:text-sm text-[var(--ink-primary)] leading-snug line-clamp-2">
                        {tLoc(item.name, lang)}
                      </h3>
                      {item.variants && item.variants.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {item.variants.map((variant) => {
                            const active = chosenVariant === variant;
                            return (
                              <button
                                key={variant}
                                type="button"
                                onClick={() =>
                                  setSelectedVariants((prev) => ({ ...prev, [item.id]: variant }))
                                }
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                                  active
                                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] border-[var(--ink-primary)]'
                                    : 'text-[var(--ink-muted)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                                }`}
                              >
                                {variant}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    {showPrices ? (
                      <span className="text-sm sm:text-base font-bold text-[var(--ink-primary)]">
                        {formatUsd(item.pricePerUnit ?? 0)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-[var(--accent)]">
                        {lang === 'ar' ? 'عند التأكيد' : 'Custom Quote'}
                      </span>
                    )}

                    {isOutOfStock ? (
                      <span className="text-[11px] font-bold text-rose-600">
                        {lang === 'ar' ? 'نفد من المخزون' : 'Out of Stock'}
                      </span>
                    ) : catalogOnly ? (
                      <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                        {lang === 'ar' ? 'للعرض فقط' : 'Catalogue'}
                      </span>
                    ) : qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => updateUnitBarQuantity(item, 1, chosenVariant)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-[11px] font-semibold transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{lang === 'ar' ? 'أضف' : 'Add'}</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-1 py-0.5 rounded-full bg-[var(--bg-soft)] border border-[var(--border-subtle)]">
                        <button
                          type="button"
                          onClick={() => updateUnitBarQuantity(item, -1, chosenVariant)}
                          aria-label="Decrease quantity"
                          className="p-1 rounded-full bg-[var(--bg-elevated)] text-[var(--ink-primary)] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)] transition cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="min-w-[16px] text-center text-xs font-bold text-[var(--ink-primary)]">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateUnitBarQuantity(item, 1, chosenVariant)}
                          aria-label="Increase quantity"
                          className="p-1 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:bg-[var(--accent)] hover:text-[#170D08] transition cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => onOpenFullCatalog(unitTab === 'bars' ? 'sub-bars' : 'sub-plates')}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] border-b-2 border-[var(--accent)]/50 hover:border-[var(--accent)] pb-0.5 transition cursor-pointer"
            >
              <span>
                {lang === 'ar'
                  ? `عرض كامل الكتالوج (${data.products.length} منتجاً)`
                  : `View Full Catalog (${data.products.length} Items)`}
              </span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 5. DEEP CACAO EDITORIAL BAND — NUMBERED ATELIER PHILOSOPHY          */}
      {/* =================================================================== */}
      <section className="bg-[#180E09] text-[#FAF4EC] border-b border-[#D9AA5C]/25 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <Reveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E5C282]">
                  {lang === 'ar' ? 'معايير دار بيرانو' : 'The Peyrano Standard'}
                </span>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF4EC] tracking-tight">
                  {lang === 'ar'
                    ? 'لماذا يختارنا عشّاق الشوكولا منذ 1996'
                    : 'Crafted Direct in Beirut Since 1996'}
                </h2>
              </div>
            </div>
          </Reveal>

          <Reveal delayMs={60}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
              {[
                {
                  num: '01',
                  titleEn: 'Factory-Direct Luxury',
                  titleAr: 'فخامة مباشرة من المصنع',
                  descEn:
                    'Crafted daily inside our Tayyouneh, Beirut factory — bringing fine Belgian couverture and roasted nuts to every table at honest factory-direct value.',
                  descAr:
                    'تُصنع يومياً في مصنعنا بالطيونة، بيروت — لتجمع بين جودة الكوفرتور البلجيكي والمكسرات المحمصة بسعر عادل مباشر من المصنع.',
                },
                {
                  num: '02',
                  titleEn: '100g Precision Mixing',
                  titleAr: 'تشكيل دقيق بالـ 100 غرام',
                  descEn:
                    'Choose any weight from 0.5 kg to bulk event orders and blend Belgian pralines, Malban, Marzipan, and stuffed dates in exact 100g portions.',
                  descAr:
                    'اختر أي وزن من 0.5 كغ حتى كميات المناسبات وامزج البلجيكي والملبن والمرصبان والتمور بوحدات 100 غرام دقيقة.',
                },
                {
                  num: '03',
                  titleEn: 'Beirut Gifting & Events',
                  titleAr: 'هدايا وأعراس ومناسبات بيروت',
                  descEn:
                    'Satin-ribbon keepsake boxes with complimentary gift cards, zero-price gift receipts, and custom reception trays for weddings and corporate hosts.',
                  descAr:
                    'علب هدايا بشرائط الساتان مع بطاقة إهداء مجانية وإخفاء السعر، إضافة إلى صواني الضيافة الفاخرة للأعراس والشركات.',
                },
              ].map((pillar) => (
                <div key={pillar.num} className="pt-5 border-t border-[#D9AA5C]/35 space-y-2.5">
                  <span className="font-display text-lg italic text-[#E5C282]">{pillar.num}</span>
                  <h3 className="font-display text-2xl font-semibold text-[#FAF4EC]">
                    {lang === 'ar' ? pillar.titleAr : pillar.titleEn}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#DACBBE]/80 leading-relaxed">
                    {lang === 'ar' ? pillar.descAr : pillar.descEn}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 6. UNIFIED MAGAZINE SPREAD: HERITAGE, SHOWROOM & WHOLESALE          */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <Reveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden aspect-[4/3] bg-[#1D120D] ring-1 ring-[var(--border-subtle)] shadow-xl shadow-black/10">
              <SmartImage
                src="/media/ChatGPT_Image_Jan_22_2026_05_27_23_AM_570741.webp"
                alt="Peyrano Beirut Brass Chocolate Reception Platter"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-4 start-4 px-4 py-2.5 rounded-xl bg-[#180E09]/90 backdrop-blur-md border border-[#D9AA5C]/35 text-[#FAF4EC]">
                <p className="font-display text-lg font-semibold text-[#E5C282] leading-none">
                  500+ {lang === 'ar' ? 'طن سنوياً' : 'Tons / Year'}
                </p>
                <p className="text-[11px] text-[#E4D6C8]/85 mt-1">
                  {lang === 'ar' ? 'صُنع في بيروت منذ 1996' : 'Handcrafted in Beirut Since 1996'}
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--accent)]">
                  {lang === 'ar'
                    ? 'مؤسسة شلوف · الطيونة، بيروت'
                    : 'Challouf Establishment · Tayyouneh, Beirut'}
                </span>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)] leading-[1.1]">
                  {lang === 'ar'
                    ? 'ثلاثة عقود من الضيافة، الأعراس، وطلبات الجملة'
                    : 'Three Decades of Beirut Hosting, Weddings & Private Label'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                  {lang === 'ar'
                    ? 'ننتج سنوياً أكثر من 500 طن من الشوكولا والسكاكر الحرفية، مع صالة عرض مفتوحة يومياً في الطيونة وخدمة مخصصة للأعراس والفنادق والموزعين.'
                    : 'Producing over 500 tons of artisanal chocolate annually in Beirut — visit our Tayyouneh flagship showroom or partner with our factory for weddings, hotels, and corporate gifting.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-[var(--border-subtle)] text-xs sm:text-sm">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[var(--ink-primary)]">
                      {lang === 'ar' ? 'صالة عرض الطيونة' : 'Tayyouneh Showroom'}
                    </p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      {lang === 'ar' ? 'بيروت، لبنان' : 'Beirut, Lebanon'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[var(--ink-primary)]">
                      {lang === 'ar' ? 'الإثنين – السبت: 9ص – 8م' : 'Mon – Sat: 9 AM – 8 PM'}
                    </p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      {lang === 'ar' ? 'الأحد: 9ص – 5م' : 'Sunday: 9 AM – 5 PM'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <a
                  href={wholesaleWhatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-xs sm:text-sm font-semibold transition shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>
                    {lang === 'ar' ? 'استفسار الجملة والأعراس' : 'Wholesale & Events Concierge'}
                  </span>
                </a>
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="text-xs sm:text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] border-b-2 border-[var(--accent)]/50 hover:border-[var(--accent)] pb-0.5 transition cursor-pointer"
                >
                  {lang === 'ar' ? 'اقرأ قصتنا منذ 1996' : 'Read Our Story'}
                </button>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* =================================================================== */}
      {/* 7. CHAMPAGNE-TINTED ISF 10% APPRECIATION STRIP                      */}
      {/* =================================================================== */}
      <section className="border-t border-[var(--accent)]/30 bg-[var(--accent-soft)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Shield className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              <strong className="text-[var(--ink-primary)]">
                {lang === 'ar'
                  ? 'تحية تقدير لقوى الأمن الداخلي — خصم 10%:'
                  : '10% Lebanese ISF Appreciation Privilege:'}
              </strong>{' '}
              {lang === 'ar'
                ? 'عند إبراز البطاقة في صالة العرض بالطيونة أو عبر واتساب.'
                : 'Honored upon presenting ID at our Tayyouneh showroom or via WhatsApp.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenContact}
            className="text-xs font-bold text-[var(--accent)] hover:text-[var(--ink-primary)] shrink-0 self-start sm:self-auto cursor-pointer"
          >
            {lang === 'ar' ? 'تواصل معنا ←' : 'Contact Showroom →'}
          </button>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 8. DEEP ESPRESSO ARCHITECTURAL FOOTER                               */}
      {/* =================================================================== */}
      <footer className="bg-[#120A06] text-[#D8CBBF] border-t border-[#D9AA5C]/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8 space-y-8 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-2">
              <p className="font-display text-lg font-semibold text-[#FAF4EC]">
                {lang === 'ar' ? 'مصنع بيرانو للشوكولا' : 'Peyrano Chocolate Factory'}
              </p>
              <p className="leading-relaxed text-[#C7B8AA]">
                {lang === 'ar'
                  ? 'مؤسسة شلوف — الطيونة، بيروت، لبنان. صناعة الشوكولا والسكاكر الفاخرة منذ 1996.'
                  : 'Challouf Establishment — Tayyouneh, Beirut, Lebanon. Handcrafted chocolate & confections since 1996.'}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E5C282]">
                {lang === 'ar' ? 'تصفح' : 'Explore'}
              </p>
              <div className="flex flex-col gap-1.5 items-start">
                <button type="button" onClick={() => onStartBoxBuilder()} className="hover:text-[#E5C282] transition cursor-pointer">
                  {lang === 'ar' ? 'صمّم علبتك الخاصة' : 'Build a Custom Box'}
                </button>
                <button type="button" onClick={() => onOpenFullCatalog()} className="hover:text-[#E5C282] transition cursor-pointer">
                  {lang === 'ar' ? 'الكتالوج الكامل' : 'Full Catalog'}
                </button>
                <button type="button" onClick={onOpenAbout} className="hover:text-[#E5C282] transition cursor-pointer">
                  {lang === 'ar' ? 'من نحن' : 'About Us'}
                </button>
                <button type="button" onClick={onOpenContact} className="hover:text-[#E5C282] transition cursor-pointer">
                  {lang === 'ar' ? 'اتصل بنا' : 'Contact Us'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E5C282]">
                {lang === 'ar' ? 'تواصل مباشر' : 'Direct Concierge'}
              </p>
              <div className="space-y-1 text-[#C7B8AA]" dir="ltr">
                <p>WhatsApp: {data.settings.whatsappNumber}</p>
                <p>{data.settings.landlines.join(' · ')}</p>
                <p>{data.settings.adminEmail}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E5C282]">
                {lang === 'ar' ? 'تابعنا' : 'Connect'}
              </p>
              <div className="flex flex-col gap-1.5 items-start">
                <a
                  href="https://www.instagram.com/chocolatepeyrano/"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#E5C282] transition"
                >
                  Instagram
                </a>
                <a
                  href="https://www.facebook.com/profile.php?id=61579405877771"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#E5C282] transition"
                >
                  Facebook
                </a>
                <a
                  href="https://www.tiktok.com/@peyranochocolate?lang=en"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#E5C282] transition"
                >
                  TikTok
                </a>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[#A8988A]">
            <p>
              © {new Date().getFullYear()}{' '}
              {lang === 'ar'
                ? 'مصنع بيرانو للشوكولا (مؤسسة شلوف) — بيروت، لبنان.'
                : 'Peyrano Chocolate Factory (Challouf Establishment) — Beirut, Lebanon.'}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/privacy" className="hover:text-[#E5C282] transition">
                {lang === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
              </Link>
              <Link to="/terms" className="hover:text-[#E5C282] transition">
                {lang === 'ar' ? 'شروط الاستخدام' : 'Terms of Service'}
              </Link>
              <Link to="/admin" className="hover:text-[#E5C282] transition">
                {lang === 'ar' ? 'بوابة الإدارة' : 'Admin Portal'}
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
