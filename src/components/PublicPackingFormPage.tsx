import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Gift,
  Loader2,
  Package,
  Sparkles,
  Store,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api, type PublicPackingOrderPayload } from '../api/client';
import type { Language, Order, OrderPackingProgress, Product } from '../types';
import {
  computeBoxTotalPieces,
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

const PACKER_NAME_KEY = 'peyrano_packer_name_v1';
export const PRACTICE_PACK_PREFIX = 'peyrano_practice_pack_';
export const PRACTICE_PACK_RESULT_KEY = 'peyrano_practice_pack_completed_v1';

interface PracticePackStoragePayload {
  order: Order;
  deliveryZoneName?: { en: string; ar: string };
  products: PublicPackingOrderPayload['products'];
}

export const PublicPackingFormPage: React.FC = () => {
  const { orderId = '', token = '' } = useParams();
  const [searchParams] = useSearchParams();
  const initialLangParam = searchParams.get('lang');
  const [lang, setLang] = useState<Language>(initialLangParam === 'en' ? 'en' : 'ar');
  const isAr = lang === 'ar';

  const isPractice = token === 'practice';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payload, setPayload] = useState<PublicPackingOrderPayload | null>(null);
  const [checkedSet, setCheckedSet] = useState<Set<string>>(new Set());
  const [modsConfirmed, setModsConfirmed] = useState(false);
  const [packedBy, setPackedBy] = useState<string>(() => {
    try {
      return localStorage.getItem(PACKER_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [packingNotes, setPackingNotes] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completedMeta, setCompletedMeta] = useState<{
    packedAt: string;
    packedBy?: string;
    status: string;
  } | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{ src: string; title: string } | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  // Set RTL/LTR cleanly for standalone packer view
  useEffect(() => {
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.title = isAr
      ? `استمارة التعبئة ${orderId} | بيرانو`
      : `Packing Form ${orderId} | Peyrano`;
  }, [isAr, lang, orderId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    if (isPractice) {
      try {
        const raw = localStorage.getItem(`${PRACTICE_PACK_PREFIX}${orderId}`);
        if (!raw) {
          setError(
            isAr
              ? 'رابط التدريب غير متوفر على هذا المتصفح. افتح الرابط من نفس المتصفح الذي فعّلت فيه وضع التدريب.'
              : 'Practice packing link not found in this browser. Open it in the same browser where Training Mode is active.',
          );
          setLoading(false);
          return;
        }
        const parsed = JSON.parse(raw) as PracticePackStoragePayload;
        const practicePayload: PublicPackingOrderPayload = {
          order: {
            id: parsed.order.id,
            createdAt: parsed.order.createdAt,
            status: parsed.order.status,
            fulfillmentMethod: parsed.order.fulfillmentMethod,
            totalWeightGrams: parsed.order.totalWeightGrams,
            deliveryZoneName: parsed.deliveryZoneName,
            items: parsed.order.items,
            packing: parsed.order.packing || { checkedKeys: [] },
            customer: {
              name: parsed.order.customer.name,
              area: parsed.order.customer.area,
              preferredDate: parsed.order.customer.preferredDate,
              notes: parsed.order.customer.notes,
            },
          },
          products: parsed.products || [],
        };
        setPayload(practicePayload);
        setCheckedSet(new Set(practicePayload.order.packing?.checkedKeys || []));
        setModsConfirmed(Boolean(practicePayload.order.packing?.modificationsConfirmed));
        if (practicePayload.order.packing?.packedBy) {
          setPackedBy(practicePayload.order.packing.packedBy);
        }
        if (practicePayload.order.packing?.packingNotes) {
          setPackingNotes(practicePayload.order.packing.packingNotes);
        }
        if (practicePayload.order.packing?.packedAt) {
          setCompletedMeta({
            packedAt: practicePayload.order.packing.packedAt,
            packedBy: practicePayload.order.packing.packedBy,
            status: practicePayload.order.status,
          });
        }
      } catch {
        setError(isAr ? 'تعذر تحميل بيانات التدريب.' : 'Failed to load practice packing slip.');
      } finally {
        if (active) setLoading(false);
      }
      return () => {
        active = false;
      };
    }

    api
      .fetchPublicPackingOrder(orderId, token)
      .then((res) => {
        if (!active) return;
        setPayload(res);
        setCheckedSet(new Set(res.order.packing?.checkedKeys || []));
        setModsConfirmed(Boolean(res.order.packing?.modificationsConfirmed));
        if (res.order.packing?.packedBy) {
          setPackedBy(res.order.packing.packedBy);
        }
        if (res.order.packing?.packingNotes) {
          setPackingNotes(res.order.packing.packingNotes);
        }
        if (res.order.packing?.packedAt) {
          setCompletedMeta({
            packedAt: res.order.packing.packedAt,
            packedBy: res.order.packing.packedBy,
            status: res.order.status,
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'رابط استمارة التعبئة غير صالح أو منتهي الصلاحية.'
              : 'This packing slip link is invalid or expired.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [orderId, token, isPractice]);

  // Cast lightweight product metadata for chocolate/piece helpers
  const lookupProducts = useMemo<Product[]>(
    () =>
      (payload?.products || []).map((p) => ({
        id: p.id,
        categoryId: p.categoryId,
        subcategoryId: p.subcategoryId,
        name: { en: '', ar: '' },
        description: { en: '', ar: '' },
        sellingMode: 'box_filling',
        pieceWeightGrams: p.pieceWeightGrams,
        defaultChocolateType: p.defaultChocolateType,
        inStock: true,
        imageUrl: p.imageUrl,
      })),
    [payload],
  );

  const checklistMeta = useMemo(() => {
    if (!payload) {
      return {
        allKeys: [] as string[],
        totalPieces: 0,
        totalBars: 0,
        modifiedCount: 0,
        giftCount: 0,
      };
    }
    const allKeys: string[] = [];
    let totalPieces = 0;
    let totalBars = 0;
    let modifiedCount = 0;
    let giftCount = 0;

    let boxCounter = 0;
    let unitCounter = 0;
    payload.order.items.forEach((item) => {
      if (item.type === 'custom_box') {
        const bIdx = boxCounter++;
        const simplified = isSimplifiedBoxItem(item);
        if (item.isGift) giftCount += 1;
        if (!simplified) {
          totalPieces += computeBoxTotalPieces(item.flavors, lookupProducts);
        }
        if (item.flavors.length > 0) {
          item.flavors.forEach((f, fIdx) => {
            allKeys.push(getPackingFlavorKey(item.boxId, bIdx, f.productId, f.chocolateType, fIdx));
            if (!simplified && resolveFlavorChocolateMeta(f, lookupProducts).isCustomized) {
              modifiedCount += 1;
            }
          });
        } else if (item.isMshakkal) {
          allKeys.push(`mshakkal::${item.boxId || bIdx}`);
        }
      } else {
        const uIdx = unitCounter++;
        totalBars += item.quantity;
        allKeys.push(getPackingUnitKey(item.productId, item.variant, uIdx));
      }
    });

    return { allKeys, totalPieces, totalBars, modifiedCount, giftCount };
  }, [payload, lookupProducts]);

  const requiresSpecialConfirm = checklistMeta.modifiedCount > 0 || checklistMeta.giftCount > 0;
  const checkedCount = checklistMeta.allKeys.filter((k) => checkedSet.has(k)).length;
  const totalItems = checklistMeta.allKeys.length;
  const allItemsChecked = totalItems > 0 && checkedCount === totalItems;
  const canComplete = allItemsChecked && (!requiresSpecialConfirm || modsConfirmed);
  const progressPct = totalItems > 0 ? Math.round((checkedCount / totalItems) * 100) : 0;

  const persistProgress = (
    nextChecked: Set<string>,
    nextMods: boolean,
    nextPackedBy: string,
    nextNotes: string,
  ) => {
    const patch: Partial<OrderPackingProgress> = {
      checkedKeys: Array.from(nextChecked),
      modificationsConfirmed: nextMods,
      packedBy: nextPackedBy.trim() || undefined,
      packingNotes: nextNotes.trim() || undefined,
    };

    if (isPractice) {
      try {
        const raw = localStorage.getItem(`${PRACTICE_PACK_PREFIX}${orderId}`);
        if (raw) {
          const parsed = JSON.parse(raw) as PracticePackStoragePayload;
          const nextPacking = { ...(parsed.order.packing || { checkedKeys: [] }), ...patch };
          parsed.order.packing = nextPacking;
          localStorage.setItem(`${PRACTICE_PACK_PREFIX}${orderId}`, JSON.stringify(parsed));
          localStorage.setItem(
            PRACTICE_PACK_RESULT_KEY,
            JSON.stringify({
              orderId,
              status:
                nextPacking.checkedKeys.length > 0 &&
                (parsed.order.status === 'new' || parsed.order.status === 'confirmed')
                  ? 'preparing'
                  : parsed.order.status,
              packing: nextPacking,
              ts: Date.now(),
            }),
          );
        }
      } catch {
        // ignore
      }
      return;
    }

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      setSavingProgress(true);
      api
        .savePackingProgress(orderId, token, patch)
        .catch(() => {})
        .finally(() => setSavingProgress(false));
    }, 300);
  };

  const toggleItem = (key: string) => {
    if (completedMeta) return;
    const next = new Set(checkedSet);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setCheckedSet(next);
    persistProgress(next, modsConfirmed, packedBy, packingNotes);
  };

  const toggleModsConfirm = () => {
    if (completedMeta) return;
    const next = !modsConfirmed;
    setModsConfirmed(next);
    persistProgress(checkedSet, next, packedBy, packingNotes);
  };

  const handleCompletePacking = async () => {
    if (!canComplete || completing) return;
    setCompleting(true);
    setError('');

    const cleanName = packedBy.trim();
    try {
      if (cleanName) localStorage.setItem(PACKER_NAME_KEY, cleanName);
    } catch {
      // ignore
    }

    const body: Partial<OrderPackingProgress> = {
      checkedKeys: Array.from(checkedSet),
      modificationsConfirmed: true,
      packedBy: cleanName || undefined,
      packingNotes: packingNotes.trim() || undefined,
    };

    try {
      if (isPractice) {
        const packedAt = new Date().toISOString();
        const completedPacking: OrderPackingProgress = {
          checkedKeys: Array.from(checkedSet),
          modificationsConfirmed: true,
          packedBy: cleanName || (isAr ? 'موظف التعبئة' : 'Box Packer'),
          packedAt,
          packingNotes: packingNotes.trim() || undefined,
        };
        const raw = localStorage.getItem(`${PRACTICE_PACK_PREFIX}${orderId}`);
        if (raw) {
          const parsed = JSON.parse(raw) as PracticePackStoragePayload;
          parsed.order.packing = completedPacking;
          parsed.order.status = 'ready_or_delivering';
          localStorage.setItem(`${PRACTICE_PACK_PREFIX}${orderId}`, JSON.stringify(parsed));
        }
        localStorage.setItem(
          PRACTICE_PACK_RESULT_KEY,
          JSON.stringify({
            orderId,
            status: 'ready_or_delivering',
            packing: completedPacking,
            ts: Date.now(),
          }),
        );
        setCompletedMeta({
          packedAt,
          packedBy: completedPacking.packedBy,
          status: 'ready_or_delivering',
        });
      } else {
        const res = await api.completePublicPacking(orderId, token, body);
        setCompletedMeta({
          packedAt: res.packing.packedAt || new Date().toISOString(),
          packedBy: res.packing.packedBy,
          status: res.status,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إرسال إتمام التعبئة، يرجى المحاولة مرة أخرى.'
            : 'Could not complete packing right now. Please try again.',
      );
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex flex-col items-center justify-center p-6 gap-3 text-[#241610]">
        <Loader2 className="w-8 h-8 animate-spin text-[#B68238]" />
        <p className="text-sm font-bold">
          {isAr ? 'جاري تحميل استمارة تعبئة الطلب...' : 'Loading order packing checklist...'}
        </p>
      </div>
    );
  }

  if (!payload) {
    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="min-h-screen bg-[#FAF6F0] flex items-center justify-center p-5 text-[#241610]"
      >
        <div className="max-w-md w-full rounded-3xl bg-white border border-rose-200 shadow-lg p-6 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-rose-600 mx-auto" />
          <h1 className="text-lg font-extrabold">
            {isAr ? 'تعذر فتح استمارة التعبئة' : 'Packing Form Unavailable'}
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  const { order } = payload;
  const customBoxes = order.items.filter((i) => i.type === 'custom_box');
  const unitBars = order.items.filter((i) => i.type === 'unit_bar');

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F7F2EA] text-[#170D08] pb-36"
    >
      {/* Compact Sticky Packer Top Bar */}
      <header className="sticky top-0 z-30 bg-[#180E09] text-[#FAF4EC] border-b border-[#D9AA5C]/30 shadow-md">
        <div className="max-w-2xl mx-auto px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#2B1A11] border border-[#D9AA5C] flex items-center justify-center font-display font-bold text-[#E5C282] text-base shrink-0">
                P
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-[#E5C282] uppercase tracking-wider truncate">
                    {isAr ? 'استمارة التعبئة' : 'PACKING FORM'}
                  </span>
                  {isPractice && (
                    <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[10px] font-black">
                      PRACTICE
                    </span>
                  )}
                </div>
                <p className="font-mono text-sm sm:text-base font-black text-white leading-tight" dir="ltr">
                  {order.id}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {savingProgress && (
                <span className="text-[11px] text-[#E5C282] inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                </span>
              )}
              <div className="inline-flex items-center p-0.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setLang('ar')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    isAr ? 'bg-[#FAF6F0] !text-[#180E09]' : 'bg-transparent !text-[#FAF6F0]'
                  }`}
                >
                  عربي
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    !isAr ? 'bg-[#FAF6F0] !text-[#180E09]' : 'bg-transparent !text-[#FAF6F0]'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
          </div>

          {/* Live Packing Progress Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="text-[#E5C282]">
                {completedMeta
                  ? isAr
                    ? '✓ تمت التعبئة بنجاح'
                    : '✓ Packing Completed'
                  : isAr
                    ? `تم تجهيز ${checkedCount} من ${totalItems} أصناف`
                    : `${checkedCount} of ${totalItems} items checked`}
              </span>
              <span dir="ltr" className="text-white">
                {progressPct}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  completedMeta || allItemsChecked
                    ? 'bg-emerald-400'
                    : 'bg-gradient-to-r from-[#C89B4F] to-[#E5C282]'
                }`}
                style={{ width: `${completedMeta ? 100 : progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-3.5 sm:px-5 pt-4 space-y-4">
        {/* Completed Banner */}
        {completedMeta && (
          <div className="rounded-3xl bg-emerald-600 text-white p-5 shadow-lg space-y-2">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-7 h-7 shrink-0" />
              <div>
                <h1 className="text-base sm:text-lg font-black">
                  {isAr
                    ? 'تمت تعبئة الطلب وإشعار الإدارة بنجاح ✓'
                    : 'Order Packed & Admin Notified ✓'}
                </h1>
                <p className="text-xs text-emerald-100">
                  {isAr
                    ? 'تم تحديث حالة الطلب تلقائياً إلى: جاهز / قيد التوصيل'
                    : 'Order status automatically updated to: Ready / Out for Delivery'}
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-white/20 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-50">
              <span>
                {isAr ? 'الموظف:' : 'Packed by:'}{' '}
                <strong>{completedMeta.packedBy || (isAr ? 'موظف التعبئة' : 'Box Packer')}</strong>
              </span>
              <span dir="ltr">{new Date(completedMeta.packedAt).toLocaleString()}</span>
            </div>
          </div>
        )}

        {/* Order Overview Card (Zero Prices!) */}
        <div className="rounded-3xl bg-white border border-stone-200 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                {isAr ? 'اسم العميل' : 'Customer'}
              </span>
              <p className="text-base font-extrabold text-[#170D08]">{order.customer.name}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F5EDE1] text-[#5C3A16] text-xs font-extrabold">
                {order.fulfillmentMethod === 'pickup' ? (
                  <>
                    <Store className="w-3.5 h-3.5" />
                    <span>{isAr ? 'استلام من الطيونة' : 'Tayyouneh Pickup'}</span>
                  </>
                ) : (
                  <>
                    <Truck className="w-3.5 h-3.5" />
                    <span>
                      {order.customer.area ||
                        tLoc(order.deliveryZoneName, lang) ||
                        (isAr ? 'توصيل' : 'Delivery')}
                    </span>
                  </>
                )}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#180E09] text-white text-xs font-extrabold">
                {formatWeight(order.totalWeightGrams, lang)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-stone-100 text-xs">
            <div className="px-3 py-2 rounded-xl bg-stone-50">
              <span className="block text-[10px] text-stone-500 font-bold">
                {isAr ? 'إجمالي القطع' : 'Total Pieces'}
              </span>
              <span className="font-black text-sm text-[#170D08]">
                {checklistMeta.totalPieces > 0
                  ? `${checklistMeta.totalPieces} ${isAr ? 'قطعة' : 'pcs'}`
                  : '—'}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-stone-50">
              <span className="block text-[10px] text-stone-500 font-bold">
                {isAr ? 'عدد العلب / الأصناف' : 'Boxes / Units'}
              </span>
              <span className="font-black text-sm text-[#170D08]">
                {customBoxes.length > 0
                  ? isAr
                    ? `${customBoxes.length} علبة`
                    : `${customBoxes.length} Box${customBoxes.length > 1 ? 'es' : ''}`
                  : ''}
                {customBoxes.length > 0 && checklistMeta.totalBars > 0 ? ' + ' : ''}
                {checklistMeta.totalBars > 0
                  ? isAr
                    ? `${checklistMeta.totalBars} ألواح`
                    : `${checklistMeta.totalBars} Bars`
                  : ''}
              </span>
            </div>
            {order.customer.preferredDate && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 col-span-2 sm:col-span-1">
                <span className="block text-[10px] text-amber-800 font-bold flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  <span>{isAr ? 'التاريخ المفضل' : 'Preferred Date'}</span>
                </span>
                <span className="font-black text-xs text-amber-950" dir="ltr">
                  {order.customer.preferredDate}
                </span>
              </div>
            )}
          </div>

          {order.customer.notes && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950">
              <strong className="block text-[11px] uppercase tracking-wider mb-0.5">
                {isAr ? 'ملاحظة العميل:' : 'Customer Note:'}
              </strong>
              <span>{order.customer.notes}</span>
            </div>
          )}
        </div>

        {/* High-Visibility Red Alert Banner when Order Has Customized Chocolate Types */}
        {checklistMeta.modifiedCount > 0 && (
          <div className="rounded-2xl bg-red-600 text-white px-4 py-3.5 shadow-sm flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm space-y-0.5">
              <p className="font-black">
                {isAr
                  ? `انتباه: يوجد ${checklistMeta.modifiedCount} تعديل على نوع الشوكولا في هذا الطلب!`
                  : `Attention: ${checklistMeta.modifiedCount} Chocolate-Type Modification(s) in this Order!`}
              </p>
              <p className="text-xs text-red-100">
                {isAr
                  ? 'يرجى الانتباه للأصناف المعلمة بالأحمر (معدّل) واستخدام نوع الشوكولا المطلوب بدلاً من النوع الافتراضي.'
                  : 'Watch carefully for red MODIFIED badges and pack the requested chocolate type instead of the default.'}
              </p>
            </div>
          </div>
        )}

        {/* CUSTOM BOXES CHECKLIST */}
        {customBoxes.map((item, boxIdx) => {
          if (item.type !== 'custom_box') return null;
          const simplified = isSimplifiedBoxItem(item);
          const boxChocOpt = getChocolateTypeOption(item.boxChocolateType);
          const boxChocName = item.boxChocolateTypeLabel
            ? tLoc(item.boxChocolateTypeLabel, lang)
            : boxChocOpt
              ? tLoc(boxChocOpt.name, lang)
              : '';
          const actualW = item.actualWeightGrams ?? item.targetWeightGrams;
          const boxPieces = computeBoxTotalPieces(item.flavors, lookupProducts);
          const mshakkalKey = `mshakkal::${item.boxId || boxIdx}`;
          const hasFlavorRows = item.flavors.length > 0;
          const boxFlavorKeys = hasFlavorRows
            ? item.flavors.map((f, fIdx) =>
                getPackingFlavorKey(item.boxId, boxIdx, f.productId, f.chocolateType, fIdx),
              )
            : [mshakkalKey];
          const boxTotalChecks = boxFlavorKeys.length;
          const boxChecked = boxFlavorKeys.filter((k) => checkedSet.has(k)).length;
          const allBoxFlavorsChecked = boxTotalChecks > 0 && boxChecked === boxTotalChecks;

          const toggleAllBoxFlavors = () => {
            if (completedMeta) return;
            const next = new Set(checkedSet);
            if (allBoxFlavorsChecked) {
              boxFlavorKeys.forEach((k) => next.delete(k));
            } else {
              boxFlavorKeys.forEach((k) => next.add(k));
            }
            setCheckedSet(next);
            persistProgress(next, modsConfirmed, packedBy, packingNotes);
          };

          return (
            <section
              key={item.boxId || boxIdx}
              className="rounded-3xl bg-white border border-stone-200 shadow-xs overflow-hidden"
            >
              {/* Box Header */}
              <div className="px-4 py-3.5 bg-[#23150E] text-[#FAF4EC] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Package className="w-5 h-5 text-[#E5C282] shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold leading-tight">
                      {isAr ? `علبة #${boxIdx + 1}` : `Box #${boxIdx + 1}`}
                      {item.boxBuilderName ? ` · ${tLoc(item.boxBuilderName, lang)}` : ''} —{' '}
                      {tLoc(item.packagingNameSnapshot, lang) ||
                        (isAr ? 'علبة بيرانو الفاخرة' : 'Signature Peyrano Box')}
                    </h2>
                    <p className="text-[11px] text-[#DFCFC0]/85">
                      {simplified ? (
                        <>
                          {formatWeight(item.targetWeightGrams, lang)} ·{' '}
                          <strong>
                            {isAr
                              ? `تشكيلة متوازنة (${item.flavors.length} نكهات)`
                              : `Balanced Mix (${item.flavors.length} flavors)`}
                          </strong>
                        </>
                      ) : (
                        <>
                          {formatWeight(actualW, lang)} / {formatWeight(item.targetWeightGrams, lang)} ·{' '}
                          <strong>
                            {boxPieces} {isAr ? 'قطعة' : 'pcs'}
                          </strong>
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-black ${
                    boxChecked === boxTotalChecks
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/15 text-[#E5C282]'
                  }`}
                >
                  {boxChecked}/{boxTotalChecks}
                </span>
              </div>

              {/* Simplified Assortment Box: Prominent Box-Level Chocolate Type, Quality Grade, or Specialty Banner */}
              {(simplified || item.boxQualityTierLabel) && (
                <div className="px-4 py-3 bg-[#FAF4EC] border-b border-[#D9AA5C]/45 flex flex-wrap items-center justify-between gap-2 text-xs text-[#180E09]">
                  <span className="inline-flex items-center gap-2 font-black">
                    {boxChocOpt && (
                      <span
                        className="w-4 h-4 rounded-full ring-2 ring-[#C89B4F] shrink-0"
                        style={{ backgroundColor: boxChocOpt.swatch }}
                      />
                    )}
                    <span>
                      {boxChocName
                        ? isAr
                          ? `نوع الشوكولا للعلبة بالكامل: ${boxChocName}`
                          : `Use Chocolate Type for Entire Box: ${boxChocName}`
                        : item.boxQualityTierLabel
                          ? isAr
                            ? `درجة الجودة للعلبة بالكامل: ${tLoc(item.boxQualityTierLabel, 'ar')}`
                            : `Quality Grade for Entire Box: ${tLoc(item.boxQualityTierLabel, 'en')}`
                          : item.boxBuilderName
                            ? tLoc(item.boxBuilderName, lang)
                            : isAr
                              ? 'تشكيلة خاصة'
                              : 'Specialty Box Assortment'}
                    </span>
                  </span>
                  {simplified && (
                    <span className="font-bold text-[#7A511D]">
                      {isAr
                        ? `توزيع متوازن لتعبئة ${formatWeight(item.targetWeightGrams, 'ar')}`
                        : `Balanced fill to ${formatWeight(item.targetWeightGrams, 'en')}`}
                    </span>
                  )}
                </div>
              )}

              {/* Gift Card Alert */}
              {item.isGift && (
                <div className="px-4 py-3 bg-amber-50 border-b border-amber-200 flex items-start gap-2.5 text-xs text-amber-950">
                  <Gift className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">
                      {isAr
                        ? 'طلب هدية (بدون فاتورة أسعار) — أرفق بطاقة الإهداء:'
                        : 'GIFT ORDER (No price receipt) — Include Gift Card:'}
                    </strong>
                    <span className="italic">
                      “{item.giftMessage || (isAr ? 'بطاقة إهداء بيرانو' : 'Complimentary Peyrano Gift Card')}”
                    </span>
                  </div>
                </div>
              )}

              {/* Mixed Box Header Banner (still preserves individual checkboxes for every taste below!) */}
              {item.isMshakkal && (
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                  <span className="font-black">
                    {isAr
                      ? `★ مشكّل (تشكيلة بيرانو الجاهزة) — ${formatWeight(item.targetWeightGrams, 'ar')} · ضع إشارة ✓ على كل نكهة أثناء التعبئة`
                      : `★ MIXED BOX (House Assorted Mix) — ${formatWeight(item.targetWeightGrams, 'en')} · Check off each taste as you pack`}
                  </span>
                  {hasFlavorRows && (
                    <button
                      type="button"
                      onClick={toggleAllBoxFlavors}
                      className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                        allBoxFlavorsChecked
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#180E09] text-[#E5C282] hover:bg-[#2C1A11]'
                      }`}
                    >
                      {allBoxFlavorsChecked
                        ? isAr
                          ? 'إلغاء تحديد الكل'
                          : 'Uncheck All'
                        : isAr
                          ? `تحديد جميع النكهات (${boxTotalChecks})`
                          : `Check All (${boxTotalChecks})`}
                    </button>
                  )}
                </div>
              )}

              {/* Individual Taste Checklist Rows (Checkbox for EVERY Selected Taste!) */}
              {!hasFlavorRows && item.isMshakkal ? (() => {
                const isChecked = checkedSet.has(mshakkalKey);
                return (
                  <div className="p-4">
                    <div
                      onClick={() => toggleItem(mshakkalKey)}
                      role="checkbox"
                      aria-checked={isChecked}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleItem(mshakkalKey);
                        }
                      }}
                      className={`p-4 rounded-2xl border-2 flex items-center gap-3.5 transition select-none cursor-pointer ${
                        isChecked
                          ? 'bg-emerald-50 border-emerald-500'
                          : 'bg-[#FAF6F0] border-[#D9AA5C] hover:bg-[#F5ECD9]'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center shrink-0 transition ${
                          isChecked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-stone-500 bg-white shadow-inner'
                        }`}
                      >
                        {isChecked && <Check className="w-5 h-5 stroke-[3]" />}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm sm:text-base font-black text-[#170D08]">
                          {isAr
                            ? `★ مشكّل (تشكيلة بيرانو الجاهزة) — ${formatWeight(item.targetWeightGrams, 'ar')}`
                            : `★ MIXED BOX (House Assorted Mix) — ${formatWeight(item.targetWeightGrams, 'en')}`}
                        </p>
                        <p className="text-xs text-stone-600">
                          {isAr
                            ? 'عبّئ تشكيلة بيرانو المتوازنة المعتمدة لهذه الفئة واضغط للتأكيد.'
                            : 'Pack Peyrano’s standard balanced house mix for this tier, then tap to check off.'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })() : (
              <div className="divide-y divide-stone-200/80">
                {item.flavors.map((f, fIdx) => {
                  const key = getPackingFlavorKey(item.boxId, boxIdx, f.productId, f.chocolateType, fIdx);
                  const isChecked = checkedSet.has(key);
                  const { pieces } = resolveFlavorPieces(f, lookupProducts);
                  const chocMeta = simplified
                    ? { hasChocolateType: false, isCustomized: false, selectedLabelAr: '', selectedLabelEn: '', selectedOption: undefined }
                    : resolveFlavorChocolateMeta(f, lookupProducts);
                  const prodMatch = lookupProducts.find((p) => p.id === f.productId);
                  const thumbUrl = f.imageUrl || prodMatch?.imageUrl || '';
                  const flavorName = tLoc(f.nameSnapshot, lang);

                  return (
                    <div
                      key={key}
                      onClick={() => toggleItem(key)}
                      role="checkbox"
                      aria-checked={isChecked}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleItem(key);
                        }
                      }}
                      className={`p-3.5 sm:p-4 flex items-center gap-3 transition select-none cursor-pointer ${
                        isChecked
                          ? 'bg-emerald-50/75'
                          : chocMeta.isCustomized
                            ? 'bg-red-50/55 hover:bg-red-50'
                            : 'bg-white hover:bg-stone-50'
                      }`}
                    >
                      {/* Crisp High-Contrast Touch Checkbox */}
                      <div
                        className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                          isChecked
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                            : chocMeta.isCustomized
                              ? 'border-red-600 bg-white shadow-inner'
                              : 'border-stone-500 bg-white shadow-inner'
                        }`}
                      >
                        {isChecked && <Check className="w-4 h-4 stroke-[3]" />}
                      </div>

                      {/* Chocolate Photo Thumbnail (Click to Zoom) */}
                      {thumbUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoomPhoto({ src: thumbUrl, title: flavorName });
                          }}
                          title={isAr ? 'تكبير الصورة' : 'Zoom photo'}
                          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-stone-100 border border-stone-200 shrink-0 shadow-2xs cursor-zoom-in"
                        >
                          <img
                            src={thumbUrl}
                            alt={flavorName}
                            className={`w-full h-full object-cover ${isChecked ? 'opacity-65' : ''}`}
                          />
                        </button>
                      )}

                      {/* Name + Chocolate Type Badge */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <p
                          className={`text-sm sm:text-base font-extrabold leading-snug ${
                            isChecked ? 'line-through text-emerald-900/70' : 'text-[#170D08]'
                          }`}
                        >
                          {flavorName}
                        </p>

                        {chocMeta.hasChocolateType && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {chocMeta.isCustomized ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-black shadow-xs">
                                {chocMeta.selectedOption && (
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0"
                                    style={{ backgroundColor: chocMeta.selectedOption.swatch }}
                                  />
                                )}
                                <span>
                                  {isAr
                                    ? `معدّل: ${chocMeta.selectedLabelAr || ''}`
                                    : `MODIFIED: ${chocMeta.selectedLabelEn || ''}`}
                                </span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold">
                                <span>
                                  {isAr
                                    ? `لا تعديل (${chocMeta.selectedLabelAr || ''})`
                                    : `Default (${chocMeta.selectedLabelEn || ''})`}
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Exact Piece Count OR Flavor Index Pill */}
                      {simplified ? (
                        <span
                          className={`px-3 py-1.5 rounded-xl text-xs font-black shrink-0 ${
                            isChecked
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#F5EDE1] text-[#5C3A16]'
                          }`}
                        >
                          #{fIdx + 1}
                        </span>
                      ) : (
                        <div className="text-end shrink-0 space-y-1">
                          <span
                            className={`inline-block px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black ${
                              isChecked
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#180E09] text-[#FAF4EC]'
                            }`}
                          >
                            {pieces} {isAr ? 'قطعة' : 'pcs'}
                          </span>
                          <span className="block text-[11px] font-bold text-stone-500" dir="ltr">
                            {f.grams}g
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              )}
            </section>
          );
        })}

        {/* UNIT BARS & PLATTERS CHECKLIST */}
        {unitBars.length > 0 && (
          <section className="rounded-3xl bg-white border border-stone-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#23150E] text-[#FAF4EC] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E5C282]" />
                <h2 className="text-sm font-extrabold">
                  {isAr ? 'الألواح والصواني الجاهزة' : 'Artisan Bars & Celebration Platters'}
                </h2>
              </div>
              <span className="text-xs font-bold text-[#E5C282]">
                {checklistMeta.totalBars} {isAr ? 'وحدة' : 'units'}
              </span>
            </div>

            <div className="divide-y divide-stone-100">
              {unitBars.map((item, idx) => {
                if (item.type !== 'unit_bar') return null;
                const key = getPackingUnitKey(item.productId, item.variant, idx);
                const isChecked = checkedSet.has(key);
                const prodMatch = lookupProducts.find((p) => p.id === item.productId);
                const thumbUrl = item.imageUrl || prodMatch?.imageUrl || '';
                const title = tLoc(item.nameSnapshot, lang);

                return (
                  <div
                    key={key}
                    onClick={() => toggleItem(key)}
                    role="checkbox"
                    aria-checked={isChecked}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleItem(key);
                      }
                    }}
                    className={`p-3.5 sm:p-4 flex items-center gap-3 transition select-none cursor-pointer ${
                      isChecked ? 'bg-emerald-50/75' : 'bg-white hover:bg-stone-50'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                        isChecked
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                          : 'border-stone-500 bg-white shadow-inner'
                      }`}
                    >
                      {isChecked && <Check className="w-4 h-4 stroke-[3]" />}
                    </div>

                    {thumbUrl && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomPhoto({ src: thumbUrl, title });
                        }}
                        className="w-14 h-14 rounded-2xl overflow-hidden bg-stone-100 border border-stone-200 shrink-0 cursor-zoom-in"
                      >
                        <img src={thumbUrl} alt={title} className="w-full h-full object-cover" />
                      </button>
                    )}

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-extrabold ${
                          isChecked ? 'line-through text-emerald-900/70' : 'text-[#170D08]'
                        }`}
                      >
                        {title}
                      </p>
                      {item.variant && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px] font-bold">
                          {item.variant}
                        </span>
                      )}
                    </div>

                    <span
                      className={`px-3 py-1.5 rounded-xl text-sm font-black shrink-0 ${
                        isChecked ? 'bg-emerald-600 text-white' : 'bg-[#180E09] text-white'
                      }`}
                      dir="ltr"
                    >
                      ×{item.quantity}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* MANDATORY MODIFICATIONS / GIFT CHECK CONFIRMATION */}
        {requiresSpecialConfirm && (
          <div
            onClick={toggleModsConfirm}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleModsConfirm();
              }
            }}
            className={`rounded-3xl p-4 border-2 flex items-start gap-3 transition select-none cursor-pointer ${
              modsConfirmed
                ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                : 'bg-red-50 border-red-400 text-red-950 shadow-sm'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-xl border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                modsConfirmed
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white border-red-500'
              }`}
            >
              {modsConfirmed && <Check className="w-4 h-4 stroke-[3]" />}
            </div>
            <div className="space-y-0.5 text-xs sm:text-sm">
              <p className="font-black">
                {isAr
                  ? 'تأكيد مراجعة التعديلات وبطاقات الإهداء *'
                  : 'Confirm Modifications & Gift Notes Applied *'}
              </p>
              <p className="text-xs opacity-90 leading-relaxed">
                {isAr
                  ? `أؤكد أنني راجعت ونفّذت بدقة${checklistMeta.modifiedCount > 0 ? ` جميع تعديلات نوع الشوكولا (${checklistMeta.modifiedCount} معدّل)` : ''}${checklistMeta.modifiedCount > 0 && checklistMeta.giftCount > 0 ? ' و' : ''}${checklistMeta.giftCount > 0 ? `بطاقات الإهداء بدون أسعار (${checklistMeta.giftCount})` : ''}.`
                  : `I confirm I have carefully applied${checklistMeta.modifiedCount > 0 ? ` all ${checklistMeta.modifiedCount} chocolate-type modification(s)` : ''}${checklistMeta.modifiedCount > 0 && checklistMeta.giftCount > 0 ? ' and' : ''}${checklistMeta.giftCount > 0 ? ` ${checklistMeta.giftCount} gift card / no-price requirement(s)` : ''}.`}
              </p>
            </div>
          </div>
        )}

        {/* PACKER NAME & OPTIONAL NOTE */}
        {!completedMeta && (
          <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#B68238]" />
                <span>{isAr ? 'اسم موظف التعبئة' : 'Packed By (Staff Name)'}</span>
              </label>
              <input
                type="text"
                value={packedBy}
                onChange={(e) => {
                  setPackedBy(e.target.value);
                  persistProgress(checkedSet, modsConfirmed, e.target.value, packingNotes);
                }}
                placeholder={isAr ? 'مثال: أحمد / سارة' : 'e.g. Ahmad / Sara'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-sm font-semibold focus:outline-none focus:border-[#B68238]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">
                {isAr ? 'ملاحظة للإدارة (اختياري)' : 'Note to Admin (Optional)'}
              </label>
              <input
                type="text"
                value={packingNotes}
                onChange={(e) => {
                  setPackingNotes(e.target.value);
                  persistProgress(checkedSet, modsConfirmed, packedBy, e.target.value);
                }}
                placeholder={
                  isAr
                    ? 'مثال: تم تغليف العلبة بشريط ذهبي وجاهزة للسائق'
                    : 'e.g. Sealed with gold ribbon, ready for courier'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-sm focus:outline-none focus:border-[#B68238]"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
            {error}
          </div>
        )}
      </main>

      {/* Sticky Bottom Complete Action Bar */}
      {!completedMeta && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-stone-200 shadow-[0_-8px_28px_rgba(23,13,8,0.12)] px-4 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
          <div className="max-w-2xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {!canComplete && (
              <p className="text-[11px] font-bold text-stone-600 text-center sm:text-start flex-1">
                {!allItemsChecked
                  ? isAr
                    ? `متبقي ${totalItems - checkedCount} أصناف لتأكيدها قبل إتمام التعبئة`
                    : `${totalItems - checkedCount} item(s) left to check off before completing`
                  : isAr
                    ? 'يرجى تأكيد خانة مراجعة التعديلات أعلاه لإتمام التعبئة'
                    : 'Please check the Modifications Confirmation box above to finish'}
              </p>
            )}

            <button
              type="button"
              disabled={!canComplete || completing}
              onClick={handleCompletePacking}
              className={`w-full sm:w-auto sm:min-w-[280px] py-3.5 px-6 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition shadow-md cursor-pointer disabled:cursor-not-allowed ${
                canComplete
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30 active:scale-[0.985]'
                  : 'bg-stone-200 text-stone-500 shadow-none'
              }`}
            >
              {completing ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <ClipboardCheck className="w-5 h-5" />
              )}
              <span>
                {completing
                  ? isAr
                    ? 'جاري إرسال الإشعار...'
                    : 'Notifying Admin...'
                  : isAr
                    ? 'إتمام التعبئة وإشعار الإدارة ✓'
                    : 'Complete Packing & Notify Admin ✓'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Zoom Photo Modal */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="max-w-sm w-full rounded-3xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#180E09] text-white flex items-center justify-between gap-2">
              <span className="text-xs font-bold truncate">{zoomPhoto.title}</span>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={zoomPhoto.src} alt={zoomPhoto.title} className="w-full max-h-[65vh] object-contain bg-stone-50" />
          </div>
        </div>
      )}
    </div>
  );
};
