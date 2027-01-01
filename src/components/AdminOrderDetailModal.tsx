import React, { useEffect, useState } from 'react';
import {
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  Gift,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Printer,
  Receipt,
  Store,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import type { DeliveryZone, Language, Order, OrderStatus, PaymentStatus, Product } from '../types';
import {
  computeBoxTotalPieces,
  formatUsd,
  formatWeight,
  getPackingFlavorKey,
  getPackingUnitKey,
  resolveFlavorPieces,
  tLoc,
} from '../utils/calculations';
import {
  getChocolateTypeOption,
  isSimplifiedBoxItem,
  resolveFlavorChocolateMeta,
} from '../utils/chocolateTypes';
import { SmartImage } from './SmartImage';

interface OrderStatusMeta {
  id: OrderStatus;
  ar: string;
  en: string;
  pill: string;
  next?: OrderStatus;
  nextLabelAr?: string;
  nextLabelEn?: string;
}

interface AdminOrderDetailModalProps {
  order: Order | null;
  products: Product[];
  lang: Language;
  trainingMode: boolean;
  deliveryZones: DeliveryZone[];
  orderStatuses: OrderStatusMeta[];
  onClose: () => void;
  onChangeStatus: (orderId: string, status: OrderStatus) => void;
  onChangePayment: (orderId: string, paymentStatus: PaymentStatus) => void;
  onOpenReceipt: (url: string) => void;
  onOpenWhatsapp: (order: Order) => void;
  onPrintPackingSlip: (order: Order) => void;
}

export const AdminOrderDetailModal: React.FC<AdminOrderDetailModalProps> = ({
  order,
  products,
  lang,
  trainingMode,
  deliveryZones,
  orderStatuses,
  onClose,
  onChangeStatus,
  onChangePayment,
  onOpenReceipt,
  onOpenWhatsapp,
  onPrintPackingSlip,
}) => {
  const isAr = lang === 'ar';
  const [localOverrides, setLocalOverrides] = useState<Record<string, boolean>>({});

  // Reset local overrides when switching orders or when fresh remote packing progress arrives
  const remoteKeySignature = (order?.packing?.checkedKeys || []).join('|');
  useEffect(() => {
    setLocalOverrides({});
  }, [order?.id, remoteKeySignature]);

  if (!order) return null;

  const remoteCheckedSet = new Set(order.packing?.checkedKeys || []);
  const isItemChecked = (key: string) =>
    key in localOverrides ? localOverrides[key] : remoteCheckedSet.has(key);

  const stMeta = orderStatuses.find((s) => s.id === order.status) || orderStatuses[0];
  const zone = deliveryZones.find((z) => z.id === order.deliveryZoneId);
  const needsWhishVerify = order.paymentMethod === 'whish' && order.paymentStatus !== 'whish_paid';
  const canMarkCodPaid = order.paymentMethod === 'cod' && order.paymentStatus !== 'cod_paid';

  const toggleCheck = (key: string) => {
    setLocalOverrides((prev) => ({
      ...prev,
      [key]: !(key in prev ? prev[key] : remoteCheckedSet.has(key)),
    }));
  };

  let boxIdxCounter = 0;
  let unitIdxCounter = 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] rounded-3xl bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden animate-card-in"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-[#180E09] text-[#FAF4EC] border-b border-[#D9AA5C]/25 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {trainingMode && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-violet-600 text-white">
                  PRACTICE
                </span>
              )}
              <span className="font-mono text-base sm:text-lg font-extrabold tracking-tight" dir="ltr">
                {order.id}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.pill}`}>
                {isAr ? stMeta.ar : stMeta.en}
              </span>
            </div>
            <p className="text-xs text-[#DFCFC0]/80">
              {order.customer.name} · {formatWeight(order.totalWeightGrams, lang)} ·{' '}
              <span dir="ltr">{new Date(order.createdAt).toLocaleString()}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-end">
              <span className="block text-[10px] uppercase tracking-wider text-[#E5C282]">
                {order.placedWithPricesHidden
                  ? isAr
                    ? 'تقدير داخلي'
                    : 'Internal Est.'
                  : isAr
                    ? 'الإجمالي'
                    : 'Total'}
              </span>
              <span className="text-lg font-extrabold text-white" dir="ltr">
                {formatUsd(order.internalEstimateTotalUsd)}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Action Strip */}
        <div className="px-5 py-3 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {needsWhishVerify && (
              <button
                type="button"
                onClick={() => onChangePayment(order.id, 'whish_paid')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D61F4B] hover:bg-[#B8183F] text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isAr ? 'تأكيد استلام ويش ✓' : 'Verify Whish Paid'}</span>
              </button>
            )}

            {canMarkCodPaid && (
              <button
                type="button"
                onClick={() => onChangePayment(order.id, 'cod_paid')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <Banknote className="w-4 h-4" />
                <span>{isAr ? 'تم التحصيل نقداً' : 'Mark Cash Paid'}</span>
              </button>
            )}

            {stMeta.next && (
              <button
                type="button"
                onClick={() => onChangeStatus(order.id, stMeta.next!)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-xs font-bold transition cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{isAr ? stMeta.nextLabelAr : stMeta.nextLabelEn}</span>
              </button>
            )}

            <select
              value={order.status}
              onChange={(e) => onChangeStatus(order.id, e.target.value as OrderStatus)}
              aria-label="Order status"
              className="px-3 py-2 rounded-xl text-xs font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer"
            >
              {orderStatuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {isAr ? s.ar : s.en}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onPrintPackingSlip(order)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[#170D08] hover:text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{isAr ? 'طباعة ورقة التعبئة' : 'Print Packing Slip'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWhatsapp(order);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#123524] hover:bg-[#1A4D34] text-white text-xs font-bold transition cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-[#25D366]" />
              <span>{isAr ? 'سجل واتساب' : 'WhatsApp History'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Online Packing Form Completion / Progress Banner */}
          {order.packing?.packedAt ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <p className="font-extrabold inline-flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    {isAr
                      ? `تمت التعبئة أونلاين ✓${order.packing.packedBy ? ` — بواسطة ${order.packing.packedBy}` : ''}`
                      : `Packed via Online Form ✓${order.packing.packedBy ? ` — by ${order.packing.packedBy}` : ''}`}
                  </span>
                </p>
                {order.packing.packingNotes && (
                  <p className="text-emerald-900">
                    <strong>{isAr ? 'ملاحظة الموظف: ' : 'Packer Note: '}</strong>
                    {order.packing.packingNotes}
                  </p>
                )}
              </div>
              <span className="text-[11px] font-mono text-emerald-800" dir="ltr">
                {new Date(order.packing.packedAt).toLocaleString()}
              </span>
            </div>
          ) : order.packing?.checkedKeys?.length ? (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold flex items-center justify-between gap-2">
              <span>
                {isAr
                  ? `جاري التعبئة أونلاين (${order.packing.checkedKeys.length} أصناف تم تأكيدها)${order.packing.packedBy ? ` · ${order.packing.packedBy}` : ''}`
                  : `Packing in progress online (${order.packing.checkedKeys.length} items checked)${order.packing.packedBy ? ` · ${order.packing.packedBy}` : ''}`}
              </span>
            </div>
          ) : null}

          {/* Whish Transfer Reference & Receipt */}
          {order.paymentMethod === 'whish' && (order.whishReference || order.whishReceiptUrl) && (
            <div className="p-3.5 rounded-2xl bg-[#FFF4F6] border border-[#D61F4B]/25 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-[#8A1431] inline-flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#D61F4B]" />
                  {isAr ? 'مرجع ويش موني:' : 'Whish Reference:'}
                </span>
                {order.whishReference && (
                  <span
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#D61F4B]/25 font-mono font-bold text-[#170D08]"
                    dir="ltr"
                  >
                    {order.whishReference}
                  </span>
                )}
              </div>
              {order.whishReceiptUrl && (
                <button
                  type="button"
                  onClick={() => onOpenReceipt(order.whishReceiptUrl!)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D61F4B] hover:bg-[#B8183F] text-white font-bold transition cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>{isAr ? 'عرض صورة الإيصال' : 'View Receipt Photo'}</span>
                </button>
              )}
            </div>
          )}

          {/* Production Picking Ticket (Checkable Items) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)]">
                {isAr ? 'تذكرة التحضير والتعبئة (اضغط لتحديد كل صنف)' : 'Packing Ticket (Tap Flavors to Check Off)'}
              </h3>
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                {formatWeight(order.totalWeightGrams, lang)}
              </span>
            </div>

            <div className="space-y-3">
              {order.items.map((item, idx) => {
                const thisBoxIdx = item.type === 'custom_box' ? boxIdxCounter++ : -1;
                const thisUnitIdx = item.type === 'unit_bar' ? unitIdxCounter++ : -1;
                return (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3"
                >
                  {item.type === 'custom_box' ? (() => {
                    const simplified = isSimplifiedBoxItem(item);
                    const boxChocOpt = getChocolateTypeOption(item.boxChocolateType);
                    const boxChocLabel = item.boxChocolateTypeLabel
                      ? tLoc(item.boxChocolateTypeLabel, lang)
                      : boxChocOpt
                        ? tLoc(boxChocOpt.name, lang)
                        : '';
                    return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                        <span className="inline-flex flex-wrap items-center gap-2 font-bold text-sm text-[var(--ink-primary)]">
                          <Package className="w-4 h-4 text-[var(--accent)]" />
                          <span>
                            {isAr ? `علبة #${thisBoxIdx + 1}` : `Box #${thisBoxIdx + 1}`}
                            {item.boxBuilderName ? ` · ${tLoc(item.boxBuilderName, lang)}` : ''} (
                            {formatWeight(item.actualWeightGrams ?? item.targetWeightGrams, lang)}
                            {!simplified &&
                            item.actualWeightGrams &&
                            item.actualWeightGrams !== item.targetWeightGrams
                              ? ` / ${formatWeight(item.targetWeightGrams, lang)}`
                              : ''}
                            ) — {tLoc(item.packagingNameSnapshot, lang)}
                          </span>
                          {simplified ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--ink-primary)] text-[var(--bg-surface)]">
                              {item.isMshakkal
                                ? isAr
                                  ? `مشكّل (تشكيلة بيرانو) · ${item.flavors.length} نكهات`
                                  : `Mshakkal (House Mix) · ${item.flavors.length} flavors`
                                : isAr
                                  ? `تشكيلة متوازنة · ${item.flavors.length} نكهات`
                                  : `Assorted · ${item.flavors.length} flavors`}
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--ink-primary)] text-[var(--bg-surface)]">
                              {computeBoxTotalPieces(item.flavors, products)}{' '}
                              {isAr ? 'قطعة إجمالاً' : 'pcs total'}
                            </span>
                          )}
                        </span>
                        <span className="font-extrabold text-sm text-[var(--ink-primary)]" dir="ltr">
                          {formatUsd(item.computedSubtotalUsd)}
                        </span>
                      </div>

                      {/* Simplified Assortment Mode: Box Coating or Quality/Specialty Box Banner */}
                      {(simplified || item.boxQualityTierLabel) && (
                        <div className="p-3 rounded-xl bg-[#180E09] text-[#FAF4EC] border border-[#D9AA5C]/45 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-2 font-extrabold">
                            {boxChocOpt && (
                              <span
                                className="w-4 h-4 rounded-full ring-2 ring-[#E5C282] shrink-0"
                                style={{ backgroundColor: boxChocOpt.swatch }}
                              />
                            )}
                            <span>
                              {boxChocLabel
                                ? isAr
                                  ? `نوع الشوكولا المطلوب للعلبة بالكامل: ${boxChocLabel}`
                                  : `Box Chocolate Type (All Pieces): ${boxChocLabel}`
                                : item.boxQualityTierLabel
                                  ? isAr
                                    ? `درجة الجودة المطلوبة للعلبة: ${tLoc(item.boxQualityTierLabel, 'ar')}`
                                    : `Box Quality Grade: ${tLoc(item.boxQualityTierLabel, 'en')}`
                                  : item.boxBuilderName
                                    ? tLoc(item.boxBuilderName, lang)
                                    : isAr
                                      ? 'علبة تشكيلة خاصة'
                                      : 'Specialty Assortment Box'}
                            </span>
                          </span>
                          <span className="text-[11px] font-bold text-[#E5C282]">
                            {item.isMshakkal
                              ? isAr
                                ? `★ مشكّل — عبّئ تشكيلة بيرانو المعتمدة لوزن ${formatWeight(item.targetWeightGrams, 'ar')}`
                                : `★ MSHAKKAL — Pack house assorted mix to fill ${formatWeight(item.targetWeightGrams, 'en')}`
                              : simplified
                                ? isAr
                                  ? `وزّع النكهات بالتساوي لتعبئة ${formatWeight(item.targetWeightGrams, 'ar')}`
                                  : `Pack balanced assortment to fill ${formatWeight(item.targetWeightGrams, 'en')}`
                                : item.boxBuilderName
                                  ? tLoc(item.boxBuilderName, lang)
                                  : ''}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {item.flavors.map((f, fIdx) => {
                          const key = getPackingFlavorKey(
                            item.boxId,
                            thisBoxIdx,
                            f.productId,
                            f.chocolateType,
                            fIdx,
                          );
                          const done = isItemChecked(key);
                          const { pieces, pieceWeightGrams } = resolveFlavorPieces(f, products);
                          const matched = products.find((p) => p.id === f.productId);
                          const thumbUrl = f.imageUrl || matched?.imageUrl || '';
                          const chocMeta = simplified
                            ? { hasChocolateType: false, isCustomized: false, selectedLabelAr: '', selectedLabelEn: '', selectedOption: undefined, defaultOption: undefined }
                            : resolveFlavorChocolateMeta(f, products);
                          const chocDisplay = isAr
                            ? chocMeta.selectedLabelAr || chocMeta.selectedLabelEn
                            : chocMeta.selectedLabelEn || chocMeta.selectedLabelAr;
                          const defaultDisplay = chocMeta.defaultOption
                            ? tLoc(chocMeta.defaultOption.name, lang)
                            : '';

                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => toggleCheck(key)}
                              className={`flex items-start justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-xs text-start transition cursor-pointer ${
                                done
                                  ? 'bg-emerald-500/15 border-emerald-500/45 line-through opacity-75'
                                  : chocMeta.isCustomized
                                    ? 'bg-red-50/70 dark:bg-red-950/30 border-red-400/70 hover:border-red-500'
                                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                              }`}
                            >
                              <span className="inline-flex items-start gap-2.5 min-w-0">
                                <span
                                  className={`w-4 h-4 mt-1 rounded-md border flex items-center justify-center shrink-0 ${
                                    done
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : 'border-[var(--ink-muted)]/50'
                                  }`}
                                >
                                  {done && <Check className="w-3 h-3" />}
                                </span>
                                {thumbUrl && (
                                  <span className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-[var(--border-subtle)] shrink-0 shadow-2xs">
                                    <SmartImage
                                      src={thumbUrl}
                                      alt={tLoc(f.nameSnapshot, lang)}
                                      className="w-full h-full object-cover"
                                    />
                                  </span>
                                )}
                                <span className="min-w-0 space-y-1">
                                  <span className="font-bold text-[var(--ink-primary)] block leading-snug">
                                    {tLoc(f.nameSnapshot, lang)}
                                  </span>

                                  {chocMeta.hasChocolateType && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {chocMeta.isCustomized ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black tracking-wide shadow-xs">
                                          <span>{isAr ? 'معدّل' : 'Modified'}</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-extrabold">
                                          <span>{isAr ? 'لا تعديل' : 'Default'}</span>
                                        </span>
                                      )}

                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                                          chocMeta.isCustomized
                                            ? 'bg-red-100 text-red-900 border-red-300'
                                            : 'bg-[var(--bg-soft)] text-[var(--ink-primary)] border-[var(--border-subtle)]'
                                        }`}
                                      >
                                        {chocMeta.selectedOption && (
                                          <span
                                            className="w-2.5 h-2.5 rounded-full border border-black/30 shrink-0"
                                            style={{ backgroundColor: chocMeta.selectedOption.swatch }}
                                          />
                                        )}
                                        <span>{chocDisplay}</span>
                                      </span>
                                    </div>
                                  )}

                                  {chocMeta.isCustomized && defaultDisplay && (
                                    <span className="block text-[10px] font-semibold text-red-700">
                                      {isAr
                                        ? `بدلاً من الافتراضي: ${defaultDisplay}`
                                        : `Changed from default: ${defaultDisplay}`}
                                    </span>
                                  )}

                                  <span className="text-[10px] text-[var(--ink-muted)] block truncate" dir="ltr">
                                    {matched?.skuCode ? `[${matched.skuCode}]` : ''}
                                    {!simplified &&
                                      `${matched?.skuCode ? ' · ' : ''}${formatWeight(f.grams, lang)} (${pieceWeightGrams}g/pc)`}
                                  </span>
                                </span>
                              </span>

                              {simplified ? (
                                <span className="px-2 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/35 text-[var(--ink-primary)] font-extrabold text-[11px] shrink-0 whitespace-nowrap">
                                  #{fIdx + 1}
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/35 text-[var(--ink-primary)] font-black text-xs shrink-0 whitespace-nowrap">
                                  {pieces} {isAr ? 'قطعة' : 'pcs'}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {item.isGift && (
                        <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-xs font-semibold text-[var(--ink-primary)] flex items-start gap-2">
                          <Gift className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                          <span>
                            {isAr ? 'هدية (إخفاء الفاتورة): ' : 'Gift (Omit prices on slip): '}
                            {item.giftMessage || (isAr ? 'بطاقة بيرانو' : 'Complimentary Peyrano Card')}
                          </span>
                        </div>
                      )}
                    </>
                    );
                  })() : (() => {
                    const matchedUnit = products.find((p) => p.id === item.productId);
                    const unitThumb = item.imageUrl || matchedUnit?.imageUrl || '';
                    const unitKey = getPackingUnitKey(item.productId, item.variant, thisUnitIdx);
                    const unitDone = isItemChecked(unitKey);
                    return (
                      <button
                        type="button"
                        onClick={() => toggleCheck(unitKey)}
                        className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border font-bold text-sm text-start transition cursor-pointer ${
                          unitDone
                            ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-900 dark:text-emerald-200 line-through opacity-80'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--ink-primary)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                              unitDone
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-[var(--ink-muted)]/50'
                            }`}
                          >
                            {unitDone && <Check className="w-3 h-3" />}
                          </span>
                          {unitThumb && (
                            <span className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-[var(--border-subtle)] shrink-0">
                              <SmartImage
                                src={unitThumb}
                                alt={tLoc(item.nameSnapshot, lang)}
                                className="w-full h-full object-cover"
                              />
                            </span>
                          )}
                          <span className="truncate">
                            {item.quantity} × {tLoc(item.nameSnapshot, lang)}
                            {item.variant ? ` (${item.variant})` : ''}
                          </span>
                        </div>
                        <span className="shrink-0" dir="ltr">
                          {formatUsd(item.computedSubtotalUsd)}
                        </span>
                      </button>
                    );
                  })()}
                </div>
                );
              })}
            </div>
          </div>

          {/* Customer & Delivery Details */}
          <div className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)]">
              {isAr ? 'بيانات العميل والعنوان' : 'Customer & Delivery Details'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[var(--ink-secondary)]">
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[var(--ink-primary)]">{order.customer.name}</p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span dir="ltr">{order.customer.phone}</span>
                </p>
                {order.customer.email && (
                  <p className="text-[var(--ink-muted)]" dir="ltr">
                    {order.customer.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                  {order.fulfillmentMethod === 'pickup' ? (
                    <Store className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  ) : (
                    <Truck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  )}
                  <span>
                    {order.fulfillmentMethod === 'pickup'
                      ? isAr
                        ? 'استلام من صالة الطيونة (مجاني)'
                        : 'Tayyouneh Showroom Pickup (Free)'
                      : `${tLoc(zone?.name, lang)} (${formatUsd(order.deliveryFeeUsd)})`}
                  </span>
                </p>

                {order.fulfillmentMethod === 'delivery' && (
                  <p className="flex items-start gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                    <span>
                      {[
                        order.customer.area,
                        order.customer.building,
                        order.customer.floor,
                        order.customer.landmark,
                      ]
                        .filter(Boolean)
                        .join(' — ')}
                    </span>
                  </p>
                )}

                {order.customer.preferredDate && (
                  <p className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>
                      {isAr ? 'التاريخ والوقت: ' : 'Schedule: '}
                      <strong dir="ltr">
                        {order.customer.preferredDate}
                        {order.customer.deliveryTimeSlot ? ` · ${order.customer.deliveryTimeSlot}` : ''}
                      </strong>
                    </span>
                  </p>
                )}
                {!order.customer.preferredDate && order.customer.deliveryTimeSlot && (
                  <p className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    <span>
                      {isAr ? 'الفترة الزمنية: ' : 'Time Slot: '}
                      <strong dir="ltr">{order.customer.deliveryTimeSlot}</strong>
                    </span>
                  </p>
                )}

                {order.customer.isGiftRecipient && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-0.5">
                    <p className="font-extrabold flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-amber-700" />
                      <span>
                        {isAr ? 'هدية لشخص آخر (المستلم):' : 'Gift Delivery Recipient:'}
                      </span>
                    </p>
                    <p>
                      {order.customer.recipientName}
                      {order.customer.recipientPhone ? ` · ${order.customer.recipientPhone}` : ''}
                    </p>
                    {order.customer.surpriseNoCall && (
                      <p className="font-bold text-rose-800">
                        {isAr
                          ? 'مفاجأة: يرجى عدم الاتصال بالمستلم مسبقاً'
                          : 'SURPRISE: Do not call recipient ahead'}
                      </p>
                    )}
                  </div>
                )}

                {order.customer.mapsLink && (
                  <a
                    href={order.customer.mapsLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--accent)] font-bold hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isAr ? 'فتح رابط خرائط Google' : 'Open Google Maps Pin'}</span>
                  </a>
                )}
              </div>
            </div>

            {order.customer.notes && (
              <p className="p-3 rounded-xl bg-[var(--bg-soft)]/70 text-xs text-[var(--ink-secondary)] italic">
                “{order.customer.notes}”
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
