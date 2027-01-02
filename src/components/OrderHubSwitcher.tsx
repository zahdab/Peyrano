import React from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import type { BoxBuilderConfig, Language, Subcategory } from '../types';
import { tLoc } from '../utils/calculations';
import { SmartImage } from './SmartImage';

export interface UnitOrderTab {
  key: string; // URL slug e.g. 'plates', 'bars', or subcategory.id
  subcategory: Subcategory;
  itemCount: number;
}

interface OrderHubSwitcherProps {
  lang: Language;
  builders: BoxBuilderConfig[];
  builderItemCounts: Map<string, number>;
  unitTabs: UnitOrderTab[];
  activeKey: string; // builder.id or unitTab.key
  onSelect: (key: string) => void;
  variant?: 'desktop_bar' | 'mobile_screen';
}

interface UnifiedCategoryCard {
  key: string;
  matchKeys: string[];
  title: string;
  imageUrl: string;
  badge: string | null;
  badgeDir?: 'ltr';
  countText: string;
  featured?: boolean;
}

export const OrderHubSwitcher: React.FC<OrderHubSwitcherProps> = ({
  lang,
  builders,
  builderItemCounts,
  unitTabs,
  activeKey,
  onSelect,
  variant = 'desktop_bar',
}) => {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const isMobileScreen = variant === 'mobile_screen';

  const getBuilderTag = (builder: BoxBuilderConfig): { label: string; isLtr?: boolean } | null => {
    if (builder.usesChocolateTypeTier) {
      return { label: '$15–$30/kg', isLtr: true };
    }
    if (builder.qualityTiers && builder.qualityTiers.length > 0) {
      const rates = builder.qualityTiers
        .map((t) => Number(t.pricePerKg || 0))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (rates.length > 0) {
        const lo = Math.min(...rates);
        const hi = Math.max(...rates);
        return { label: lo === hi ? `$${lo}/kg` : `$${lo}–$${hi}/kg`, isLtr: true };
      }
    }
    if (builder.fixedPricePerKg) {
      return { label: `$${builder.fixedPricePerKg}/kg`, isLtr: true };
    }
    return null;
  };

  const toBuilderCard = (builder: BoxBuilderConfig, isFirst: boolean): UnifiedCategoryCard => {
    const tag = getBuilderTag(builder);
    const itemCount = builderItemCounts.get(builder.id) || 0;
    return {
      key: builder.id,
      matchKeys: [builder.id, builder.slug],
      title: tLoc(builder.shortName || builder.name, lang),
      imageUrl: builder.imageUrl,
      badge: tag?.label || null,
      badgeDir: tag?.isLtr ? 'ltr' : undefined,
      countText: isAr ? `${itemCount} صنف · صمّم علبتك` : `${itemCount} items · Custom box`,
      featured: isFirst,
    };
  };

  const toUnitCard = (tab: UnitOrderTab): UnifiedCategoryCard => {
    const isPlates = tab.key === 'plates' || tab.subcategory.id === 'sub-plates';
    const isBars = tab.key === 'bars' || tab.subcategory.id === 'sub-bars';
    const shortTitle = isPlates
      ? isAr
        ? 'صواني الشوكولا'
        : 'Chocolate Plates'
      : isBars
        ? isAr
          ? 'ألواح الشوكولا'
          : 'Chocolate Bars'
        : tLoc(tab.subcategory.name, lang);
    const badge = isPlates
      ? isAr
        ? `${tab.itemCount} صينية ضيافة`
        : `${tab.itemCount} Event Platters`
      : isBars
        ? isAr
          ? 'كنافة وألواح فاخرة'
          : 'Kunafa & Studio Bars'
        : isAr
          ? 'طلب مباشر'
          : 'Ready to Order';

    return {
      key: tab.key,
      matchKeys: [tab.key, tab.subcategory.id],
      title: shortTitle,
      imageUrl: tab.subcategory.imageUrl,
      badge,
      countText: isAr ? `${tab.itemCount} صنف · جاهز للطلب` : `${tab.itemCount} items · Ready to order`,
    };
  };

  // Order flagship categories together cleanly:
  // Chocolate Box -> Chocolate Plates -> Chocolate Bars -> Remaining Box Builders -> Any extra unit collections
  const primaryBuilder = builders[0];
  const restBuilders = builders.slice(1);
  const platesTab = unitTabs.find((u) => u.key === 'plates' || u.subcategory.id === 'sub-plates');
  const barsTab = unitTabs.find((u) => u.key === 'bars' || u.subcategory.id === 'sub-bars');
  const otherUnitTabs = unitTabs.filter((u) => u !== platesTab && u !== barsTab);

  const allCards: UnifiedCategoryCard[] = [
    ...(primaryBuilder ? [toBuilderCard(primaryBuilder, true)] : []),
    ...(platesTab ? [toUnitCard(platesTab)] : []),
    ...(barsTab ? [toUnitCard(barsTab)] : []),
    ...restBuilders.map((b) => toBuilderCard(b, false)),
    ...otherUnitTabs.map((u) => toUnitCard(u)),
  ];

  return (
    <section
      aria-label={isAr ? 'اختر القسم الذي تريد الطلب منه' : 'Choose a category to order'}
      className={isMobileScreen ? 'space-y-4 pb-16' : 'space-y-2.5'}
    >
      {isMobileScreen ? (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isAr ? 'أقسام مصنع بيرانو' : 'Peyrano Collections'}</span>
          </span>
          <h1 className="font-display text-2xl font-semibold text-[var(--ink-primary)] tracking-tight">
            {isAr ? 'ماذا تودّ أن تطلب اليوم؟' : 'What Would You Like to Order?'}
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            {isAr
              ? 'اختر القسم المطلوب — علب مصمّمة، صواني مناسبات، ألواح شوكولا، ملبن، تمور وملبّس.'
              : 'Choose any category — custom boxes, event plates, artisan bars, malban, dates & mlabbas.'}
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--ink-muted)]">
            {isAr ? 'أقسام الطلب:' : 'Shop by Category:'}
          </span>
          <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
            {isAr ? `${allCards.length} أقسام متاحة` : `${allCards.length} categories`}
          </span>
        </div>
      )}

      {/* UNIFIED EQUAL-WEIGHT CATEGORY GRID (Balances 3x3 for 9 items or 4x2 for 8 items!) */}
      <div
        className={
          isMobileScreen
            ? 'grid grid-cols-2 gap-3'
            : allCards.length % 3 === 0 && allCards.length % 4 !== 0
              ? 'grid grid-cols-2 sm:grid-cols-3 gap-2.5'
              : 'grid grid-cols-2 sm:grid-cols-4 gap-2.5'
        }
      >
        {allCards.map((card) => {
          const selected = !isMobileScreen && card.matchKeys.includes(activeKey);
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onSelect(card.key)}
              className={`group rounded-2xl overflow-hidden border-2 text-start transition cursor-pointer flex flex-col active:scale-[0.985] ${
                selected
                  ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md ring-1 ring-[#D9AA5C]/60'
                  : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)] shadow-2xs'
              }`}
            >
              <div
                className={`relative w-full overflow-hidden bg-[#1D120D] ${
                  isMobileScreen ? 'h-24' : 'h-16 sm:h-20'
                }`}
              >
                <SmartImage
                  src={card.imageUrl}
                  alt={card.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#160C07]/65 via-transparent to-transparent" />
                {card.badge && (
                  <span
                    className="absolute bottom-1.5 start-1.5 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-extrabold bg-[#180E09]/85 text-[#E5C282] backdrop-blur-xs"
                    dir={card.badgeDir}
                  >
                    {card.badge}
                  </span>
                )}
                {selected && (
                  <span className="absolute top-1.5 end-1.5 w-5 h-5 rounded-full bg-[#D9AA5C] text-[#170D08] flex items-center justify-center shadow">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </div>
              <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1">
                <p className="text-xs sm:text-sm font-extrabold leading-snug">
                  {card.title}
                </p>
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[10px] font-semibold ${
                      selected ? 'text-[#E5C282]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {card.countText}
                  </span>
                  {isMobileScreen && (
                    <ArrowIcon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
