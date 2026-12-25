import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Clock,
  Gift,
  HeartHandshake,
  Layers,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Scale,
  Shield,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import { buildWhatsappUrl, formatUsd, formatWeight, tLoc } from '../utils/calculations';
import { CardSkeleton, Reveal } from './Reveal';
import { SmartImage } from './SmartImage';


interface StorefrontProps {
  onStartBoxBuilder: (subcategoryId?: string) => void;
  onOpenFullCatalog: (subcategoryId?: string) => void;
  onOpenAbout: () => void;
  onOpenContact: () => void;
}

const COLLECTION_BATCH_SIZE = 8;

export const Storefront: React.FC<StorefrontProps> = ({
  onStartBoxBuilder,
  onOpenFullCatalog,
  onOpenAbout,
  onOpenContact,
}) => {
  const { data, lang, cart, updateUnitBarQuantity } = useStore();
  const [selectedMainCat, setSelectedMainCat] = useState<string>('all');
  const [visibleColCount, setVisibleColCount] = useState<number>(COLLECTION_BATCH_SIZE);
  const [loadingMoreCols, setLoadingMoreCols] = useState(false);
  const colSentinelRef = useRef<HTMLDivElement>(null);

  const [unitTab, setUnitTab] = useState<'bars' | 'plates'>('bars');
  const [showAllPlates, setShowAllPlates] = useState(false);
  const [heroSlide, setHeroSlide] = useState<0 | 1>(0);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;
  const showPrices = data.settings.showPrices;

  const boxCategories = useMemo(
    () =>
      data.categories
        .filter((c) => c.id !== 'cat-bars-plates')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [data.categories],
  );

  const boxSubcategories = useMemo(() => {
    const subs = data.subcategories
      .filter((s) => s.defaultSellingMode === 'box_filling')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (selectedMainCat === 'all') return subs;
    return subs.filter((s) => s.categoryId === selectedMainCat);
  }, [data.subcategories, selectedMainCat]);

  // Reset progressive batch count when switching main category filter
  useEffect(() => {
    setVisibleColCount(COLLECTION_BATCH_SIZE);
  }, [selectedMainCat]);

  const hasMoreCollections = visibleColCount < boxSubcategories.length;

  // Progressive lazy loading of collection cards via IntersectionObserver
  useEffect(() => {
    const el = colSentinelRef.current;
    if (!el || !hasMoreCollections) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLoadingMoreCols(true);
          setTimeout(() => {
            setVisibleColCount((prev) => Math.min(prev + COLLECTION_BATCH_SIZE, boxSubcategories.length));
            setLoadingMoreCols(false);
          }, 220);
        }
      },
      { rootMargin: '220px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMoreCollections, boxSubcategories.length]);

  const displayedCollections = useMemo(
    () => boxSubcategories.slice(0, visibleColCount),
    [boxSubcategories, visibleColCount],
  );

  const productCountBySub = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of data.products) {
      if (p.inStock) map[p.subcategoryId] = (map[p.subcategoryId] || 0) + 1;
    }
    return map;
  }, [data.products]);

  const barProducts = useMemo(
    () =>
      data.products.filter(
        (p) => p.sellingMode === 'unit_bar' && p.subcategoryId === 'sub-bars' && p.inStock,
      ),
    [data.products],
  );

  const plateProducts = useMemo(
    () =>
      data.products.filter(
        (p) => p.sellingMode === 'unit_bar' && p.subcategoryId === 'sub-plates' && p.inStock,
      ),
    [data.products],
  );

  const displayedUnitItems =
    unitTab === 'bars' ? barProducts : showAllPlates ? plateProducts : plateProducts.slice(0, 8);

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

  const heroImage =
    heroSlide === 0
      ? data.settings.siteMedia.heroBannerUrl
      : data.settings.siteMedia.heroSecondaryUrl || data.settings.siteMedia.heroBannerUrl;

  const wholesaleWhatsapp = buildWhatsappUrl(
    data.settings.whatsappNumber,
    lang === 'ar'
      ? 'مرحباً مصنع بيرانو للشوكولا، أرغب بالاستفسار عن طلبات الجملة، المناسبات، أو التصنيع الخاص (Private Label).'
      : 'Hello Peyrano Chocolate Factory, I would like to inquire about Wholesale, Corporate Events, or Private Label chocolate orders.',
  );

  const marqueeItems =
    lang === 'ar'
      ? [
          'بيروت · منذ 1996',
          'حيث يلتقي الشوكولا بالفن',
          'أسعار المصنع مباشرة للجميع',
          'تشكيل علب خاصة بوحدات 100 غرام',
          'الدفع عبر ويش موني أو عند الاستلام',
          'أفخر الشوكولا البلجيكية والملبن والتمور',
        ]
      : [
          'BEIRUT · EST. 1996',
          'WHERE CHOCOLATE MEETS ART',
          'AFFORDABLE LUXURY FOR EVERYONE',
          '100G PRECISION CUSTOM BOXES',
          'WHISH MONEY & LEBANON DELIVERY',
          'BELGIAN COUVERTURE · MALBAN · DATES',
        ];

  return (
    <div className="space-y-12 sm:space-y-16 pb-20 md:pb-14">
      {/* 1. CINEMATIC HERO SECTION */}
      <div>
        <section className="relative overflow-hidden bg-[#1D110C] text-[#FAF6F0]">
          <div className="absolute inset-0">
            <SmartImage
              src={heroImage}
              alt="Peyrano Chocolate Factory Beirut Showroom"
              loading="eager"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#190E0A] via-[#190E0A]/75 to-[#190E0A]/45" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#190E0A]/88 via-[#190E0A]/45 to-transparent" />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
            <div className="max-w-xl space-y-4 animate-card-in">
              <div className="inline-flex flex-wrap items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-[#D4B684]/35 text-[#EEDBB8] text-[11px] font-semibold tracking-wider uppercase">
                <Sparkles className="w-3 h-3 text-[#D4B684]" />
                <span>
                  {lang === 'ar'
                    ? 'مؤسسة شلوف · الطيونة، بيروت · منذ 1996'
                    : 'Challouf Establishment · Beirut · Est. 1996'}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-semibold tracking-tight leading-[1.08] text-[#FAF6F0]">
                {lang === 'ar' ? (
                  <>
                    حيث يلتقي الشوكولا
                    <span className="block text-[#DFC291] mt-1">بالفن والأصالة</span>
                  </>
                ) : (
                  <>
                    Where Chocolate{' '}
                    <span className="italic font-normal text-[#DFC291]">Meets Art</span>
                  </>
                )}
              </h1>

              <p className="text-sm sm:text-[15px] text-[#EAE0D2]/90 leading-relaxed max-w-lg">
                {lang === 'ar'
                  ? 'لكل إنسان إنجاز، وإنجازنا هو مؤسستنا التي تقدم لكم أفخر ما توصلت إليه خبرتنا في صناعة الشوكولا والسكاكر منذ عام 1996.'
                  : 'Proudly crafted in Lebanon — inspired by its warmth, its gatherings, and its love for sharing sweetness. Compose your bespoke box by the 100g from over 215 handcrafted creations.'}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onStartBoxBuilder()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C4A472] hover:bg-[#B2905C] text-[#1D110C] font-semibold text-xs sm:text-sm shadow-md shadow-black/20 transition cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'صمّم علبتك الخاصة الآن' : 'Build Your Custom Box'}</span>
                  <ArrowIcon className="w-4 h-4" />
                </button>

                <a
                  href="#collections"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-[#FAF6F0] font-medium text-xs sm:text-sm transition"
                >
                  <span>{lang === 'ar' ? 'استكشف التشكيلات' : 'Explore Collections'}</span>
                </a>
              </div>
            </div>

            {/* Slide switcher & Atelier Stats Strip */}
            <div className="mt-10 sm:mt-12 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-8 flex-1">
                {[
                  {
                    icon: Award,
                    title: lang === 'ar' ? 'منذ 1996' : 'Since 1996',
                    sub: lang === 'ar' ? 'تراث بيروتي عريق' : 'Beirut Craftsmanship',
                  },
                  {
                    icon: Layers,
                    title: lang === 'ar' ? '+215 صنفاً' : '215+ Creations',
                    sub: lang === 'ar' ? '23 تشكيلة أصلية' : '23 Authentic Collections',
                  },
                  {
                    icon: Scale,
                    title: lang === 'ar' ? 'تشكيل بالـ 100غ' : '100g Precision',
                    sub: lang === 'ar' ? 'من 0.5 كغ حتى الجملة' : '0.5 kg up to Bulk Orders',
                  },
                  {
                    icon: Truck,
                    title: lang === 'ar' ? 'ويش موني وتوصيل' : 'Whish & Delivery',
                    sub: lang === 'ar' ? 'أو استلام من الطيونة' : 'Or Tayyouneh Pickup',
                  },
                ].map((stat, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <stat.icon className="w-4 h-4 text-[#D4B684] mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-[#FAF6F0]">{stat.title}</p>
                      <p className="text-[11px] text-[#DFD5C7]/75">{stat.sub}</p>
                    </div>
                  </div>
                ))}
              </div>

              {data.settings.siteMedia.heroSecondaryUrl && (
                <div className="flex items-center gap-2 shrink-0">
                  {[0, 1].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setHeroSlide(idx as 0 | 1)}
                      aria-label={`Hero slide ${idx + 1}`}
                      className={`h-2.5 rounded-full transition-all cursor-pointer ${
                        heroSlide === idx ? 'w-8 bg-[#D4B684]' : 'w-2.5 bg-white/35 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* EDITORIAL LUXURY MARQUEE RIBBON (from live homepage DNA) */}
        <div
          dir="ltr"
          className="overflow-hidden bg-[#241610] text-[#E5CFA6] border-y border-[#967D59]/30 py-2.5"
        >
          <div className="animate-marquee flex items-center gap-7 text-[10px] sm:text-[11px] font-semibold tracking-[0.2em] uppercase whitespace-nowrap">
            {[...marqueeItems, ...marqueeItems].map((txt, idx) => (
              <span key={idx} className="inline-flex items-center gap-8">
                <span>{txt}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#C4A472]/70" />
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 2. CUSTOMIZABLE COLLECTIONS GRID (Photo-First, Progressive Lazy Load + Staggered Reveal) */}
      <section id="collections" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                {lang === 'ar' ? 'تشكيلات قابلة للتخصيص بالوزن' : 'Customizable Box Collections'}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)] tracking-tight">
                {lang === 'ar' ? 'اختر تشكيلتك واملأ علبتك بالغرام' : 'Curate Your Signature Assortment'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
                {lang === 'ar'
                  ? 'اضغط على أي تشكيلة لاختيار نكهاتها بدقة 100غ داخل مصمم العلب، أو امزج بحرية بين جميع التشكيلات في علبة واحدة.'
                  : 'Select any collection below to pick exact 100g portions inside our Custom Box Builder, or mix freely across every Peyrano tier.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onStartBoxBuilder()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[var(--ink-primary)] text-[#FAF6F0] hover:bg-[var(--ink-secondary)] text-sm font-semibold shadow-sm transition cursor-pointer shrink-0 self-start lg:self-auto"
            >
              <Sparkles className="w-4 h-4 text-[#DFC291]" />
              <span>
                {lang === 'ar' ? 'امزج بين جميع التشكيلات' : 'Mix & Match Across All Collections'}
              </span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          </div>
        </Reveal>

        {/* Main Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedMainCat('all')}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              selectedMainCat === 'all'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
            }`}
          >
            {lang === 'ar'
              ? `جميع التشكيلات (${data.subcategories.filter((s) => s.defaultSellingMode === 'box_filling').length})`
              : `All Collections (${data.subcategories.filter((s) => s.defaultSellingMode === 'box_filling').length})`}
          </button>
          {boxCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedMainCat(cat.id)}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                selectedMainCat === cat.id
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
              }`}
            >
              {tLoc(cat.name, lang)}
            </button>
          ))}
        </div>

        {/* Photo-First Collection Cards with Progressive Lazy Load + Smooth Animation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {displayedCollections.map((sub, idx) => {
            const count = productCountBySub[sub.id] || 0;
            return (
              <button
                key={`${selectedMainCat}-${sub.id}`}
                type="button"
                onClick={() => onStartBoxBuilder(sub.id)}
                style={{ animationDelay: `${(idx % COLLECTION_BATCH_SIZE) * 55}ms` }}
                className="group atelier-card animate-card-in rounded-2xl overflow-hidden text-start flex flex-col cursor-pointer"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-soft)]">
                  <SmartImage
                    src={sub.imageUrl}
                    alt={tLoc(sub.name, lang)}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1D110C]/65 via-transparent to-transparent pointer-events-none" />
                  <span className="absolute top-3 end-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/55 backdrop-blur-md text-[#FAF6F0] border border-white/15">
                    {lang === 'ar' ? `${count} نكهة` : `${count} flavors`}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <h3 className="font-semibold text-sm sm:text-[15px] text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition leading-snug">
                      {tLoc(sub.name, lang)}
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed">
                      {tLoc(sub.description, lang)}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-semibold text-[var(--accent)]">
                    <span>{lang === 'ar' ? 'ابدأ تعبئة العلبة' : 'Fill a Custom Box'}</span>
                    <ArrowIcon className="w-4 h-4 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition" />
                  </div>
                </div>
              </button>
            );
          })}

          {loadingMoreCols &&
            Array.from({ length: Math.min(4, boxSubcategories.length - displayedCollections.length) }).map(
              (_, i) => <CardSkeleton key={`sk-col-${i}`} />,
            )}
        </div>

        {/* Lazy-Load Sentinel & Optional Manual Reveal */}
        {hasMoreCollections && (
          <div ref={colSentinelRef} className="pt-2 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => setVisibleColCount(boxSubcategories.length)}
              className="px-6 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs sm:text-sm font-semibold text-[var(--ink-primary)] transition cursor-pointer"
            >
              {lang === 'ar'
                ? `عرض باقي التشكيلات (${boxSubcategories.length - displayedCollections.length} إضافية)`
                : `Load Remaining Collections (${boxSubcategories.length - displayedCollections.length} more)`}
            </button>
          </div>
        )}
      </section>

      {/* 3. IMPACTFUL LIVE HOMEPAGE MARKETING: "AFFORDABLE LUXURY FOR EVERYONE" + GIFT ELEGANCE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* A. Affordable For Everyone Editorial Split (from live homepage collage) */}
        <Reveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 atelier-card rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-5 bg-gradient-to-br from-[#FAF6F0] via-white to-[#F3ECE1]">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'جودة فاخرة بمتناول الجميع' : 'Affordable For Everyone'}</span>
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)] leading-snug">
                  {lang === 'ar'
                    ? 'شوكولا فاخرة من المصنع مباشرة إلى مائدتكم'
                    : 'Factory-Direct Beirut Luxury, Crafted for Every Table'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
                  {lang === 'ar'
                    ? 'نؤمن في مصنع بيرانو أن الشوكولا الفاخرة يجب أن تجمع العائلة في كل مناسبة — ولأننا نصنّع كل قطعة مباشرة في مصنعنا في الطيونة، نقدم أعلى جودة بلجيكية بأسعار عادلة للجميع.'
                    : 'Because every praline, malban roll, and celebration plate is crafted inside our own Tayyouneh factory, Peyrano delivers boutique Belgian-grade quality at honest factory-direct value.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onStartBoxBuilder()}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[var(--ink-primary)] text-[#FAF6F0] hover:bg-[var(--accent)] text-xs sm:text-sm font-semibold transition cursor-pointer"
                >
                  <span>{lang === 'ar' ? 'جرّب مصمم العلب' : 'Compose Your Box'}</span>
                  <ArrowIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[var(--bg-soft)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] text-xs sm:text-sm font-semibold transition cursor-pointer"
                >
                  <span>{lang === 'ar' ? 'اقرأ قصتنا' : 'Our Story'}</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="group relative rounded-2xl overflow-hidden min-h-[250px] atelier-card">
                <SmartImage
                  src={'/media/ChatGPT_Image_Jan_22_2026_05_27_23_AM_570741.webp'}
                  alt="Peyrano Signature Chocolate & Brownies Platter"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-700"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#1A0F0A]/90 via-[#1A0F0A]/45 to-transparent text-[#FAF6F0]">
                  <p className="text-[10px] uppercase tracking-widest text-[#DFC291] font-bold">
                    {lang === 'ar' ? 'أصالة الضيافة' : 'Signature Craft'}
                  </p>
                  <p className="font-display text-lg sm:text-xl font-semibold">
                    {lang === 'ar' ? 'تشكيلة الصواني والضيافة الفاخرة' : 'Celebration & Hosting Platters'}
                  </p>
                </div>
              </div>

              <div className="group relative rounded-2xl overflow-hidden min-h-[250px] atelier-card">
                <SmartImage
                  src={'/media/ChatGPT_Image_Jan_22_2026_05_26_05_AM_1776b6.webp'}
                  alt="Peyrano Green Leaf Gastronomy Chocolate"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-700"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#1A0F0A]/90 via-[#1A0F0A]/45 to-transparent text-[#FAF6F0]">
                  <p className="text-[10px] uppercase tracking-widest text-[#DFC291] font-bold">
                    {lang === 'ar' ? 'فن التقديم' : 'Gastronomy Edition'}
                  </p>
                  <p className="font-display text-lg sm:text-xl font-semibold">
                    {lang === 'ar' ? 'لمسات فنية لكل مناسبة' : 'Every Time You Crave Chocolate'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Reveal>

        {/* B. Peyrano Premium Gift Box & Chocolate Elegance 3-Tile Showcase */}
        <Reveal delayMs={80}>
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                  {lang === 'ar' ? 'تشكيلة الهدايا والأناقة' : 'Chocolate Elegance Collection'}
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)] mt-1">
                  {lang === 'ar' ? 'علب هدايا بيرانو الفاخرة' : 'Peyrano Premium Gift Boxes'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onStartBoxBuilder()}
                className="text-xs sm:text-sm font-bold text-[var(--accent)] hover:underline cursor-pointer"
              >
                {lang === 'ar' ? 'اختر علبتك الآن ←' : 'Customize Your Gift Box →'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  img: '/media/R6II4633_d30f16.webp',
                  titleEn: 'Peyrano Premium Gift Box',
                  titleAr: 'علبة هدايا بيرانو الفاخرة',
                  subEn: 'Hand-packed in Beirut with optional gift card & zero-price delivery receipt.',
                  subAr: 'توضّب يدوياً في بيروت مع بطاقة إهداء وإخفاء الفاتورة عند الطلب.',
                  targetSub: undefined,
                },
                {
                  img: '/media/R6II4649_9cedd4.webp',
                  titleEn: 'Chocolate Elegance Collection',
                  titleAr: 'مجموعة أناقة الشوكولا',
                  subEn: 'Satin-ribbon keepsake boxes tailored for engagements, Eid & Christmas.',
                  subAr: 'علب هدايا فاخرة بشرائط الساتان للخطوبة والأعياد والزيارات الراقية.',
                  targetSub: 'sub-belgian',
                },
                {
                  img: '/media/R6II5019_9cf9c5.webp',
                  titleEn: 'Luxury Dates & Peyrano Nuts',
                  titleAr: 'التمور الفاخرة ومكسرات بيرانو',
                  subEn: 'Plump dates stuffed with pistachio, cashew & almond or dipped in couverture.',
                  subAr: 'تمور مختارة محشوة بالفستق الحلبي والكاجو واللوز ومغطسة بالشوكولا.',
                  targetSub: 'sub-dates',
                },
              ].map((card, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onStartBoxBuilder(card.targetSub)}
                  className="group relative rounded-3xl overflow-hidden aspect-[4/3] text-start atelier-card cursor-pointer"
                >
                  <SmartImage
                    src={card.img}
                    alt={lang === 'ar' ? card.titleAr : card.titleEn}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#190E0A]/90 via-[#190E0A]/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-[#FAF6F0] space-y-1">
                    <h3 className="font-display text-lg sm:text-xl font-semibold">
                      {lang === 'ar' ? card.titleAr : card.titleEn}
                    </h3>
                    <p className="text-xs text-[#EAE0D2]/85 leading-relaxed">
                      {lang === 'ar' ? card.subAr : card.subEn}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        {/* C. LEBANESE COMMUNITY APPRECIATION BANNER (ISF 10% Special Discount — from live homepage) */}
        <Reveal delayMs={100}>
          <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-[#1C2A3A] via-[#223447] to-[#1A2533] text-[#F5EFE6] border border-[#C4A472]/35 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#C4A472]/20 border border-[#C4A472]/40 text-[#E5CFA6] flex items-center justify-center shrink-0">
                <Shield className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#E5CFA6]">
                  {lang === 'ar' ? 'تحية تقدير وامتنان · لبنان' : 'Community Appreciation · Lebanon'}
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-semibold">
                  {lang === 'ar'
                    ? 'خصم خاص 10% لعناصر وضباط قوى الأمن الداخلي'
                    : '10% Appreciation Discount for Lebanese ISF Personnel'}
                </h3>
                <p className="text-xs sm:text-sm text-[#DDE5EE]/85 max-w-2xl">
                  {lang === 'ar'
                    ? 'تقديراً لجهودكم وتضحياتكم، يقدّم مصنع بيرانو للشوكولا حسماً فورياً بقيمة 10% عند إبراز البطاقة في صالة العرض بالطيونة أو عبر واتساب.'
                    : 'In gratitude for your service to Lebanon, Peyrano Chocolate Factory honors a 10% discount upon presenting ID at our Tayyouneh showroom or via WhatsApp.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenContact}
              className="px-5 py-3 rounded-full bg-[#C4A472] hover:bg-[#D4B684] text-[#1A130E] font-bold text-xs sm:text-sm transition shrink-0 cursor-pointer"
            >
              {lang === 'ar' ? 'تواصل معنا للاستفادة' : 'Claim via Boutique'}
            </button>
          </div>
        </Reveal>
      </section>

      {/* 4. ARTISAN CHOCOLATE BARS & READY-TO-GIFT PLATES (Unit Priced) */}
      <section className="bg-[var(--bg-soft)]/70 border-y border-[var(--border-subtle)] py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
          <Reveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                  {lang === 'ar' ? 'جديد بيرانو · تُطلب بالقطعة مباشرة' : 'New Items Peyrano · Ready By Piece'}
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)] tracking-tight">
                  {lang === 'ar' ? 'ألواح الشوكولا وصواني المناسبات' : 'Artisan Bars & Luxury Plates'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                  {lang === 'ar'
                    ? 'أضف لوح الكنافة بالفستق وألواح بيرانو الحرفية أو صواني الضيافة المنسقة مباشرة إلى سلتك بضغطة زر.'
                    : 'Add our signature Dubai Kunafa bar, tempered Peyrano tablets, or arranged Beirut event plates straight to your cart.'}
                </p>
              </div>

              <div className="inline-flex p-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] self-start">
                <button
                  type="button"
                  onClick={() => setUnitTab('bars')}
                  className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    unitTab === 'bars'
                      ? 'bg-[var(--ink-primary)] text-[#FAF6F0]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {lang === 'ar' ? `ألواح الشوكولا (${barProducts.length})` : `Chocolate Bars (${barProducts.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setUnitTab('plates')}
                  className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    unitTab === 'plates'
                      ? 'bg-[var(--ink-primary)] text-[#FAF6F0]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {lang === 'ar' ? `صواني الضيافة (${plateProducts.length})` : `Event Plates (${plateProducts.length})`}
                </button>
              </div>
            </div>
          </Reveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {displayedUnitItems.map((item, idx) => {
              const chosenVariant = selectedVariants[item.id] || item.variants?.[0];
              const qty = getCartQty(item);
              return (
                <div
                  key={`${unitTab}-${item.id}`}
                  style={{ animationDelay: `${(idx % 8) * 50}ms` }}
                  className="atelier-card animate-card-in rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-square bg-white overflow-hidden">
                    <SmartImage
                      src={item.imageUrl}
                      alt={tLoc(item.name, lang)}
                      className="w-full h-full object-cover hover:scale-105 transition duration-500"
                    />
                    {item.unitWeightGrams && (
                      <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#241610]/80 backdrop-blur-sm text-[#FAF6F0]">
                        {formatWeight(item.unitWeightGrams, lang)}
                      </span>
                    )}
                  </div>

                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1">
                      <h3 className="font-semibold text-sm sm:text-[15px] text-[var(--ink-primary)] leading-snug">
                        {tLoc(item.name, lang)}
                      </h3>
                      <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed">
                        {tLoc(item.description, lang)}
                      </p>

                      {item.variants && item.variants.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2">
                          {item.variants.map((variant) => {
                            const active = chosenVariant === variant;
                            return (
                              <button
                                key={variant}
                                type="button"
                                onClick={() =>
                                  setSelectedVariants((prev) => ({ ...prev, [item.id]: variant }))
                                }
                                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                                  active
                                    ? 'bg-[var(--ink-primary)] text-[#FAF6F0] border-[var(--ink-primary)]'
                                    : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                                }`}
                              >
                                {variant}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                      <div>
                        {showPrices ? (
                          <span className="text-base font-bold text-[var(--ink-primary)]">
                            {formatUsd(item.pricePerUnit ?? 0)}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-[var(--accent)]">
                            {lang === 'ar' ? 'التسعير عند التأكيد' : 'Custom Quote'}
                          </span>
                        )}
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => updateUnitBarQuantity(item, 1, chosenVariant)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[#FAF6F0] text-xs font-semibold transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'أضف للسلة' : 'Add'}</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2 px-1.5 py-1 rounded-full bg-[var(--bg-soft)] border border-[var(--border-subtle)]">
                          <button
                            type="button"
                            onClick={() => updateUnitBarQuantity(item, -1, chosenVariant)}
                            aria-label="Decrease quantity"
                            className="p-1.5 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--ink-primary)] hover:text-white transition cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-[20px] text-center text-xs font-bold text-[var(--ink-primary)]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateUnitBarQuantity(item, 1, chosenVariant)}
                            aria-label="Increase quantity"
                            className="p-1.5 rounded-full bg-[var(--ink-primary)] text-white hover:bg-[var(--accent)] transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {unitTab === 'plates' && plateProducts.length > 8 && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setShowAllPlates((s) => !s)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-sm font-semibold text-[var(--ink-primary)] transition cursor-pointer"
              >
                {showAllPlates
                  ? lang === 'ar'
                    ? 'عرض عدد أقل'
                    : 'Show Fewer Plates'
                  : lang === 'ar'
                    ? `عرض جميع صواني الضيافة (${plateProducts.length})`
                    : `View All ${plateProducts.length} Presentation Plates`}
              </button>
            </div>
          )}

          <div className="text-center">
            <button
              type="button"
              onClick={() => onOpenFullCatalog()}
              className="text-xs sm:text-sm font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {lang === 'ar'
                ? `تصفح الكتالوج الكامل لجميع الأصناف (${data.products.length} صنفاً) ←`
                : `Browse the Complete Photo Catalog (${data.products.length} items) →`}
            </button>
          </div>
        </div>
      </section>

      {/* 5. HERITAGE & BEIRUT SHOWROOM SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="atelier-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-2">
            <div className="relative min-h-[300px] lg:min-h-[460px]">
              <SmartImage
                src={data.settings.siteMedia.heritagePhotoUrl}
                alt="Peyrano Luxury Dates and Nuts Heritage"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-4 start-4 end-4 p-4 rounded-2xl bg-[#1F120D]/80 backdrop-blur-md text-[#FAF6F0] border border-white/10">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="font-display text-2xl sm:text-3xl font-semibold text-[#DFC291]">500+</p>
                    <p className="text-xs text-[#EAE0D2]/85">
                      {lang === 'ar' ? 'طن سنوياً من الإنتاج الحرفي' : 'Tons crafted annually'}
                    </p>
                  </div>
                  <div>
                    <p className="font-display text-2xl sm:text-3xl font-semibold text-[#DFC291]">20M+</p>
                    <p className="text-xs text-[#EAE0D2]/85">
                      {lang === 'ar' ? 'قطعة شوكولا تُشارك كل عام' : 'Artisanal bites shared yearly'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-8 lg:p-10 flex flex-col justify-center space-y-5">
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                  {lang === 'ar' ? 'تراثنا منذ 1996' : 'Our Heritage · Est. 1996'}
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)] leading-snug">
                  {lang === 'ar'
                    ? 'مؤسسة شلوف — فخر صناعة الشوكولا في بيروت'
                    : 'Challouf Establishment — Beirut’s Atelier of Fine Chocolate'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
                  {lang === 'ar'
                    ? 'منذ عام 1996 في قلب الطيونة، نجمع بين أفخر الكاكاو البلجيكي ونكهات الضيافة اللبنانية الأصيلة — من المفروكة والقشطة والملبن إلى المكسرات المحمصة والمرصبان المنحوت يدوياً.'
                    : 'Rooted in Tayyouneh, Beirut since 1996, Peyrano Chocolate Factory blends fine Belgian couverture with authentic Lebanese hospitality — from Mafrooke, Ashta, and Malban to hand-sculpted marzipan and roasted nuts.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-[var(--bg-soft)]/70 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                    <MapPin className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'صالة العرض' : 'Flagship Showroom'}</span>
                  </div>
                  <p className="text-sm font-medium text-[var(--ink-primary)]">
                    {lang === 'ar' ? 'الطيونة، بيروت، لبنان' : 'Tayyouneh, Beirut, Lebanon'}
                  </p>
                  <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? 'الإثنين–السبت 9ص–8م · الأحد 9ص–5م'
                        : 'Mon–Sat 9 AM–8 PM · Sun 9 AM–5 PM'}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--bg-soft)]/70 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                    <Phone className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'تواصل مباشر' : 'Direct Boutique Lines'}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-[var(--ink-primary)]" dir="ltr">
                    {data.settings.landlines.join(' · ')}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]" dir="ltr">
                    WhatsApp: {data.settings.whatsappNumber}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ink-primary)] text-[#FAF6F0] hover:bg-[var(--accent)] text-xs sm:text-sm font-semibold transition cursor-pointer"
                >
                  <span>{lang === 'ar' ? 'اكتشف قصة بيرانو الكاملة' : 'Read Our Full Story'}</span>
                  <ArrowIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenContact}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--bg-soft)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] text-xs sm:text-sm font-semibold transition cursor-pointer"
                >
                  <span>{lang === 'ar' ? 'زيارة أو تواصل معنا' : 'Visit & Contact Us'}</span>
                </button>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* 6. WHOLESALE, EVENTS & PRIVATE LABEL CALLOUT */}
      <section id="wholesale" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative rounded-3xl overflow-hidden bg-[#241610] text-[#FAF6F0] border border-[#967D59]/30 shadow-2xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
              <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-4">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C4A472]/15 border border-[#C4A472]/35 text-[#E5CFA6] text-[11px] font-semibold uppercase tracking-widest">
                  {lang === 'ar' ? 'للشركات والفنادق والمناسبات الكبرى' : 'Wholesale · Events · Private Label'}
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold leading-snug">
                  {lang === 'ar'
                    ? 'طلبات الجملة، الأعراس، والهدايا المؤسسية الفاخرة'
                    : 'Bespoke Wholesale, Weddings & Corporate Gifting'}
                </h2>
                <p className="text-xs sm:text-sm text-[#EAE0D2]/85 leading-relaxed max-w-xl">
                  {lang === 'ar'
                    ? 'نوفّر إنتاجاً مباشراً من المصنع للأعراس، الفنادق، الموزعين، وهدايا الشركات بشعاركم الخاص وبأسعار جملة مدروسة.'
                    : 'Direct factory production for luxury weddings, hotels, retail distributors, and custom private-label corporate gifting — crafted fresh in Beirut to your exact volume.'}
                </p>
                <div className="pt-2 flex flex-wrap gap-3">
                  <a
                    href={wholesaleWhatsapp}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] font-bold text-sm transition shadow-lg"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {lang === 'ar' ? 'استفسر عبر واتساب للجملة' : 'Inquire via WhatsApp Wholesale'}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={onOpenContact}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-sm font-semibold transition cursor-pointer"
                  >
                    <span>{lang === 'ar' ? 'تواصل مع فريق المبيعات' : 'Contact Sales Team'}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 h-64 lg:h-full min-h-[280px] relative">
                <SmartImage
                  src={data.settings.siteMedia.wholesalePhotoUrl}
                  alt="Peyrano Wholesale & Luxury Gift Boxes"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#241610] via-transparent to-transparent pointer-events-none" />
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* SLEEK FOOTER */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 border-t border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--ink-muted)] space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>
            © {new Date().getFullYear()}{' '}
            {lang === 'ar'
              ? 'مصنع بيرانو للشوكولا (مؤسسة شلوف) — الطيونة، بيروت، لبنان.'
              : 'Peyrano Chocolate Factory (Challouf Establishment) — Tayyouneh, Beirut, Lebanon.'}
          </p>
          <div className="flex flex-wrap items-center gap-4 font-semibold">
            <button type="button" onClick={onOpenAbout} className="hover:text-[var(--accent)] cursor-pointer">
              {lang === 'ar' ? 'من نحن' : 'About Us'}
            </button>
            <button type="button" onClick={onOpenContact} className="hover:text-[var(--accent)] cursor-pointer">
              {lang === 'ar' ? 'اتصل بنا' : 'Contact Us'}
            </button>
            <a
              href="https://www.instagram.com/chocolatepeyrano/"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--accent)]"
            >
              Instagram
            </a>
            <a
              href="https://www.tiktok.com/@peyranochocolate?lang=en"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--accent)]"
            >
              TikTok
            </a>
            <span className="opacity-30">·</span>
            <Link
              to="/admin"
              className="text-[var(--ink-muted)]/75 hover:text-[var(--accent)] transition"
            >
              {lang === 'ar' ? 'بوابة الإدارة' : 'Admin'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
