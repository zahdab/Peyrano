import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Gift,
  MessageCircle,
  Share2,
  ShoppingBag,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import {
  buildWhatsappUrl,
  formatLbpApprox,
  formatUsd,
  formatWeight,
  getPieceWeightGrams,
  tLoc,
} from '../utils/calculations';
import {
  getChocolateTypePrices,
  getEffectivePricePerKg,
  PEYRANO_CHOCOLATE_TYPES,
  supportsChocolateTypeSelection,
} from '../utils/chocolateTypes';
import { SmartImage } from './SmartImage';

interface ProductDetailPageProps {
  onStartBoxWithSubcategory: (subId: string) => void;
  onOpenCart: () => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  onStartBoxWithSubcategory,
  onOpenCart,
}) => {
  const { productId = '' } = useParams();
  const navigate = useNavigate();
  const { data, lang, updateUnitBarQuantity } = useStore();
  const isAr = lang === 'ar';
  const showPrices = data.settings.showPrices;
  const showLbp = Boolean(data.settings.showLbpApprox && data.settings.lbpRate);
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  const [galleryIdx, setGalleryIdx] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState('');
  const [copied, setCopied] = useState(false);

  const product = useMemo(
    () =>
      data.products.find(
        (p) =>
          p.status !== 'inactive' &&
          (p.id === productId ||
            (p.skuCode && p.skuCode.toLowerCase() === productId.toLowerCase())),
      ) || null,
    [data.products, productId],
  );

  const subcategory = useMemo(
    () =>
      product ? data.subcategories.find((s) => s.id === product.subcategoryId) || null : null,
    [data.subcategories, product],
  );

  const related = useMemo(() => {
    if (!product) return [];
    return data.products
      .filter(
        (p) =>
          p.id !== product.id &&
          p.subcategoryId === product.subcategoryId &&
          p.status !== 'inactive',
      )
      .slice(0, 4);
  }, [data.products, product]);

  useEffect(() => {
    setGalleryIdx(0);
    setCopied(false);
    setSelectedVariant(product?.variants?.[0] || '');
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    document.title = `${tLoc(product.name, lang)} | ${
      isAr ? 'مصنع بيرانو للشوكولا' : 'Peyrano Chocolate Factory'
    }`;
  }, [product, lang, isAr]);

  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[var(--ink-primary)]">
          {isAr ? 'المنتج غير موجود' : 'Product Not Found'}
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">
          {isAr
            ? 'قد يكون هذا الصنف غير متوفر حالياً أو تم نقله. تصفح الكتالوج الكامل لبيرانو.'
            : 'This creation may currently be unavailable. Explore our full Beirut catalog.'}
        </p>
        <Link
          to="/catalog"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-sm font-bold"
        >
          {isAr ? 'العودة إلى الكتالوج' : 'Browse Full Catalog'}
        </Link>
      </div>
    );
  }

  const gallery = product.gallery && product.gallery.length > 0 ? product.gallery : [product.imageUrl];
  const isOutOfStock = !product.inStock || product.status === 'out_of_stock';
  const pieceWeight = getPieceWeightGrams(product);
  const effectiveKg = getEffectivePricePerKg(product, data.settings);
  const displayPriceUsd =
    product.sellingMode === 'unit_bar' ? product.pricePerUnit ?? 0 : effectiveKg / 10;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/p/${encodeURIComponent(product.id)}`
      : '';

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt(isAr ? 'انسخ رابط المنتج:' : 'Copy product link:', shareUrl);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-24 md:pb-16 space-y-10">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 font-bold text-[var(--ink-primary)] hover:text-[var(--accent)] transition cursor-pointer"
        >
          <BackIcon className="w-4 h-4" />
          <span>{isAr ? 'رجوع' : 'Back'}</span>
        </button>

        <div className="flex items-center gap-2">
          <Link to="/catalog" className="hover:text-[var(--accent)]">
            {isAr ? 'الكتالوج' : 'Catalog'}
          </Link>
          {subcategory && (
            <>
              <span>/</span>
              <Link
                to={`/catalog?collection=${encodeURIComponent(subcategory.id)}`}
                className="text-[var(--accent)] font-semibold hover:underline"
              >
                {tLoc(subcategory.name, lang)}
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Product Split Card */}
      <div className="atelier-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Photo Column */}
        <div className="lg:col-span-6 bg-white flex flex-col">
          <div className="aspect-square w-full overflow-hidden relative">
            <SmartImage
              src={gallery[galleryIdx] || product.imageUrl}
              alt={tLoc(product.name, lang)}
              loading="eager"
              className={`w-full h-full object-cover ${isOutOfStock ? 'grayscale-[45%]' : ''}`}
            />
            {isOutOfStock && (
              <span className="absolute top-4 start-4 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-extrabold">
                {isAr ? 'نفد من المخزون' : 'Out of Stock'}
              </span>
            )}
          </div>
          {gallery.length > 1 && (
            <div className="flex items-center justify-center gap-2.5 p-3.5 bg-[var(--bg-soft)]/50">
              {gallery.map((url, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setGalleryIdx(idx)}
                  className={`w-14 h-14 rounded-xl overflow-hidden border-2 transition cursor-pointer ${
                    galleryIdx === idx ? 'border-[var(--accent)]' : 'border-transparent opacity-65'
                  }`}
                >
                  <SmartImage src={url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info Column */}
        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                {subcategory && <span>{tLoc(subcategory.name, lang)}</span>}
                {product.skuCode && (
                  <>
                    <span>·</span>
                    <span dir="ltr">SKU: {product.skuCode}</span>
                  </>
                )}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)] leading-tight">
                {tLoc(product.name, lang)}
              </h1>
            </div>

            <p className="text-sm sm:text-base text-[var(--ink-secondary)] leading-relaxed">
              {tLoc(product.description, lang)}
            </p>

            {/* Price & Weight Box */}
            <div className="p-4 rounded-2xl bg-[var(--bg-soft)]/75 border border-[var(--border-subtle)] space-y-2 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'السعر:' : 'Price:'}
                </span>
                {showPrices ? (
                  <div className="text-end" dir="ltr">
                    <span className="text-xl font-extrabold text-[var(--ink-primary)]">
                      {product.sellingMode === 'unit_bar'
                        ? formatUsd(displayPriceUsd)
                        : `${formatUsd(displayPriceUsd)} / 100g`}
                    </span>
                    {product.sellingMode === 'box_filling' && (
                      <span className="ms-1.5 text-xs font-semibold text-[var(--ink-muted)]">
                        ({formatUsd(effectiveKg)}/kg)
                      </span>
                    )}
                    {showLbp && (
                      <span className="block text-xs font-semibold text-[var(--ink-muted)]">
                        {formatLbpApprox(displayPriceUsd, data.settings.lbpRate, lang)}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-xs font-bold text-[var(--accent)]">
                    {isAr ? 'التسعير عند التأكيد عبر واتساب' : 'Custom Quote via WhatsApp'}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)] pt-2 border-t border-[var(--border-subtle)]">
                <span>{isAr ? 'الوزن التقريبي:' : 'Approximate Weight:'}</span>
                <span className="font-bold text-[var(--ink-primary)]">
                  {product.sellingMode === 'unit_bar'
                    ? formatWeight(product.unitWeightGrams ?? 250, lang)
                    : isAr
                      ? `~${pieceWeight}غ للقطعة (≈ ${Math.round(100 / pieceWeight)} قطع لكل 100غ)`
                      : `~${pieceWeight}g / piece (≈ ${Math.round(100 / pieceWeight)} pcs per 100g)`}
                </span>
              </div>
            </div>

            {/* Variants for Unit Bars */}
            {product.sellingMode === 'unit_bar' && product.variants && product.variants.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'اختر النكهة / النوع:' : 'Select Variant:'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSelectedVariant(v)}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold border transition cursor-pointer ${
                        selectedVariant === v
                          ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] border-[var(--ink-primary)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Customizable Chocolate Types */}
            {supportsChocolateTypeSelection(product) && (
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[var(--ink-muted)]">
                  {isAr
                    ? 'يمكن تخصيص نوع الشوكولا في مصمم العلب:'
                    : 'Customizable Chocolate Types in Box Builder:'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PEYRANO_CHOCOLATE_TYPES.map((ct) => {
                    const rate = getChocolateTypePrices(data.settings)[ct.id];
                    return (
                      <span
                        key={ct.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-primary)]"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/25"
                          style={{ backgroundColor: ct.swatch }}
                        />
                        <span>{tLoc(ct.shortName, lang)}</span>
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

          {/* Primary Actions + Share */}
          <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
            {isOutOfStock ? (
              <div className="py-3 px-4 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-center text-sm font-bold">
                {isAr ? 'نفد هذا الصنف مؤقتاً من المخزون' : 'Currently Out of Stock'}
              </div>
            ) : catalogOnly ? (
              <a
                href={buildWhatsappUrl(
                  data.settings.whatsappNumber,
                  `${isAr ? 'مرحباً بيرانو، أود الاستفسار عن' : 'Hello Peyrano, I would like to inquire about'} "${tLoc(product.name, lang)}" (${shareUrl})`,
                )}
                target="_blank"
                rel="noreferrer"
                className="w-full py-3.5 px-6 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] text-sm font-extrabold flex items-center justify-center gap-2 shadow-md transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isAr ? 'استفسر عبر واتساب' : 'Inquire on WhatsApp'}</span>
              </a>
            ) : product.sellingMode === 'unit_bar' ? (
              <button
                type="button"
                onClick={() => {
                  updateUnitBarQuantity(product, 1, selectedVariant || undefined);
                  onOpenCart();
                }}
                className="w-full py-4 px-6 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isAr ? 'أضف إلى السلة الآن' : 'Add to Cart Now'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStartBoxWithSubcategory(product.subcategoryId)}
                className="w-full py-4 px-6 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Gift className="w-4 h-4" />
                <span>
                  {isAr ? 'صمّم علبة بهذه التشكيلة' : 'Compose a Box with This Flavor'}
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopyShare}
                className="py-2.5 px-4 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{isAr ? 'تم نسخ الرابط ✓' : 'Link Copied ✓'}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>{isAr ? 'مشاركة الرابط' : 'Copy Share Link'}</span>
                  </>
                )}
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `${tLoc(product.name, lang)} — Peyrano Chocolate Factory\n${shareUrl}`,
                )}`}
                target="_blank"
                rel="noreferrer"
                className="py-2.5 px-4 rounded-full bg-[#25D366]/15 hover:bg-[#25D366] text-[#116932] hover:text-[#0D2917] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{isAr ? 'مشاركة عبر واتساب' : 'Share on WhatsApp'}</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Related Creations */}
      {related.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[var(--ink-primary)]">
            {isAr ? 'المزيد من نفس التشكيلة' : 'More From This Collection'}
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {related.map((item) => (
              <Link
                key={item.id}
                to={`/p/${encodeURIComponent(item.id)}`}
                className="atelier-card rounded-2xl overflow-hidden group flex flex-col"
              >
                <div className="aspect-square bg-white overflow-hidden">
                  <SmartImage
                    src={item.imageUrl}
                    alt={tLoc(item.name, lang)}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                </div>
                <div className="p-3 space-y-1">
                  <p className="text-xs sm:text-sm font-semibold text-[var(--ink-primary)] line-clamp-2">
                    {tLoc(item.name, lang)}
                  </p>
                  {showPrices && (
                    <p className="text-xs font-bold text-[var(--accent)]" dir="ltr">
                      {item.sellingMode === 'unit_bar'
                        ? formatUsd(item.pricePerUnit ?? 0)
                        : `${formatUsd(getEffectivePricePerKg(item, data.settings) / 10)} / 100g`}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
