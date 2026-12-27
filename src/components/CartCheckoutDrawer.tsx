import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useStore } from '../context/StoreContext';
import type { Order, PaymentMethod } from '../types';
import {
  buildWhatsappUrl,
  compressImageFile,
  computeCartSubtotalUsd,
  computeCartWeightGrams,
  formatUsd,
  formatWeight,
  tLoc,
} from '../utils/calculations';
import { getChocolateTypeOption } from '../utils/chocolateTypes';
import { SmartImage } from './SmartImage';

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  onStartBuilding: () => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  open,
  onClose,
  onStartBuilding,
}) => {
  const {
    data,
    lang,
    cart,
    currentUser,
    whishApiConfigured,
    whishEnv,
    removeCartItem,
    updateUnitBarQuantity,
    submitCheckoutOrder,
  } = useStore();
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    data.settings.whishEnabled ? 'whish' : 'cod',
  );
  const [whishAlreadySent, setWhishAlreadySent] = useState(true);
  const [whishRef, setWhishRef] = useState('');
  const [whishReceiptUrl, setWhishReceiptUrl] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [copiedWhish, setCopiedWhish] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const [zoneId, setZoneId] = useState<string>(data.deliveryZones[0]?.id || 'zone-1');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [area, setArea] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [landmark, setLandmark] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [previewEmailTab, setPreviewEmailTab] = useState<'customer' | 'admin'>('customer');

  const showPrices = data.settings.showPrices;
  const whishEnabled = data.settings.whishEnabled;
  const useWhishAutoApi = whishEnabled && whishApiConfigured && showPrices;
  const totalGrams = computeCartWeightGrams(cart);
  const totalKg = totalGrams / 1000;
  const subtotalUsd = computeCartSubtotalUsd(cart);
  const deliveryLockedToPickup = totalKg > data.settings.deliveryWeightThresholdKg;
  const requiresBulkDeposit = totalKg >= data.settings.bulkDepositThresholdKg;

  useEffect(() => {
    if (deliveryLockedToPickup && fulfillment === 'delivery') {
      setFulfillment('pickup');
    }
  }, [deliveryLockedToPickup, fulfillment]);

  useEffect(() => {
    if (!whishEnabled && paymentMethod === 'whish') {
      setPaymentMethod('cod');
    }
  }, [whishEnabled, paymentMethod]);

  useEffect(() => {
    if (!open && step === 'confirmed') {
      setStep('cart');
      setConfirmedOrder(null);
    }
  }, [open, step]);

  // Pre-fill signed-in customer contact info automatically
  useEffect(() => {
    if (!currentUser) return;
    setName((prev) => prev || currentUser.name || '');
    setEmail((prev) => prev || currentUser.email || '');
    setPhone((prev) => prev || currentUser.phone || '');
  }, [currentUser]);

  if (!open) return null;

  const selectedZone =
    data.deliveryZones.find((z) => z.id === zoneId) || data.deliveryZones[0];
  const deliveryFeeUsd =
    fulfillment === 'delivery' && !deliveryLockedToPickup ? selectedZone?.feeUsd ?? 0 : 0;
  const grandTotalUsd = Math.round((subtotalUsd + deliveryFeeUsd) * 100) / 100;

  const BackIcon = lang === 'ar' ? ChevronRight : ChevronLeft;

  const handleCopyWhish = () => {
    navigator.clipboard?.writeText(data.settings.whishNumber).catch(() => {});
    setCopiedWhish(true);
    setTimeout(() => setCopiedWhish(false), 2000);
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setErrorMsg('');
    try {
      const compressed = await compressImageFile(file, 800, 0.8);
      const { url } = await api.uploadImageDataUrl(compressed);
      setWhishReceiptUrl(url);
    } catch {
      setErrorMsg(
        lang === 'ar'
          ? 'تعذر رفع صورة الإيصال، يرجى المحاولة مرة أخرى.'
          : 'Could not upload receipt image. Please try again.',
      );
    } finally {
      setUploadingReceipt(false);
      if (receiptInputRef.current) receiptInputRef.current.value = '';
    }
  };

  const buildOrderWhatsappText = (order: Order) => {
    const paymentLabel =
      order.paymentMethod === 'whish'
        ? `Whish Money${order.whishReference ? ` (Ref: ${order.whishReference})` : ' (Transfer Pending)'}`
        : order.fulfillmentMethod === 'pickup'
          ? 'Cash at Showroom (Tayyouneh)'
          : 'Pay on Delivery (Cash)';

    const lines: string[] = [
      `Peyrano Chocolate Factory — Order ${order.id}`,
      `Customer: ${order.customer.name} (${order.customer.phone})`,
      `Payment Method: ${paymentLabel}`,
      `Fulfillment: ${
        order.fulfillmentMethod === 'pickup'
          ? 'In-Store Pickup (Tayyouneh, Beirut)'
          : `Delivery — ${tLoc(selectedZone?.name, 'en')} (${order.customer.area || ''}, ${order.customer.building || ''}, Floor ${order.customer.floor || ''}, Near ${order.customer.landmark || ''})`
      }`,
      `Total Weight: ${formatWeight(order.totalWeightGrams, 'en')}`,
      '',
      'Items:',
    ];
    order.items.forEach((item, idx) => {
      if (item.type === 'custom_box') {
        const actualW = item.actualWeightGrams ?? item.targetWeightGrams;
        lines.push(
          `${idx + 1}. Custom Box (${formatWeight(actualW, 'en')} actual / ${formatWeight(item.targetWeightGrams, 'en')} box) — ${tLoc(item.packagingNameSnapshot, 'en')}${item.isGift ? ' [GIFT — Omit Price]' : ''}`,
        );
        item.flavors.forEach((f) => {
          const chocLabel =
            f.chocolateTypeLabel?.en || getChocolateTypeOption(f.chocolateType)?.name.en;
          lines.push(
            `   • ${f.pieces ? `${f.pieces} pcs (` : ''}${f.grams}g${f.pieces ? ')' : ''} ${f.nameSnapshot.en}${chocLabel ? ` [${chocLabel}]` : ''}`,
          );
        });
        if (item.isGift && item.giftMessage) {
          lines.push(`   Gift Note: "${item.giftMessage}"`);
        }
      } else {
        lines.push(
          `${idx + 1}. ${item.quantity}x ${item.nameSnapshot.en}${item.variant ? ` (${item.variant})` : ''} [${item.unitWeightGrams}g]`,
        );
      }
    });
    lines.push('');
    if (order.placedWithPricesHidden) {
      lines.push('Pricing: Placed with Prices Hidden — Please confirm final total via WhatsApp.');
    } else {
      lines.push(
        `Estimated Total: ${formatUsd(order.internalEstimateTotalUsd)} (incl. ${formatUsd(order.deliveryFeeUsd)} delivery)`,
      );
    }
    if (order.customer.preferredDate) {
      lines.push(`Preferred Date: ${order.customer.preferredDate}`);
    }
    if (order.customer.notes) {
      lines.push(`Notes: ${order.customer.notes}`);
    }
    return lines.join('\n');
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!name.trim() || !phone.trim() || !email.trim()) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى تعبئة الاسم ورقم الهاتف والبريد الإلكتروني.'
          : 'Please complete your name, phone number, and email.',
      );
      return;
    }
    if (fulfillment === 'delivery' && (!area.trim() || !building.trim())) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى إدخال المنطقة واسم المبنى للتوصيل.'
          : 'Please provide your delivery area and building name.',
      );
      return;
    }
    if (
      paymentMethod === 'whish' &&
      !useWhishAutoApi &&
      whishAlreadySent &&
      showPrices &&
      !whishRef.trim() &&
      !whishReceiptUrl
    ) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى إدخال رقم عملية ويش موني أو إرفاق لقطة شاشة الإيصال، أو اختيار الدفع بعد التأكيد.'
          : 'Please enter your Whish Money reference or upload the transfer screenshot (or choose Pay After Confirmation).',
      );
      return;
    }

    setSubmittingOrder(true);
    try {
      const { order: savedOrder, whishCollectUrl } = await submitCheckoutOrder({
        fulfillmentMethod: deliveryLockedToPickup ? 'pickup' : fulfillment,
        paymentMethod,
        whishAlreadySent: useWhishAutoApi ? false : whishAlreadySent,
        whishReference:
          !useWhishAutoApi && paymentMethod === 'whish' && whishRef.trim() ? whishRef.trim() : undefined,
        whishReceiptUrl:
          !useWhishAutoApi && paymentMethod === 'whish' && whishReceiptUrl ? whishReceiptUrl : undefined,
        deliveryZoneId: fulfillment === 'delivery' ? selectedZone?.id : undefined,
        customer: {
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          area: area.trim() || undefined,
          building: building.trim() || undefined,
          floor: floor.trim() || undefined,
          landmark: landmark.trim() || undefined,
          mapsLink: mapsLink.trim() || undefined,
          preferredDate: preferredDate || undefined,
          notes: notes.trim() || undefined,
        },
      });
      if (whishCollectUrl) {
        window.location.href = whishCollectUrl;
        return;
      }
      setConfirmedOrder(savedOrder);
      setWhishRef('');
      setWhishReceiptUrl('');
      setStep('confirmed');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر حفظ الطلب الآن، يرجى المحاولة مرة أخرى.'
            : 'Unable to submit your order right now. Please try again.',
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-xl h-full bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl flex flex-col overflow-hidden border-s border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('cart')}
                className="p-1.5 rounded-full hover:bg-[var(--bg-soft)] text-[var(--ink-secondary)] cursor-pointer"
              >
                <BackIcon className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="font-display text-xl font-semibold leading-tight">
                {step === 'cart'
                  ? lang === 'ar'
                    ? 'سلة التسوق'
                    : 'Your Atelier Cart'
                  : step === 'checkout'
                    ? lang === 'ar'
                      ? 'إتمام الطلب والدفع'
                      : 'Checkout & Payment'
                    : lang === 'ar'
                      ? 'تم تسجيل طلبك بنجاح'
                      : 'Order Confirmed'}
              </h2>
              {step !== 'confirmed' && totalGrams > 0 && (
                <p className="text-xs text-[var(--ink-muted)]">
                  {lang === 'ar'
                    ? `الوزن الإجمالي: ${formatWeight(totalGrams, lang)}`
                    : `Total Order Weight: ${formatWeight(totalGrams, lang)}`}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-full hover:bg-[var(--bg-soft)] text-[var(--ink-muted)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* STEP 1: CART REVIEW */}
          {step === 'cart' && (
            <>
              {cart.length === 0 ? (
                <div className="py-16 text-center space-y-4">
                  <div className="w-16 h-16 mx-auto rounded-full bg-[var(--bg-soft)] flex items-center justify-center text-[var(--accent)]">
                    <ShoppingBag className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-display text-2xl font-semibold">
                      {lang === 'ar' ? 'سلتك فارغة حالياً' : 'Your cart is empty'}
                    </p>
                    <p className="text-sm text-[var(--ink-muted)] max-w-xs mx-auto">
                      {lang === 'ar'
                        ? 'ابدأ بتصميم علبتك الخاصة بوحدات 100غ أو أضف ألواح الشوكولا وصواني الضيافة.'
                        : 'Start composing a custom 100g-precision chocolate box or add artisan bars & plates.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartBuilding();
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-sm font-semibold hover:bg-[var(--accent)] transition cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'صمّم علبتك الخاصة' : 'Build a Custom Box'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.map((item, idx) => {
                    if (item.type === 'custom_box') {
                      return (
                        <div
                          key={item.boxId}
                          className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                                <Gift className="w-3.5 h-3.5" />
                                {lang === 'ar' ? 'علبة مصممة حسب الطلب' : 'Custom Assorted Box'}
                              </span>
                              <h3 className="font-semibold text-base text-[var(--ink-primary)]">
                                {formatWeight(item.actualWeightGrams ?? item.targetWeightGrams, lang)} —{' '}
                                {tLoc(item.packagingNameSnapshot, lang)}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeCartItem(idx)}
                              aria-label="Remove box"
                              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-red-700 hover:bg-red-50 transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="space-y-1.5 ps-2 border-s-2 border-[var(--accent)]/35">
                            {item.flavors.map((f, fIdx) => {
                              const chocOpt = getChocolateTypeOption(f.chocolateType);
                              const chocLabel = f.chocolateTypeLabel
                                ? tLoc(f.chocolateTypeLabel, lang)
                                : chocOpt
                                  ? tLoc(chocOpt.name, lang)
                                  : '';
                              return (
                                <div
                                  key={`${f.productId}-${f.chocolateType || fIdx}`}
                                  className="flex items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]"
                                >
                                  <span className="min-w-0">
                                    <strong className="text-[var(--ink-primary)]">
                                      {f.pieces ? `${f.pieces} ${lang === 'ar' ? 'قطعة' : 'pcs'} · ` : ''}
                                      {formatWeight(f.grams, lang)}
                                    </strong>{' '}
                                    {tLoc(f.nameSnapshot, lang)}
                                    {chocLabel && (
                                      <span className="inline-flex items-center gap-1 ms-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-soft)] text-[var(--ink-primary)]">
                                        {chocOpt && (
                                          <span
                                            className="w-2 h-2 rounded-full border border-black/25 shrink-0"
                                            style={{ backgroundColor: chocOpt.swatch }}
                                          />
                                        )}
                                        <span>{chocLabel}</span>
                                      </span>
                                    )}
                                  </span>
                                  {showPrices && (
                                    <span className="text-[var(--ink-muted)] shrink-0">
                                      {formatUsd((f.grams / 100) * f.unitPricePer100g)}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {item.isGift && (
                            <div className="p-2.5 rounded-xl bg-[var(--accent-soft)]/70 text-xs text-[var(--ink-secondary)]">
                              <strong>
                                {lang === 'ar'
                                  ? 'هدية (بدون إظهار الأسعار): '
                                  : 'Gift Order (Price receipt omitted): '}
                              </strong>
                              {item.giftMessage ||
                                (lang === 'ar' ? 'بطاقة إهداء بيرانو' : 'Complimentary gift card')}
                            </div>
                          )}

                          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-sm">
                            <span className="text-xs text-[var(--ink-muted)]">
                              {lang === 'ar'
                                ? `${item.flavors.length} نكهات مختارة`
                                : `${item.flavors.length} selected flavors`}
                            </span>
                            {showPrices ? (
                              <span className="font-bold text-[var(--ink-primary)]">
                                {formatUsd(item.computedSubtotalUsd)}
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[var(--accent)]">
                                {lang === 'ar' ? 'التسعير عند التأكيد' : 'Custom Quote'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const matchedProd = data.products.find((p) => p.id === item.productId);
                    return (
                      <div
                        key={`${item.productId}-${item.variant || ''}`}
                        className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center gap-3.5"
                      >
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-white shrink-0 border border-[var(--border-subtle)]">
                          <SmartImage
                            src={item.imageUrl}
                            alt={tLoc(item.nameSnapshot, lang)}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <h3 className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                            {tLoc(item.nameSnapshot, lang)}
                          </h3>
                          <p className="text-xs text-[var(--ink-muted)]">
                            {formatWeight(item.unitWeightGrams, lang)}
                            {item.variant ? ` · ${item.variant}` : ''}
                          </p>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            {showPrices ? (
                              <span className="text-sm font-bold text-[var(--ink-primary)]">
                                {formatUsd(item.computedSubtotalUsd)}
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[var(--accent)]">
                                {lang === 'ar' ? 'التسعير عند التأكيد' : 'Custom Quote'}
                              </span>
                            )}

                            <div className="inline-flex items-center gap-1.5">
                              {matchedProd && (
                                <div className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-full bg-[var(--bg-soft)]">
                                  <button
                                    type="button"
                                    onClick={() => updateUnitBarQuantity(matchedProd, -1, item.variant)}
                                    className="p-1 rounded-full hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)] transition cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="text-xs font-bold min-w-[18px] text-center">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateUnitBarQuantity(matchedProd, 1, item.variant)}
                                    className="p-1 rounded-full hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)] transition cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => removeCartItem(idx)}
                                className="p-1.5 text-[var(--ink-muted)] hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {!showPrices && (
                    <div className="p-4 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-xs text-[var(--ink-secondary)] leading-relaxed">
                      <strong>
                        {lang === 'ar' ? 'وضع التسعير الخاص مفعّل: ' : 'Custom Quote Mode Active: '}
                      </strong>
                      {lang === 'ar'
                        ? 'سيتم إرسال إجمالي الطلب النهائي إليك عبر واتساب للموافقة والتأكيد النهائي قبل التجهيز.'
                        : 'The final total for your order will be communicated back to you via WhatsApp for final confirmation.'}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* STEP 2: LEBANESE CHECKOUT + WHISH MONEY INTEGRATION */}
          {step === 'checkout' && (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-5">
              {/* Fulfillment Method Selector */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  {lang === 'ar' ? '1. طريقة الاستلام' : '1. Fulfillment Method'}
                </label>

                {deliveryLockedToPickup && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'ar'
                        ? `بما أن وزن الطلب (${formatWeight(totalGrams, lang)}) يتجاوز حد التوصيل (${data.settings.deliveryWeightThresholdKg} كغ)، تم قفل الاستلام تلقائياً إلى الاستلام من صالة العرض في الطيونة، بيروت.`
                        : `Orders over ${data.settings.deliveryWeightThresholdKg} kg (current: ${formatWeight(totalGrams, lang)}) require In-Store Pickup from our Tayyouneh, Beirut flagship showroom.`}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={deliveryLockedToPickup}
                    onClick={() => setFulfillment('delivery')}
                    className={`p-3.5 rounded-2xl border text-start transition flex items-start gap-3 ${
                      deliveryLockedToPickup
                        ? 'opacity-45 cursor-not-allowed bg-[var(--bg-soft)] border-[var(--border-subtle)]'
                        : fulfillment === 'delivery'
                          ? 'bg-[var(--bg-elevated)] border-[var(--accent)] ring-2 ring-[var(--accent)] cursor-pointer'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)] cursor-pointer'
                    }`}
                  >
                    <Truck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                    <div>
                      <span className="block text-sm font-semibold">
                        {lang === 'ar' ? 'توصيل لباب المنزل' : 'Doorstep Delivery'}
                      </span>
                      <span className="block text-[11px] text-[var(--ink-muted)] mt-0.5">
                        {lang === 'ar'
                          ? `حتى ${data.settings.deliveryWeightThresholdKg} كغ لكافة المناطق`
                          : `Up to ${data.settings.deliveryWeightThresholdKg} kg across Lebanon`}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFulfillment('pickup')}
                    className={`p-3.5 rounded-2xl border text-start transition flex items-start gap-3 cursor-pointer ${
                      fulfillment === 'pickup'
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent)] ring-2 ring-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <Store className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                    <div>
                      <span className="block text-sm font-semibold">
                        {lang === 'ar' ? 'استلام من المتجر (مجاناً)' : 'In-Store Pickup (Free)'}
                      </span>
                      <span className="block text-[11px] text-[var(--ink-muted)] mt-0.5">
                        {lang === 'ar' ? 'الطيونة، بيروت، لبنان' : 'Tayyouneh, Beirut, Lebanon'}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* PAYMENT METHOD SELECTOR (WHISH MONEY + PAY ON DELIVERY) */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  {lang === 'ar' ? '2. طريقة الدفع' : '2. Payment Method'}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {whishEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('whish')}
                      className={`p-3.5 rounded-2xl border text-start transition flex items-start gap-3 cursor-pointer ${
                        paymentMethod === 'whish'
                          ? 'bg-[#FFF5F7] border-[#D61F4B] ring-2 ring-[#D61F4B]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[#D61F4B]/60'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#D61F4B] text-white flex items-center justify-center shrink-0 font-extrabold text-sm shadow-xs">
                        W
                      </div>
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-[#241610]">
                          {lang === 'ar' ? 'ويش موني (Whish Money)' : 'Whish Money'}
                        </span>
                        <span className="block text-[11px] text-[#7B4B57] mt-0.5">
                          {useWhishAutoApi
                            ? lang === 'ar'
                              ? 'دفع فوري وتحقق تلقائي عبر بوابة ويش'
                              : 'Instant OTP checkout · Auto-verified'
                            : lang === 'ar'
                              ? 'تحويل فوري وآمن داخل لبنان'
                              : 'Instant Whish-to-Whish transfer'}
                        </span>
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`p-3.5 rounded-2xl border text-start transition flex items-start gap-3 cursor-pointer ${
                      paymentMethod === 'cod'
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent)] ring-2 ring-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-[var(--bg-soft)] text-[var(--ink-primary)] flex items-center justify-center shrink-0">
                      <Banknote className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-[var(--ink-primary)]">
                        {fulfillment === 'pickup'
                          ? lang === 'ar'
                            ? 'الدفع نقداً في المتجر'
                            : 'Cash at Showroom'
                          : lang === 'ar'
                            ? 'الدفع عند الاستلام'
                            : 'Pay on Delivery (Cash)'}
                      </span>
                      <span className="block text-[11px] text-[var(--ink-muted)] mt-0.5">
                        {lang === 'ar' ? 'نقداً بالدولار عند التسليم' : 'Cash USD upon delivery'}
                      </span>
                    </div>
                  </button>
                </div>

                {/* WHISH MONEY: AUTO-VERIFY API GATEWAY OR MANUAL TRANSFER FALLBACK */}
                {paymentMethod === 'whish' && whishEnabled && useWhishAutoApi && (
                  <div className="p-4 rounded-2xl bg-[#FFF6F8] border border-[#D61F4B]/30 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#D61F4B]" />
                        <span className="text-xs font-extrabold text-[#8A1431]">
                          {lang === 'ar'
                            ? 'بوابة ويش موني الرسمية — تحقق تلقائي فوري'
                            : 'Official Whish Pay Gateway — Automatic Verification'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {whishEnv === 'sandbox' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase">
                            Sandbox
                          </span>
                        )}
                        <span className="px-2.5 py-1 rounded-full bg-[#D61F4B] text-white text-xs font-bold" dir="ltr">
                          {formatUsd(grandTotalUsd)}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[#6E2638] leading-relaxed">
                      {lang === 'ar'
                        ? 'عند الضغط على زر الدفع، سيتم توجيهك بأمان إلى صفحة ويش موني الرسمية لإتمام الدفع عبر رمز التحقق (OTP). لا حاجة لإرفاق صورة الإيصال — يتم تأكيد الدفع تلقائياً فور عودتك!'
                        : 'You will be securely redirected to Whish Money to approve payment via OTP. No receipt upload needed — your order is automatically verified the instant payment completes!'}
                    </p>
                  </div>
                )}

                {paymentMethod === 'whish' && whishEnabled && !useWhishAutoApi && (
                  <div className="p-4 rounded-2xl bg-[#FFF6F8] border border-[#D61F4B]/25 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-[#D61F4B]" />
                        <span className="text-xs font-bold text-[#8A1431]">
                          {lang === 'ar' ? 'بيانات التحويل عبر ويش موني' : 'Whish Money Transfer Details'}
                        </span>
                      </div>
                      {showPrices && (
                        <span className="px-2.5 py-1 rounded-full bg-[#D61F4B] text-white text-xs font-bold">
                          {formatUsd(grandTotalUsd)}
                        </span>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-[#D61F4B]/15 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="block text-[11px] text-[var(--ink-muted)]">
                          {tLoc(data.settings.whishAccountName, lang)}
                        </span>
                        <span className="text-sm font-extrabold tracking-wide text-[#241610]" dir="ltr">
                          {data.settings.whishNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyWhish}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF0F3] hover:bg-[#D61F4B] hover:text-white text-[#B3173D] text-xs font-bold transition cursor-pointer"
                      >
                        {copiedWhish ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>
                          {copiedWhish
                            ? lang === 'ar'
                              ? 'تم النسخ'
                              : 'Copied'
                            : lang === 'ar'
                              ? 'نسخ الرقم'
                              : 'Copy'}
                        </span>
                      </button>
                    </div>

                    {/* Transfer Timing Toggle */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setWhishAlreadySent(true)}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          whishAlreadySent
                            ? 'bg-[#D61F4B] text-white border-[#D61F4B]'
                            : 'bg-white text-[#5E2A36] border-[#D61F4B]/20'
                        }`}
                      >
                        {lang === 'ar' ? 'قمت بالتحويل الآن' : 'I Sent the Transfer Now'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setWhishAlreadySent(false)}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          !whishAlreadySent
                            ? 'bg-[#D61F4B] text-white border-[#D61F4B]'
                            : 'bg-white text-[#5E2A36] border-[#D61F4B]/20'
                        }`}
                      >
                        {lang === 'ar' ? 'سأحوّل بعد تأكيد واتساب' : 'Send After WhatsApp Confirm'}
                      </button>
                    </div>

                    {whishAlreadySent && (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={whishRef}
                          onChange={(e) => setWhishRef(e.target.value)}
                          placeholder={
                            lang === 'ar'
                              ? 'رقم عملية ويش موني (مثال: WH-849201)'
                              : 'Whish Transaction Ref / ID (e.g. WH-849201)'
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D61F4B]/25 text-xs sm:text-sm focus:outline-none focus:border-[#D61F4B]"
                        />

                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => receiptInputRef.current?.click()}
                            disabled={uploadingReceipt}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D61F4B]/30 text-[#A8163A] hover:bg-[#FFF0F3] text-xs font-semibold transition cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingReceipt
                                ? lang === 'ar'
                                  ? 'جاري الرفع...'
                                  : 'Uploading...'
                                : whishReceiptUrl
                                  ? lang === 'ar'
                                    ? 'تغيير صورة الإيصال'
                                    : 'Change Receipt Photo'
                                  : lang === 'ar'
                                    ? 'إرفاق لقطة شاشة إيصال ويش'
                                    : 'Attach Whish Receipt Screenshot'}
                            </span>
                          </button>
                          <input
                            ref={receiptInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleReceiptUpload}
                            className="hidden"
                          />
                          {whishReceiptUrl && (
                            <div className="flex items-center gap-2">
                              <img
                                src={whishReceiptUrl}
                                alt="Whish Receipt"
                                className="w-10 h-10 rounded-lg object-cover border border-[#D61F4B]/30"
                              />
                              <span className="text-[11px] font-semibold text-emerald-700">
                                {lang === 'ar' ? 'تم إرفاق الإيصال ✓' : 'Receipt attached ✓'}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bulk Deposit Notice */}
              {requiresBulkDeposit && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                  <p className="font-bold">
                    {lang === 'ar'
                      ? `تنبيه طلبات الكميات الكبيرة (${data.settings.bulkDepositThresholdKg} كغ فأكثر)`
                      : `Bulk Order Deposit Notice (${data.settings.bulkDepositThresholdKg} kg+)`}
                  </p>
                  <p className="leading-relaxed">
                    {lang === 'ar'
                      ? 'يتطلب هذا الطلب تأكيداً مباشراً من مصنع بيرانو ودفع عربون عبر ويش موني (Whish Money) أو OMT أو في صالة العرض قبل التحضير.'
                      : 'Store confirmation and a deposit via Whish Money, OMT, or in-store at Tayyouneh are required before production begins.'}
                  </p>
                </div>
              )}

              {/* Customer Contact */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  {lang === 'ar' ? '3. بيانات العميل' : '3. Contact Information'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'ar' ? 'الاسم الكامل *' : 'Full Name *'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={lang === 'ar' ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp * (+961...)'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={lang === 'ar' ? 'البريد الإلكتروني للتأكيد *' : 'Email for Order Confirmation *'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {/* Lebanese Delivery Addressing */}
              {fulfillment === 'delivery' && !deliveryLockedToPickup && (
                <div className="space-y-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>{lang === 'ar' ? '4. عنوان التوصيل في لبنان' : '4. Lebanese Delivery Address'}</span>
                  </label>

                  <select
                    value={zoneId}
                    onChange={(e) => setZoneId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm font-medium focus:outline-none focus:border-[var(--accent)]"
                  >
                    {data.deliveryZones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {tLoc(z.name, lang)}
                        {showPrices ? ` — ${formatUsd(z.feeUsd)}` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedZone && (
                    <p className="text-[11px] text-[var(--ink-muted)] px-1">
                      {tLoc(selectedZone.areas, lang)}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      required
                      type="text"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder={lang === 'ar' ? 'المنطقة / البلدة *' : 'Area / Town * (e.g. Achrafieh)'}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                    <input
                      required
                      type="text"
                      value={building}
                      onChange={(e) => setBuilding(e.target.value)}
                      placeholder={lang === 'ar' ? 'اسم المبنى *' : 'Building Name *'}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                    <input
                      type="text"
                      value={floor}
                      onChange={(e) => setFloor(e.target.value)}
                      placeholder={lang === 'ar' ? 'الطابق' : 'Floor (e.g. 3rd)'}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder={lang === 'ar' ? 'أقرب معلم بارز' : 'Nearest Landmark'}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <input
                    type="url"
                    value={mapsLink}
                    onChange={(e) => setMapsLink(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'رابط خرائط جوجل Google Maps (اختياري)'
                        : 'Google Maps Pin / Link (Optional)'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}

              {/* Schedule & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                    {lang === 'ar' ? 'التاريخ المفضل' : 'Preferred Date'}
                  </label>
                  <input
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                    {lang === 'ar' ? 'ملاحظات إضافية' : 'Order Notes'}
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={lang === 'ar' ? 'وقت التوصيل المفضل...' : 'Timing or ribbon color preference...'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              {!showPrices && (
                <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/35 text-xs text-[var(--ink-secondary)]">
                  {lang === 'ar'
                    ? 'الأسعار مخفية حالياً — سيتم التواصل معك عبر واتساب لإرسال السعر النهائي وتأكيد الطلب.'
                    : 'Prices are currently hidden — the final total will be communicated back to you via WhatsApp for final confirmation.'}
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                  {errorMsg}
                </div>
              )}
            </form>
          )}

          {/* STEP 3: ORDER CONFIRMATION + EMAIL PREVIEWS + WHATSAPP */}
          {step === 'confirmed' && confirmedOrder && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h3 className="font-display text-2xl font-semibold text-emerald-950">
                  {lang === 'ar' ? 'شكراً لطلبك من بيرانو!' : 'Thank You for Your Peyrano Order!'}
                </h3>
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">
                  {lang === 'ar' ? `رقم الطلب: ${confirmedOrder.id}` : `Order ID: ${confirmedOrder.id}`}
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white border border-emerald-200 text-emerald-900">
                  {confirmedOrder.paymentMethod === 'whish' ? (
                    <>
                      <Wallet className="w-3.5 h-3.5 text-[#D61F4B]" />
                      <span>
                        {lang === 'ar'
                          ? `الدفع عبر ويش موني${confirmedOrder.whishReference ? ` (${confirmedOrder.whishReference})` : ''}`
                          : `Whish Money${confirmedOrder.whishReference ? ` (${confirmedOrder.whishReference})` : ''}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Banknote className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>
                        {lang === 'ar' ? 'الدفع نقداً عند الاستلام' : 'Pay on Delivery (Cash)'}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs text-emerald-900/85 pt-1">
                  {confirmedOrder.placedWithPricesHidden
                    ? lang === 'ar'
                      ? 'تم تسجيل طلبك وسيتواصل معك فريقنا عبر واتساب لإبلاغك بالتكلفة النهائية وتأكيد التحضير.'
                      : 'Your order is logged. Our team will message you on WhatsApp with the final quote for confirmation.'
                    : lang === 'ar'
                      ? 'تم إرسال ملخص الطلب إلى بريدك الإلكتروني وإلى إدارة مصنع بيرانو.'
                      : `Confirmation dispatched to ${confirmedOrder.customer.email} & ${data.settings.adminEmail}.`}
                </p>
              </div>

              <a
                href={buildWhatsappUrl(data.settings.whatsappNumber, buildOrderWhatsappText(confirmedOrder))}
                target="_blank"
                rel="noreferrer"
                className="w-full py-3.5 px-5 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] font-bold text-sm flex items-center justify-center gap-2 shadow-md transition"
              >
                <MessageCircle className="w-5 h-5" />
                <span>
                  {lang === 'ar'
                    ? 'تأكيد الطلب مباشرة عبر واتساب'
                    : 'Confirm via WhatsApp (+961 71 455 565)'}
                </span>
              </a>

              <Link
                to="/account"
                onClick={onClose}
                className="w-full py-3 px-5 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
              >
                <span>
                  {lang === 'ar'
                    ? 'تتبع حالة طلبي وسجل الطلبات'
                    : 'Track Live Order Status & Order History'}
                </span>
              </Link>

              {/* Transactional Email Previews (Customer vs Admin) */}
              <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] overflow-hidden">
                <div className="flex border-b border-[var(--border-subtle)] text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewEmailTab('customer')}
                    className={`flex-1 py-2.5 px-3 flex items-center justify-center gap-1.5 cursor-pointer ${
                      previewEmailTab === 'customer'
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'بريد العميل' : 'Customer Email Preview'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewEmailTab('admin')}
                    className={`flex-1 py-2.5 px-3 flex items-center justify-center gap-1.5 cursor-pointer ${
                      previewEmailTab === 'admin'
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ar'
                        ? 'بريد المصنع'
                        : `Admin Email (${data.settings.notificationEmail || 'info@pyrano.com'})`}
                    </span>
                  </button>
                </div>

                <div className="p-4 text-xs space-y-2.5 text-[var(--ink-secondary)]">
                  <p>
                    <strong>To:</strong>{' '}
                    {previewEmailTab === 'customer'
                      ? confirmedOrder.customer.email
                      : data.settings.adminEmail}
                  </p>
                  <p>
                    <strong>Payment:</strong>{' '}
                    {confirmedOrder.paymentMethod === 'whish'
                      ? `Whish Money${confirmedOrder.whishReference ? ` · Ref ${confirmedOrder.whishReference}` : ''}`
                      : 'Pay on Delivery (Cash)'}
                  </p>
                  <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1.5">
                    {confirmedOrder.items.map((item, i) => (
                      <div key={i}>
                        {item.type === 'custom_box' ? (
                          <div>
                            <p className="font-semibold text-[var(--ink-primary)]">
                              Custom Box ({formatWeight(item.targetWeightGrams, 'en')}) —{' '}
                              {tLoc(item.packagingNameSnapshot, 'en')}
                            </p>
                            <ul className="ps-4 list-disc text-[11px]">
                              {item.flavors.map((f, fIdx) => (
                                <li key={`${f.productId}-${f.chocolateType || fIdx}`}>
                                  {f.pieces ? `${f.pieces} pcs · ` : ''}
                                  {f.grams}g × {f.nameSnapshot.en}
                                  {f.chocolateTypeLabel?.en ? ` (${f.chocolateTypeLabel.en})` : ''}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          <p className="font-semibold text-[var(--ink-primary)]">
                            {item.quantity} × {item.nameSnapshot.en}
                            {item.variant ? ` (${item.variant})` : ''}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-[var(--border-subtle)] pt-2 font-semibold">
                    {confirmedOrder.placedWithPricesHidden ? (
                      previewEmailTab === 'customer' ? (
                        <span className="text-[var(--accent)]">
                          Final total will be sent via WhatsApp for confirmation.
                        </span>
                      ) : (
                        <span className="text-amber-800">
                          Placed with Prices Hidden — Internal Estimate:{' '}
                          {formatUsd(confirmedOrder.internalEstimateTotalUsd)}
                        </span>
                      )
                    ) : (
                      <span>Total: {formatUsd(confirmedOrder.internalEstimateTotalUsd)}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {step !== 'confirmed' && cart.length > 0 && (
          <div className="p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] shadow-[0_-8px_24px_rgba(23,13,8,0.08)] space-y-3">
            {showPrices ? (
              <div className="space-y-1 text-sm">
                <div className="flex justify-between text-[var(--ink-muted)]">
                  <span>{lang === 'ar' ? 'المجموع الفرعي' : 'Subtotal'}</span>
                  <span>{formatUsd(subtotalUsd)}</span>
                </div>
                {step === 'checkout' && (
                  <div className="flex justify-between text-[var(--ink-muted)]">
                    <span>{lang === 'ar' ? 'رسوم التوصيل' : 'Delivery Fee'}</span>
                    <span>
                      {deliveryFeeUsd === 0
                        ? lang === 'ar'
                          ? 'مجاني'
                          : 'Free'
                        : formatUsd(deliveryFeeUsd)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-[var(--ink-primary)] pt-1 border-t border-[var(--border-subtle)]">
                  <span>{lang === 'ar' ? 'الإجمالي' : 'Total'}</span>
                  <span dir="ltr">{formatUsd(step === 'checkout' ? grandTotalUsd : subtotalUsd)}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-sm font-semibold text-[var(--accent)]">
                <span>{lang === 'ar' ? 'التكلفة النهائية' : 'Final Total'}</span>
                <span>{lang === 'ar' ? 'التسعير عند التأكيد عبر واتساب' : 'Custom Quote via WhatsApp'}</span>
              </div>
            )}

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-4 px-5 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] text-sm sm:text-base font-extrabold transition shadow-lg shadow-[#A6722E]/30 ring-1 ring-[#F4DBA4]/60 active:scale-[0.985] cursor-pointer"
              >
                {lang === 'ar'
                  ? `المتابعة لإتمام الطلب والدفع${showPrices ? ` · ${formatUsd(subtotalUsd)}` : ''} ←`
                  : `Proceed to Checkout${showPrices ? ` · ${formatUsd(subtotalUsd)}` : ''} →`}
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={submittingOrder || uploadingReceipt}
                className={`w-full py-4 px-5 rounded-full text-sm sm:text-base font-extrabold transition shadow-lg active:scale-[0.985] cursor-pointer disabled:opacity-60 ${
                  paymentMethod === 'whish'
                    ? 'bg-[#D61F4B] hover:bg-[#B8183F] text-white shadow-[#D61F4B]/30'
                    : 'bg-gradient-to-r from-[#C89B4F] to-[#DFB975] hover:from-[#D5A85C] hover:to-[#EAD092] text-[#170D08] shadow-[#A6722E]/30 ring-1 ring-[#F4DBA4]/60'
                }`}
              >
                {submittingOrder
                  ? useWhishAutoApi && paymentMethod === 'whish'
                    ? lang === 'ar'
                      ? 'جاري التحويل إلى بوابة ويش موني...'
                      : 'Redirecting to Whish Money...'
                    : lang === 'ar'
                      ? 'جاري تسجيل الطلب...'
                      : 'Saving Order...'
                  : showPrices
                    ? paymentMethod === 'whish'
                      ? useWhishAutoApi
                        ? lang === 'ar'
                          ? `الدفع الفوري عبر ويش موني · ${formatUsd(grandTotalUsd)}`
                          : `Pay Instantly with Whish Money · ${formatUsd(grandTotalUsd)}`
                        : lang === 'ar'
                          ? `تأكيد الطلب عبر ويش موني · ${formatUsd(grandTotalUsd)}`
                          : `Confirm Whish Money Order · ${formatUsd(grandTotalUsd)}`
                      : lang === 'ar'
                        ? `تأكيد الطلب (الدفع عند الاستلام) · ${formatUsd(grandTotalUsd)}`
                        : `Confirm Cash Order · ${formatUsd(grandTotalUsd)}`
                    : lang === 'ar'
                      ? 'إرسال الطلب للتأكيد عبر واتساب'
                      : 'Submit Order for WhatsApp Confirmation'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
