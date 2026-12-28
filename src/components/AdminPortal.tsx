import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  BarChart3,
  BellRing,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FolderTree,
  Gift,
  GraduationCap,
  Layers,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Pause,
  Phone,
  Play,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useStore } from '../context/StoreContext';
import { DEFAULT_BRAND_MEDIA } from '../data/seedData';
import { FESTIVE_THEMES } from '../styles/themes';
import type {
  Category,
  ChocolateTypeId,
  FestiveThemeId,
  Language,
  Order,
  OrderStatus,
  PackagingOption,
  Product,
  ProductStatus,
  SellingMode,
  Subcategory,
} from '../types';
import {
  buildWhatsappUrl,
  computeBoxTotalPieces,
  formatUsd,
  formatWeight,
  tLoc,
} from '../utils/calculations';
import {
  DEFAULT_CHOCOLATE_TYPE_PRICES,
  getChocolateTypeOption,
  getChocolateTypePrices,
  getDefaultChocolateType,
  getEffectivePricePerKg,
  PEYRANO_CHOCOLATE_TYPES,
  resolveFlavorChocolateMeta,
  supportsChocolateTypeSelection,
} from '../utils/chocolateTypes';
import {
  createInitialTrainingDeck,
  createTrainingOrder,
  playTrainingChime,
} from '../utils/trainingOrders';
import { AdminAnalyticsDashboard } from './AdminAnalyticsDashboard';
import { AdminOrderDetailModal } from './AdminOrderDetailModal';
import { AdminPackingSlipModal } from './AdminPackingSlipModal';
import { AdminWhatsappDrawer } from './AdminWhatsappDrawer';
import { PRACTICE_PACK_RESULT_KEY } from './PublicPackingFormPage';
import { ImageUploaderField } from './ImageUploaderField';
import { BrandEmblem } from './BrandEmblem';
import { SmartImage } from './SmartImage';

type AdminTab =
  | 'orders'
  | 'analytics'
  | 'inquiries'
  | 'categories'
  | 'catalog'
  | 'packaging'
  | 'themes'
  | 'settings';
type PaymentFilter = 'all' | 'whish_paid' | 'whish_pending' | 'cod' | 'hidden_quote';

function getProductStatus(p: Product): ProductStatus {
  if (p.status === 'inactive' || p.status === 'out_of_stock' || p.status === 'active') {
    return p.status;
  }
  return p.inStock ? 'active' : 'out_of_stock';
}

interface AdminPortalProps {
  adminEmail: string;
  onLogout: () => Promise<void>;
}

const ORDER_STATUSES: Array<{
  id: OrderStatus;
  ar: string;
  en: string;
  pill: string;
  next?: OrderStatus;
  nextLabelAr?: string;
  nextLabelEn?: string;
}> = [
  {
    id: 'new',
    ar: 'طلب جديد',
    en: 'New',
    pill: 'bg-sky-50 text-sky-800 border-sky-200',
    next: 'confirmed',
    nextLabelAr: 'تأكيد الطلب',
    nextLabelEn: 'Confirm Order',
  },
  {
    id: 'confirmed',
    ar: 'مؤكّد',
    en: 'Confirmed',
    pill: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    next: 'preparing',
    nextLabelAr: 'بدء التحضير',
    nextLabelEn: 'Start Preparing',
  },
  {
    id: 'preparing',
    ar: 'قيد التحضير',
    en: 'Preparing',
    pill: 'bg-amber-50 text-amber-900 border-amber-200',
    next: 'ready_or_delivering',
    nextLabelAr: 'جاهز / للتوصيل',
    nextLabelEn: 'Ready / Dispatch',
  },
  {
    id: 'ready_or_delivering',
    ar: 'جاهز / قيد التوصيل',
    en: 'Ready / Out for Delivery',
    pill: 'bg-violet-50 text-violet-800 border-violet-200',
    next: 'completed',
    nextLabelAr: 'إكمال التسليم',
    nextLabelEn: 'Mark Completed',
  },
  {
    id: 'completed',
    ar: 'مكتمل',
    en: 'Completed',
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    id: 'cancelled',
    ar: 'ملغى',
    en: 'Cancelled',
    pill: 'bg-rose-50 text-rose-800 border-rose-200',
  },
];

export const AdminPortal: React.FC<AdminPortalProps> = ({ adminEmail, onLogout }) => {
  const {
    data,
    inquiries,
    notificationLogs,
    whatsappQuota,
    setNotificationLogs,
    setWhatsappQuota,
    whishApiConfigured,
    whishEnv,
    dbConnected,
    lang,
    toggleLang,
    loadAdminBootstrap,
    updateSettings,
    updateSiteMedia,
    upsertCategory,
    deleteCategory,
    upsertSubcategory,
    deleteSubcategory,
    upsertProduct,
    deleteProduct,
    upsertPackaging,
    deletePackaging,
    updateDeliveryZones,
    updateOrderStatus,
    updateOrderPaymentStatus,
    syncWhishOrderPayment,
    updateInquiryStatus,
    resetStoreData,
  } = useStore();
  const [resetting, setResetting] = useState(false);

  // Synced with global language toggle (Arabic-first default, instant switch to English via top bar or Admin bar)
  const adminLang: Language = lang;
  const isAr = adminLang === 'ar';

  const [tab, setTab] = useState<AdminTab>('orders');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [receiptModalUrl, setReceiptModalUrl] = useState<string | null>(null);
  const [whatsappOrder, setWhatsappOrder] = useState<Order | null>(null);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [packingSlipOrder, setPackingSlipOrder] = useState<Order | null>(null);
  const [syncingWhishOrderId, setSyncingWhishOrderId] = useState<string | null>(null);
  const [whishSyncNotice, setWhishSyncNotice] = useState<string>('');
  const [packingAlerts, setPackingAlerts] = useState<
    Array<{ id: string; orderId: string; customerName: string; packedBy?: string; packedAt: string }>
  >([]);
  const seenPackedRef = useRef<Set<string> | null>(null);
  const [pendingAction, setPendingAction] = useState<
    | { kind: 'status'; order: Order; nextStatus: OrderStatus }
    | { kind: 'payment'; order: Order; nextPayment: Order['paymentStatus'] }
    | null
  >(null);

  // Isolated Staff Training Mode (100% in-memory, NEVER touches Cloudflare D1)
  const [trainingMode, setTrainingMode] = useState(false);
  const [trainingOrders, setTrainingOrders] = useState<Order[]>([]);
  const [autoPopEnabled, setAutoPopEnabled] = useState(false);
  const [trainingToast, setTrainingToast] = useState<string | null>(null);
  const [trainingProgress, setTrainingProgress] = useState({
    verifiedWhish: false,
    advancedStatus: false,
    markedCash: false,
    completedOrder: false,
  });

  const showToast = (msg: string) => {
    setTrainingToast(msg);
    setTimeout(() => {
      setTrainingToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  };

  const toggleTrainingMode = () => {
    if (!trainingMode) {
      setTrainingMode(true);
      setTab('orders');
      setOrderStatusFilter('all');
      setPaymentFilter('all');
      setOrderSearch('');
      setTrainingOrders((prev) => (prev.length > 0 ? prev : createInitialTrainingDeck()));
      playTrainingChime();
      showToast(
        isAr
          ? 'تم تفعيل وضع التدريب — جميع الطلبات هنا تجريبية وآمنة للتدرب!'
          : 'Training Mode enabled — all practice orders are isolated from live D1!',
      );
    } else {
      setAutoPopEnabled(false);
      setTrainingMode(false);
      setTrainingToast(null);
    }
  };

  const spawnTrainingOrder = (scenarioIdx?: number) => {
    const nextOrder = createTrainingOrder(scenarioIdx);
    setTrainingOrders((prev) => [nextOrder, ...prev]);
    playTrainingChime();
    showToast(
      isAr
        ? `وصل طلب تدريبي جديد: ${nextOrder.id} (${nextOrder.customer.name})`
        : `New practice order arrived: ${nextOrder.id} (${nextOrder.customer.name})`,
    );
  };

  // Optional auto-pop rush simulator (pops a new fake order every 15s during training)
  useEffect(() => {
    if (!trainingMode || !autoPopEnabled) return;
    const timer = window.setInterval(() => {
      const nextOrder = createTrainingOrder();
      setTrainingOrders((prev) => [nextOrder, ...prev].slice(0, 20));
      playTrainingChime();
      setTrainingToast(
        isAr
          ? `وصل طلب تدريبي جديد تلقائياً: ${nextOrder.id}`
          : `Auto-popped practice order: ${nextOrder.id}`,
      );
    }, 15000);
    return () => window.clearInterval(timer);
  }, [trainingMode, autoPopEnabled, isAr]);

  // Detect newly completed online packing forms on live orders & poll every 20s
  useEffect(() => {
    if (trainingMode) return;
    if (seenPackedRef.current === null) {
      const initial = new Set<string>();
      data.orders.forEach((o) => {
        if (o.packing?.packedAt) initial.add(`${o.id}:${o.packing.packedAt}`);
      });
      seenPackedRef.current = initial;
      return;
    }

    const newlyPacked: Array<{
      id: string;
      orderId: string;
      customerName: string;
      packedBy?: string;
      packedAt: string;
    }> = [];

    data.orders.forEach((o) => {
      if (!o.packing?.packedAt) return;
      const key = `${o.id}:${o.packing.packedAt}`;
      if (!seenPackedRef.current!.has(key)) {
        seenPackedRef.current!.add(key);
        newlyPacked.push({
          id: key,
          orderId: o.id,
          customerName: o.customer.name,
          packedBy: o.packing.packedBy,
          packedAt: o.packing.packedAt,
        });
      }
    });

    if (newlyPacked.length > 0) {
      playTrainingChime();
      setPackingAlerts((prev) => [...newlyPacked, ...prev].slice(0, 6));
    }
  }, [data.orders, trainingMode]);

  useEffect(() => {
    if (trainingMode) return;
    const poll = () => {
      if (document.visibilityState === 'visible') {
        loadAdminBootstrap().catch(() => {});
      }
    };
    const interval = window.setInterval(poll, 20000);
    window.addEventListener('focus', poll);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', poll);
    };
  }, [trainingMode, loadAdminBootstrap]);

  // Listen for Training Mode online packing completions from another tab
  useEffect(() => {
    if (!trainingMode) return;
    const syncPracticePacking = () => {
      try {
        const raw = localStorage.getItem(PRACTICE_PACK_RESULT_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as {
          orderId: string;
          status: OrderStatus;
          packing: Order['packing'];
          ts: number;
        };
        if (!parsed?.orderId || !parsed.packing?.packedAt) return;
        setTrainingOrders((prev) => {
          const target = prev.find((o) => o.id === parsed.orderId);
          if (!target || target.packing?.packedAt === parsed.packing?.packedAt) return prev;
          playTrainingChime();
          setPackingAlerts((alerts) => {
            const alertId = `${parsed.orderId}:${parsed.packing!.packedAt}`;
            if (alerts.some((a) => a.id === alertId)) return alerts;
            return [
              {
                id: alertId,
                orderId: parsed.orderId,
                customerName: target.customer.name,
                packedBy: parsed.packing?.packedBy,
                packedAt: parsed.packing!.packedAt!,
              },
              ...alerts,
            ].slice(0, 6);
          });
          setTrainingProgress((p) => ({ ...p, advancedStatus: true }));
          return prev.map((o) =>
            o.id === parsed.orderId
              ? { ...o, status: parsed.status, packing: parsed.packing }
              : o,
          );
        });
      } catch {
        // ignore
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === PRACTICE_PACK_RESULT_KEY) syncPracticePacking();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncPracticePacking);
    syncPracticePacking();
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncPracticePacking);
    };
  }, [trainingMode]);

  const activeOrders = trainingMode ? trainingOrders : data.orders;

  const commitOrderStatusChange = (orderId: string, status: OrderStatus) => {
    if (trainingMode) {
      setTrainingOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      setTrainingProgress((p) => ({
        ...p,
        advancedStatus: true,
        completedOrder: p.completedOrder || status === 'completed',
      }));
      return;
    }
    updateOrderStatus(orderId, status);
  };

  const commitOrderPaymentChange = (orderId: string, paymentStatus: Order['paymentStatus']) => {
    if (trainingMode) {
      setTrainingOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, paymentStatus } : o)),
      );
      setTrainingProgress((p) => ({
        ...p,
        verifiedWhish: p.verifiedWhish || paymentStatus === 'whish_paid',
        markedCash: p.markedCash || paymentStatus === 'cod_paid',
      }));
      return;
    }
    updateOrderPaymentStatus(orderId, paymentStatus);
  };

  const handleOrderStatusChange = (orderId: string, nextStatus: OrderStatus) => {
    const target = activeOrders.find((o) => o.id === orderId);
    if (!target || target.status === nextStatus) return;
    setPendingAction({ kind: 'status', order: target, nextStatus });
  };

  const handleOrderPaymentChange = (orderId: string, nextPayment: Order['paymentStatus']) => {
    const target = activeOrders.find((o) => o.id === orderId);
    if (!target || target.paymentStatus === nextPayment) return;
    setPendingAction({ kind: 'payment', order: target, nextPayment });
  };

  const handleSyncWhishOrder = async (orderId: string) => {
    setSyncingWhishOrderId(orderId);
    setWhishSyncNotice('');
    try {
      const res = await syncWhishOrderPayment(orderId);
      setWhishSyncNotice(
        res.paymentStatus === 'whish_paid'
          ? isAr
            ? `تم التحقق تلقائياً من دفعة ويش موني للطلب ${orderId} ✓`
            : `Whish API confirmed payment for ${orderId} ✓`
          : isAr
            ? `حالة ويش موني للطلب ${orderId}: ${res.collectStatus || 'pending'}`
            : `Whish API status for ${orderId}: ${res.collectStatus || 'pending'}`,
      );
    } catch (err) {
      setWhishSyncNotice(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر التحقق من حالة ويش حالياً.'
            : 'Could not query Whish status right now.',
      );
    } finally {
      setSyncingWhishOrderId(null);
      setTimeout(() => setWhishSyncNotice(''), 5000);
    }
  };

  const confirmPendingAction = () => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'status') {
      commitOrderStatusChange(pendingAction.order.id, pendingAction.nextStatus);
    } else {
      commitOrderPaymentChange(pendingAction.order.id, pendingAction.nextPayment);
    }
    setPendingAction(null);
  };

  useEffect(() => {
    if (!pendingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingAction(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingAction]);

  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogSubFilter, setCatalogSubFilter] = useState('all');
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<'all' | ProductStatus>('all');
  const [pendingProductAction, setPendingProductAction] = useState<
    | { kind: 'delete'; product: Product }
    | { kind: 'inactivate'; product: Product; fromModal?: boolean }
    | null
  >(null);

  // Modals
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingSubcategory, setEditingSubcategory] = useState<Subcategory | null>(null);
  const [editingPackaging, setEditingPackaging] = useState<PackagingOption | null>(null);

  // Executive KPIs for Orders (uses activeOrders so Training Mode is 100% live & interactive)
  const orderStats = useMemo(() => {
    const active = activeOrders.filter((o) => o.status !== 'cancelled');
    const newCount = activeOrders.filter((o) => o.status === 'new').length;
    const whishPaidOrders = active.filter((o) => o.paymentStatus === 'whish_paid');
    const whishPendingOrders = active.filter(
      (o) =>
        o.paymentMethod === 'whish' &&
        (o.paymentStatus === 'whish_pending_verification' || o.paymentStatus === 'unpaid'),
    );
    const codOrders = active.filter((o) => o.paymentMethod === 'cod');

    return {
      newCount,
      whishPaidCount: whishPaidOrders.length,
      whishPaidSum: whishPaidOrders.reduce((s, o) => s + o.internalEstimateTotalUsd, 0),
      whishPendingCount: whishPendingOrders.length,
      whishPendingSum: whishPendingOrders.reduce((s, o) => s + o.internalEstimateTotalUsd, 0),
      codCount: codOrders.length,
      codSum: codOrders.reduce((s, o) => s + o.internalEstimateTotalUsd, 0),
    };
  }, [activeOrders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return activeOrders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (paymentFilter === 'whish_paid' && o.paymentStatus !== 'whish_paid') return false;
      if (
        paymentFilter === 'whish_pending' &&
        !(
          o.paymentMethod === 'whish' &&
          (o.paymentStatus === 'whish_pending_verification' || o.paymentStatus === 'unpaid')
        )
      ) {
        return false;
      }
      if (paymentFilter === 'cod' && o.paymentMethod !== 'cod') return false;
      if (paymentFilter === 'hidden_quote' && !o.placedWithPricesHidden) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.customer.name.toLowerCase().includes(q) ||
        o.customer.phone.toLowerCase().includes(q) ||
        (o.whishReference || '').toLowerCase().includes(q) ||
        (o.customer.area || '').toLowerCase().includes(q)
      );
    });
  }, [activeOrders, orderStatusFilter, paymentFilter, orderSearch]);

  const catalogStatusCounts = useMemo(() => {
    let active = 0;
    let outOfStock = 0;
    let inactive = 0;
    for (const p of data.products) {
      const st = getProductStatus(p);
      if (st === 'inactive') inactive += 1;
      else if (st === 'out_of_stock') outOfStock += 1;
      else active += 1;
    }
    return { active, outOfStock, inactive };
  }, [data.products]);

  const filteredCatalog = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    return data.products.filter((p) => {
      if (catalogSubFilter !== 'all' && p.subcategoryId !== catalogSubFilter) return false;
      const st = getProductStatus(p);
      if (catalogStatusFilter !== 'all' && st !== catalogStatusFilter) return false;
      if (!q) return true;
      return (
        p.name.en.toLowerCase().includes(q) ||
        p.name.ar.toLowerCase().includes(q) ||
        (p.skuCode || '').toLowerCase().includes(q)
      );
    });
  }, [data.products, catalogQuery, catalogSubFilter, catalogStatusFilter]);

  const requestProductStatusChange = (prod: Product, nextStatus: ProductStatus) => {
    const current = getProductStatus(prod);
    if (current === nextStatus) return;
    if (nextStatus === 'inactive') {
      setPendingProductAction({ kind: 'inactivate', product: prod });
      return;
    }
    upsertProduct({ ...prod, status: nextStatus, inStock: nextStatus === 'active' });
  };

  const confirmPendingProductAction = () => {
    if (!pendingProductAction) return;
    if (pendingProductAction.kind === 'delete') {
      deleteProduct(pendingProductAction.product.id);
    } else {
      upsertProduct({
        ...pendingProductAction.product,
        status: 'inactive',
        inStock: false,
      });
      if (pendingProductAction.fromModal) {
        setEditingProduct(null);
      }
    }
    setPendingProductAction(null);
  };

  const handleTriggerWhatsappSummary = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await api.triggerWhatsappStaffSummary();
      if (res.quota) setWhatsappQuota(res.quota);
      if (res.notificationLogs) setNotificationLogs(res.notificationLogs);
      if (res.locked) {
        return {
          ok: false,
          message: isAr
            ? `تم بلوغ الحد الشهري المجاني (1000/1000) — تم قفل إرسال Cloud API حتى بداية الشهر القادم.`
            : `Monthly 1,000 free Cloud API limit reached — sending is locked until next month's reset.`,
        };
      }
      return {
        ok: true,
        message: isAr
          ? `تم تنفيذ ملخص واتساب للموظفين (${res.mode || 'logged'} · المتبقي من الرصيد المجاني: ${res.quota?.remaining ?? 0}/1000).`
          : `Staff WhatsApp summary executed (${res.mode || 'logged'} · ${res.quota?.remaining ?? 0}/1000 free quota remaining).`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to trigger WhatsApp summary',
      };
    }
  };

  const handleTriggerEodEmail = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await api.triggerEodEmailSummary();
      if (res.notificationLogs) setNotificationLogs(res.notificationLogs);
      const targetList = (res.recipients || ['info@pyrano.com']).join(', ');
      const sentLive = res.mode === 'resend';
      return {
        ok: true,
        message: sentLive
          ? isAr
            ? `تم إرسال تقرير نهاية اليوم إلى ${targetList} بنجاح ✓`
            : `End-of-Day summary email sent to ${targetList} ✓`
          : isAr
            ? `تم تجهيز وتسجيل تقرير نهاية اليوم إلى ${targetList} في السجل — أضف RESEND_API_KEY لإرسال البريد الفعلي.`
            : `End-of-Day summary generated & logged for ${targetList} — configure RESEND_API_KEY for live email delivery.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to trigger EOD email',
      };
    }
  };

  const newInquiriesCount = useMemo(
    () => inquiries.filter((i) => i.status === 'new').length,
    [inquiries],
  );

  const tabs: Array<{ id: AdminTab; ar: string; en: string; icon: React.ElementType; badge?: number }> = [
    { id: 'orders', ar: 'الطلبات والمدفوعات', en: 'Orders & Payments', icon: ShoppingBag, badge: activeOrders.length },
    { id: 'analytics', ar: 'التقارير والمبيعات', en: 'Sales & Analytics', icon: BarChart3 },
    { id: 'inquiries', ar: 'رسائل العملاء', en: 'Inquiries', icon: Mail, badge: newInquiriesCount || inquiries.length },
    { id: 'catalog', ar: 'الكتالوج والأسعار', en: 'Catalog & Items', icon: Layers, badge: data.products.length },
    { id: 'categories', ar: 'التصنيفات', en: 'Categories', icon: FolderTree },
    { id: 'packaging', ar: 'العلب والتغليف', en: 'Packaging', icon: Package },
    { id: 'themes', ar: 'المواسم والصور', en: 'Themes & Media', icon: Palette },
    { id: 'settings', ar: 'الإعدادات وويش', en: 'Settings & Whish', icon: SettingsIcon },
  ];

  const createNewProduct = () => {
    const firstSub = data.subcategories[0];
    setEditingProduct({
      id: `prod-${Date.now().toString(36)}`,
      categoryId: firstSub?.categoryId || 'cat-chocolates',
      subcategoryId: firstSub?.id || 'sub-peyrano',
      name: { en: '', ar: '' },
      description: { en: '', ar: '' },
      sellingMode: 'box_filling',
      pricePerKg: 28,
      pieceWeightGrams: 18,
      pricePerUnit: 10,
      unitWeightGrams: 250,
      inStock: true,
      status: 'active',
      imageUrl: '',
    });
  };

  const renderPaymentBadge = (order: Order) => {
    if (order.paymentMethod === 'whish') {
      if (order.paymentStatus === 'whish_paid') {
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <span className="w-4 h-4 rounded-full bg-[#D61F4B] text-white text-[10px] font-black inline-flex items-center justify-center">
              W
            </span>
            <span>{isAr ? 'مدفوع عبر ويش موني ✓' : 'Paid via Whish Money ✓'}</span>
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FFF0F3] text-[#A8163A] border border-[#D61F4B]/30">
          <span className="w-4 h-4 rounded-full bg-[#D61F4B] text-white text-[10px] font-black inline-flex items-center justify-center">
            W
          </span>
          <span>
            {order.paymentStatus === 'whish_pending_verification'
              ? isAr
                ? 'ويش موني — بانتظار التحقق'
                : 'Whish Money — Verify Transfer'
              : isAr
                ? 'ويش موني — بانتظار التحويل'
                : 'Whish Money — Awaiting Transfer'}
          </span>
        </span>
      );
    }

    if (order.paymentStatus === 'cod_paid') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <Banknote className="w-3.5 h-3.5" />
          <span>{isAr ? 'تم التحصيل نقداً ✓' : 'Cash Collected ✓'}</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-stone-100 text-stone-800 border border-stone-300">
        <Banknote className="w-3.5 h-3.5 text-stone-600" />
        <span>
          {order.fulfillmentMethod === 'pickup'
            ? isAr
              ? 'الدفع نقداً في المتجر'
              : 'Cash at Showroom'
            : isAr
              ? 'الدفع عند الاستلام (نقداً)'
              : 'Pay on Delivery (Cash)'}
        </span>
      </span>
    );
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      style={{ fontFamily: isAr ? "'Cairo', sans-serif" : "'Plus Jakarta Sans', sans-serif" }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 md:pb-16 space-y-6"
    >
      {/* PERSISTENT FLOATING FLASHING RED TRAINING MODE INDICATOR (AR + EN) */}
      {trainingMode && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed bottom-20 md:bottom-5 inset-x-0 z-50 pointer-events-none flex justify-center px-4"
        >
          <div className="pointer-events-auto animate-training-flash inline-flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 px-4 sm:px-5 py-2.5 rounded-full border-2 text-white">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-white" />
            </span>
            <span className="text-xs sm:text-sm font-extrabold tracking-wide flex flex-wrap items-center gap-2">
              <span>وضع التدريب مفعّل</span>
              <span className="opacity-70">·</span>
              <span className="uppercase tracking-wider" dir="ltr">
                TRAINING MODE
              </span>
            </span>
            <button
              type="button"
              onClick={toggleTrainingMode}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-red-700 hover:bg-red-50 text-[11px] font-extrabold shadow-xs transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>خروج / Exit</span>
            </button>
          </div>
        </div>
      )}
      {/* EXECUTIVE TOP HEADER BAR — CLEAN, DARK LUXURY ACCENT */}
      <div className="rounded-2xl bg-[#241610] text-[#FAF6F0] p-4 sm:p-5 shadow-lg border border-[#967D59]/30 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold tracking-wider text-[#DFC291]">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>{isAr ? 'بوابة إدارة مصنع بيرانو للشوكولا' : 'Peyrano Atelier Operations'}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  dbConnected
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                }`}
              >
                <Database className="w-3 h-3" />
                <span>{dbConnected ? (isAr ? 'Cloudflare D1 متصل' : 'Cloudflare D1 Live') : 'Offline'}</span>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              {isAr ? 'لوحة الإدارة والطلبات' : 'Admin Dashboard & Order Control'}
            </h1>
            <p className="text-[11px] text-[#DFD5C7]/75" dir="ltr">
              {adminEmail}
            </p>
          </div>

          {/* Quick Controls Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Staff Training Mode Toggle */}
            <button
              type="button"
              onClick={toggleTrainingMode}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition cursor-pointer border ${
                trainingMode
                  ? 'bg-violet-500 text-white border-violet-300 shadow-md shadow-violet-900/40'
                  : 'bg-violet-500/20 border-violet-300/40 text-violet-100 hover:bg-violet-500/35'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>
                {trainingMode
                  ? isAr
                    ? 'وضع التدريب: مفعّل'
                    : 'Training Mode: ON'
                  : isAr
                    ? 'وضع التدريب للموظفين'
                    : 'Staff Training Mode'}
              </span>
            </button>

            {/* Storefront E-Commerce vs Catalogue-Only Mode Quick Toggle */}
            <button
              type="button"
              onClick={() =>
                updateSettings({ catalogOnlyMode: !data.settings.catalogOnlyMode })
              }
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition cursor-pointer border ${
                data.settings.catalogOnlyMode
                  ? 'bg-amber-400 text-[#180E09] border-amber-200 shadow-md shadow-amber-900/30'
                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
              }`}
            >
              {data.settings.catalogOnlyMode ? (
                <BookOpen className="w-4 h-4 shrink-0" />
              ) : (
                <ShoppingBag className="w-4 h-4 shrink-0" />
              )}
              <span>
                {data.settings.catalogOnlyMode
                  ? isAr
                    ? 'وضع الكتالوج فقط (بدون طلب)'
                    : 'Catalogue Mode ONLY'
                  : isAr
                    ? 'التسوق الإلكتروني: مفعّل'
                    : 'E-Commerce: ON'}
              </span>
            </button>

            {/* Storefront Prices Quick Toggle */}
            <button
              type="button"
              onClick={() => updateSettings({ showPrices: !data.settings.showPrices })}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition cursor-pointer border ${
                data.settings.showPrices
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
              }`}
            >
              {data.settings.showPrices ? (
                <Eye className="w-4 h-4 shrink-0" />
              ) : (
                <EyeOff className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isAr
                  ? data.settings.showPrices
                    ? 'الأسعار: ظاهرة'
                    : 'الأسعار: مخفية (واتساب)'
                  : data.settings.showPrices
                    ? 'Prices: ON'
                    : 'Prices: HIDDEN'}
              </span>
            </button>

            {/* Festive Mode Quick Selector */}
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/10 border border-white/15">
              <Palette className="w-4 h-4 text-[#DFC291] shrink-0" />
              <select
                value={data.settings.activeTheme}
                onChange={(e) => updateSettings({ activeTheme: e.target.value as FestiveThemeId })}
                aria-label="Festive Mode"
                className="bg-transparent text-xs font-semibold text-[#FAF6F0] focus:outline-none cursor-pointer"
              >
                {Object.values(FESTIVE_THEMES).map((theme) => (
                  <option key={theme.id} value={theme.id} className="text-[#241610]">
                    {tLoc(theme.name, adminLang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Admin Language Toggle (Synced with Top Navbar) */}
            <button
              type="button"
              onClick={toggleLang}
              className="px-3.5 py-2 rounded-full text-xs font-bold bg-[#C4A472] text-[#241610] hover:bg-[#D4B684] transition cursor-pointer"
            >
              {isAr ? 'English' : 'العربية'}
            </button>

            {/* Sign Out */}
            <button
              type="button"
              onClick={() => onLogout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-white/10 hover:bg-rose-500/30 border border-white/15 text-[#FAF6F0] transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isAr ? 'خروج' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        {/* Clean Tab Navigation Strip */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-white/10">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer ${
                  active
                    ? 'bg-[#FAF6F0] !text-[#1C110C] shadow-md ring-1 ring-[#C4A472]/50'
                    : 'bg-white/10 !text-[#FAF6F0] hover:bg-white/20'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{isAr ? item.ar : item.en}</span>
                {item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                      active ? 'bg-[#241610] text-[#FAF6F0]' : 'bg-white/15 text-[#FAF6F0]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: ORDERS & PAYMENTS (SIMPLE, VISUAL, WHISH + COD FIRST)          */}
      {/* ===================================================================== */}
      {tab === 'orders' && (
        <div className="space-y-6">
          {/* LIVE PACKING COMPLETED NOTIFICATIONS FROM ONLINE PACKING FORM */}
          {packingAlerts.length > 0 && (
            <div className="space-y-2">
              {packingAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-2xl bg-emerald-600 text-white px-4 py-3.5 shadow-lg flex flex-wrap items-center justify-between gap-3 animate-card-in"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-100 shrink-0" />
                    <div className="text-xs sm:text-sm">
                      <p className="font-extrabold">
                        {isAr
                          ? `تمت تعبئة الطلب ${alert.orderId} (${alert.customerName})${alert.packedBy ? ` بواسطة ${alert.packedBy}` : ''} ✓`
                          : `Order ${alert.orderId} (${alert.customerName}) Packed${alert.packedBy ? ` by ${alert.packedBy}` : ''} ✓`}
                      </p>
                      <p className="text-[11px] text-emerald-100">
                        {isAr
                          ? 'تم تحديث حالة الطلب تلقائياً إلى «جاهز / قيد التوصيل»'
                          : 'Order status automatically updated to Ready / Out for Delivery'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailOrderId(alert.orderId)}
                      className="px-3 py-1.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-extrabold transition cursor-pointer"
                    >
                      {isAr ? 'عرض الطلب' : 'View Order'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPackingAlerts((prev) => prev.filter((a) => a.id !== alert.id))
                      }
                      aria-label="Dismiss packing alert"
                      className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STAFF TRAINING MODE CONTROL BANNER */}
          {trainingMode && (
            <div className="rounded-3xl bg-gradient-to-br from-violet-950 via-[#2A1747] to-[#1E1338] text-white p-5 sm:p-6 border-2 border-violet-400/50 shadow-xl space-y-4 animate-card-in">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-400/20 border border-violet-300/40 text-violet-200 text-[11px] font-bold">
                    <GraduationCap className="w-4 h-4" />
                    <span>
                      {isAr
                        ? 'بيئة تدريب معزولة 100% — لا تؤثر على الطلبات الحقيقية في قاعدة البيانات'
                        : '100% Isolated Practice Sandbox — Live Cloudflare D1 Orders Untouched'}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold">
                    {isAr
                      ? 'وضع تدريب الموظفين على إدارة الطلبات'
                      : 'Staff Order-Handling Training Simulator'}
                  </h2>
                  <p className="text-xs text-violet-200/85">
                    {isAr
                      ? 'ولّد طلبات تجريبية فورية (ويش موني، الدفع عند الاستلام، أو طلبات جملة) ودع الفريق يتدرّب على التحقق من الإيصالات وتحديث الحالات بأمان تام.'
                      : 'Pop in realistic practice orders (Whish Money verification, Cash on Delivery, or Bulk Quotes) so staff can safely practice every workflow.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => spawnTrainingOrder()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1A1008] text-xs font-extrabold shadow-md transition cursor-pointer"
                  >
                    <BellRing className="w-4 h-4" />
                    <span>{isAr ? '+ توليد طلب تجريبي الآن' : '+ Pop New Fake Order'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAutoPopEnabled((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      autoPopEnabled
                        ? 'bg-emerald-500 text-white border-emerald-300'
                        : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                    }`}
                  >
                    {autoPopEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>
                      {autoPopEnabled
                        ? isAr
                          ? 'إيقاف المحاكاة التلقائية'
                          : 'Stop Auto-Pop (15s)'
                        : isAr
                          ? 'محاكاة تلقائية (كل 15ث)'
                          : 'Auto-Pop Rush (15s)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTrainingOrders(createInitialTrainingDeck());
                      setTrainingProgress({
                        verifiedWhish: false,
                        advancedStatus: false,
                        markedCash: false,
                        completedOrder: false,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-violet-100 text-xs font-semibold border border-white/15 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isAr ? 'إعادة التمرين' : 'Reset'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleTrainingMode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/80 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{isAr ? 'إنهاء التدريب' : 'Exit Training'}</span>
                  </button>
                </div>
              </div>

              {/* Quick Scenario Buttons + Staff Checklist */}
              <div className="pt-3 border-t border-white/15 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-violet-300">
                    {isAr ? 'توليد سيناريو محدد:' : 'Spawn scenario:'}
                  </span>
                  {[
                    { idx: 0, ar: 'ويش + إيصال', en: 'Whish + Receipt' },
                    { idx: 1, ar: 'دفع عند الاستلام', en: 'Cash on Delivery' },
                    { idx: 2, ar: 'ويش مدفوع', en: 'Whish Paid' },
                    { idx: 3, ar: 'جملة 18 كغ (مخفي)', en: '18kg Bulk Quote' },
                  ].map((sc) => (
                    <button
                      key={sc.idx}
                      type="button"
                      onClick={() => spawnTrainingOrder(sc.idx)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/25 text-violet-100 text-[11px] font-semibold transition cursor-pointer"
                    >
                      + {isAr ? sc.ar : sc.en}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {[
                    { ok: trainingProgress.verifiedWhish, ar: 'تأكيد ويش', en: 'Verify Whish' },
                    { ok: trainingProgress.markedCash, ar: 'تحصيل نقدي', en: 'Collect Cash' },
                    { ok: trainingProgress.advancedStatus, ar: 'تحديث الحالة', en: 'Advance Status' },
                    { ok: trainingProgress.completedOrder, ar: 'إكمال طلب', en: 'Complete Order' },
                  ].map((step, i) => (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold ${
                        step.ok
                          ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                          : 'bg-white/10 text-violet-200/75 border border-white/10'
                      }`}
                    >
                      {step.ok ? <Check className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                      <span>{isAr ? step.ar : step.en}</span>
                    </span>
                  ))}
                </div>
              </div>

              {trainingToast && (
                <div className="px-4 py-2.5 rounded-2xl bg-amber-400/20 border border-amber-300/45 text-amber-100 text-xs font-bold flex items-center gap-2 animate-card-in">
                  <BellRing className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{trainingToast}</span>
                </div>
              )}
            </div>
          )}

          {/* 4 Visual KPI Cards — Clickable Quick Filters! */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => {
                setPaymentFilter('all');
                setOrderStatusFilter(orderStatusFilter === 'new' ? 'all' : 'new');
              }}
              className={`p-4 sm:p-5 rounded-2xl text-start border transition cursor-pointer ${
                orderStatusFilter === 'new'
                  ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-300'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-sky-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'طلبات جديدة' : 'New Orders'}
                </span>
                <span className="p-2 rounded-xl bg-sky-100 text-sky-700">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-extrabold text-[var(--ink-primary)] mt-1.5">
                {orderStats.newCount}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                {isAr ? 'بانتظار التأكيد' : 'Awaiting confirmation'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setOrderStatusFilter('all');
                setPaymentFilter(paymentFilter === 'whish_pending' ? 'all' : 'whish_pending');
              }}
              className={`p-4 sm:p-5 rounded-2xl text-start border transition cursor-pointer ${
                paymentFilter === 'whish_pending'
                  ? 'bg-[#FFF0F3] border-[#D61F4B] ring-2 ring-[#D61F4B]/30'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[#D61F4B]/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'ويش بانتظار التحقق' : 'Whish Pending Verify'}
                </span>
                <span className="p-2 rounded-xl bg-[#FFF0F3] text-[#D61F4B]">
                  <Wallet className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-extrabold text-[#B8183F] mt-1.5">
                {orderStats.whishPendingCount}
              </p>
              <p className="text-[11px] font-semibold text-[#8A1431]/80 mt-0.5">
                {isAr ? 'بقيمة: ' : 'Value: '}
                <span dir="ltr" className="inline-block font-bold">
                  {formatUsd(orderStats.whishPendingSum)}
                </span>
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setOrderStatusFilter('all');
                setPaymentFilter(paymentFilter === 'whish_paid' ? 'all' : 'whish_paid');
              }}
              className={`p-4 sm:p-5 rounded-2xl text-start border transition cursor-pointer ${
                paymentFilter === 'whish_paid'
                  ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-300'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'مدفوع عبر ويش موني' : 'Whish Paid'}
                </span>
                <span className="w-8 h-8 rounded-xl bg-[#D61F4B] text-white font-black text-sm flex items-center justify-center">
                  W
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1.5">
                {orderStats.whishPaidCount}
              </p>
              <p className="text-[11px] font-semibold text-emerald-800/80 mt-0.5">
                {isAr ? 'المجموع: ' : 'Total: '}
                <span dir="ltr" className="inline-block font-bold">
                  {formatUsd(orderStats.whishPaidSum)}
                </span>
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setOrderStatusFilter('all');
                setPaymentFilter(paymentFilter === 'cod' ? 'all' : 'cod');
              }}
              className={`p-4 sm:p-5 rounded-2xl text-start border transition cursor-pointer ${
                paymentFilter === 'cod'
                  ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-300'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الدفع عند الاستلام' : 'Pay on Delivery'}
                </span>
                <span className="p-2 rounded-xl bg-[var(--bg-soft)] text-[var(--ink-primary)]">
                  <Banknote className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-extrabold text-[var(--ink-primary)] mt-1.5">
                {orderStats.codCount}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                {isAr ? 'إجمالي نقدي: ' : 'Cash total: '}
                <span dir="ltr" className="inline-block font-bold">
                  {formatUsd(orderStats.codSum)}
                </span>
              </p>
            </button>
          </div>

          {/* Search & Simple Payment/Status Filter Bar */}
          <div className="atelier-card rounded-2xl p-4 space-y-3.5">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ابحث برقم الطلب، اسم العميل، الهاتف، أو رقم ويش...'
                      : 'Search order ID, customer, phone, or Whish ref...'
                  }
                  className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {/* Payment Method Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', ar: 'جميع طرق الدفع', en: 'All Payments' },
                    { id: 'whish_pending', ar: 'تحقق من ويش', en: 'Verify Whish' },
                    { id: 'whish_paid', ar: 'ويش مدفوع ✓', en: 'Whish Paid ✓' },
                    { id: 'cod', ar: 'الدفع عند الاستلام', en: 'Pay on Delivery' },
                    { id: 'hidden_quote', ar: 'تسعير واتساب', en: 'WhatsApp Quote' },
                  ] as Array<{ id: PaymentFilter; ar: string; en: string }>
                ).map((pf) => (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => setPaymentFilter(pf.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                      paymentFilter === pf.id
                        ? 'bg-[#241610] text-[#FAF6F0]'
                        : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    {isAr ? pf.ar : pf.en}
                  </button>
                ))}
              </div>
            </div>

            {/* Order Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setOrderStatusFilter('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  orderStatusFilter === 'all'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)]'
                }`}
              >
                {isAr ? `كل الحالات (${activeOrders.length})` : `All Statuses (${activeOrders.length})`}
              </button>
              {ORDER_STATUSES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setOrderStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    orderStatusFilter === st.id
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  {isAr ? st.ar : st.en}
                </button>
              ))}
            </div>
          </div>

          {/* COMPACT, COLOR-CODED SCANNABLE ORDER CARDS LIST */}
          {whishSyncNotice && (
            <div className="px-4 py-2.5 rounded-2xl bg-[#FFF4F6] border border-[#D61F4B]/30 text-[#8A1431] text-xs font-bold flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#D61F4B] shrink-0" />
                <span>{whishSyncNotice}</span>
              </span>
              <button
                type="button"
                onClick={() => setWhishSyncNotice('')}
                className="p-1 rounded-full hover:bg-black/5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {filteredOrders.length === 0 ? (
            <div className="atelier-card rounded-2xl p-12 text-center space-y-2 text-[var(--ink-muted)]">
              <ShoppingBag className="w-8 h-8 mx-auto opacity-45" />
              <p className="text-sm font-semibold">
                {isAr ? 'لا توجد طلبات مطابقة للتصفية الحالية' : 'No orders match this filter'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const stMeta = ORDER_STATUSES.find((s) => s.id === order.status) || ORDER_STATUSES[0];
                const zone = data.deliveryZones.find((z) => z.id === order.deliveryZoneId);
                const needsWhishVerify =
                  order.paymentMethod === 'whish' && order.paymentStatus !== 'whish_paid';
                const canMarkCodPaid =
                  order.paymentMethod === 'cod' && order.paymentStatus !== 'cod_paid';

                const stripeClass = needsWhishVerify
                  ? 'border-s-[#D61F4B]'
                  : order.status === 'new'
                    ? 'border-s-sky-500'
                    : order.status === 'confirmed'
                      ? 'border-s-indigo-500'
                      : order.status === 'preparing'
                        ? 'border-s-amber-500'
                        : order.status === 'ready_or_delivering'
                          ? 'border-s-violet-500'
                          : order.status === 'completed'
                            ? 'border-s-emerald-500'
                            : 'border-s-rose-400';

                const boxCount = order.items.filter((i) => i.type === 'custom_box').length;
                const unitCount = order.items
                  .filter((i) => i.type === 'unit_bar')
                  .reduce((sum, i) => sum + (i.type === 'unit_bar' ? i.quantity : 0), 0);
                const flavorCount = order.items.reduce(
                  (sum, i) => sum + (i.type === 'custom_box' ? i.flavors.length : 0),
                  0,
                );
                const totalPiecesCount = order.items.reduce(
                  (sum, i) =>
                    sum + (i.type === 'custom_box' ? computeBoxTotalPieces(i.flavors, data.products) : 0),
                  0,
                );
                const hasGift = order.items.some((i) => i.type === 'custom_box' && i.isGift);
                const customizedChocCount = order.items.reduce(
                  (sum, i) =>
                    sum +
                    (i.type === 'custom_box'
                      ? i.flavors.filter((f) => resolveFlavorChocolateMeta(f, data.products).isCustomized).length
                      : 0),
                  0,
                );
                const itemSummaryParts: string[] = [];
                if (boxCount > 0) {
                  itemSummaryParts.push(
                    isAr
                      ? `${boxCount} علبة (${flavorCount} نكهات · ${totalPiecesCount} قطعة)`
                      : `${boxCount} Box${boxCount > 1 ? 'es' : ''} (${flavorCount} flavors · ${totalPiecesCount} pcs)`,
                  );
                }
                if (unitCount > 0) {
                  itemSummaryParts.push(
                    isAr ? `${unitCount} ألواح/صواني` : `${unitCount} Bar/Plate${unitCount > 1 ? 's' : ''}`,
                  );
                }

                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] border-s-[6px] ${stripeClass} shadow-sm hover:shadow-md transition px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5`}
                  >
                    {/* Left: Pertinent Scannable Processing Summary (clickable to open Details) */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailOrderId(order.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setDetailOrderId(order.id);
                        }
                      }}
                      className="flex-1 min-w-0 space-y-1.5 cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {trainingMode && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-violet-600 text-white">
                            PRACTICE
                          </span>
                        )}
                        <span
                          className="px-2 py-0.5 rounded-md bg-[var(--bg-soft)] font-mono text-xs font-extrabold text-[var(--ink-primary)] group-hover:bg-[var(--accent-soft)] transition"
                          dir="ltr"
                        >
                          {order.id}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition truncate">
                          {order.customer.name}
                        </span>

                        {renderPaymentBadge(order)}

                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.pill}`}>
                          {isAr ? stMeta.ar : stMeta.en}
                        </span>

                        {order.packing?.packedAt ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white shadow-xs">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              {isAr
                                ? `تمت التعبئة${order.packing.packedBy ? ` · ${order.packing.packedBy}` : ''}`
                                : `Packed${order.packing.packedBy ? ` · ${order.packing.packedBy}` : ''}`}
                            </span>
                          </span>
                        ) : order.packing?.checkedKeys?.length ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            <span>
                              {isAr
                                ? `قيد التعبئة (${order.packing.checkedKeys.length})`
                                : `Packing (${order.packing.checkedKeys.length})`}
                            </span>
                          </span>
                        ) : null}

                        {hasGift && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] text-[var(--accent)]">
                            <Gift className="w-3 h-3" />
                            <span>{isAr ? 'هدية' : 'Gift'}</span>
                          </span>
                        )}

                        {customizedChocCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white shadow-xs">
                            <span>
                              {isAr
                                ? `معدّل (${customizedChocCount})`
                                : `Modified (${customizedChocCount})`}
                            </span>
                          </span>
                        )}

                        {order.placedWithPricesHidden && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-950 border border-amber-300">
                            {isAr ? 'تسعير واتساب' : 'Quote'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)]">
                        <span className="font-semibold text-[var(--ink-secondary)]">
                          {itemSummaryParts.join(' + ')}
                        </span>
                        <span>·</span>
                        <span className="font-bold text-[var(--ink-primary)]">
                          {formatWeight(order.totalWeightGrams, adminLang)}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          {order.fulfillmentMethod === 'pickup' ? (
                            <Store className="w-3.5 h-3.5 text-[var(--accent)]" />
                          ) : (
                            <Truck className="w-3.5 h-3.5 text-[var(--accent)]" />
                          )}
                          <span>
                            {order.fulfillmentMethod === 'pickup'
                              ? isAr
                                ? 'استلام الطيونة'
                                : 'Tayyouneh Pickup'
                              : order.customer.area || tLoc(zone?.name, adminLang)}
                          </span>
                        </span>
                        {order.whishReference && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-[11px] font-bold text-[#A8163A]" dir="ltr">
                              {order.whishReference}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Right: Price + Focused Action Strip */}
                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)] shrink-0">
                      <span
                        className="text-base sm:text-lg font-extrabold text-[var(--ink-primary)] me-1"
                        dir="ltr"
                      >
                        {formatUsd(order.internalEstimateTotalUsd)}
                      </span>

                      {needsWhishVerify && whishApiConfigured && !trainingMode && order.whishExternalId && (
                        <button
                          type="button"
                          disabled={syncingWhishOrderId === order.id}
                          onClick={() => handleSyncWhishOrder(order.id)}
                          title={
                            isAr
                              ? 'فحص حالة الدفع تلقائياً من خوادم ويش موني'
                              : 'Check live payment status from Whish Money API'
                          }
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-[#FFF0F3] text-[#B8183F] border border-[#D61F4B]/35 text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${syncingWhishOrderId === order.id ? 'animate-spin' : ''}`}
                          />
                          <span>{isAr ? 'تحديث من ويش' : 'Sync Whish'}</span>
                        </button>
                      )}

                      {needsWhishVerify && (
                        <button
                          type="button"
                          onClick={() => handleOrderPaymentChange(order.id, 'whish_paid')}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#D61F4B] hover:bg-[#B8183F] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isAr ? 'تأكيد ويش ✓' : 'Verify Whish'}</span>
                        </button>
                      )}

                      {!needsWhishVerify && canMarkCodPaid && order.status === 'ready_or_delivering' && (
                        <button
                          type="button"
                          onClick={() => handleOrderPaymentChange(order.id, 'cod_paid')}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{isAr ? 'تم التحصيل' : 'Cash Paid'}</span>
                        </button>
                      )}

                      {stMeta.next && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatusChange(order.id, stMeta.next!)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-xs font-bold transition cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isAr ? stMeta.nextLabelAr : stMeta.nextLabelEn}</span>
                        </button>
                      )}

                      {order.whishReceiptUrl && (
                        <button
                          type="button"
                          onClick={() => setReceiptModalUrl(order.whishReceiptUrl!)}
                          title={isAr ? 'عرض إيصال ويش' : 'View Whish Receipt'}
                          className="p-2 rounded-xl bg-[#FFF0F3] text-[#B8183F] hover:bg-[#D61F4B] hover:text-white border border-[#D61F4B]/25 transition cursor-pointer"
                        >
                          <Receipt className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setPackingSlipOrder(order)}
                        title={isAr ? 'طباعة ورقة التعبئة (عدد القطع)' : 'Print Box Packing Slip (Piece Counts)'}
                        className="p-2 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--ink-primary)] hover:text-white border border-[var(--accent)]/30 transition cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setWhatsappOrder(order)}
                        title={isAr ? 'سجل محادثة واتساب (للقراءة فقط)' : 'WhatsApp History (Read-Only)'}
                        className="p-2 rounded-xl bg-[#123524] hover:bg-[#1A4D34] text-[#25D366] transition cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDetailOrderId(order.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] border border-[var(--border-subtle)] text-xs font-bold transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <span>{isAr ? 'التفاصيل' : 'Details'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB: SALES & PERFORMANCE ANALYTICS DASHBOARD                          */}
      {/* ===================================================================== */}
      {tab === 'analytics' && (
        <AdminAnalyticsDashboard
          orders={activeOrders}
          products={data.products}
          subcategories={data.subcategories}
          settings={data.settings}
          lang={adminLang}
          trainingMode={trainingMode}
          whatsappQuota={whatsappQuota}
          notificationLogs={notificationLogs}
          onTriggerWhatsappSummary={handleTriggerWhatsappSummary}
          onTriggerEodEmail={handleTriggerEodEmail}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 2: CATALOG & ITEMS (3-STATE + CHOCOLATE-TYPE PRICING)             */}
      {/* ===================================================================== */}
      {tab === 'catalog' && (() => {
        const chocPrices = getChocolateTypePrices(data.settings);
        const updateChocPrice = (typeId: ChocolateTypeId, rawVal: string) => {
          const parsed = Math.max(0, Number(rawVal) || 0);
          updateSettings({
            chocolateTypePrices: {
              ...chocPrices,
              [typeId]: parsed,
            },
          });
        };
        return (
        <div className="space-y-4">
          {/* MASTER CHOCOLATE-TYPE PRICING PANEL ($/KG) */}
          <div className="atelier-card rounded-2xl p-4 sm:p-5 space-y-3.5 border-2 border-[var(--accent)]/30">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)]">
                  {isAr
                    ? 'تسعير قطع الشوكولا حسب نوع الشوكولا ($ / كغ)'
                    : 'Chocolate Piece Pricing by Chocolate Type ($ / kg)'}
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  {isAr
                    ? 'يُحسب سعر كل قطعة شوكولا تلقائياً حسب نوع الشوكولا المختار (لا يُعدّل السعر لكل قطعة بشكل منفصل). يمكنك تعديل الأسعار هنا أو تغيير النوع الافتراضي لأي قطعة.'
                    : 'Every chocolate piece is auto-priced by its chocolate type rather than individually. Adjust the $/kg rates below or assign each piece’s default chocolate type.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    chocolateTypePrices: { ...DEFAULT_CHOCOLATE_TYPE_PRICES },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] text-[11px] font-bold text-[var(--ink-primary)] transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isAr ? 'الافتراضي ($30 / $25 / $15)' : 'Defaults ($30 / $25 / $15)'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {PEYRANO_CHOCOLATE_TYPES.map((ct) => {
                const rate = chocPrices[ct.id];
                return (
                  <div
                    key={ct.id}
                    className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded-full shrink-0 border ${
                          ct.isSpecial
                            ? 'border-[#D9AA5C] ring-1 ring-[#D9AA5C]/60'
                            : 'border-black/25'
                        }`}
                        style={{ backgroundColor: ct.swatch }}
                      />
                      <span className="text-[11px] font-bold text-[var(--ink-primary)] leading-tight truncate">
                        {tLoc(ct.shortName, adminLang)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1" dir="ltr">
                      <span className="text-xs font-extrabold text-[var(--accent)]">$</span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        aria-label={`${ct.name.en} price per kg`}
                        value={rate}
                        onChange={(e) => updateChocPrice(ct.id, e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-extrabold text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      <span className="text-[10px] font-bold text-[var(--ink-muted)] shrink-0">/kg</span>
                    </div>

                    <span className="block text-[10px] text-[var(--ink-muted)]" dir="ltr">
                      {formatUsd(rate / 10)} / 100g
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="atelier-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-4 h-4 text-[var(--ink-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
                  <input
                    type="text"
                    value={catalogQuery}
                    onChange={(e) => setCatalogQuery(e.target.value)}
                    placeholder={isAr ? 'ابحث في 215 صنف بالاسم أو الكود...' : 'Search 215+ items...'}
                    className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-sm"
                  />
                </div>

                <select
                  value={catalogSubFilter}
                  onChange={(e) => setCatalogSubFilter(e.target.value)}
                  className="px-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold"
                >
                  <option value="all">{isAr ? 'جميع التشكيلات' : 'All Collections'}</option>
                  {data.subcategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {tLoc(sub.name, adminLang)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={createNewProduct}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#241610] text-white text-xs font-bold hover:bg-[var(--accent)] transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'إضافة منتج جديد' : 'Add Product'}</span>
              </button>
            </div>

            {/* 3-State Product Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
              {(
                [
                  { id: 'all', ar: `الكل (${data.products.length})`, en: `All (${data.products.length})` },
                  { id: 'active', ar: `فعّال (${catalogStatusCounts.active})`, en: `Active (${catalogStatusCounts.active})` },
                  {
                    id: 'out_of_stock',
                    ar: `نفد المخزون (${catalogStatusCounts.outOfStock})`,
                    en: `Out of Stock (${catalogStatusCounts.outOfStock})`,
                  },
                  {
                    id: 'inactive',
                    ar: `غير فعّال / مخفي (${catalogStatusCounts.inactive})`,
                    en: `Inactive / Hidden (${catalogStatusCounts.inactive})`,
                  },
                ] as Array<{ id: 'all' | ProductStatus; ar: string; en: string }>
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setCatalogStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    catalogStatusFilter === st.id
                      ? 'bg-[#241610] text-[#FAF6F0]'
                      : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)]'
                  }`}
                >
                  {isAr ? st.ar : st.en}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredCatalog.map((prod) => {
              const status = getProductStatus(prod);
              const isChocTyped = supportsChocolateTypeSelection(prod);
              const defaultChocId = isChocTyped ? getDefaultChocolateType(prod) : undefined;
              const defaultChocOpt = getChocolateTypeOption(defaultChocId);
              const effectiveKg = getEffectivePricePerKg(prod, data.settings);
              return (
                <div
                  key={prod.id}
                  className={`atelier-card rounded-2xl p-3.5 flex flex-col gap-3 border-s-4 ${
                    status === 'active'
                      ? 'border-s-emerald-500'
                      : status === 'out_of_stock'
                        ? 'border-s-amber-500 bg-amber-50/20'
                        : 'border-s-stone-400 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-white shrink-0 border border-[var(--border-subtle)]">
                      <SmartImage
                        src={prod.imageUrl}
                        alt={tLoc(prod.name, adminLang)}
                        className={`w-full h-full object-cover ${status !== 'active' ? 'grayscale-[45%]' : ''}`}
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <h3 className="text-xs sm:text-sm font-bold truncate">
                        {tLoc(prod.name, adminLang)}
                      </h3>
                      <p className="text-[11px] text-[var(--ink-muted)] truncate flex items-center gap-1.5" dir="ltr">
                        {prod.sellingMode === 'unit_bar' ? (
                          <span>{`${formatUsd(prod.pricePerUnit ?? 0)} / pc (${prod.unitWeightGrams ?? 0}g)`}</span>
                        ) : (
                          <>
                            <span className="font-bold text-[var(--ink-primary)]">
                              {`${formatUsd(effectiveKg)} / kg`}
                            </span>
                            <span>{`· ${prod.pieceWeightGrams ?? 18}g/pc`}</span>
                            {isChocTyped && <Lock className="w-3 h-3 text-[var(--accent)] shrink-0" />}
                          </>
                        )}
                      </p>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : status === 'out_of_stock'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-stone-200 text-stone-800'
                        }`}
                      >
                        {status === 'active'
                          ? isAr
                            ? 'فعّال (ظاهر للعملاء)'
                            : 'Active (Visible)'
                          : status === 'out_of_stock'
                            ? isAr
                              ? 'نفد من المخزون'
                              : 'Out of Stock'
                            : isAr
                              ? 'غير فعّال (مخفي عن الموقع)'
                              : 'Inactive (Hidden from Site)'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...prod,
                            status,
                            defaultChocolateType: defaultChocId,
                            pricePerKg: isChocTyped ? effectiveKg : prod.pricePerKg,
                          })
                        }
                        aria-label="Edit product"
                        className="p-2 rounded-lg bg-[var(--bg-soft)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingProductAction({ kind: 'delete', product: prod })}
                        aria-label="Delete product"
                        className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Inline Default Chocolate Type Selector (Auto-adjusts Price!) */}
                  {isChocTyped && defaultChocId && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)] font-semibold shrink-0">
                        {defaultChocOpt && (
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                            style={{ backgroundColor: defaultChocOpt.swatch }}
                          />
                        )}
                        <span>{isAr ? 'النوع الافتراضي:' : 'Default Type:'}</span>
                      </span>
                      <select
                        value={defaultChocId}
                        aria-label={`Default chocolate type for ${prod.name.en}`}
                        onChange={(e) => {
                          const nextType = e.target.value as ChocolateTypeId;
                          upsertProduct({
                            ...prod,
                            defaultChocolateType: nextType,
                            pricePerKg: chocPrices[nextType],
                          });
                        }}
                        className="bg-transparent font-bold text-[var(--ink-primary)] text-[11px] focus:outline-none cursor-pointer max-w-[165px] truncate"
                      >
                        {PEYRANO_CHOCOLATE_TYPES.map((ct) => (
                          <option key={ct.id} value={ct.id}>
                            {tLoc(ct.shortName, adminLang)} (${chocPrices[ct.id]}/kg)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Quick 3-State Switcher */}
                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                    {(
                      [
                        { id: 'active', ar: 'فعّال', en: 'Active', activeCls: 'bg-emerald-600 text-white' },
                        { id: 'out_of_stock', ar: 'نفد المخزون', en: 'Out of Stock', activeCls: 'bg-amber-500 text-[#170D08]' },
                        { id: 'inactive', ar: 'غير فعّال', en: 'Inactive', activeCls: 'bg-stone-700 text-white' },
                      ] as Array<{ id: ProductStatus; ar: string; en: string; activeCls: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => requestProductStatusChange(prod, opt.id)}
                        className={`py-1.5 px-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                          status === opt.id
                            ? opt.activeCls
                            : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)]'
                        }`}
                      >
                        {isAr ? opt.ar : opt.en}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* TAB 3: CATEGORIES & COLLECTIONS                                       */}
      {/* ===================================================================== */}
      {tab === 'categories' && (
        <div className="space-y-8">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">{isAr ? 'التصنيفات الرئيسية' : 'Main Categories'}</h2>
              <button
                type="button"
                onClick={() =>
                  setEditingCategory({
                    id: `cat-${Date.now().toString(36)}`,
                    name: { en: '', ar: '' },
                    imageUrl: '',
                    sortOrder: data.categories.length + 1,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#241610] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'تصنيف جديد' : 'Add Category'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.categories.map((cat) => (
                <div key={cat.id} className="atelier-card rounded-2xl overflow-hidden flex flex-col">
                  <div className="aspect-[16/10] bg-white">
                    <SmartImage src={cat.imageUrl} alt={tLoc(cat.name, adminLang)} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-sm">{tLoc(cat.name, adminLang)}</h3>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {isAr ? cat.name.en : cat.name.ar}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCategory(cat)}
                        className="flex-1 py-2 rounded-xl bg-[var(--bg-soft)] text-xs font-bold hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                      >
                        {isAr ? 'تعديل' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCategory(cat.id)}
                        className="p-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">
                {isAr
                  ? `التشكيلات الفرعية (${data.subcategories.length})`
                  : `Collections (${data.subcategories.length})`}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setEditingSubcategory({
                    id: `sub-${Date.now().toString(36)}`,
                    categoryId: data.categories[0]?.id || 'cat-chocolates',
                    name: { en: '', ar: '' },
                    description: { en: '', ar: '' },
                    defaultSellingMode: 'box_filling',
                    imageUrl: '',
                    sortOrder: data.subcategories.length + 1,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#241610] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'تشكيلة جديدة' : 'Add Collection'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {data.subcategories.map((sub) => (
                <div key={sub.id} className="atelier-card rounded-2xl p-3.5 flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-white shrink-0 border border-[var(--border-subtle)]">
                    <SmartImage src={sub.imageUrl} alt={tLoc(sub.name, adminLang)} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold truncate">{tLoc(sub.name, adminLang)}</h3>
                    <p className="text-xs text-[var(--ink-muted)] truncate">
                      {isAr ? sub.name.en : sub.name.ar}
                    </p>
                    <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-soft)] text-[var(--accent)]">
                      {sub.defaultSellingMode === 'unit_bar'
                        ? isAr
                          ? 'بالقطعة'
                          : 'By Piece'
                        : isAr
                          ? 'بالوزن (100غ)'
                          : 'By Weight (100g)'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingSubcategory(sub)}
                      className="p-2 rounded-lg bg-[var(--bg-soft)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSubcategory(sub.id)}
                      className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: PACKAGING                                                      */}
      {/* ===================================================================== */}
      {tab === 'packaging' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">
              {isAr ? 'خيارات العلب وصواني التقديم' : 'Presentation Boxes & Trays'}
            </h2>
            <button
              type="button"
              onClick={() =>
                setEditingPackaging({
                  id: `pkg-${Date.now().toString(36)}`,
                  name: { en: '', ar: '' },
                  description: { en: '', ar: '' },
                  surchargeUsd: 5,
                  imageUrl: '',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#241610] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة تغليف' : 'Add Packaging'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.packagingOptions.map((pkg) => (
              <div key={pkg.id} className="atelier-card rounded-2xl overflow-hidden flex flex-col">
                <div className="aspect-[16/10] bg-white">
                  <SmartImage src={pkg.imageUrl} alt={tLoc(pkg.name, adminLang)} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm">{tLoc(pkg.name, adminLang)}</h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-1">{tLoc(pkg.description, adminLang)}</p>
                    <p className="text-xs font-extrabold text-[var(--accent)] mt-2">
                      {pkg.surchargeUsd === 0
                        ? isAr
                          ? 'مشمول مجاناً'
                          : 'Complimentary'
                        : `+${formatUsd(pkg.surchargeUsd)}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingPackaging(pkg)}
                      className="flex-1 py-2 rounded-xl bg-[var(--bg-soft)] text-xs font-bold hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                    >
                      {isAr ? 'تعديل' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePackaging(pkg.id)}
                      className="p-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: THEMES & MEDIA                                                 */}
      {/* ===================================================================== */}
      {tab === 'themes' && (
        <div className="space-y-6">
          <div className="atelier-card rounded-3xl p-6 space-y-5">
            <div>
              <h2 className="text-xl font-bold">
                {isAr ? 'وضع المواسم والأعياد (7 ثيمات موسمية)' : 'Festive Mode (Classic + 7 Seasonal Skins)'}
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                {isAr
                  ? 'فعّل مظهر الموسم بضغطة واحدة لتحديث الألوان والشريط العلوي والزخارف مباشرة في المتجر.'
                  : 'Switch seasonal palettes, bilingual ribbon banner, and SVG motifs live across the storefront.'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {Object.values(FESTIVE_THEMES).map((theme) => {
                const active = data.settings.activeTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => updateSettings({ activeTheme: theme.id })}
                    className={`p-4 rounded-2xl border text-start transition cursor-pointer flex items-center gap-3.5 ${
                      active
                        ? 'border-[var(--accent)] ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]/50'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <BrandEmblem size={36} activeTheme={theme.id} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{tLoc(theme.name, adminLang)}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span
                          className="w-3 h-3 rounded-full border border-black/10"
                          style={{ backgroundColor: theme.swatch }}
                        />
                        {active && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[var(--accent)]">
                            <Check className="w-3 h-3" /> {isAr ? 'مفعّل' : 'Active'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'نص شريط الموسم المخصص (عربي)' : 'Custom Festive Banner (Arabic)'}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={data.settings.customFestiveBanner?.ar || ''}
                  onChange={(e) =>
                    updateSettings({
                      customFestiveBanner: {
                        en: data.settings.customFestiveBanner?.en || '',
                        ar: e.target.value,
                      },
                    })
                  }
                  placeholder="اتركه فارغاً للنص الافتراضي..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'نص شريط الموسم المخصص (إنجليزي)' : 'Custom Festive Banner (English)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={data.settings.customFestiveBanner?.en || ''}
                  onChange={(e) =>
                    updateSettings({
                      customFestiveBanner: {
                        en: e.target.value,
                        ar: data.settings.customFestiveBanner?.ar || '',
                      },
                    })
                  }
                  placeholder="Leave blank for default..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
            </div>
          </div>

          <div className="atelier-card rounded-3xl p-6 space-y-5">
            <h2 className="text-xl font-bold">{isAr ? 'صور وهوية الموقع' : 'Site Media & Store Logo'}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <ImageUploaderField
                label={isAr ? 'شعار المتجر المخصص' : 'Custom Store Logo'}
                value={data.settings.siteMedia.logoUrl || ''}
                defaultValue={DEFAULT_BRAND_MEDIA.logoUrl}
                onChange={(url) => updateSiteMedia({ logoUrl: url })}
                lang={adminLang}
              />
              <ImageUploaderField
                label={isAr ? 'صورة الغلاف الرئيسية (Hero)' : 'Hero Banner Photo'}
                value={data.settings.siteMedia.heroBannerUrl}
                defaultValue={DEFAULT_BRAND_MEDIA.heroBannerUrl}
                onChange={(url) => updateSiteMedia({ heroBannerUrl: url })}
                lang={adminLang}
              />
              <ImageUploaderField
                label={isAr ? 'صورة التراث (Heritage)' : 'Heritage Section Photo'}
                value={data.settings.siteMedia.heritagePhotoUrl}
                defaultValue={DEFAULT_BRAND_MEDIA.heritagePhotoUrl}
                onChange={(url) => updateSiteMedia({ heritagePhotoUrl: url })}
                lang={adminLang}
              />
              <ImageUploaderField
                label={isAr ? 'صورة الجملة والمناسبات' : 'Wholesale & Events Photo'}
                value={data.settings.siteMedia.wholesalePhotoUrl}
                defaultValue={DEFAULT_BRAND_MEDIA.wholesalePhotoUrl}
                onChange={(url) => updateSiteMedia({ wholesalePhotoUrl: url })}
                lang={adminLang}
              />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: SETTINGS & WHISH MONEY CONFIG                                  */}
      {/* ===================================================================== */}
      {tab === 'settings' && (
        <div className="space-y-6">
          {/* Storefront Mode: Full E-Commerce vs Catalogue-Only Showcase */}
          <div
            className={`rounded-3xl p-6 border space-y-4 ${
              data.settings.catalogOnlyMode
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'atelier-card'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    data.settings.catalogOnlyMode
                      ? 'bg-amber-500 text-[#180E09]'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  {data.settings.catalogOnlyMode ? (
                    <BookOpen className="w-5 h-5" />
                  ) : (
                    <ShoppingBag className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold">
                    {isAr
                      ? 'وضع المتجر: التسوق الإلكتروني أم الكتالوج للعرض فقط'
                      : 'Storefront Mode: E-Commerce vs. Catalogue-Only'}
                  </h2>
                  <p className="text-xs opacity-80 max-w-2xl leading-relaxed">
                    {data.settings.catalogOnlyMode
                      ? isAr
                        ? 'وضع الكتالوج فقط مفعّل حالياً: تم إيقاف السلة، وتصميم العلب، وإضافة المنتجات، والدفع الإلكتروني بالكامل. يمكن للزوار تصفح المنتجات فقط.'
                        : 'Catalogue-Only Mode is ACTIVE: the cart, add-to-cart buttons, box builder ordering, and checkout API are completely disabled. Visitors can only browse products.'
                      : isAr
                        ? 'وضع التسوق الإلكتروني مفعّل حالياً: يمكن للعملاء تصميم العلب وإضافة المنتجات وإتمام الطلب عبر ويش موني أو الدفع عند الاستلام.'
                        : 'Full E-Commerce Mode is ACTIVE: customers can build boxes, add items to cart, and place orders online.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateSettings({ catalogOnlyMode: !data.settings.catalogOnlyMode })
                }
                className={`px-5 py-2.5 rounded-full text-xs font-extrabold transition cursor-pointer shrink-0 ${
                  data.settings.catalogOnlyMode
                    ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
                    : 'bg-[#241610] hover:bg-[var(--accent)] text-white'
                }`}
              >
                {data.settings.catalogOnlyMode
                  ? isAr
                    ? 'وضع الكتالوج فقط: مفعّل (اضغط لإعادة التسوق)'
                    : 'Catalogue-Only: ON (Click to Re-Enable Orders)'
                  : isAr
                    ? 'التبديل إلى وضع الكتالوج فقط'
                    : 'Switch to Catalogue-Only Mode'}
              </button>
            </div>
          </div>

          {/* Dedicated Whish Money Payment Configuration Card */}
          <div className="rounded-3xl p-6 bg-[#FFF6F8] border border-[#D61F4B]/25 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#D61F4B] text-white font-black text-lg flex items-center justify-center shadow-sm">
                  W
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#241610]">
                    {isAr ? 'إعدادات الدفع عبر ويش موني (Whish Money)' : 'Whish Money Payment Settings'}
                  </h2>
                  <p className="text-xs text-[#7B4B57]">
                    {isAr
                      ? 'تحكم في رقم حساب ويش موني الذي يظهر للعملاء عند إتمام الطلب.'
                      : 'Configure the official Whish Money wallet number shown to customers at checkout.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => updateSettings({ whishEnabled: !data.settings.whishEnabled })}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  data.settings.whishEnabled
                    ? 'bg-[#D61F4B] text-white'
                    : 'bg-white border border-stone-300 text-stone-600'
                }`}
              >
                {data.settings.whishEnabled
                  ? isAr
                    ? 'ويش موني: مفعّل ✓'
                    : 'Whish Money: ENABLED'
                  : isAr
                    ? 'ويش موني: متوقف'
                    : 'Whish Money: OFF'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#6E2638]">
                  {isAr ? 'رقم حساب ويش موني' : 'Whish Money Number'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={data.settings.whishNumber}
                  onChange={(e) => updateSettings({ whishNumber: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D61F4B]/25 text-sm font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#6E2638]">
                  {isAr ? 'اسم الحساب (عربي)' : 'Account Name (Arabic)'}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={data.settings.whishAccountName.ar}
                  onChange={(e) =>
                    updateSettings({
                      whishAccountName: { ...data.settings.whishAccountName, ar: e.target.value },
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D61F4B]/25 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#6E2638]">
                  {isAr ? 'اسم الحساب (إنجليزي)' : 'Account Name (English)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={data.settings.whishAccountName.en}
                  onChange={(e) =>
                    updateSettings({
                      whishAccountName: { ...data.settings.whishAccountName, en: e.target.value },
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D61F4B]/25 text-sm"
                />
              </div>
            </div>

            {/* Automatic Whish Money Collect API Status Box */}
            <div className="p-4 rounded-2xl bg-white border border-[#D61F4B]/20 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`w-4 h-4 ${whishApiConfigured ? 'text-emerald-600' : 'text-[#D61F4B]'}`}
                  />
                  <span className="text-xs sm:text-sm font-extrabold text-[#241610]">
                    {isAr
                      ? 'التحقق التلقائي عبر API ويش موني (Pay with Whish)'
                      : 'Automatic Whish Money Verification API (Pay with Whish)'}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                    whishApiConfigured
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-50 text-amber-900 border border-amber-300'
                  }`}
                >
                  {whishApiConfigured
                    ? isAr
                      ? `متصل تلقائياً ✓ (${whishEnv === 'sandbox' ? 'تجريبي Sandbox' : 'إنتاج Live'})`
                      : `Auto-Verify LIVE ✓ (${whishEnv === 'sandbox' ? 'Sandbox' : 'Production'})`
                    : isAr
                      ? 'الوضع اليدوي (بانتظار مفاتيح API)'
                      : 'Manual Mode — Ready for API Keys'}
                </span>
              </div>

              <p className="text-xs text-[#6E2638]/90 leading-relaxed">
                {whishApiConfigured
                  ? isAr
                    ? 'يتم توجيه العملاء تلقائياً إلى صفحة ويش موني الرسمية والتحقق من الدفع مباشرة من خوادم ويش (POST /payment/collect/status) وتحويل الطلب إلى «مدفوع عبر ويش موني ✓» دون أي تدخل يدوي.'
                    : 'Customers are redirected straight to Whish Pay and every payment is verified server-to-server (POST /payment/collect/status) to automatically mark orders Whish Paid ✓.'
                  : isAr
                    ? 'لتفعيل التحقق التلقائي بدلاً من التحقق اليدوي من الإيصالات، أضف المتغيرات التالية في إعدادات Cloudflare Workers Secrets وسيتفعّل النظام تلقائياً:'
                    : 'To replace manual receipt verification with instant automatic verification, add these Cloudflare Worker Secrets and Auto-Verify activates immediately:'}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono" dir="ltr">
                <span className="px-2 py-1 rounded-lg bg-[#FFF4F6] border border-[#D61F4B]/20 font-bold text-[#8A1431]">
                  WHISH_CHANNEL
                </span>
                <span className="px-2 py-1 rounded-lg bg-[#FFF4F6] border border-[#D61F4B]/20 font-bold text-[#8A1431]">
                  WHISH_SECRET
                </span>
                <span className="px-2 py-1 rounded-lg bg-stone-100 border border-stone-200 text-stone-700">
                  WHISH_WEBSITE_URL
                </span>
                <span className="px-2 py-1 rounded-lg bg-stone-100 border border-stone-200 text-stone-700">
                  WHISH_ENV=sandbox|production
                </span>
              </div>

              <p className="text-[11px] text-[#7B4B57]" dir="ltr">
                Webhook Callback URL:{' '}
                <code className="px-1.5 py-0.5 rounded bg-stone-100 text-[#241610] font-semibold">
                  {typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/whish` : '/api/webhooks/whish'}
                </code>
              </p>
            </div>
          </div>

          {/* Automated Staff WhatsApp Summaries & info@pyrano.com Email Settings */}
          <div className="atelier-card rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">
                  {isAr
                    ? 'ملخصات واتساب التلقائية للموظفين وبريد info@pyrano.com'
                    : 'Automated Staff WhatsApp Digests & info@pyrano.com Alerts'}
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  {isAr
                    ? 'توزيع الـ 1,000 رسالة مجانية شهرياً كملخصات دورية للطلبات المعلّقة وتحقق ويش، مع إرسال إشعار لكل طلب + ملخص نهاية اليوم بالبريد.'
                    : 'Split your 1,000 free monthly WhatsApp API messages into periodic staff order summaries, plus instant order alerts & End-of-Day emails to info@pyrano.com.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'بريد إشعارات الطلبات وتقرير نهاية اليوم' : 'Order & EOD Notification Email'}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={data.settings.notificationEmail || 'info@pyrano.com'}
                  onChange={(e) => updateSettings({ notificationEmail: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'أرقام واتساب الموظفين (مفصولة بفاصلة)' : 'Staff WhatsApp Numbers (comma-separated)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={(data.settings.staffWhatsappNumbers || [data.settings.whatsappNumber]).join(', ')}
                  onChange={(e) =>
                    updateSettings({
                      staffWhatsappNumbers: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="+961 71 455 565, +961 70 ..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--ink-muted)]">
                    {isAr ? 'تكرار واتساب (ساعة)' : 'WA Interval (hrs)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={data.settings.whatsappSummaryIntervalHours ?? 4}
                    onChange={(e) =>
                      updateSettings({
                        whatsappSummaryIntervalHours: Math.max(1, Math.min(24, Number(e.target.value) || 4)),
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--ink-muted)]">
                    {isAr ? 'ساعة التقرير (بيروت)' : 'EOD Hour (Beirut)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={data.settings.eodSummaryHourBeirut ?? 21}
                    onChange={(e) =>
                      updateSettings({
                        eodSummaryHourBeirut: Math.max(0, Math.min(23, Number(e.target.value) || 21)),
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={data.settings.whatsappSummaryEnabled !== false}
                  onChange={(e) => updateSettings({ whatsappSummaryEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>
                  {isAr ? 'تفعيل ملخصات واتساب الدورية للموظفين' : 'Enable Periodic Staff WhatsApp Summaries'}
                </span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={data.settings.eodSummaryEnabled !== false}
                  onChange={(e) => updateSettings({ eodSummaryEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>
                  {isAr ? 'تفعيل تقرير نهاية اليوم إلى info@pyrano.com' : 'Enable End-of-Day Summary Email'}
                </span>
              </label>
            </div>
          </div>

          {/* General Store Rules & Lebanese Delivery Zones */}
          <div className="atelier-card rounded-3xl p-6 space-y-5">
            <h2 className="text-xl font-bold">
              {isAr ? 'قواعد التوصيل والكميات والتواصل' : 'Delivery Rules & Store Contacts'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الحد الأقصى لوزن التوصيل (كغ)' : 'Delivery Weight Limit (kg)'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={data.settings.deliveryWeightThresholdKg}
                  onChange={(e) =>
                    updateSettings({ deliveryWeightThresholdKg: Math.max(1, Number(e.target.value) || 15) })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'حد تنبيه عربون الجملة (كغ)' : 'Bulk Deposit Threshold (kg)'}
                </label>
                <input
                  type="number"
                  min={1}
                  value={data.settings.bulkDepositThresholdKg}
                  onChange={(e) =>
                    updateSettings({ bulkDepositThresholdKg: Math.max(1, Number(e.target.value) || 10) })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'رقم واتساب الرسمي' : 'Official WhatsApp'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={data.settings.whatsappNumber}
                  onChange={(e) => updateSettings({ whatsappNumber: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--ink-muted)]">
                  {isAr ? 'بريد الطلبات الإداري' : 'Admin Email'}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={data.settings.adminEmail}
                  onChange={(e) => updateSettings({ adminEmail: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
            </div>

            {/* Optional LBP Equivalent Rate */}
            <div className="p-4 rounded-2xl bg-[var(--bg-soft)]/70 border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(data.settings.showLbpApprox)}
                  onChange={(e) => updateSettings({ showLbpApprox: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>
                  {isAr
                    ? 'عرض القيمة التقريبية بالليرة اللبنانية (≈ ل.ل.) بجانب الأسعار في السلة والدفع'
                    : 'Show approximate LBP equivalent (≈ LBP) next to USD totals in Cart & Checkout'}
                </span>
              </label>

              <div className="flex items-center gap-2 shrink-0" dir="ltr">
                <span className="text-xs font-bold text-[var(--ink-muted)]">1 USD =</span>
                <input
                  type="number"
                  min={1500}
                  step={500}
                  value={data.settings.lbpRate ?? 89500}
                  onChange={(e) =>
                    updateSettings({ lbpRate: Math.max(1500, Number(e.target.value) || 89500) })
                  }
                  className="w-28 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-extrabold"
                />
                <span className="text-xs font-bold text-[var(--ink-muted)]">LBP</span>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
              <h3 className="font-bold text-base">
                {isAr ? 'مناطق ورسوم التوصيل في لبنان ($)' : 'Lebanese Delivery Zones ($)'}
              </h3>
              <div className="space-y-3">
                {data.deliveryZones.map((z, idx) => (
                  <div
                    key={z.id}
                    className="p-4 rounded-2xl bg-[var(--bg-soft)]/70 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                  >
                    <input
                      type="text"
                      value={isAr ? z.name.ar : z.name.en}
                      onChange={(e) => {
                        const next = [...data.deliveryZones];
                        next[idx] = {
                          ...z,
                          name: isAr
                            ? { ...z.name, ar: e.target.value }
                            : { ...z.name, en: e.target.value },
                        };
                        updateDeliveryZones(next);
                      }}
                      className="md:col-span-3 px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={isAr ? z.areas.ar : z.areas.en}
                      onChange={(e) => {
                        const next = [...data.deliveryZones];
                        next[idx] = {
                          ...z,
                          areas: isAr
                            ? { ...z.areas, ar: e.target.value }
                            : { ...z.areas, en: e.target.value },
                        };
                        updateDeliveryZones(next);
                      }}
                      className="md:col-span-7 px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs"
                    />
                    <div className="md:col-span-2 flex items-center gap-1.5" dir="ltr">
                      <span className="text-xs font-bold">$</span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={z.feeUsd}
                        onChange={(e) => {
                          const next = [...data.deliveryZones];
                          next[idx] = { ...z, feeUsd: Number(e.target.value) || 0 };
                          updateDeliveryZones(next);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-bold"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--ink-muted)]">
                {isAr
                  ? 'استعادة الكتالوج الرسمي (215 منتجاً) والإعدادات الافتراضية في قاعدة البيانات (مع الاحتفاظ بالطلبات المسجلة).'
                  : 'Restore factory catalog defaults (215 items) & settings in D1 (recorded orders are kept safe).'}
              </p>
              <button
                type="button"
                disabled={resetting}
                onClick={async () => {
                  const ok = window.confirm(
                    isAr
                      ? 'هل أنت متأكد من إعادة ضبط الكتالوج والإعدادات إلى القيم الافتراضية؟'
                      : 'Reset catalog items and store settings back to factory defaults?',
                  );
                  if (!ok) return;
                  setResetting(true);
                  try {
                    await resetStoreData();
                  } finally {
                    setResetting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {resetting
                    ? isAr
                      ? 'جاري الاستعادة...'
                      : 'Restoring...'
                    : isAr
                      ? 'إعادة ضبط الكتالوج الافتراضي'
                      : 'Reset Catalog Defaults'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB: CUSTOMER CONTACT INQUIRIES (LIVE D1)                             */}
      {/* ===================================================================== */}
      {tab === 'inquiries' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                {isAr ? 'رسائل واستفسارات صفحة اتصل بنا' : 'Customer Contact Inquiries'}
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                {isAr
                  ? 'جميع الرسائل المرسلة من صفحة «اتصل بنا» تُحفظ مباشرة في Cloudflare D1.'
                  : 'Every message submitted via /contact is saved directly in Cloudflare D1.'}
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-[var(--bg-soft)] text-[var(--ink-secondary)]">
              {isAr ? `${inquiries.length} رسالة` : `${inquiries.length} total`}
            </span>
          </div>

          {inquiries.length === 0 ? (
            <div className="atelier-card rounded-3xl p-12 text-center space-y-2">
              <Mail className="w-8 h-8 text-[var(--ink-muted)] mx-auto" />
              <p className="font-bold text-sm text-[var(--ink-primary)]">
                {isAr ? 'لا توجد رسائل عملاء حالياً' : 'No customer inquiries yet'}
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                {isAr
                  ? 'ستظهر هنا أي رسالة جديدة يرسلها العملاء من صفحة اتصل بنا.'
                  : 'New messages sent from /contact will appear here in real time.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {inquiries.map((inq) => {
                const isNew = inq.status === 'new';
                return (
                  <div
                    key={inq.id}
                    className={`atelier-card rounded-2xl p-5 space-y-3 border-s-4 ${
                      isNew ? 'border-s-sky-500' : 'border-s-emerald-500'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[var(--ink-primary)]">{inq.name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-soft)] text-[var(--ink-secondary)] uppercase">
                            {inq.topic}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-muted)] mt-0.5" dir="ltr">
                          {inq.phone}
                          {inq.email ? ` · ${inq.email}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          isNew
                            ? 'bg-sky-50 text-sky-800 border border-sky-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {isNew ? (isAr ? 'جديد' : 'New') : isAr ? 'تم الرد ✓' : 'Replied ✓'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-[var(--ink-secondary)] bg-[var(--bg-soft)]/60 p-3.5 rounded-xl leading-relaxed whitespace-pre-wrap">
                      {inq.message}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[var(--ink-muted)]" dir="ltr">
                        {new Date(inq.createdAt).toLocaleString()}
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={buildWhatsappUrl(
                            inq.phone,
                            `Hello ${inq.name}, thank you for contacting Peyrano Chocolate Factory regarding your inquiry.`,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#25D366]/15 hover:bg-[#25D366] text-[#116932] hover:text-[#0D2917] text-xs font-bold transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{isAr ? 'رد عبر واتساب' : 'Reply on WhatsApp'}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => updateInquiryStatus(inq.id, isNew ? 'replied' : 'new')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-xs font-bold transition cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {isNew
                              ? isAr
                                ? 'تحديد كمجاب'
                                : 'Mark Replied'
                              : isAr
                                ? 'إعادة كجديد'
                                : 'Reopen'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ORDER DETAIL & PACKING TICKET MODAL */}
      <AdminOrderDetailModal
        order={activeOrders.find((o) => o.id === detailOrderId) || null}
        products={data.products}
        lang={adminLang}
        trainingMode={trainingMode}
        deliveryZones={data.deliveryZones}
        orderStatuses={ORDER_STATUSES}
        onClose={() => setDetailOrderId(null)}
        onChangeStatus={handleOrderStatusChange}
        onChangePayment={handleOrderPaymentChange}
        onOpenReceipt={(url) => setReceiptModalUrl(url)}
        onOpenWhatsapp={(ord) => setWhatsappOrder(ord)}
        onPrintPackingSlip={(ord) => setPackingSlipOrder(ord)}
      />

      {/* PRINTABLE BOX-FILLER PACKING SLIP MODAL */}
      <AdminPackingSlipModal
        order={packingSlipOrder}
        products={data.products}
        deliveryZones={data.deliveryZones}
        lang={adminLang}
        trainingMode={trainingMode}
        onClose={() => setPackingSlipOrder(null)}
      />

      {/* DELIBERATE ACTION CONFIRMATION DIALOG (PREVENTS ACCIDENTAL TRANSITIONS) */}
      {pendingAction && (() => {
        const ord = pendingAction.order;
        const isStatus = pendingAction.kind === 'status';
        const fromMeta = ORDER_STATUSES.find((s) => s.id === ord.status) || ORDER_STATUSES[0];
        const toMeta = isStatus
          ? ORDER_STATUSES.find((s) => s.id === pendingAction.nextStatus) || ORDER_STATUSES[0]
          : null;
        const isDestructive = isStatus && pendingAction.nextStatus === 'cancelled';
        const isWhishConfirm = !isStatus && pendingAction.nextPayment === 'whish_paid';
        const ArrowStep = isAr ? ArrowLeft : ArrowRight;

        return (
          <div
            className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPendingAction(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              dir={isAr ? 'rtl' : 'ltr'}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden animate-card-in"
            >
              <div
                className={`px-5 py-4 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] ${
                  isDestructive
                    ? 'bg-rose-600 text-white'
                    : isWhishConfirm
                      ? 'bg-[#D61F4B] text-white'
                      : 'bg-[#180E09] text-[#FAF4EC]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isDestructive ? (
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                  ) : isWhishConfirm ? (
                    <Wallet className="w-5 h-5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-[#E5C282] shrink-0" />
                  )}
                  <h3 className="font-bold text-sm sm:text-base">
                    {isStatus
                      ? isDestructive
                        ? isAr
                          ? 'تأكيد إلغاء الطلب'
                          : 'Confirm Order Cancellation'
                        : isAr
                          ? 'تأكيد تغيير حالة الطلب'
                          : 'Confirm Status Change'
                      : isWhishConfirm
                        ? isAr
                          ? 'تأكيد استلام تحويل ويش موني'
                          : 'Confirm Whish Money Payment'
                        : isAr
                          ? 'تأكيد التحصيل النقدي'
                          : 'Confirm Cash Collection'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  aria-label="Close confirmation"
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono font-extrabold text-[var(--ink-primary)]" dir="ltr">
                      {ord.id}
                    </span>
                    <p className="font-semibold text-[var(--ink-secondary)] truncate mt-0.5">
                      {ord.customer.name}
                    </p>
                  </div>
                  <span className="text-base font-extrabold text-[var(--ink-primary)] shrink-0" dir="ltr">
                    {formatUsd(ord.internalEstimateTotalUsd)}
                  </span>
                </div>

                {isStatus && toMeta ? (
                  <div className="space-y-2.5 text-center">
                    <div className="flex items-center justify-center gap-2.5 py-2">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold border ${fromMeta.pill}`}>
                        {isAr ? fromMeta.ar : fromMeta.en}
                      </span>
                      <ArrowStep className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className={`px-3 py-1 rounded-full text-xs font-bold border ${toMeta.pill}`}>
                        {isAr ? toMeta.ar : toMeta.en}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {isDestructive
                        ? isAr
                          ? 'هل أنت متأكد من إلغاء هذا الطلب؟'
                          : 'Are you sure you want to mark this order as Cancelled?'
                        : isAr
                          ? `هل تريد نقل الطلب إلى حالة «${toMeta.ar}»؟`
                          : `Move this order to "${toMeta.en}"?`}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                    {isWhishConfirm ? (
                      <>
                        <p>
                          {isAr
                            ? `هل تأكدت من وصول مبلغ ${formatUsd(ord.internalEstimateTotalUsd)} إلى حساب ويش موني؟`
                            : `Have you verified receipt of ${formatUsd(ord.internalEstimateTotalUsd)} in your Whish Money account?`}
                        </p>
                        {ord.whishReference && (
                          <p className="px-3 py-2 rounded-xl bg-[#FFF4F6] border border-[#D61F4B]/25 font-mono text-xs font-bold text-[#8A1431]" dir="ltr">
                            Ref: {ord.whishReference}
                          </p>
                        )}
                      </>
                    ) : (
                      <p>
                        {isAr
                          ? `هل تأكدت من استلام المبلغ النقدي (${formatUsd(ord.internalEstimateTotalUsd)}) لهذا الطلب؟`
                          : `Confirm cash payment of ${formatUsd(ord.internalEstimateTotalUsd)} has been collected for this order?`}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setPendingAction(null)}
                    className="px-4 py-2.5 rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--border-subtle)] text-[var(--ink-primary)] text-xs font-bold transition cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={confirmPendingAction}
                    className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-sm transition cursor-pointer ${
                      isDestructive
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : isWhishConfirm
                          ? 'bg-[#D61F4B] hover:bg-[#B8183F] text-white'
                          : 'bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08]'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {isDestructive
                        ? isAr
                          ? 'نعم، إلغاء الطلب'
                          : 'Yes, Cancel Order'
                        : isAr
                          ? 'تأكيد التحديث'
                          : 'Confirm Change'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* WHATSAPP CONVERSATION HISTORY DRAWER (PER CUSTOMER PHONE NUMBER) */}
      <AdminWhatsappDrawer
        order={whatsappOrder}
        lang={adminLang}
        trainingMode={trainingMode}
        onClose={() => setWhatsappOrder(null)}
      />

      {/* WHISH RECEIPT SCREENSHOT LIGHTBOX */}
      {receiptModalUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setReceiptModalUrl(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[var(--bg-elevated)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <span className="font-bold text-sm">
                {isAr ? 'إيصال تحويل ويش موني' : 'Whish Money Transfer Receipt'}
              </span>
              <button
                type="button"
                onClick={() => setReceiptModalUrl(null)}
                className="p-1.5 rounded-full hover:bg-[var(--bg-soft)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-white">
              <SmartImage src={receiptModalUrl} alt="Whish Receipt" className="w-full max-h-[65vh] object-contain rounded-xl" />
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT EDIT MODAL */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingProduct(null)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[var(--bg-elevated)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold">{isAr ? 'تحرير المنتج' : 'Edit Product'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                dir="rtl"
                value={editingProduct.name.ar}
                onChange={(e) =>
                  setEditingProduct({
                    ...editingProduct,
                    name: { ...editingProduct.name, ar: e.target.value },
                  })
                }
                placeholder="الاسم بالعربية"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <input
                type="text"
                dir="ltr"
                value={editingProduct.name.en}
                onChange={(e) =>
                  setEditingProduct({
                    ...editingProduct,
                    name: { ...editingProduct.name, en: e.target.value },
                  })
                }
                placeholder="Name (English)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <input
                type="text"
                dir="rtl"
                value={editingProduct.description.ar}
                onChange={(e) =>
                  setEditingProduct({
                    ...editingProduct,
                    description: { ...editingProduct.description, ar: e.target.value },
                  })
                }
                placeholder="الوصف بالعربية"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <input
                type="text"
                dir="ltr"
                value={editingProduct.description.en}
                onChange={(e) =>
                  setEditingProduct({
                    ...editingProduct,
                    description: { ...editingProduct.description, en: e.target.value },
                  })
                }
                placeholder="Description (English)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <select
                value={editingProduct.subcategoryId}
                onChange={(e) => {
                  const sub = data.subcategories.find((s) => s.id === e.target.value);
                  setEditingProduct({
                    ...editingProduct,
                    subcategoryId: e.target.value,
                    categoryId: sub?.categoryId || editingProduct.categoryId,
                  });
                }}
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              >
                {data.subcategories.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {tLoc(sub.name, adminLang)}
                  </option>
                ))}
              </select>
              <select
                value={editingProduct.sellingMode}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, sellingMode: e.target.value as SellingMode })
                }
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              >
                <option value="box_filling">{isAr ? 'بالوزن (تعبئة العلبة)' : 'By Weight (Box Filling)'}</option>
                <option value="unit_bar">{isAr ? 'بالقطعة (لوح / صينية)' : 'By Piece (Bar / Plate)'}</option>
              </select>
              {editingProduct.sellingMode === 'box_filling' ? (() => {
                const isChocTyped = supportsChocolateTypeSelection(editingProduct);
                const chocPrices = getChocolateTypePrices(data.settings);
                const defaultChoc = isChocTyped ? getDefaultChocolateType(editingProduct) : undefined;
                const effectiveKg = getEffectivePricePerKg(editingProduct, data.settings);
                return (
                  <>
                    {isChocTyped && defaultChoc && (
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                          {isAr
                            ? 'نوع الشوكولا الافتراضي لهذه القطعة (يضبط السعر تلقائياً)'
                            : 'Default Chocolate Type for This Piece (Auto-Sets Price)'}
                        </label>
                        <select
                          value={defaultChoc}
                          onChange={(e) => {
                            const nextType = e.target.value as ChocolateTypeId;
                            setEditingProduct({
                              ...editingProduct,
                              defaultChocolateType: nextType,
                              pricePerKg: chocPrices[nextType],
                            });
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold"
                        >
                          {PEYRANO_CHOCOLATE_TYPES.map((ct) => (
                            <option key={ct.id} value={ct.id}>
                              {tLoc(ct.name, adminLang)} — {formatUsd(chocPrices[ct.id])} / kg
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[var(--ink-muted)] flex items-center gap-1">
                        <span>{isAr ? 'السعر للكيلو ($)' : 'Price per kg ($)'}</span>
                        {isChocTyped && <Lock className="w-3 h-3 text-[var(--accent)]" />}
                      </label>
                      {isChocTyped ? (
                        <div className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-soft)] border border-[var(--border-subtle)] text-sm font-extrabold text-[var(--ink-primary)] flex items-center justify-between">
                          <span dir="ltr">{formatUsd(effectiveKg)} / kg</span>
                          <span className="text-[10px] font-semibold text-[var(--ink-muted)]">
                            {isAr ? 'تلقائي حسب النوع' : 'Auto by Type'}
                          </span>
                        </div>
                      ) : (
                        <input
                          type="number"
                          step={0.5}
                          value={editingProduct.pricePerKg ?? 0}
                          onChange={(e) =>
                            setEditingProduct({ ...editingProduct, pricePerKg: Number(e.target.value) || 0 })
                          }
                          placeholder={isAr ? 'السعر للكيلو ($)' : 'Price per kg ($)'}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                        />
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                        {isAr ? 'وزن القطعة الواحدة (غ)' : 'Piece Weight (g / pc)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={250}
                        step={0.5}
                        value={editingProduct.pieceWeightGrams ?? 18}
                        onChange={(e) =>
                          setEditingProduct({
                            ...editingProduct,
                            pieceWeightGrams: Math.max(1, Number(e.target.value) || 18),
                          })
                        }
                        placeholder={isAr ? 'وزن القطعة (غ)' : 'Piece weight (g)'}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                      />
                    </div>
                  </>
                );
              })() : (
                <>
                  <input
                    type="number"
                    step={0.5}
                    value={editingProduct.pricePerUnit ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, pricePerUnit: Number(e.target.value) || 0 })
                    }
                    placeholder={isAr ? 'سعر القطعة ($)' : 'Price per unit ($)'}
                    className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                  />
                  <input
                    type="number"
                    value={editingProduct.unitWeightGrams ?? 250}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        unitWeightGrams: Number(e.target.value) || 100,
                      })
                    }
                    placeholder={isAr ? 'الوزن بالغرام' : 'Weight (grams)'}
                    className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                  />
                </>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                {isAr ? 'حالة المنتج في الموقع' : 'Storefront Availability Status'}
              </label>
              <select
                value={getProductStatus(editingProduct)}
                onChange={(e) => {
                  const st = e.target.value as ProductStatus;
                  setEditingProduct({
                    ...editingProduct,
                    status: st,
                    inStock: st === 'active',
                  });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold"
              >
                <option value="active">{isAr ? 'فعّال — ظاهر ومتاح للطلب' : 'Active — Visible & Orderable'}</option>
                <option value="out_of_stock">{isAr ? 'نفد المخزون — ظاهر مع شارة غير متوفر' : 'Out of Stock — Visible with Badge'}</option>
                <option value="inactive">{isAr ? 'غير فعّال — مخفي تماماً عن الموقع' : 'Inactive — Hidden Completely from Website'}</option>
              </select>
            </div>

            <ImageUploaderField
              label={isAr ? 'صورة المنتج' : 'Product Photo'}
              value={editingProduct.imageUrl}
              onChange={(url) => setEditingProduct({ ...editingProduct, imageUrl: url })}
              lang={adminLang}
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--bg-soft)] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextStatus = getProductStatus(editingProduct);
                  const existing = data.products.find((p) => p.id === editingProduct.id);
                  const prevStatus = existing ? getProductStatus(existing) : 'active';
                  if (nextStatus === 'inactive' && prevStatus !== 'inactive') {
                    setPendingProductAction({
                      kind: 'inactivate',
                      product: { ...editingProduct, status: 'inactive', inStock: false },
                      fromModal: true,
                    });
                    return;
                  }
                  upsertProduct({
                    ...editingProduct,
                    status: nextStatus,
                    inStock: nextStatus === 'active',
                  });
                  setEditingProduct(null);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#241610] text-white cursor-pointer"
              >
                {isAr ? 'حفظ التعديلات' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELIBERATE CONFIRMATION DIALOG FOR PRODUCT DELETE / INACTIVATE */}
      {pendingProductAction && (() => {
        const isDelete = pendingProductAction.kind === 'delete';
        const prod = pendingProductAction.product;
        return (
          <div
            className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPendingProductAction(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              dir={isAr ? 'rtl' : 'ltr'}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden animate-card-in"
            >
              <div
                className={`px-5 py-4 flex items-center justify-between gap-3 ${
                  isDelete ? 'bg-rose-600 text-white' : 'bg-stone-800 text-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <h3 className="font-bold text-sm sm:text-base">
                    {isDelete
                      ? isAr
                        ? 'تأكيد حذف المنتج نهائياً'
                        : 'Confirm Permanent Product Deletion'
                      : isAr
                        ? 'تأكيد تعطيل المنتج وإخفائه'
                        : 'Confirm Setting Product Inactive'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingProductAction(null)}
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="p-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-white shrink-0 border border-[var(--border-subtle)]">
                    <SmartImage
                      src={prod.imageUrl}
                      alt={tLoc(prod.name, adminLang)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{tLoc(prod.name, adminLang)}</p>
                    <p className="text-xs text-[var(--ink-muted)] truncate">
                      {isAr ? prod.name.en : prod.name.ar}
                    </p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                  {isDelete
                    ? isAr
                      ? 'سيتم حذف هذا المنتج نهائياً من قاعدة البيانات ولا يمكن التراجع عن هذا الإجراء. هل تريد المتابعة؟'
                      : 'This product will be permanently deleted from the Cloudflare D1 database and cannot be undone. Are you sure?'
                    : isAr
                      ? 'سيتم تعيين هذا المنتج كـ «غير فعّال» وإخفاؤه تماماً عن جميع صفحات الموقع وتصميم العلب حتى تعيد تفعيله من لوحة الإدارة.'
                      : 'This product will be marked Inactive and completely hidden from customers across the storefront, catalog, and box builder until re-activated.'}
                </p>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingProductAction(null)}
                    className="px-4 py-2.5 rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--border-subtle)] text-[var(--ink-primary)] text-xs font-bold transition cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={confirmPendingProductAction}
                    className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold text-white shadow-sm transition cursor-pointer ${
                      isDelete ? 'bg-rose-600 hover:bg-rose-700' : 'bg-stone-800 hover:bg-stone-950'
                    }`}
                  >
                    {isDelete ? <Trash2 className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>
                      {isDelete
                        ? isAr
                          ? 'نعم، احذف المنتج'
                          : 'Yes, Delete Product'
                        : isAr
                          ? 'نعم، تعيين كغير فعّال'
                          : 'Yes, Set Inactive'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CATEGORY / SUBCATEGORY / PACKAGING EDIT MODALS */}
      {editingCategory && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingCategory(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[var(--bg-elevated)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold">{isAr ? 'تحرير التصنيف الرئيسي' : 'Edit Main Category'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                dir="rtl"
                value={editingCategory.name.ar}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    name: { ...editingCategory.name, ar: e.target.value },
                  })
                }
                placeholder="اسم التصنيف (عربي)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <input
                type="text"
                dir="ltr"
                value={editingCategory.name.en}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    name: { ...editingCategory.name, en: e.target.value },
                  })
                }
                placeholder="Category Name (EN)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
            <ImageUploaderField
              label={isAr ? 'صورة الغلاف' : 'Cover Photo'}
              value={editingCategory.imageUrl}
              onChange={(url) => setEditingCategory({ ...editingCategory, imageUrl: url })}
              lang={adminLang}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--bg-soft)] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  upsertCategory(editingCategory);
                  setEditingCategory(null);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#241610] text-white cursor-pointer"
              >
                {isAr ? 'حفظ' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingSubcategory && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingSubcategory(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[var(--bg-elevated)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold">{isAr ? 'تحرير التشكيلة' : 'Edit Collection'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                dir="rtl"
                value={editingSubcategory.name.ar}
                onChange={(e) =>
                  setEditingSubcategory({
                    ...editingSubcategory,
                    name: { ...editingSubcategory.name, ar: e.target.value },
                  })
                }
                placeholder="اسم التشكيلة (عربي)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <input
                type="text"
                dir="ltr"
                value={editingSubcategory.name.en}
                onChange={(e) =>
                  setEditingSubcategory({
                    ...editingSubcategory,
                    name: { ...editingSubcategory.name, en: e.target.value },
                  })
                }
                placeholder="Collection Name (EN)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <select
                value={editingSubcategory.categoryId}
                onChange={(e) =>
                  setEditingSubcategory({ ...editingSubcategory, categoryId: e.target.value })
                }
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              >
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {tLoc(c.name, adminLang)}
                  </option>
                ))}
              </select>
              <select
                value={editingSubcategory.defaultSellingMode}
                onChange={(e) =>
                  setEditingSubcategory({
                    ...editingSubcategory,
                    defaultSellingMode: e.target.value as SellingMode,
                  })
                }
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              >
                <option value="box_filling">{isAr ? 'بالوزن (تعبئة العلبة)' : 'By Weight (Box Filling)'}</option>
                <option value="unit_bar">{isAr ? 'بالقطعة' : 'By Piece'}</option>
              </select>
            </div>
            <ImageUploaderField
              label={isAr ? 'صورة التشكيلة' : 'Collection Cover'}
              value={editingSubcategory.imageUrl}
              onChange={(url) => setEditingSubcategory({ ...editingSubcategory, imageUrl: url })}
              lang={adminLang}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSubcategory(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--bg-soft)] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  upsertSubcategory(editingSubcategory);
                  setEditingSubcategory(null);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#241610] text-white cursor-pointer"
              >
                {isAr ? 'حفظ' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {editingPackaging && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingPackaging(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[var(--bg-elevated)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold">{isAr ? 'تحرير التغليف' : 'Edit Packaging'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                dir="rtl"
                value={editingPackaging.name.ar}
                onChange={(e) =>
                  setEditingPackaging({
                    ...editingPackaging,
                    name: { ...editingPackaging.name, ar: e.target.value },
                  })
                }
                placeholder="الاسم (عربي)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <input
                type="text"
                dir="ltr"
                value={editingPackaging.name.en}
                onChange={(e) =>
                  setEditingPackaging({
                    ...editingPackaging,
                    name: { ...editingPackaging.name, en: e.target.value },
                  })
                }
                placeholder="Name (EN)"
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
              <input
                type="number"
                step={0.5}
                value={editingPackaging.surchargeUsd}
                onChange={(e) =>
                  setEditingPackaging({
                    ...editingPackaging,
                    surchargeUsd: Number(e.target.value) || 0,
                  })
                }
                placeholder={isAr ? 'التكلفة الإضافية ($)' : 'Surcharge ($)'}
                className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
            <ImageUploaderField
              label={isAr ? 'صورة العلبة / الصينية' : 'Packaging Photo'}
              value={editingPackaging.imageUrl}
              onChange={(url) => setEditingPackaging({ ...editingPackaging, imageUrl: url })}
              lang={adminLang}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPackaging(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--bg-soft)] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  upsertPackaging(editingPackaging);
                  setEditingPackaging(null);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#241610] text-white cursor-pointer"
              >
                {isAr ? 'حفظ' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
