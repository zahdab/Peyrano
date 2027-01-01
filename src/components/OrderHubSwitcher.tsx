import React from 'react';
import { ArrowLeft, ArrowRight, Check, Gift, ShoppingBag, Sparkles } from 'lucide-react';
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

  const getBuilderTag = (builder: BoxBuilderConfig): string | null => {
    if (builder.usesChocolateTypeTier) {
      return isAr ? 'بلجيكي · بيرانو · يامي' : 'Belgian · Peyrano · Yummy';
    }
    if (builder.qualityTiers && builder.qualityTiers.length > 0) {
      if (builder.id === 'builder-heritage') return isAr ? 'فاخر / عادي' : 'Premium / Normal';
      if (builder.id === 'builder-dates') return isAr ? 'محشو / مغطّس' : 'Stuffed / Dipped';
      if (builder.id === 'builder-mlabbas') return isAr ? '3 أنواع' : '3 Types';
      return isAr ? `${builder.qualityTiers.length} فئات` : `${builder.qualityTiers.length} Tiers`;
    }
    if (builder.fixedPricePerKg) {
      return `$${builder.fixedPricePerKg}/kg`;
    }
    return null;
  };

  return (
    <section
      aria-label={isAr ? 'اختر ماذا تريد أن تطلب' : 'Choose what to order'}
      className={isMobileScreen ? 'space-y-5 pb-16' : 'space-y-3'}
    >
      {isMobileScreen && (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isAr ? 'اطلب من مصنع بيرانو' : 'Order from Peyrano'}</span>
          </span>
          <h1 className="font-display text-2xl font-semibold text-[var(--ink-primary)] tracking-tight">
            {isAr ? 'ماذا تودّ أن تطلب اليوم؟' : 'What Would You Like to Order?'}
          </h1>
          <p className="text-xs text-[var(--ink-muted)]">
            {isAr
              ? 'اختر نوع العلبة للبدء خطوة بخطوة، أو أضف الصواني والألواح مباشرة.'
              : 'Pick a box type to start step-by-step, or shop ready plates & bars directly.'}
          </p>
        </div>
      )}

      {/* Group 1: Custom Assorted Box Builders (Vertical photo-top cards -> ZERO text truncation!) */}
      {builders.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--ink-muted)]">
            <Gift className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              {isAr ? 'صمّم علبة حسب ذوقك:' : 'Build a Custom Box:'}
            </span>
          </div>
          <div
            className={
              isMobileScreen
                ? 'grid grid-cols-2 gap-3'
                : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5'
            }
          >
            {builders.map((builder) => {
              const selected = !isMobileScreen && activeKey === builder.id;
              const itemCount = builderItemCounts.get(builder.id) || 0;
              const tag = getBuilderTag(builder);
              return (
                <button
                  key={builder.id}
                  type="button"
                  onClick={() => onSelect(builder.id)}
                  className={`group rounded-2xl overflow-hidden border-2 text-start transition cursor-pointer flex flex-col active:scale-[0.985] ${
                    selected
                      ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md ring-1 ring-[#D9AA5C]/60'
                      : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)] shadow-2xs'
                  }`}
                >
                  <div
                    className={`relative w-full overflow-hidden bg-[#1D120D] ${
                      isMobileScreen ? 'h-24' : 'h-16'
                    }`}
                  >
                    <SmartImage
                      src={builder.imageUrl}
                      alt={tLoc(builder.name, lang)}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#160C07]/60 via-transparent to-transparent" />
                    {tag && (
                      <span
                        className="absolute bottom-1.5 start-1.5 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-[#180E09]/85 text-[#E5C282] backdrop-blur-xs"
                        dir={tag.startsWith('$') ? 'ltr' : undefined}
                      >
                        {tag}
                      </span>
                    )}
                    {selected && (
                      <span className="absolute top-1.5 end-1.5 w-5 h-5 rounded-full bg-[#D9AA5C] text-[#170D08] flex items-center justify-center shadow">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
                    <p className="text-xs sm:text-[13px] font-extrabold leading-snug">
                      {tLoc(builder.shortName || builder.name, lang)}
                    </p>
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[10px] font-semibold ${
                          selected ? 'text-[#E5C282]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {isAr ? `${itemCount} صنف` : `${itemCount} items`}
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
        </div>
      )}

      {/* Group 2: Ready-to-Buy Direct Items (Gift Plates, Chocolate Bars, & Any Future Unit Collections) */}
      {unitTabs.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--ink-muted)]">
            <ShoppingBag className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              {isAr
                ? 'أو أضف مباشرة إلى السلة (صواني وألواح جاهزة):'
                : 'Or Add Directly to Cart (Ready Plates & Bars):'}
            </span>
          </div>
          <div
            className={
              isMobileScreen
                ? 'grid grid-cols-1 gap-2.5'
                : 'flex flex-wrap gap-2.5'
            }
          >
            {unitTabs.map((tab) => {
              const selected =
                !isMobileScreen && (activeKey === tab.key || activeKey === tab.subcategory.id);
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onSelect(tab.key)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border-2 text-start transition cursor-pointer active:scale-[0.99] ${
                    isMobileScreen ? 'w-full' : 'min-w-[220px] flex-1 sm:flex-initial'
                  } ${
                    selected
                      ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md ring-1 ring-[#D9AA5C]/60'
                      : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)] shadow-2xs'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-white shrink-0 border border-black/15">
                    <SmartImage
                      src={tab.subcategory.imageUrl}
                      alt={tLoc(tab.subcategory.name, lang)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold leading-snug">
                      {tLoc(tab.subcategory.name, lang)}
                    </p>
                    <p
                      className={`text-[11px] font-semibold mt-0.5 ${
                        selected ? 'text-[#E5C282]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {isAr
                        ? `${tab.itemCount} صنف · إضافة فورية للسلة`
                        : `${tab.itemCount} items · Direct add to cart`}
                    </p>
                  </div>
                  {selected ? (
                    <Check className="w-4 h-4 text-[#E5C282] shrink-0 stroke-[3]" />
                  ) : (
                    <ArrowIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
