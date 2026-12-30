import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product, Subcategory } from '../types';
import { matchesBilingualSearch } from '../utils/arabicSearch';
import { buildWhatsappUrl, formatUsd, formatWeight, tLoc } from '../utils/calculations';
import { CardSkeleton } from './Reveal';
import { SmartImage } from './SmartImage';

interface UnitItemsOrderViewProps {
  subcategory: Subcategory;
  products: Product[];
  onOpenCart: () => void;
}

const BATCH_SIZE = 16;

export const UnitItemsOrderView: React.FC<UnitItemsOrderViewProps> = ({
  subcategory,
  products,
  onOpenCart,
}) => {
  const { data, lang, cart, updateUnitBarQuantity } = useStore();
  const isAr = lang === 'ar';
  const showPrices = data.settings.showPrices;
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [visibleCount, setVisibleCount] = useState<number>(BATCH_SIZE);
  const [loadingBatch, setLoadingBatch] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchQuery('');
    setVisibleCount(BATCH_SIZE);
  }, [subcategory.id]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) =>
      matchesBilingualSearch(searchQuery, [
        p.name.en,
        p.name.ar,
        p.description.en,
        p.description.ar,
        p.skuCode,
      ]),
    );
  }, [products, searchQuery]);

  useEffect(() => {
    setVisibleCount(BATCH_SIZE);
  }, [searchQuery]);

  const hasMore = visibleCount < filteredProducts.length;
  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount],
  );

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingBatch) {
          setLoadingBatch(true);
          window.setTimeout(() => {
            setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, filteredProducts.length));
            setLoadingBatch(false);
          }, 160);
        }
      },
      { rootMargin: '260px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadingBatch, filteredProducts.length]);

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

  const cartUnitCount = useMemo(
    () =>
      cart
        .filter((item) => item.type === 'unit_bar')
        .reduce((sum, item) => sum + (item.type === 'unit_bar' ? item.quantity : 0), 0),
    [cart],
  );

  return (
    <section className="space-y-4 sm:space-y-5">
      {/* Header + Search */}
      <div className="atelier-card rounded-3xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isAr ? 'إضافة فورية إلى السلة' : 'Direct Add to Cart'}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)] tracking-tight">
            {tLoc(subcategory.name, lang)}{' '}
            <span className="text-base sm:text-lg font-bold text-[var(--ink-muted)]">
              ({products.length})
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
            {tLoc(subcategory.description, lang)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative flex-1 sm:w-64 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAr
                  ? `ابحث في ${tLoc(subcategory.name, 'ar')}...`
                  : `Search ${tLoc(subcategory.name, 'en')}...`
              }
              className="w-full ps-9 pe-3.5 py-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {!catalogOnly && cartUnitCount > 0 && (
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] text-xs font-extrabold shadow-md cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                {isAr ? `عرض السلة (${cartUnitCount})` : `View Cart (${cartUnitCount})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Catalogue-Only Banner */}
      {catalogOnly && (
        <div className="p-4 rounded-2xl bg-[#180E09] text-[#FAF4EC] border border-[#D9AA5C]/45 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm">
            <BookOpen className="w-5 h-5 text-[#E5C282] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">
                {isAr
                  ? 'وضع الكتالوج مفعّل — الطلب عبر الإنترنت متوقف مؤقتاً'
                  : 'Catalogue Mode Active — Online Ordering Paused'}
              </p>
              <p className="text-xs text-[#EEDEC8]/80">
                {isAr
                  ? 'تصفح جميع الأصناف وتواصل معنا مباشرة عبر واتساب.'
                  : 'Browse all items freely and message us directly on WhatsApp to order.'}
              </p>
            </div>
          </div>
          <a
            href={buildWhatsappUrl(
              data.settings.whatsappNumber,
              isAr
                ? `مرحباً بيرانو، أود الاستفسار عن ${tLoc(subcategory.name, 'ar')}.`
                : `Hello Peyrano, I would like to inquire about ${tLoc(subcategory.name, 'en')}.`,
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#25D366] text-[#0D2917] text-xs font-extrabold"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
          </a>
        </div>
      )}

      {/* Items Grid */}
      {filteredProducts.length === 0 ? (
        <div className="atelier-card rounded-2xl p-10 text-center text-sm text-[var(--ink-muted)]">
          {isAr ? 'لا توجد أصناف مطابقة لبحثك.' : 'No items matched your search.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {displayedProducts.map((item, idx) => {
              const isOutOfStock = !item.inStock || item.status === 'out_of_stock';
              const chosenVariant = selectedVariants[item.id] || item.variants?.[0];
              const qty = getCartQty(item);

              return (
                <div
                  key={item.id}
                  style={{ animationDelay: `${(idx % BATCH_SIZE) * 24}ms` }}
                  className={`group atelier-card animate-card-in rounded-2xl overflow-hidden flex flex-col justify-between ${
                    isOutOfStock ? 'opacity-70' : ''
                  }`}
                >
                  <div>
                    <div className="relative aspect-square bg-white overflow-hidden">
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
                      {isOutOfStock && (
                        <span className="absolute top-2 end-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white shadow">
                          {isAr ? 'نفد' : 'Out of Stock'}
                        </span>
                      )}
                      {item.skuCode && (
                        <span className="absolute bottom-2 start-2 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-black/60 text-white/95 backdrop-blur-xs">
                          {item.skuCode}
                        </span>
                      )}
                    </div>

                    <div className="p-3 sm:p-3.5 space-y-1.5">
                      <h3 className="font-semibold text-xs sm:text-sm text-[var(--ink-primary)] leading-snug line-clamp-2">
                        {tLoc(item.name, lang)}
                      </h3>
                      <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2 leading-relaxed hidden sm:block">
                        {tLoc(item.description, lang)}
                      </p>

                      {item.variants && item.variants.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {item.variants.map((variant) => {
                            const active = chosenVariant === variant;
                            return (
                              <button
                                key={variant}
                                type="button"
                                onClick={() =>
                                  setSelectedVariants((prev) => ({
                                    ...prev,
                                    [item.id]: variant,
                                  }))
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

                  <div className="px-3 sm:px-3.5 pb-3 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    {showPrices ? (
                      <span
                        className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)]"
                        dir="ltr"
                      >
                        {formatUsd(item.pricePerUnit ?? 0)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-[var(--accent)]">
                        {isAr ? 'حسب الطلب' : 'Quote'}
                      </span>
                    )}

                    {catalogOnly ? (
                      <span className="text-[10px] font-bold text-[var(--ink-muted)]">
                        {isAr ? 'للعرض' : 'View'}
                      </span>
                    ) : isOutOfStock ? (
                      <span className="text-[11px] font-bold text-rose-600">
                        {isAr ? 'نفد المخزون' : 'Sold Out'}
                      </span>
                    ) : qty > 0 ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] px-1.5 py-1">
                        <button
                          type="button"
                          onClick={() => updateUnitBarQuantity(item, qty - 1, chosenVariant)}
                          aria-label="Decrease quantity"
                          className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-extrabold min-w-[18px] text-center">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateUnitBarQuantity(item, qty + 1, chosenVariant)}
                          aria-label="Increase quantity"
                          className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateUnitBarQuantity(item, 1, chosenVariant)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#E5C282] hover:brightness-105 text-[#170D08] text-xs font-extrabold shadow-xs cursor-pointer transition active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>{isAr ? 'أضف' : 'Add'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {loadingBatch &&
              Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={`sk-u-${i}`} />)}
          </div>

          {hasMore && (
            <div ref={sentinelRef} className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, filteredProducts.length))
                }
                className="px-6 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] hover:border-[var(--accent)] cursor-pointer"
              >
                {isAr
                  ? `عرض المزيد (${filteredProducts.length - visibleCount} متبقي)`
                  : `Load More (${filteredProducts.length - visibleCount} remaining)`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
