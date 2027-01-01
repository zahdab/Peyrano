import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Gift,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Shield,
  ShoppingBag,
  Sparkles,
  Store,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { CustomBoxFlavorSelection, Product } from '../types';
import {
  buildWhatsappUrl,
  computeBoxContentsCost,
  formatUsd,
  formatWeight,
  getPieceWeightGrams,
  tLoc,
} from '../utils/calculations';
import {
  getBoxBuilders,
  resolveSubcategoryBoxBuilderId,
} from '../utils/boxBuilders';
import {
  getChocolateTypeOption,
  getDefaultChocolateType,
  getEffectivePricePerKg,
  supportsChocolateTypeSelection,
} from '../utils/chocolateTypes';
import { SmartImage } from './SmartImage';

interface StorefrontProps {
  onStartBoxBuilder: (subcategoryId?: string, weightKg?: number, builderId?: string) => void;
  onOpenFullCatalog: (subcategoryId?: string) => void;
  onOpenAbout: () => void;
  onOpenContact: () => void;
  onOpenCart?: () => void;
}

const FEATURED_COLLECTION_IDS = [
  'sub-belgian',
  'sub-peyrano',
  'sub-transparent',
  'sub-verdi',
  'sub-dates',
  'sub-ashta',
];

const OCCASION_CARDS: Array<{
  id: string;
  en: string;
  ar: string;
  subId: string;
  weightKg: number;
}> = [
  { id: 'wedding', en: 'Wedding & Mlabbas', ar: 'الزفاف والملبّس', subId: 'sub-candies', weightKg: 1.5 },
  { id: 'baby', en: 'Newborn / Mabrouk', ar: 'مولود جديد / مبروك', subId: 'sub-special', weightKg: 1 },
  { id: 'eid', en: 'Eid & Ramadan', ar: 'رمضان والعيد', subId: 'sub-dates', weightKg: 1 },
  { id: 'gifting', en: 'Luxury Gifting', ar: 'هدايا فاخرة', subId: 'sub-belgian', weightKg: 1 },
  { id: 'corporate', en: 'Corporate & Hosting', ar: 'شركات وضيافة', subId: 'sub-plates', weightKg: 2 },
];

export const Storefront: React.FC<StorefrontProps> = ({
  onStartBoxBuilder,
  onOpenFullCatalog,
  onOpenAbout,
  onOpenContact,
  onOpenCart,
}) => {
  const { data, lang, cart, updateUnitBarQuantity, addCustomBoxToCart } = useStore();
  const [curatedAddedId, setCuratedAddedId] = useState<string | null>(null);
  const [showAllCollections, setShowAllCollections] = useState(false);
  const [unitTab, setUnitTab] = useState<'plates' | 'bars'>('plates');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const showPrices = data.settings.showPrices;
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  const productCountBySub = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of data.products) {
      if (p.status !== 'inactive') map[p.subcategoryId] = (map[p.subcategoryId] || 0) + 1;
    }
    return map;
  }, [data.products]);

  const allBoxSubcategories = useMemo(
    () =>
      data.subcategories
        .filter((s) => s.defaultSellingMode === 'box_filling' && (productCountBySub[s.id] || 0) > 0)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [data.subcategories, productCountBySub],
  );

  const activeBoxBuilders = useMemo(() => {
    const builders = getBoxBuilders(data.settings).filter((b) => b.active !== false);
    const counts = new Map<string, number>();
    for (const s of allBoxSubcategories) {
      const bId = resolveSubcategoryBoxBuilderId(s, builders);
      if (bId) {
        counts.set(bId, (counts.get(bId) || 0) + (productCountBySub[s.id] || 0));
      }
    }
    return builders
      .filter((b) => (counts.get(b.id) || 0) > 0)
      .map((b) => ({ builder: b, itemCount: counts.get(b.id) || 0 }));
  }, [data.settings, allBoxSubcategories, productCountBySub]);

  const featuredCollections = useMemo(() => {
    const picked = FEATURED_COLLECTION_IDS.map((id) =>
      allBoxSubcategories.find((s) => s.id === id),
    ).filter((s): s is NonNullable<typeof s> => Boolean(s));
    return picked.length >= 6 ? picked : allBoxSubcategories.slice(0, 6);
  }, [allBoxSubcategories]);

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
    isAr
      ? 'مرحباً مصنع بيرانو للشوكولا، أرغب بالاستفسار عن طلبات الجملة، الأعراس، أو المناسبات.'
      : 'Hello Peyrano Chocolate Factory, I would like to inquire about Wholesale, Weddings, or Corporate Event orders.',
  );

  // 1-Tap Pre-Made Curated Gift Boxes
  const curatedBoxes = useMemo(() => {
    const inStockBoxItems = data.products.filter(
      (p) =>
        p.sellingMode === 'box_filling' &&
        p.inStock &&
        p.status !== 'inactive' &&
        p.status !== 'out_of_stock',
    );
    const defaultPkg = data.packagingOptions[0];
    const buildPreset = (
      id: string,
      title: { en: string; ar: string },
      subtitle: { en: string; ar: string },
      targetGrams: number,
      preferredSubs: string[],
      imageFallback: string,
    ) => {
      const picks: Product[] = [];
      for (const subId of preferredSubs) {
        const matches = inStockBoxItems.filter((p) => p.subcategoryId === subId);
        if (matches[0]) picks.push(matches[0]);
        if (matches[1]) picks.push(matches[1]);
      }
      if (picks.length < 4) {
        for (const p of inStockBoxItems) {
          if (!picks.some((x) => x.id === p.id)) picks.push(p);
          if (picks.length >= 4) break;
        }
      }
      const chosen = picks.slice(0, targetGrams <= 500 ? 4 : targetGrams <= 1000 ? 5 : 6);
      const flavors: CustomBoxFlavorSelection[] = [];
      let actualGrams = 0;
      const slice = Math.ceil(targetGrams / Math.max(1, chosen.length));
      chosen.forEach((prod, idx) => {
        if (actualGrams >= targetGrams) return;
        const pieceW = getPieceWeightGrams(prod);
        const rem = targetGrams - actualGrams;
        const target = idx === chosen.length - 1 ? rem : Math.min(rem, slice);
        const pieces = Math.max(1, Math.ceil(target / pieceW));
        const grams = Math.round(pieces * pieceW);
        const isChoc = supportsChocolateTypeSelection(prod);
        const defaultChocId = isChoc ? getDefaultChocolateType(prod) : undefined;
        const chocOpt = getChocolateTypeOption(defaultChocId);
        const effectiveKg = getEffectivePricePerKg(prod, data.settings, chocOpt?.id);
        actualGrams += grams;
        flavors.push({
          productId: prod.id,
          nameSnapshot: prod.name,
          chocolateType: chocOpt?.id,
          chocolateTypeLabel: chocOpt?.name,
          defaultChocolateType: defaultChocId,
          isChocolateCustomized: false,
          pieces,
          pieceWeightGrams: pieceW,
          grams,
          unitPricePer100g: effectiveKg / 10,
          imageUrl: prod.imageUrl,
        });
      });
      const subtotal =
        Math.round((computeBoxContentsCost(flavors) + (defaultPkg?.surchargeUsd ?? 0)) * 100) / 100;
      return {
        id,
        title,
        subtitle,
        targetGrams,
        actualGrams,
        flavors,
        subtotal,
        imageUrl: chosen[0]?.imageUrl || imageFallback,
        packaging: defaultPkg,
      };
    };

    return [
      buildPreset(
        'curated-500',
        { en: '0.5 kg Beirut Tasting Box', ar: 'علبة التذوق الفاخرة (0.5 كغ)' },
        { en: '4 bestselling Peyrano & Belgian pralines', ar: '4 من أشهر نكهات بيرانو والبلجيكي' },
        500,
        ['sub-peyrano', 'sub-belgian'],
        '/media/Untitled-1_19a6a9.webp',
      ),
      buildPreset(
        'curated-1000',
        { en: '1 kg Classic House Mix', ar: 'تشكيلة بيرانو الكلاسيكية (1 كغ)' },
        { en: 'Belgian, Signature, Special & Pistachio Verdi', ar: 'مزيج البلجيكي والكلاسيكي والسبسيال والفستق' },
        1000,
        ['sub-belgian', 'sub-peyrano', 'sub-special', 'sub-verdi'],
        '/media/ChatGPT_Image_Apr_25_2026_06_43_23_AM_8d1b9e.webp',
      ),
      buildPreset(
        'curated-1500',
        { en: '1.5 kg Grand Celebration Box', ar: 'علبة المناسبات الكبرى (1.5 كغ)' },
        { en: 'Our signature luxury hosting assortment', ar: 'تشكيلة الضيافة الفاخرة للمناسبات والهدايا' },
        1500,
        ['sub-belgian', 'sub-transparent', 'sub-special', 'sub-verdi'],
        '/media/ch_aef72a.webp',
      ),
    ].filter((b) => b.flavors.length > 0);
  }, [data.products, data.packagingOptions, data.settings]);

  const handleAddCuratedBox = (preset: (typeof curatedBoxes)[number]) => {
    addCustomBoxToCart({
      type: 'custom_box',
      boxId: `box-${Date.now().toString(36)}`,
      targetWeightGrams: preset.targetGrams,
      actualWeightGrams: preset.actualGrams,
      flavors: preset.flavors,
      packagingId: preset.packaging?.id || 'pkg-standard',
      packagingNameSnapshot: preset.packaging?.name,
      packagingSurchargeUsd: preset.packaging?.surchargeUsd ?? 0,
      isGift: false,
      computedSubtotalUsd: preset.subtotal,
    });
    setCuratedAddedId(preset.id);
    setTimeout(() => setCuratedAddedId((curr) => (curr === preset.id ? null : curr)), 2200);
    onOpenCart?.();
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const readyOrderCards = [
    {
      id: 'plate',
      badgeEn: `${plateProducts.length} Platters`,
      badgeAr: `${plateProducts.length} صينية`,
      titleEn: catalogOnly ? 'Event Chocolate Plates' : 'Order a Chocolate Plate',
      titleAr: catalogOnly ? 'صواني الشوكولا للمناسبات' : 'اطلب صينية شوكولا',
      subEn: 'Ready hosting, wedding & event trays',
      subAr: 'صواني ضيافة جاهزة للأعراس والمناسبات',
      imageUrl: plateProducts[0]?.imageUrl || '/media/plates_8fcacb.webp',
      onClick: () =>
        catalogOnly
          ? onOpenFullCatalog('sub-plates')
          : onStartBoxBuilder(undefined, undefined, 'plates'),
    },
    {
      id: 'bar',
      badgeEn: `${barProducts.length} Artisan Bars`,
      badgeAr: `${barProducts.length} ألواح`,
      titleEn: catalogOnly ? 'Artisan Chocolate Bars' : 'Order a Chocolate Bar',
      titleAr: catalogOnly ? 'ألواح الشوكولا الحرفية' : 'اطلب لوح شوكولا',
      subEn: 'Dubai Kunafa & signature studio bars',
      subAr: 'ألواح الكنافة والشوكولا الفاخرة',
      imageUrl: barProducts[0]?.imageUrl || '/media/ChatGPT_Image_Apr_25_2026_06_43_23_AM_8d1b9e.webp',
      onClick: () =>
        catalogOnly
          ? onOpenFullCatalog('sub-bars')
          : onStartBoxBuilder(undefined, undefined, 'bars'),
    },
    {
      id: 'ready',
      badgeEn: '1-Tap Gift',
      badgeAr: 'هدية فورية',
      titleEn: 'Ready-Made Gift Boxes',
      titleAr: 'علب هدايا جاهزة',
      subEn: 'Curated Beirut mixes in 1 tap',
      subAr: 'تشكيلات بيرانو جاهزة بضغطة',
      imageUrl: '/media/ch_aef72a.webp',
      onClick: () =>
        catalogOnly ? onOpenFullCatalog('sub-transparent') : scrollToSection('curated-boxes'),
    },
  ];

  return (
    <div className="pb-16 md:pb-0">
      {/* =================================================================== */}
      {/* 1. COMPACT BOUTIQUE HERO + CLEAR "WHAT WOULD YOU LIKE TO ORDER?"    */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-6 pb-6 sm:pb-10 space-y-4 sm:space-y-6">
        {/* Compact High-Impact Brand Banner with Subtle Faded Chocolate Photography */}
        <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-[#180E09] text-[#FAF4EC] border border-[#D9AA5C]/40 ring-1 ring-inset ring-[#E5C282]/20 shadow-xl shadow-[#180E09]/25">
          {/* Atmospheric Faded Chocolate Background */}
          <div className="absolute inset-0 pointer-events-none select-none">
            <SmartImage
              src="/media/ChatGPT_Image_Jan_22_2026_05_27_23_AM_570741.webp"
              alt="Peyrano Handcrafted Chocolate Assortment"
              loading="eager"
              className="w-full h-full object-cover object-center opacity-70 scale-[1.03] saturate-[1.08]"
            />
            {/* Directional Velvet Espresso Fade (Keeps Text Ultra-Legible While Chocolates Shine Through) */}
            <div
              className={`absolute inset-0 ${
                isAr
                  ? 'bg-gradient-to-l from-[#120905]/92 via-[#1A0E08]/72 to-[#1A0E08]/25'
                  : 'bg-gradient-to-r from-[#120905]/92 via-[#1A0E08]/72 to-[#1A0E08]/25'
              }`}
            />
            {/* Soft Top/Bottom Vignette + Warm Champagne Gold Ambient Glow */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 65% 85% at 85% 20%, rgba(229, 194, 130, 0.22) 0%, transparent 65%), linear-gradient(to top, rgba(16, 9, 5, 0.72) 0%, transparent 45%)',
              }}
            />
          </div>

          <div className="relative px-4 sm:px-8 py-4 sm:py-8 flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-6">
            <div className="space-y-1.5 sm:space-y-2 max-w-xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#120905]/55 backdrop-blur-xs border border-[#E5C282]/35 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[#EED097]">
                <Sparkles className="w-3 h-3 text-[#E5C282]" />
                <span>
                  {isAr
                    ? 'بيروت · منذ 1996 · مباشرة من المصنع'
                    : 'Beirut · Est. 1996 · Factory-Direct'}
                </span>
              </span>
              <h1 className="font-display text-[1.5rem] sm:text-4xl font-semibold tracking-tight leading-[1.12] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
                {isAr
                  ? 'شوكولا بيرانو الفاخرة، على ذوقك'
                  : 'Fine Lebanese Chocolate, Ordered Your Way'}
              </h1>
              <p className="text-xs sm:text-sm text-[#F3E7DA]/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
                {isAr
                  ? 'دفع عبر ويش موني أو عند الاستلام · توصيل في لبنان واستلام مجاني من الطيونة'
                  : 'Whish Money or Cash on Delivery · Lebanon delivery & free Tayyouneh pickup'}
              </p>
            </div>

            {catalogOnly ? (
              <a
                href={buildWhatsappUrl(
                  data.settings.whatsappNumber,
                  isAr
                    ? 'مرحباً مصنع بيرانو للشوكولا، أتصفح الكتالوج وأود الاستفسار.'
                    : 'Hello Peyrano Chocolate Factory, I am browsing your catalogue and would like to inquire.',
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#25D366] text-[#0D2917] text-xs font-extrabold self-start md:self-auto shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isAr ? 'وضع الكتالوج · واتساب' : 'Catalogue Mode · WhatsApp'}</span>
              </a>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartBoxBuilder()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:px-6 sm:py-3.5 rounded-full bg-gradient-to-r from-[#D4A455] to-[#EAC98B] text-[#170D08] text-xs sm:text-sm font-extrabold shadow-lg shadow-black/35 ring-1 ring-inset ring-white/35 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                >
                  <Gift className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'صمّم علبتك الخاصة' : 'Customize Your Box'}</span>
                  {isAr ? (
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                  ) : (
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* CLEAR TWO-ROW "WHAT WOULD YOU LIKE TO ORDER?" SHOWCASE */}
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
                {catalogOnly
                  ? isAr
                    ? 'استعرض أقسام بيرانو'
                    : 'Explore Peyrano Creations'
                  : isAr
                    ? 'صمّم علبتك حسب النوع'
                    : 'Build a Custom Assorted Box'}
              </span>
              <h2 className="font-display text-lg sm:text-2xl font-semibold text-[var(--ink-primary)]">
                {catalogOnly
                  ? isAr
                    ? 'ماذا تودّ أن تتصفح اليوم؟'
                    : 'What Would You Like to Explore?'
                  : isAr
                    ? 'ماذا تودّ أن تطلب اليوم؟'
                    : 'What Would You Like to Order?'}
              </h2>
            </div>
            {catalogOnly && (
              <button
                type="button"
                onClick={() => onOpenFullCatalog()}
                className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer shrink-0"
              >
                {isAr ? `كل الأصناف (${data.products.length})` : `All ${data.products.length} Items →`}
              </button>
            )}
          </div>

          {/* ROW 1: ALL DEDICATED CUSTOM BOX BUILDERS (CHOCOLATE, MALBAN/NOUGA/SALWA, DATES, MLABBAS, VERDI, CRUNCH) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
            {activeBoxBuilders.map(({ builder, itemCount }, bIdx) => {
              const isPrimary = bIdx === 0;
              const hasTiers =
                !builder.usesChocolateTypeTier &&
                Array.isArray(builder.qualityTiers) &&
                builder.qualityTiers.length > 0;
              const badgeText = isPrimary
                ? isAr
                  ? 'الأكثر طلباً'
                  : 'Most Popular'
                : builder.id === 'builder-heritage'
                  ? isAr
                    ? 'فاخر وعادي'
                    : 'Premium & Normal'
                  : builder.id === 'builder-dates'
                    ? isAr
                      ? 'محشو ومغطّس'
                      : 'Stuffed & Dipped'
                    : builder.id === 'builder-mlabbas'
                      ? isAr
                        ? '3 أنواع'
                        : '3 Types'
                      : builder.fixedPricePerKg
                        ? `$${builder.fixedPricePerKg}/kg`
                        : hasTiers
                          ? isAr
                            ? `${builder.qualityTiers!.length} فئات`
                            : `${builder.qualityTiers!.length} Tiers`
                          : isAr
                            ? `${itemCount} صنف`
                            : `${itemCount} Varieties`;

              return (
                <button
                  key={builder.id}
                  type="button"
                  onClick={() =>
                    catalogOnly
                      ? onOpenFullCatalog()
                      : onStartBoxBuilder(undefined, undefined, builder.id)
                  }
                  className={`group relative rounded-2xl overflow-hidden text-start flex flex-col bg-[var(--bg-elevated)] transition duration-300 cursor-pointer active:scale-[0.985] ${
                    isPrimary
                      ? 'border-2 border-[#C89B4F] shadow-md shadow-[#A6722E]/20 ring-1 ring-[#DFB975]/40'
                      : 'border border-[var(--border-subtle)] hover:border-[var(--accent)] shadow-xs hover:shadow-md'
                  }`}
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1D120D]">
                    <SmartImage
                      src={builder.imageUrl}
                      alt={tLoc(builder.name, lang)}
                      loading="eager"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    <span
                      className={`absolute top-2 start-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow-xs ${
                        isPrimary || hasTiers
                          ? 'bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08]'
                          : 'bg-[#180E09]/85 text-[#FAF4EC]'
                      }`}
                    >
                      {badgeText}
                    </span>
                  </div>

                  <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-1.5">
                    <div>
                      <h3 className="text-sm font-extrabold text-[var(--ink-primary)] group-hover:text-[var(--accent)] leading-snug transition">
                        {tLoc(builder.shortName || builder.name, lang)}
                      </h3>
                      <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-snug line-clamp-2">
                        {tLoc(builder.description, lang)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent)] pt-1">
                      <span>
                        {catalogOnly
                          ? isAr
                            ? 'تصفح'
                            : 'View'
                          : isAr
                            ? 'صمّم العلبة'
                            : 'Build Box'}
                      </span>
                      <ArrowIcon className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* ROW 2: READY-TO-ORDER PLATES, ARTISAN BARS & 1-TAP GIFT BOXES */}
          <div className="space-y-2">
            <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--ink-muted)]">
              {isAr ? 'أو اطلب مباشرة بدون تصميم:' : 'Or Order Ready-Made Directly:'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {readyOrderCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={card.onClick}
                  className="group flex items-center gap-3.5 p-2.5 sm:p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] shadow-xs hover:shadow-md text-start transition cursor-pointer active:scale-[0.985]"
                >
                  <div className="relative w-20 h-20 sm:w-22 sm:h-22 rounded-xl overflow-hidden bg-[#1D120D] shrink-0">
                    <SmartImage
                      src={card.imageUrl}
                      alt={isAr ? card.titleAr : card.titleEn}
                      loading="eager"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[var(--bg-soft)] text-[var(--accent)]">
                      {isAr ? card.badgeAr : card.badgeEn}
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)] group-hover:text-[var(--accent)] leading-tight transition">
                      {isAr ? card.titleAr : card.titleEn}
                    </h3>
                    <p className="text-[11px] text-[var(--ink-muted)] leading-snug line-clamp-1">
                      {isAr ? card.subAr : card.subEn}
                    </p>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--accent)]">
                      <span>{catalogOnly ? (isAr ? 'تصفح' : 'View') : isAr ? 'اطلب الآن' : 'Shop Now'}</span>
                      <ArrowIcon className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {catalogOnly && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => onOpenFullCatalog()}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink-primary)] transition cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>
                  {isAr
                    ? `تصفح الكتالوج الكامل (${data.products.length})`
                    : `Browse Full Catalog (${data.products.length})`}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. 1-TAP BESTSELLING GIFT BOXES (HORIZONTAL SWIPE ON MOBILE!)       */}
      {/* =================================================================== */}
      {!catalogOnly && curatedBoxes.length > 0 && (
        <section
          id="curated-boxes"
          className="scroll-mt-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                {isAr ? 'اطلب بضغطة واحدة' : 'Ready in One Tap'}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
                {isAr ? 'علب الهدايا الجاهزة الأكثر طلباً' : 'Bestselling Ready-Made Boxes'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onStartBoxBuilder()}
              className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {isAr ? 'أو صمّم علبتك الخاصة ←' : 'Or Build Your Own →'}
            </button>
          </div>

          <div className="flex md:grid md:grid-cols-3 gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory pb-2 md:pb-0 no-scrollbar">
            {curatedBoxes.map((preset) => {
              const justAdded = curatedAddedId === preset.id;
              return (
                <div
                  key={preset.id}
                  className="snap-start shrink-0 w-[275px] sm:w-[300px] md:w-auto atelier-card rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div className="relative aspect-[16/10] bg-white overflow-hidden">
                    <SmartImage
                      src={preset.imageUrl}
                      alt={tLoc(preset.title, lang)}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 start-2.5 px-2.5 py-0.5 rounded-full bg-[#180E09]/85 text-[#E5C282] text-xs font-extrabold">
                      {formatWeight(preset.targetGrams, lang)}
                    </span>
                  </div>
                  <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-0.5">
                      <h3 className="font-display text-base sm:text-lg font-semibold text-[var(--ink-primary)]">
                        {tLoc(preset.title, lang)}
                      </h3>
                      <p className="text-xs text-[var(--ink-muted)] line-clamp-1">
                        {tLoc(preset.subtitle, lang)}
                      </p>
                    </div>
                    <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                      {showPrices ? (
                        <span className="text-base font-extrabold text-[var(--ink-primary)]" dir="ltr">
                          {formatUsd(preset.subtotal)}
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-[var(--accent)]">
                          {isAr ? 'عند التأكيد' : 'Quote'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAddCuratedBox(preset)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
                          justAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] shadow-sm'
                        }`}
                      >
                        {justAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>{isAr ? 'أُضيفت ✓' : 'Added ✓'}</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>{isAr ? 'أضف للسلة' : 'Add Box'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* 3. DIRECT BUY: EVENT PLATES & CHOCOLATE BARS (FRONT & CENTER!)      */}
      {/* =================================================================== */}
      <section
        id="plates-and-bars"
        className="scroll-mt-16 border-y border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-8 sm:py-12"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                {isAr ? 'أضف مباشرة إلى السلة' : 'Direct Add to Cart'}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
                {isAr ? 'صواني الشوكولا والألواح الحرفية' : 'Chocolate Plates & Artisan Bars'}
              </h2>
            </div>

            <div className="inline-flex items-center p-1 rounded-full bg-[var(--bg-soft)] border border-[var(--border-subtle)] self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setUnitTab('plates')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  unitTab === 'plates'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {isAr
                  ? `صواني الضيافة (${plateProducts.length})`
                  : `Chocolate Plates (${plateProducts.length})`}
              </button>
              <button
                type="button"
                onClick={() => setUnitTab('bars')}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  unitTab === 'bars'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {isAr
                  ? `ألواح الشوكولا (${barProducts.length})`
                  : `Chocolate Bars (${barProducts.length})`}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {displayedUnitItems.map((item) => {
              const isOutOfStock = !item.inStock || item.status === 'out_of_stock';
              const chosenVariant = selectedVariants[item.id] || item.variants?.[0];
              const qty = getCartQty(item);
              return (
                <div
                  key={`${unitTab}-${item.id}`}
                  className={`group rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5 sm:p-3 flex flex-col justify-between gap-2.5 ${
                    isOutOfStock ? 'opacity-70' : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-white">
                      <SmartImage
                        src={item.imageUrl}
                        alt={tLoc(item.name, lang)}
                        className={`w-full h-full object-cover group-hover:scale-105 transition duration-500 ${
                          isOutOfStock ? 'grayscale-[45%]' : ''
                        }`}
                      />
                      {item.unitWeightGrams && (
                        <span className="absolute top-2 start-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#170D08]/85 text-[#FAF4EC]">
                          {formatWeight(item.unitWeightGrams, lang)}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-semibold text-xs sm:text-sm text-[var(--ink-primary)] leading-snug line-clamp-2">
                        {tLoc(item.name, lang)}
                      </h3>
                      {item.variants && item.variants.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1.5">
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
                                    : 'text-[var(--ink-muted)] border-[var(--border-subtle)]'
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

                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1.5">
                    {showPrices ? (
                      <span className="text-sm font-extrabold text-[var(--ink-primary)]" dir="ltr">
                        {formatUsd(item.pricePerUnit ?? 0)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-[var(--accent)]">
                        {isAr ? 'عند التأكيد' : 'Quote'}
                      </span>
                    )}

                    {isOutOfStock ? (
                      <span className="text-[11px] font-bold text-rose-600">
                        {isAr ? 'نفد' : 'Out'}
                      </span>
                    ) : catalogOnly ? (
                      <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                        {isAr ? 'عرض' : 'View'}
                      </span>
                    ) : qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => updateUnitBarQuantity(item, 1, chosenVariant)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-xs font-bold transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{isAr ? 'أضف' : 'Add'}</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1 px-1 py-0.5 rounded-full bg-[var(--bg-soft)] border border-[var(--border-subtle)]">
                        <button
                          type="button"
                          onClick={() => updateUnitBarQuantity(item, -1, chosenVariant)}
                          aria-label="Decrease quantity"
                          className="p-1 rounded-full bg-[var(--bg-elevated)] text-[var(--ink-primary)] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="min-w-[16px] text-center text-xs font-bold">{qty}</span>
                        <button
                          type="button"
                          onClick={() => updateUnitBarQuantity(item, 1, chosenVariant)}
                          aria-label="Increase quantity"
                          className="p-1 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] cursor-pointer"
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

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() =>
                catalogOnly
                  ? onOpenFullCatalog(unitTab === 'bars' ? 'sub-bars' : 'sub-plates')
                  : onStartBoxBuilder(undefined, undefined, unitTab === 'bars' ? 'bars' : 'plates')
              }
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink-primary)] transition cursor-pointer"
            >
              <span>
                {unitTab === 'plates'
                  ? isAr
                    ? `عرض جميع صواني الضيافة (${plateProducts.length})`
                    : `View All ${plateProducts.length} Chocolate Plates`
                  : isAr
                    ? `عرض جميع الألواح (${barProducts.length})`
                    : `View All ${barProducts.length} Chocolate Bars`}
              </span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. SHOP BY OCCASION + COMPACT 2-COL SIGNATURE COLLECTIONS           */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
        {/* Occasion Quick Pills */}
        <div className="space-y-2.5">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink-primary)]">
            {isAr ? 'تسوّق حسب المناسبة' : 'Shop by Occasion'}
          </h2>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {OCCASION_CARDS.map((occ) => (
              <button
                key={occ.id}
                type="button"
                onClick={() =>
                  catalogOnly
                    ? onOpenFullCatalog(occ.subId)
                    : occ.subId === 'sub-plates'
                      ? onStartBoxBuilder(undefined, undefined, 'plates')
                      : onStartBoxBuilder(occ.subId, occ.weightKg)
                }
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink-primary)] transition cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>{isAr ? occ.ar : occ.en}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Compact 2-Col Mobile / 6-Col Desktop Signature Collections */}
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--accent)]">
                {isAr ? 'تشكيلات الشوكولا للعلب' : 'Box-Filling Collections'}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
                {isAr ? 'اختر من تشكيلات بيرانو' : 'Explore Signature Flavors'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowAllCollections((v) => !v)}
              className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer shrink-0"
            >
              {showAllCollections
                ? isAr
                  ? 'المختارات (6)'
                  : 'Show Top 6'
                : isAr
                  ? `عرض الكل (${allBoxSubcategories.length})`
                  : `See All ${allBoxSubcategories.length}`}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {(showAllCollections ? allBoxSubcategories : featuredCollections).map((sub) => {
              const count = productCountBySub[sub.id] || 0;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => (catalogOnly ? onOpenFullCatalog(sub.id) : onStartBoxBuilder(sub.id))}
                  className="group text-start flex flex-col gap-2 cursor-pointer"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[var(--bg-soft)] ring-1 ring-[var(--border-subtle)] group-hover:ring-[var(--accent)] transition">
                    <SmartImage
                      src={sub.imageUrl}
                      alt={tLoc(sub.name, lang)}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  </div>
                  <div className="flex items-baseline justify-between gap-1.5 px-0.5">
                    <h3 className="font-bold text-xs sm:text-sm text-[var(--ink-primary)] group-hover:text-[var(--accent)] line-clamp-1">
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
      </section>

      {/* =================================================================== */}
      {/* 5. CONCISE UNIQUE VALUE PROPOSITION + WHOLESALE / ABOUT STRIP       */}
      {/*    (Long heritage story lives cleanly on /about!)                   */}
      {/* =================================================================== */}
      <section className="bg-[#180E09] text-[#FAF4EC] border-t border-[#D9AA5C]/25 py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <Award className="w-5 h-5 text-[#E5C282] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-white">
                  {isAr ? 'مباشرة من مصنعنا منذ 1996' : 'Factory-Direct Since 1996'}
                </p>
                <p className="text-xs text-[#DACBBE]/80">
                  {isAr
                    ? 'كوفرتور بلجيكي وشوكولا بيرانو طازجة يومياً من الطيونة بأسعار المصنع.'
                    : 'Fresh daily Belgian & Peyrano chocolate direct from our Tayyouneh factory.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <Gift className="w-5 h-5 text-[#E5C282] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-white">
                  {isAr ? 'هدايا وأعراس وشركات' : 'Gifting, Weddings & Corporate'}
                </p>
                <p className="text-xs text-[#DACBBE]/80">
                  {isAr
                    ? 'بطاقات إهداء مجانية، إخفاء السعر للهدايا، وصواني فاخرة لكل المناسبات.'
                    : 'Free gift cards, price-free gift receipts, and custom event platters.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <Shield className="w-5 h-5 text-[#E5C282] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-white">
                  {isAr ? 'تقدير قوى الأمن الداخلي — خصم 10%' : '10% Lebanese ISF Appreciation'}
                </p>
                <p className="text-xs text-[#DACBBE]/80">
                  {isAr
                    ? 'عند إبراز البطاقة في صالة الطيونة أو عبر واتساب.'
                    : 'Honored upon presenting ID at our Tayyouneh showroom or via WhatsApp.'}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="inline-flex items-center gap-2 text-[#DFCFC0]">
              <Store className="w-4 h-4 text-[#E5C282]" />
              <span>
                {isAr
                  ? 'صالة عرض الطيونة، بيروت · الإثنين–السبت 9ص–8م'
                  : 'Tayyouneh Showroom, Beirut · Mon–Sat 9 AM – 8 PM'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={wholesaleWhatsapp}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] font-extrabold transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{isAr ? 'الجملة والمناسبات' : 'Wholesale & Events'}</span>
              </a>
              <button
                type="button"
                onClick={onOpenAbout}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold transition cursor-pointer"
              >
                {isAr ? 'قصتنا منذ 1996' : 'Our Story'}
              </button>
              <button
                type="button"
                onClick={onOpenContact}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-[#E5C282] font-bold transition cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{isAr ? 'العنوان والتواصل' : 'Location & Contact'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
