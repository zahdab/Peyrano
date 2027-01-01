import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Gift,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageCircle,
  Package,
  Printer,
  Receipt,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { DeliveryZone, Language, Order, Product } from '../types';
import {
  computeBoxTotalPieces,
  formatWeight,
  resolveFlavorPieces,
  tLoc,
} from '../utils/calculations';
import {
  getChocolateTypeOption,
  isSimplifiedBoxItem,
  resolveFlavorChocolateMeta,
} from '../utils/chocolateTypes';
import { PRACTICE_PACK_PREFIX } from './PublicPackingFormPage';

interface AdminPackingSlipModalProps {
  order: Order | null;
  products: Product[];
  deliveryZones: DeliveryZone[];
  lang: Language;
  trainingMode: boolean;
  onClose: () => void;
}

type PrintFormat = 'a4' | 'thermal80';

export const AdminPackingSlipModal: React.FC<AdminPackingSlipModalProps> = ({
  order,
  products,
  deliveryZones,
  lang,
  trainingMode,
  onClose,
}) => {
  const [slipLang, setSlipLang] = useState<Language>(lang);
  const isAr = slipLang === 'ar';
  const [format, setFormat] = useState<PrintFormat>('a4');
  const [showPhotos, setShowPhotos] = useState(true);
  const [savingPdf, setSavingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [creatingLink, setCreatingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (order) {
      setSlipLang(lang);
      setPdfError('');
      setShareUrl('');
      setCopiedLink(false);
    }
  }, [order?.id, lang]);

  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  useEffect(() => {
    const cleanup = () => document.body.classList.remove('peyrano-printing-slip');
    window.addEventListener('afterprint', cleanup);
    return () => {
      cleanup();
      window.removeEventListener('afterprint', cleanup);
    };
  }, []);

  if (!order) return null;

  const zone = deliveryZones.find((z) => z.id === order.deliveryZoneId);
  const customBoxes = order.items.filter((i) => i.type === 'custom_box');
  const unitBars = order.items.filter((i) => i.type === 'unit_bar');

  const grandTotalPieces = customBoxes.reduce(
    (sum, item) =>
      sum + (item.type === 'custom_box' ? computeBoxTotalPieces(item.flavors, products) : 0),
    0,
  );
  const grandTotalBars = unitBars.reduce(
    (sum, item) => sum + (item.type === 'unit_bar' ? item.quantity : 0),
    0,
  );
  const grandTotalFlavors = customBoxes.reduce(
    (sum, item) => sum + (item.type === 'custom_box' ? item.flavors.length : 0),
    0,
  );
  const allBoxesSimplified =
    customBoxes.length > 0 &&
    customBoxes.every((item) => item.type === 'custom_box' && isSimplifiedBoxItem(item));

  const handlePrint = () => {
    document.body.classList.add('peyrano-printing-slip');
    // Allow React/layout frame to settle before invoking system print dialog
    window.requestAnimationFrame(() => {
      window.print();
    });
  };

  const resolveOnlinePackingUrl = async (): Promise<string | null> => {
    if (!order) return null;
    setCreatingLink(true);
    setPdfError('');
    try {
      let baseUrl = shareUrl;
      if (trainingMode) {
        const referencedIds = new Set<string>();
        order.items.forEach((item) => {
          if (item.type === 'custom_box') {
            item.flavors.forEach((f) => referencedIds.add(f.productId));
          } else {
            referencedIds.add(item.productId);
          }
        });
        const slimProducts = products
          .filter((p) => referencedIds.has(p.id))
          .map((p) => ({
            id: p.id,
            imageUrl: p.imageUrl,
            pieceWeightGrams: p.pieceWeightGrams,
            defaultChocolateType: p.defaultChocolateType,
            categoryId: p.categoryId,
            subcategoryId: p.subcategoryId,
          }));
        localStorage.setItem(
          `${PRACTICE_PACK_PREFIX}${order.id}`,
          JSON.stringify({
            order,
            deliveryZoneName: zone?.name,
            products: slimProducts,
          }),
        );
        baseUrl = `${window.location.origin}/pack/${encodeURIComponent(order.id)}/practice`;
      } else if (!baseUrl) {
        const res = await api.createOrderPackingLink(order.id);
        baseUrl = res.url;
      }
      setShareUrl(baseUrl);
      return `${baseUrl}?lang=${slipLang}`;
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إنشاء رابط التعبئة الأونلاين.'
            : 'Could not generate online packing form link.',
      );
      return null;
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCopyOnlineLink = async () => {
    const fullUrl = await resolveOnlinePackingUrl();
    if (!fullUrl) return;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2600);
    } catch {
      // fallback if clipboard permission blocked
      window.prompt(isAr ? 'انسخ رابط استمارة التعبئة:' : 'Copy packing form link:', fullUrl);
    }
  };

  const handleSendLinkWhatsapp = async () => {
    const fullUrl = await resolveOnlinePackingUrl();
    if (!fullUrl || !order) return;
    const msg = isAr
      ? `استمارة تعبئة الطلب ${order.id} (${order.customer.name} · ${formatWeight(order.totalWeightGrams, 'ar')})\nافتح الرابط لتأكيد القطع والتعديلات وإتمام التعبئة:\n${fullUrl}`
      : `Packing Form for Order ${order.id} (${order.customer.name} · ${formatWeight(order.totalWeightGrams, 'en')})\nOpen to check off pieces & modifications and mark Packed:\n${fullUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleOpenOnlineForm = async () => {
    const fullUrl = await resolveOnlinePackingUrl();
    if (!fullUrl) return;
    window.open(fullUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSavePdf = async () => {
    const el = sheetRef.current;
    if (!el || savingPdf) return;
    setSavingPdf(true);
    setPdfError('');
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas-pro'),
        import('jspdf'),
      ]);

      // Ensure all fonts & thumbnail images are fully decoded before snapshotting
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.94);

      if (isThermal) {
        const pdfWidthMm = 80;
        const marginMm = 3;
        const contentWidthMm = pdfWidthMm - marginMm * 2;
        const contentHeightMm = (canvas.height * contentWidthMm) / canvas.width;
        const pdfHeightMm = Math.max(contentHeightMm + marginMm * 2, 100);
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: [pdfWidthMm, pdfHeightMm],
        });
        pdf.addImage(imgData, 'JPEG', marginMm, marginMm, contentWidthMm, contentHeightMm);
        pdf.save(`Peyrano-PackingSlip-${order.id}-80mm.pdf`);
      } else {
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
        });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 10;
        const usableWidth = pageWidth - margin * 2;
        const usableHeight = pageHeight - margin * 2;
        const renderedHeight = (canvas.height * usableWidth) / canvas.width;

        if (renderedHeight <= usableHeight) {
          pdf.addImage(imgData, 'JPEG', margin, margin, usableWidth, renderedHeight);
        } else {
          // Clean multi-page slicing for tall multi-box orders
          const pageSliceHeightPx = Math.floor((usableHeight * canvas.width) / usableWidth);
          let yOffsetPx = 0;
          let pageIndex = 0;
          while (yOffsetPx < canvas.height) {
            const sliceHeightPx = Math.min(pageSliceHeightPx, canvas.height - yOffsetPx);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = sliceHeightPx;
            const ctx = sliceCanvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
              ctx.drawImage(
                canvas,
                0,
                yOffsetPx,
                canvas.width,
                sliceHeightPx,
                0,
                0,
                canvas.width,
                sliceHeightPx,
              );
              const sliceImg = sliceCanvas.toDataURL('image/jpeg', 0.94);
              const sliceHeightMm = (sliceHeightPx * usableWidth) / canvas.width;
              if (pageIndex > 0) pdf.addPage();
              pdf.addImage(sliceImg, 'JPEG', margin, margin, usableWidth, sliceHeightMm);
            }
            yOffsetPx += sliceHeightPx;
            pageIndex += 1;
          }
        }
        pdf.save(`Peyrano-PackingSlip-${order.id}.pdf`);
      }
    } catch (err) {
      console.error('Failed to generate packing slip PDF', err);
      setPdfError(
        isAr
          ? 'تعذر إنشاء ملف PDF، يمكنك استخدام زر الطباعة وحفظه كـ PDF.'
          : 'Could not generate PDF directly — you can still use Print → Save as PDF.',
      );
    } finally {
      setSavingPdf(false);
    }
  };

  const isThermal = format === 'thermal80';

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden animate-card-in"
      >
        {/* Top Modal Controls (Hidden During Print) */}
        <div className="no-print px-5 py-4 bg-[#180E09] text-[#FAF4EC] border-b border-[#D9AA5C]/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-[#E5C282] shrink-0" />
            <div>
              <h3 className="font-bold text-sm sm:text-base">
                {isAr ? 'ورقة التعبئة والتحضير للطباعة' : 'Printable Box-Filler Packing Slip'}
              </h3>
              <p className="text-[11px] text-[#DFCFC0]/80">
                {isAr
                  ? 'بدون أسعار · جاهزة لتسليمها لموظف تعبئة العلب'
                  : 'No prices shown · Ready to hand directly to the box packer'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Language Selector for Printing / PDF (AR vs EN) */}
            <div className="inline-flex items-center p-1 rounded-xl bg-white/10 border border-white/15 text-xs font-bold">
              <button
                type="button"
                onClick={() => setSlipLang('ar')}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${
                  isAr ? 'bg-[#FAF6F0] !text-[#180E09]' : 'bg-transparent !text-[#FAF6F0] hover:bg-white/10'
                }`}
              >
                عربي
              </button>
              <button
                type="button"
                onClick={() => setSlipLang('en')}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${
                  !isAr ? 'bg-[#FAF6F0] !text-[#180E09]' : 'bg-transparent !text-[#FAF6F0] hover:bg-white/10'
                }`}
              >
                EN
              </button>
            </div>

            {/* Format Selector: A4 Sheet vs 80mm Thermal */}
            <div className="inline-flex items-center p-1 rounded-xl bg-white/10 border border-white/15 text-xs font-bold">
              <button
                type="button"
                onClick={() => setFormat('a4')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
                  !isThermal ? 'bg-[#FAF6F0] !text-[#180E09]' : 'bg-transparent !text-[#FAF6F0] hover:bg-white/10'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{isAr ? 'ورقة A4 / A5' : 'A4 / A5 Sheet'}</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('thermal80')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
                  isThermal ? 'bg-[#FAF6F0] !text-[#180E09]' : 'bg-transparent !text-[#FAF6F0] hover:bg-white/10'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>{isAr ? 'حراري 80mm' : '80mm Ticket'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPhotos((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                showPhotos
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/10 border-white/15 text-[#FAF6F0]/80 hover:bg-white/15'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>
                {showPhotos
                  ? isAr
                    ? 'الصور: ظاهرة'
                    : 'Photos: ON'
                  : isAr
                    ? 'الصور: مخفية'
                    : 'Photos: OFF'}
              </span>
            </button>

            <button
              type="button"
              disabled={savingPdf}
              onClick={handleSavePdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              {savingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {savingPdf
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving PDF...'
                  : isAr
                    ? 'حفظ PDF'
                    : 'Save PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D9AA5C] hover:bg-[#E5BE78] text-[#180E09] text-xs font-extrabold shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{isAr ? 'طباعة الآن' : 'Print'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {pdfError && (
          <div className="no-print px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-bold">
            {pdfError}
          </div>
        )}

        {/* Online Interactive Packing Form Share Strip (No Admin Login Required!) */}
        <div className="no-print px-5 py-3 bg-[#FAF4EC] border-b border-[#D9AA5C]/30 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="w-4 h-4 text-[#A6722E] shrink-0" />
            <div className="min-w-0">
              <span className="font-extrabold text-[#180E09] block">
                {isAr
                  ? 'إرسال كاستمارة تعبئة أونلاين لموظف التحضير (بدون تسجيل دخول)'
                  : 'Send as Interactive Online Packing Form (No Admin Login Needed)'}
              </span>
              <span className="text-[11px] text-[#6B5748] block">
                {isAr
                  ? 'يؤشّر الموظف على القطع والتعديلات ويضغط «إتمام التعبئة» ليصل إشعار فوري للإدارة وتتحدث الحالة تلقائياً.'
                  : 'Packer checks off each piece & confirms modifications, then taps Complete to notify Admin & auto-update status.'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={creatingLink}
              onClick={handleCopyOnlineLink}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold transition cursor-pointer disabled:opacity-50 ${
                copiedLink
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#180E09] hover:bg-[#352015] text-white'
              }`}
            >
              {creatingLink ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : copiedLink ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copiedLink
                  ? isAr
                    ? 'تم نسخ الرابط ✓'
                    : 'Link Copied ✓'
                  : isAr
                    ? 'نسخ رابط التعبئة'
                    : 'Copy Form Link'}
              </span>
            </button>

            <button
              type="button"
              disabled={creatingLink}
              onClick={handleSendLinkWhatsapp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] font-extrabold transition cursor-pointer disabled:opacity-50"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{isAr ? 'إرسال عبر واتساب' : 'Send via WhatsApp'}</span>
            </button>

            <button
              type="button"
              disabled={creatingLink}
              onClick={handleOpenOnlineForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#EFE7DA] text-[#180E09] border border-[#D9AA5C]/45 font-bold transition cursor-pointer disabled:opacity-50"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#A6722E]" />
              <span>{isAr ? 'فتح الاستمارة' : 'Open Form'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Preview Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#E8E2D8] flex justify-center items-start">
          {/* PRINTABLE SHEET (HIGH-CONTRAST BLACK & WHITE FOR ANY PRINTER) */}
          <div
            ref={sheetRef}
            id="peyrano-packing-slip-sheet"
            dir={isAr ? 'rtl' : 'ltr'}
            className={`bg-white text-black shadow-lg border border-black/15 h-fit mx-auto ${
              isThermal
                ? 'w-full max-w-[330px] p-4 text-xs'
                : 'w-full max-w-[760px] p-6 sm:p-8 text-sm'
            }`}
            style={{ fontFamily: "'Cairo', 'Plus Jakarta Sans', sans-serif" }}
          >
            {/* Factory Header */}
            <div className="border-b-2 border-black pb-3 mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-neutral-600">
                  PEYRANO CHOCOLATE FACTORY · مصنع بيرانو للشوكولا
                </p>
                <h1 className={`${isThermal ? 'text-lg' : 'text-2xl'} font-extrabold leading-tight mt-0.5`}>
                  {isAr ? 'ورقة تعبئة العلبة' : 'BOX PACKING SLIP'}
                  <span className="text-neutral-500 font-bold text-sm mx-2">
                    {isAr ? 'BOX PACKING SLIP' : 'ورقة تعبئة العلبة'}
                  </span>
                </h1>
                {trainingMode && (
                  <p className="inline-block mt-1 px-2 py-0.5 border-2 border-black font-extrabold text-[11px] uppercase">
                    PRACTICE / TRAINING ORDER — طلب تدريبي
                  </p>
                )}
              </div>

              <div className={`${isThermal ? 'w-full pt-2 border-t border-dashed border-black/40' : 'text-end'}`}>
                <p className="font-mono font-black text-base sm:text-lg" dir="ltr">
                  {order.id}
                </p>
                <p className="text-[11px] text-neutral-700" dir="ltr">
                  {new Date(order.createdAt).toLocaleString()}
                </p>
              </div>
            </div>

            {/* Order Meta Summary Strip */}
            <div
              className={`grid gap-2.5 p-3 mb-4 border-2 border-black rounded-lg bg-neutral-50 ${
                isThermal ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-4'
              }`}
            >
              <div>
                <span className="block text-[10px] font-bold uppercase text-neutral-600">
                  {isAr ? 'العميل / Customer' : 'Customer / العميل'}
                </span>
                <span className="font-extrabold text-sm block">{order.customer.name}</span>
                <span className="text-[11px] font-mono text-neutral-700" dir="ltr">
                  {order.customer.phone}
                </span>
              </div>

              <div>
                <span className="block text-[10px] font-bold uppercase text-neutral-600">
                  {isAr ? 'التسليم / Fulfillment' : 'Fulfillment / التسليم'}
                </span>
                <span className="font-bold text-xs inline-flex items-center gap-1 mt-0.5">
                  {order.fulfillmentMethod === 'pickup' ? (
                    <>
                      <Store className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'استلام الطيونة' : 'Tayyouneh Pickup'}</span>
                    </>
                  ) : (
                    <>
                      <Truck className="w-3.5 h-3.5 shrink-0" />
                      <span>{order.customer.area || tLoc(zone?.name, slipLang)}</span>
                    </>
                  )}
                </span>
                {order.customer.preferredDate && (
                  <span className="block text-[11px] font-bold mt-0.5" dir="ltr">
                    Date: {order.customer.preferredDate}
                  </span>
                )}
              </div>

              <div>
                <span className="block text-[10px] font-bold uppercase text-neutral-600">
                  {isAr ? 'الوزن الإجمالي / Total Weight' : 'Total Weight / الوزن'}
                </span>
                <span className="font-black text-base block">
                  {formatWeight(order.totalWeightGrams, slipLang)}
                </span>
                <span className="text-[11px] text-neutral-700">
                  {customBoxes.length > 0
                    ? `${customBoxes.length} ${isAr ? 'علب' : 'box(es)'}`
                    : ''}
                  {customBoxes.length > 0 && grandTotalBars > 0 ? ' + ' : ''}
                  {grandTotalBars > 0 ? `${grandTotalBars} ${isAr ? 'ألواح' : 'bar(s)'}` : ''}
                </span>
              </div>

              <div>
                <span className="block text-[10px] font-bold uppercase text-neutral-600">
                  {allBoxesSimplified
                    ? isAr
                      ? 'إجمالي النكهات / Flavors'
                      : 'Total Flavors / النكهات'
                    : isAr
                      ? 'إجمالي القطع / Total Pieces'
                      : 'Total Pieces / القطع'}
                </span>
                <span className="font-black text-xl block">
                  {allBoxesSimplified
                    ? `${grandTotalFlavors} ${isAr ? 'نكهة' : 'flavors'}`
                    : `${grandTotalPieces} ${isAr ? 'قطعة' : 'pcs'}`}
                </span>
                <span className="text-[10px] font-bold text-neutral-600">
                  {isAr ? 'بدون أسعار (آمن للهدايا)' : 'Prices omitted'}
                </span>
              </div>
            </div>

            {/* Each Custom Box Section */}
            <div className="space-y-5">
              {customBoxes.map((item, boxIdx) => {
                if (item.type !== 'custom_box') return null;
                const simplified = isSimplifiedBoxItem(item);
                const boxChocOpt = getChocolateTypeOption(item.boxChocolateType);
                const boxChocEn = item.boxChocolateTypeLabel?.en || boxChocOpt?.name.en || '';
                const boxChocAr = item.boxChocolateTypeLabel?.ar || boxChocOpt?.name.ar || '';
                const boxPieces = computeBoxTotalPieces(item.flavors, products);
                const actualWeight = item.actualWeightGrams ?? item.targetWeightGrams;

                return (
                  <div
                    key={item.boxId || boxIdx}
                    className="print-break-avoid border-2 border-black rounded-xl overflow-hidden"
                  >
                    {/* Box Header Banner */}
                    <div className="bg-black text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 shrink-0" />
                        <span className="font-extrabold text-sm">
                          {isAr
                            ? `علبة #${boxIdx + 1}${item.boxBuilderName ? ` · ${tLoc(item.boxBuilderName, 'ar')}` : ''} — ${tLoc(item.packagingNameSnapshot, 'ar')}`
                            : `BOX #${boxIdx + 1}${item.boxBuilderName ? ` · ${tLoc(item.boxBuilderName, 'en')}` : ''} — ${tLoc(item.packagingNameSnapshot, 'en')}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-extrabold">
                        <span className="px-2 py-0.5 bg-white text-black rounded">
                          {item.isMshakkal
                            ? isAr
                              ? 'مشكّل (MIXED BOX)'
                              : 'MIXED BOX (مشكّل)'
                            : simplified
                              ? `${item.flavors.length} ${isAr ? 'نكهات' : 'FLAVORS'}`
                              : `${boxPieces} ${isAr ? 'قطعة' : 'PCS'}`}
                        </span>
                        <span>
                          {simplified
                            ? formatWeight(item.targetWeightGrams, slipLang)
                            : `${formatWeight(actualWeight, slipLang)} / ${formatWeight(item.targetWeightGrams, slipLang)}`}
                        </span>
                      </div>
                    </div>

                    {/* Simplified Box Chocolate Type, Quality Grade, or Specialty Banner */}
                    {(simplified || item.boxQualityTierLabel) && (
                      <div className="px-3.5 py-2 bg-neutral-200 border-b-2 border-black flex flex-wrap items-center justify-between gap-2 text-xs font-black text-black">
                        <span>
                          {boxChocEn || boxChocAr
                            ? isAr
                              ? `نوع الشوكولا للعلبة بالكامل: ${boxChocAr}${boxChocEn ? ` (${boxChocEn})` : ''}`
                              : `CHOCOLATE TYPE FOR ENTIRE BOX: ${boxChocEn}${boxChocAr ? ` (${boxChocAr})` : ''}`
                            : item.boxQualityTierLabel
                              ? isAr
                                ? `درجة الجودة للعلبة بالكامل: ${item.boxQualityTierLabel.ar}${item.boxQualityTierLabel.en ? ` (${item.boxQualityTierLabel.en})` : ''}`
                                : `QUALITY GRADE FOR ENTIRE BOX: ${item.boxQualityTierLabel.en}${item.boxQualityTierLabel.ar ? ` (${item.boxQualityTierLabel.ar})` : ''}`
                              : isAr
                                ? `نوع العلبة: ${item.boxBuilderName ? tLoc(item.boxBuilderName, 'ar') : 'تشكيلة خاصة'}`
                                : `SPECIALTY BOX: ${item.boxBuilderName ? tLoc(item.boxBuilderName, 'en') : 'Assortment'}`}
                        </span>
                        {simplified && (
                          <span className="text-[11px] font-bold">
                            {item.isMshakkal
                              ? isAr
                                ? `★ مشكّل — تشكيلة بيرانو المنوّعة حتى ${formatWeight(item.targetWeightGrams, 'ar')}`
                                : `★ MIXED BOX — House assorted mix to fill ${formatWeight(item.targetWeightGrams, 'en')}`
                              : isAr
                                ? `تعبئة متوازنة حتى ${formatWeight(item.targetWeightGrams, 'ar')}`
                                : `Balanced mix to fill ${formatWeight(item.targetWeightGrams, 'en')}`}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Packing Table */}
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="border-b-2 border-black bg-neutral-100 text-[11px] font-extrabold uppercase">
                          <th className="py-2 px-2.5 text-center w-9">✓</th>
                          <th className="py-2 px-2.5 text-start">
                            {isAr ? 'الصنف / النكهة (Chocolate Flavor)' : 'Chocolate Flavor / الصنف'}
                          </th>
                          {!simplified && (
                            <th className="py-2 px-2.5 text-center w-24">
                              {isAr ? 'عدد القطع' : 'PIECES'}
                            </th>
                          )}
                          {!simplified && !isThermal && (
                            <th className="py-2 px-2.5 text-end w-28">
                              {isAr ? 'الوزن التقريبي' : 'Est. Weight'}
                            </th>
                          )}
                          {simplified && (
                            <th className="py-2 px-2.5 text-center w-20">
                              {isAr ? 'التشكيلة' : 'MIX'}
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {item.flavors.map((f, fIdx) => {
                          const { pieces, pieceWeightGrams } = resolveFlavorPieces(f, products);
                          const matched = products.find((p) => p.id === f.productId);
                          const thumbUrl = f.imageUrl || matched?.imageUrl || '';
                          const chocMeta = simplified
                            ? { hasChocolateType: false, isCustomized: false, selectedLabelEn: '', selectedLabelAr: '', defaultOption: undefined }
                            : resolveFlavorChocolateMeta(f, products);
                          const chocEn = chocMeta.selectedLabelEn;
                          const chocAr = chocMeta.selectedLabelAr;
                          return (
                            <tr
                              key={`${f.productId}-${f.chocolateType || fIdx}`}
                              className={`border-b border-black/25 last:border-b-0 ${
                                chocMeta.isCustomized
                                  ? 'bg-red-50'
                                  : fIdx % 2 === 1
                                    ? 'bg-neutral-50/70'
                                    : 'bg-white'
                              }`}
                            >
                              <td className="py-2.5 px-2.5 text-center align-middle">
                                <span className="inline-block w-4 h-4 border-2 border-black rounded-xs" />
                              </td>
                              <td className="py-2.5 px-2.5 align-middle">
                                <div className="flex items-start gap-2.5">
                                  {showPhotos && thumbUrl && (
                                    <img
                                      src={thumbUrl}
                                      alt={f.nameSnapshot.en}
                                      loading="eager"
                                      className={`${
                                        isThermal ? 'w-9 h-9' : 'w-12 h-12'
                                      } rounded-lg object-cover border border-black/25 bg-white shrink-0`}
                                    />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="font-extrabold text-black leading-snug">
                                      {isAr ? f.nameSnapshot.ar || f.nameSnapshot.en : f.nameSnapshot.en}
                                    </div>

                                    {chocMeta.hasChocolateType && (
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                        {chocMeta.isCustomized ? (
                                          <>
                                            <span className="inline-block px-2 py-0.5 rounded bg-red-600 text-white border border-red-800 text-[11px] font-black uppercase tracking-wide">
                                              {isAr ? 'معدّل · MODIFIED' : 'MODIFIED · معدّل'}
                                            </span>
                                            <span className="inline-block px-2 py-0.5 rounded bg-red-100 text-red-950 border-2 border-red-600 text-[11px] font-black">
                                              {isAr
                                                ? `${chocAr}${chocEn ? ` · ${chocEn}` : ''}`
                                                : `${chocEn}${chocAr ? ` · ${chocAr}` : ''}`}
                                            </span>
                                          </>
                                        ) : (
                                          <>
                                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-600 text-[11px] font-black">
                                              {isAr ? 'لا تعديل · Default' : 'Default · لا تعديل'}
                                            </span>
                                            <span className="inline-block px-2 py-0.5 rounded bg-neutral-100 text-neutral-900 border border-neutral-400 text-[11px] font-bold">
                                              {isAr
                                                ? `${chocAr}${chocEn ? ` · ${chocEn}` : ''}`
                                                : `${chocEn}${chocAr ? ` · ${chocAr}` : ''}`}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    )}

                                    {chocMeta.isCustomized && chocMeta.defaultOption && (
                                      <div className="text-[10px] font-bold text-red-800 mt-0.5">
                                        {isAr
                                          ? `بدلاً من الافتراضي: ${chocMeta.defaultOption.name.ar} (${chocMeta.defaultOption.name.en})`
                                          : `Changed from default: ${chocMeta.defaultOption.name.en} (${chocMeta.defaultOption.name.ar})`}
                                      </div>
                                    )}

                                    <div className="text-[11px] text-neutral-600 flex flex-wrap items-center gap-x-2 mt-0.5">
                                      {f.nameSnapshot.ar && f.nameSnapshot.en && f.nameSnapshot.ar !== f.nameSnapshot.en && (
                                        <span>{isAr ? f.nameSnapshot.en : f.nameSnapshot.ar}</span>
                                      )}
                                      {matched?.skuCode && (
                                        <span className="font-mono font-bold" dir="ltr">
                                          [{matched.skuCode}]
                                        </span>
                                      )}
                                      {!simplified && isThermal && (
                                        <span dir="ltr">({f.grams}g)</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              {simplified ? (
                                <td className="py-2.5 px-2.5 text-center align-middle">
                                  <span className="inline-block px-2 py-1 rounded-md border border-black font-black text-xs bg-neutral-100">
                                    #{fIdx + 1}
                                  </span>
                                </td>
                              ) : (
                                <>
                                  <td className="py-2.5 px-2.5 text-center align-middle">
                                    <span className="inline-block px-2.5 py-1 rounded-md border-2 border-black font-black text-base leading-none bg-neutral-100">
                                      {pieces}
                                    </span>
                                    <span className="block text-[10px] font-bold text-neutral-600 mt-0.5">
                                      {isAr ? 'قطعة' : 'pcs'}
                                    </span>
                                  </td>
                                  {!isThermal && (
                                    <td className="py-2.5 px-2.5 text-end align-middle text-xs">
                                      <span className="font-bold block" dir="ltr">
                                        {f.grams}g
                                      </span>
                                      <span className="text-[10px] text-neutral-600" dir="ltr">
                                        {pieceWeightGrams}g / pc
                                      </span>
                                    </td>
                                  )}
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-black bg-neutral-100 font-extrabold text-xs">
                          <td colSpan={2} className="py-2 px-3">
                            {isAr
                              ? `مجموع العلبة #${boxIdx + 1} (${item.flavors.length} نكهات)`
                              : `Box #${boxIdx + 1} Total (${item.flavors.length} flavors)`}
                          </td>
                          {simplified ? (
                            <td className="py-2 px-2.5 text-center font-black">
                              {formatWeight(item.targetWeightGrams, slipLang)}
                            </td>
                          ) : (
                            <>
                              <td className="py-2 px-2.5 text-center text-sm font-black">
                                {boxPieces} {isAr ? 'قطعة' : 'pcs'}
                              </td>
                              {!isThermal && (
                                <td className="py-2 px-2.5 text-end" dir="ltr">
                                  {formatWeight(actualWeight, 'en')}
                                </td>
                              )}
                            </>
                          )}
                        </tr>
                      </tfoot>
                    </table>

                    {/* Gift Card / Ribbon Note */}
                    {item.isGift && (
                      <div className="p-3 bg-neutral-100 border-t-2 border-dashed border-black flex items-start gap-2 text-xs">
                        <Gift className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-extrabold uppercase">
                            {isAr
                              ? 'طلب هدية — إرفاق بطاقة بيرانو بدون فاتورة أسعار:'
                              : 'GIFT ORDER — INCLUDE CARD, NO PRICE RECEIPT:'}
                          </span>
                          <p className="font-bold text-sm mt-0.5">
                            “{item.giftMessage || (isAr ? 'بطاقة إهداء بيرانو' : 'Complimentary Peyrano Card')}”
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Ready Bars / Plates / Trays Section */}
              {unitBars.length > 0 && (
                <div className="print-break-avoid border-2 border-black rounded-xl overflow-hidden">
                  <div className="bg-neutral-900 text-white px-3.5 py-2 font-extrabold text-xs uppercase">
                    {isAr ? 'ألواح وصواني جاهزة (Ready Items)' : 'Ready Bars & Plates / ألواح وصواني جاهزة'}
                  </div>
                  <table className="w-full border-collapse">
                    <tbody>
                      {unitBars.map((item, idx) => {
                        if (item.type !== 'unit_bar') return null;
                        const matchedUnit = products.find((p) => p.id === item.productId);
                        const unitThumb = item.imageUrl || matchedUnit?.imageUrl || '';
                        return (
                          <tr key={`${item.productId}-${idx}`} className="border-b border-black/25 last:border-b-0">
                            <td className="py-2.5 px-2.5 text-center w-9">
                              <span className="inline-block w-4 h-4 border-2 border-black rounded-xs" />
                            </td>
                            <td className="py-2.5 px-2.5 font-bold">
                              <div className="flex items-center gap-2.5">
                                {showPhotos && unitThumb && (
                                  <img
                                    src={unitThumb}
                                    alt={item.nameSnapshot.en}
                                    loading="eager"
                                    className={`${
                                      isThermal ? 'w-9 h-9' : 'w-11 h-11'
                                    } rounded-lg object-cover border border-black/25 bg-white shrink-0`}
                                  />
                                )}
                                <span>
                                  {tLoc(item.nameSnapshot, slipLang)}
                                  {item.variant ? ` (${item.variant})` : ''}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 text-center w-24 font-black text-base">
                              × {item.quantity}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Customer Notes */}
            {order.customer.notes && (
              <div className="mt-4 p-3 border-2 border-dashed border-black rounded-lg text-xs">
                <span className="font-extrabold uppercase block mb-0.5">
                  {isAr ? 'ملاحظات خاصة للطلب / Special Notes:' : 'Special Order Notes / ملاحظات:'}
                </span>
                <p className="font-semibold">{order.customer.notes}</p>
              </div>
            )}

            {/* Packer Verification Footer */}
            <div
              className={`mt-5 pt-3 border-t-2 border-black grid gap-4 text-[11px] font-bold ${
                isThermal ? 'grid-cols-1' : 'grid-cols-3'
              }`}
            >
              <div>
                <span>{isAr ? 'تمت التعبئة بواسطة:' : 'Packed By:'}</span>
                <div className="mt-4 border-b border-black" />
              </div>
              <div>
                <span>{isAr ? 'وزن الميزان النهائي:' : 'Final Scale Check (g):'}</span>
                <div className="mt-4 border-b border-black" />
              </div>
              <div>
                <span>{isAr ? 'تدقيق الجودة والبطاقة:' : 'QC & Ribbon Verified:'}</span>
                <div className="mt-4 border-b border-black" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
