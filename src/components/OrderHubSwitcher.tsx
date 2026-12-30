import React from 'react';
import { Check, Gift, ShoppingBag } from 'lucide-react';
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
}

export const OrderHubSwitcher: React.FC<OrderHubSwitcherProps> = ({
  lang,
  builders,
  builderItemCounts,
  unitTabs,
  activeKey,
  onSelect,
}) => {
  const isAr = lang === 'ar';

  return (
    <section
      aria-label={isAr ? 'اختر ماذا تريد أن تطلب' : 'Choose what to order'}
      className="space-y-3"
    >
      {/* Group 1: Custom Assorted Box Builders */}
      {builders.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--ink-muted)]">
            <Gift className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              {isAr ? 'صمّم علبة حسب ذوقك:' : 'Build a Custom Box:'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {builders.map((builder) => {
              const selected = activeKey === builder.id;
              const itemCount = builderItemCounts.get(builder.id) || 0;
              return (
                <button
                  key={builder.id}
                  type="button"
                  onClick={() => onSelect(builder.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl border-2 text-start transition cursor-pointer ${
                    selected
                      ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md ring-1 ring-[#D9AA5C]/60'
                      : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl overflow-hidden bg-white shrink-0 border border-black/15">
                    <SmartImage
                      src={builder.imageUrl}
                      alt={tLoc(builder.name, lang)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                      {tLoc(builder.shortName || builder.name, lang)}
                    </p>
                    <p
                      className={`text-[10px] font-semibold mt-0.5 truncate ${
                        selected ? 'text-[#E5C282]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {isAr ? `${itemCount} صنف` : `${itemCount} varieties`}
                    </p>
                  </div>
                  {selected && (
                    <Check className="w-4 h-4 text-[#E5C282] shrink-0 stroke-[3]" />
                  )}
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
          <div className="flex flex-wrap gap-2.5">
            {unitTabs.map((tab) => {
              const selected = activeKey === tab.key || activeKey === tab.subcategory.id;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onSelect(tab.key)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-2xl border-2 text-start transition cursor-pointer min-w-[180px] sm:min-w-[210px] flex-1 sm:flex-initial ${
                    selected
                      ? 'bg-[#180E09] text-[#FAF4EC] border-[#D9AA5C] shadow-md ring-1 ring-[#D9AA5C]/60'
                      : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-white shrink-0 border border-black/15">
                    <SmartImage
                      src={tab.subcategory.imageUrl}
                      alt={tLoc(tab.subcategory.name, lang)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                      {tLoc(tab.subcategory.name, lang)}
                    </p>
                    <p
                      className={`text-[10px] font-semibold mt-0.5 truncate ${
                        selected ? 'text-[#E5C282]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {isAr
                        ? `${tab.itemCount} صنف · إضافة فورية`
                        : `${tab.itemCount} items · Direct buy`}
                    </p>
                  </div>
                  {selected && (
                    <Check className="w-4 h-4 text-[#E5C282] shrink-0 stroke-[3]" />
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
