import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Eye, Gift, MessageCircle, Plus, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types';
import { buildWhatsappUrl, formatUsd, formatWeight, tLoc } from '../utils/calculations';
import {
  getChocolateTypePrices,
  getEffectivePricePerKg,
  PEYRANO_CHOCOLATE_TYPES,
  supportsChocolateTypeSelection,
} from '../utils/chocolateTypes';
import { CardSkeleton } from './Reveal';
import { SmartImage } from './SmartImage';

interface CatalogBrowserProps {
  initialSubcategoryId?: string;
  onSubcategoryChange?: (subId: string) => void;
  onStartBoxWithSubcategory: (subId: string) => void;
}

const CATALOG_BATCH_SIZE = 20;

export const CatalogBrowser: React.FC<CatalogBrowserProps> = ({
  initialSubcategoryId,
  onSubcategoryChange,
  onStartBoxWithSubcategory,
}) => {
  const { data, lang, updateUnitBarQuantity } = useStore();
  const [selectedSub, setSelectedSub] = useState<string>(initialSubcategoryId || 'all');

  useEffect(() => {
    setSelectedSub(initialSubcategoryId || 'all');
  }, [initialSubcategoryId]);

  const handleSelectSub = (subId: string) => {
    setSelectedSub(subId);
    onSubcategoryChange?.(subId);
  };
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState<number>(CATALOG_BATCH_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [galleryIdx, setGalleryIdx] = useState(0);

  const showPrices = data.settings.showPrices;
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.products.filter((p) => {
      if (p.status === 'inactive') return false;
      if (selectedSub !== 'all' && p.subcategoryId !== selectedSub) return false;
      if (!q) return true;
      return (
        p.name.en.toLowerCase().includes(q) ||
        p.name.ar.toLowerCase().includes(q) ||
        p.description.en.toLowerCase().includes(q) ||
        p.description.ar.toLowerCase().includes(q) ||
        (p.skuCode || '').toLowerCase().includes(q)
      );
    });
  }, [data.products, selectedSub, query]);

  useEffect(() => {
    setVisibleCount(CATALOG_BATCH_SIZE);
  }, [selectedSub, query]);

  const hasMore = visibleCount < filtered.length;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLoadingMore(true);
          setTimeout(() => {
            setVisibleCount((prev) => Math.min(prev + CATALOG_BATCH_SIZE, filtered.length));
            setLoadingMore(false);
          }, 220);
        }
      },
      { rootMargin: '280px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, filtered.length]);

  const displayed = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const openQuickView = (prod: Product) => {
    setActiveProduct(prod);
    setGalleryIdx(0);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-16 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 animate-card-in">
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            {lang === 'ar'
              ? `الكتالوج الرسمي الكامل · ${data.products.length} منتجاً`
              : `Complete Official Catalog · ${data.products.length} Creations`}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
            {lang === 'ar' ? 'تصفح جميع منتجات بيرانو' : 'Explore Every Peyrano Creation'}
          </h1>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'ar' ? 'ابحث بالاسم أو الكود...' : 'Search by name, filling, or SKU...'
            }
            className="w-full ps-10 pe-4 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      {catalogOnly && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--accent-soft)]/70 border border-[var(--accent)]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--ink-primary)]">
            <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>{lang === 'ar' ? 'وضع الكتالوج للعرض فقط: ' : 'Catalogue Mode Only: '}</strong>
              {lang === 'ar'
                ? 'يمكنك تصفح جميع الأصناف والتشكيلات هنا. الطلب الإلكتروني متوقف حالياً — تفضل بزيارة صالة عرض الطيونة أو تواصل معنا عبر واتساب.'
                : 'Browse our complete handcrafted collection online. Online ordering is currently paused — visit our Tayyouneh, Beirut showroom or message us on WhatsApp to inquire.'}
            </p>
          </div>
          <a
            href={buildWhatsappUrl(
              data.settings.whatsappNumber,
              'Hello Peyrano Chocolate Factory, I am browsing your online catalogue and would like to inquire.',
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] text-xs font-bold shrink-0 transition"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'استفسار واتساب' : 'Inquire on WhatsApp'}</span>
          </a>
        </div>
      )}

      {/* Collection Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => handleSelectSub('all')}
          className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
            selectedSub === 'all'
              ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
              : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
          }`}
        >
          {lang === 'ar' ? `الكل (${data.products.length})` : `All (${data.products.length})`}
        </button>
        {data.subcategories.map((sub) => (
          <button
            key={sub.id}
            type="button"
            onClick={() => handleSelectSub(sub.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedSub === sub.id
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
            }`}
          >
            {tLoc(sub.name, lang)}
          </button>
        ))}
      </div>

      <p className="text-xs text-[var(--ink-muted)]">
        {lang === 'ar'
          ? `عرض ${displayed.length} من أصل ${filtered.length} صنفاً`
          : `Showing ${displayed.length} of ${filtered.length} products`}
      </p>

      {/* Product Grid with Progressive Lazy Batch & Staggered Reveal */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {displayed.map((prod, idx) => {
          const isOutOfStock = !prod.inStock || prod.status === 'out_of_stock';
          const sub = data.subcategories.find((s) => s.id === prod.subcategoryId);
          return (
            <div
              key={`${selectedSub}-${prod.id}`}
              style={{ animationDelay: `${(idx % CATALOG_BATCH_SIZE) * 28}ms` }}
              className={`atelier-card animate-card-in rounded-2xl overflow-hidden flex flex-col ${isOutOfStock ? 'opacity-75' : ''}`}
            >
              <button
                type="button"
                onClick={() => openQuickView(prod)}
                className="relative aspect-square bg-white overflow-hidden group cursor-pointer"
              >
                <SmartImage
                  src={prod.imageUrl}
                  alt={tLoc(prod.name, lang)}
                  className={`w-full h-full object-cover group-hover:scale-105 transition duration-500 ${isOutOfStock ? 'grayscale-[45%]' : ''}`}
                />
                {isOutOfStock && (
                  <span className="absolute top-2 start-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                    {lang === 'ar' ? 'نفد من المخزون' : 'Out of Stock'}
                  </span>
                )}
                <span className="absolute top-2 end-2 p-1.5 rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 transition">
                  <Eye className="w-3.5 h-3.5" />
                </span>
                {prod.gallery && prod.gallery.length > 1 && (
                  <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/55 text-white">
                    1/{prod.gallery.length}
                  </span>
                )}
              </button>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  {sub && (
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      {tLoc(sub.name, lang)}
                    </span>
                  )}
                  <h3 className="text-xs sm:text-sm font-semibold text-[var(--ink-primary)] line-clamp-2 leading-snug">
                    {tLoc(prod.name, lang)}
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2">
                    {tLoc(prod.description, lang)}
                  </p>
                </div>

                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  {showPrices ? (
                    <span className="text-xs font-bold text-[var(--ink-primary)]">
                      {prod.sellingMode === 'unit_bar'
                        ? formatUsd(prod.pricePerUnit ?? 0)
                        : `${formatUsd(getEffectivePricePerKg(prod, data.settings) / 10)}/100g`}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-[var(--accent)]">
                      {lang === 'ar' ? 'عند التأكيد' : 'Quote'}
                    </span>
                  )}

                  {isOutOfStock ? (
                    <span className="text-[11px] font-bold text-rose-600">
                      {lang === 'ar' ? 'نفد' : 'Out of Stock'}
                    </span>
                  ) : catalogOnly ? (
                    <button
                      type="button"
                      onClick={() => openQuickView(prod)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--bg-soft)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Eye className="w-3 h-3 text-[var(--accent)]" />
                      <span>{lang === 'ar' ? 'التفاصيل' : 'View'}</span>
                    </button>
                  ) : prod.sellingMode === 'unit_bar' ? (
                    <button
                      type="button"
                      onClick={() => updateUnitBarQuantity(prod, 1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:bg-[var(--accent)] text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{lang === 'ar' ? 'أضف' : 'Add'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStartBoxWithSubcategory(prod.subcategoryId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--ink-primary)] hover:bg-[var(--accent)] hover:text-white text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Gift className="w-3 h-3" />
                      <span>{lang === 'ar' ? 'للعلبة' : 'Box'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {loadingMore &&
          Array.from({ length: 5 }).map((_, i) => <CardSkeleton key={`sk-cat-${i}`} aspect="aspect-square" />)}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="pt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(prev + CATALOG_BATCH_SIZE, filtered.length))}
            className="px-6 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs sm:text-sm font-semibold text-[var(--ink-primary)] transition cursor-pointer"
          >
            {lang === 'ar'
              ? `عرض المزيد (${filtered.length - displayed.length} متبقي)`
              : `Load More (${filtered.length - displayed.length} remaining)`}
          </button>
        </div>
      )}

      {/* Quick View Lightbox Modal */}
      {activeProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveProduct(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-[var(--bg-elevated)] overflow-hidden shadow-2xl border border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 animate-card-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white relative flex flex-col">
              <div className="aspect-square w-full overflow-hidden">
                <SmartImage
                  src={(activeProduct.gallery && activeProduct.gallery[galleryIdx]) || activeProduct.imageUrl}
                  alt={tLoc(activeProduct.name, lang)}
                  className="w-full h-full object-cover"
                />
              </div>
              {activeProduct.gallery && activeProduct.gallery.length > 1 && (
                <div className="flex items-center justify-center gap-2 p-3 bg-[var(--bg-soft)]/50">
                  {activeProduct.gallery.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setGalleryIdx(idx)}
                      className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition cursor-pointer ${
                        galleryIdx === idx ? 'border-[var(--accent)]' : 'border-transparent opacity-65'
                      }`}
                    >
                      <SmartImage src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {activeProduct.skuCode && (
                      <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--accent)]">
                        SKU: {activeProduct.skuCode}
                      </span>
                    )}
                    <h3 className="font-display text-2xl font-semibold text-[var(--ink-primary)]">
                      {tLoc(activeProduct.name, lang)}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveProduct(null)}
                    className="p-1.5 rounded-full hover:bg-[var(--bg-soft)] text-[var(--ink-muted)] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                  {tLoc(activeProduct.description, lang)}
                </p>

                <div className="p-3 rounded-xl bg-[var(--bg-soft)] text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[var(--ink-muted)]">
                      {lang === 'ar' ? 'طريقة البيع:' : 'Selling Mode:'}
                    </span>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {activeProduct.sellingMode === 'unit_bar'
                        ? lang === 'ar'
                          ? `بالقطعة (${formatWeight(activeProduct.unitWeightGrams ?? 250, lang)})`
                          : `By Piece (${formatWeight(activeProduct.unitWeightGrams ?? 250, lang)})`
                        : lang === 'ar'
                          ? 'بالوزن (وحدات 100غ في العلبة)'
                          : 'By Weight (100g Box Units)'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ink-muted)]">
                      {lang === 'ar' ? 'السعر:' : 'Pricing:'}
                    </span>
                    <span className="font-bold text-[var(--accent)]">
                      {showPrices
                        ? activeProduct.sellingMode === 'unit_bar'
                          ? formatUsd(activeProduct.pricePerUnit ?? 0)
                          : `${formatUsd(getEffectivePricePerKg(activeProduct, data.settings) / 10)} / 100g (${formatUsd(getEffectivePricePerKg(activeProduct, data.settings))}/kg)`
                        : lang === 'ar'
                          ? 'التسعير عند التأكيد'
                          : 'Custom Quote'}
                    </span>
                  </div>
                </div>

                {supportsChocolateTypeSelection(activeProduct) && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-[var(--ink-muted)]">
                      {lang === 'ar'
                        ? 'متوفر بأنواع الشوكولا القابلة للتخصيص:'
                        : 'Customizable Chocolate Types:'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {PEYRANO_CHOCOLATE_TYPES.map((ct) => {
                        const rate = getChocolateTypePrices(data.settings)[ct.id];
                        return (
                          <span
                            key={ct.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-primary)]"
                          >
                            <span
                              className={`w-2.5 h-2.5 rounded-full border ${
                                ct.isSpecial ? 'border-[#D9AA5C] ring-1 ring-[#D9AA5C]/60' : 'border-black/25'
                              }`}
                              style={{ backgroundColor: ct.swatch }}
                            />
                            <span>{tLoc(ct.name, lang)}</span>
                            {showPrices && (
                              <span className="font-bold text-[var(--accent)]" dir="ltr">
                                ${rate}/kg
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2">
                {catalogOnly ? (
                  <a
                    href={buildWhatsappUrl(
                      data.settings.whatsappNumber,
                      `Hello Peyrano, I would like to inquire about "${activeProduct.name.en}"${activeProduct.skuCode ? ` (${activeProduct.skuCode})` : ''}.`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] text-sm font-bold inline-flex items-center justify-center gap-2 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {lang === 'ar' ? 'استفسر عن هذا الصنف عبر واتساب' : 'Inquire About This Item on WhatsApp'}
                    </span>
                  </a>
                ) : activeProduct.sellingMode === 'unit_bar' ? (
                  <button
                    type="button"
                    onClick={() => {
                      updateUnitBarQuantity(activeProduct, 1);
                      setActiveProduct(null);
                    }}
                    className="w-full py-3 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-sm font-semibold transition cursor-pointer"
                  >
                    {lang === 'ar' ? 'أضف إلى السلة' : 'Add to Cart'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const subId = activeProduct.subcategoryId;
                      setActiveProduct(null);
                      onStartBoxWithSubcategory(subId);
                    }}
                    className="w-full py-3 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-sm font-semibold transition cursor-pointer"
                  >
                    {lang === 'ar' ? 'أضف هذه التشكيلة إلى علبتك الخاصة' : 'Select in Custom Box Builder'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
