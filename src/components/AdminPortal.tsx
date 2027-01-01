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
  ChevronDown,
  ChevronUp,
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
  SlidersHorizontal,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useStore } from '../context/StoreContext';
import { matchesBilingualSearch } from '../utils/arabicSearch';
import { DEFAULT_BRAND_MEDIA } from '../data/seedData';
import { FESTIVE_THEMES } from '../styles/themes';
import type {
  BoxBuilderConfig,
  Category,
  ChocolateTypeId,
  FestiveThemeId,
  Language,
  LocalizedText,
  Order,
  OrderStatus,
  PackagingOption,
  Product,
  ProductStatus,
  SellingMode,
  Subcategory,
} from '../types';
import {
  BOX_SIZE_SLOTS,
  getBoxBuilders,
  getBoxSizeImageUrl,
  resolveSubcategoryBoxBuilderId,
} from '../utils/boxBuilders';
import {
  buildWhatsappUrl,
  computeBoxTotalPieces,
  formatUsd,
  formatWeight,
  tLoc,
} from '../utils/calculations';
import {
  ACTIVE_CHOCOLATE_TYPES,
  DEFAULT_CHOCOLATE_TYPE_PRICES,
  getChocolateTypeOption,
  getChocolateTypePrices,
  getDefaultChocolateType,
  getEffectivePricePerKg,
  isSimplifiedBoxItem,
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

type AdminTab = 'orders' | 'catalog' | 'inquiries' | 'analytics' | 'settings';
type CatalogSubTab = 'products' | 'categories' | 'packaging';
type SettingsSubTab = 'general' | 'themes' | 'delivery' | 'alerts';
type OrderQueueTab = 'needs_action' | 'in_progress' | 'ready' | 'completed' | 'all';
type PaymentFilter = 'all' | 'whish_paid' | 'whish_pending' | 'cod' | 'hidden_quote';

const CATALOG_PAGE_SIZE = 24;

function formatRelativeOrderAge(iso: string, isAr: boolean): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return isAr ? 'الآن' : 'Just now';
  if (diffMin < 60) return isAr ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return isAr ? `منذ ${hrs} س` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return isAr ? `منذ ${days} ي` : `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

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
    saveState,
    lang,
    toggleLang,
    loadAdminBootstrap,
    updateSettings,
    updateSiteMedia,
    upsertCategory,
    deleteCategory,
    upsertSubcategory,
    deleteSubcategory,
    setSubcategoryProductsStatus,
    upsertProduct,
    deleteProduct,
    setProductsBulkStatus,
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
  const [catalogSubTab, setCatalogSubTab] = useState<CatalogSubTab>('products');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('general');
  const [orderQueue, setOrderQueue] = useState<OrderQueueTab>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date>(() => new Date());
  const [storeControlsOpen, setStoreControlsOpen] = useState(false);
  const [pricingPanelOpen, setPricingPanelOpen] = useState(false);
  const [catalogVisibleCount, setCatalogVisibleCount] = useState<number>(CATALOG_PAGE_SIZE);
  const [pendingEntityDelete, setPendingEntityDelete] = useState<{
    kind: 'category' | 'subcategory' | 'packaging' | 'box_builder';
    id: string;
    name: string;
  } | null>(null);
  const [pendingSubcategoryToggle, setPendingSubcategoryToggle] = useState<{
    sub: Subcategory;
    nextStatus: 'active' | 'inactive';
    totalCount: number;
  } | null>(null);
  const [pendingBulkFilterAction, setPendingBulkFilterAction] = useState<{
    ids: string[];
    nextStatus: 'active' | 'inactive';
    filterSummary: string;
  } | null>(null);
  const [pendingStoreToggle, setPendingStoreToggle] = useState<
    null | 'catalogOnlyMode' | 'showPrices'
  >(null);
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
      setOrderQueue('all');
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

  const handleManualRefresh = async () => {
    if (trainingMode || refreshingOrders) return;
    setRefreshingOrders(true);
    try {
      await loadAdminBootstrap();
      setLastSyncedAt(new Date());
    } finally {
      setRefreshingOrders(false);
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
        if (!parsed?.orderId || !parsed.packing) return;
        setTrainingOrders((prev) => {
          const target = prev.find((o) => o.id === parsed.orderId);
          if (!target) return prev;
          const prevSig = JSON.stringify(target.packing || null);
          const nextSig = JSON.stringify(parsed.packing || null);
          if (prevSig === nextSig && target.status === parsed.status) return prev;

          if (parsed.packing?.packedAt && target.packing?.packedAt !== parsed.packing.packedAt) {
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
          }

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
  const [catalogStorefrontFilter, setCatalogStorefrontFilter] = useState<string>('all');
  const [catalogSubFilter, setCatalogSubFilter] = useState('all');
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<'all' | ProductStatus>('all');
  const [showLegacyDbCategories, setShowLegacyDbCategories] = useState(false);
  const [expandedCategoryKeys, setExpandedCategoryKeys] = useState<Record<string, boolean>>({});
  const [showBuilderSizeImages, setShowBuilderSizeImages] = useState(false);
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
  const [editingBoxBuilder, setEditingBoxBuilder] = useState<BoxBuilderConfig | null>(null);

  const configuredBoxBuilders = useMemo(
    () => getBoxBuilders(data.settings),
    [data.settings],
  );

  // Unified 1-to-1 mirror of the Storefront's 8 Flagship Categories (Box Builders + Ready-to-Order Plates & Bars)
  const storefrontCategories = useMemo(() => {
    type AdminStorefrontCategory =
      | {
          key: string;
          kind: 'box_builder';
          builder: BoxBuilderConfig;
          name: LocalizedText;
          shortName: LocalizedText;
          imageUrl: string;
          subcategories: Subcategory[];
          subIds: Set<string>;
          products: Product[];
          activeCount: number;
          outOfStockCount: number;
          inactiveCount: number;
          isActive: boolean;
          routePath: string;
        }
      | {
          key: string;
          kind: 'unit_category';
          subcategory: Subcategory;
          name: LocalizedText;
          shortName: LocalizedText;
          imageUrl: string;
          subcategories: Subcategory[];
          subIds: Set<string>;
          products: Product[];
          activeCount: number;
          outOfStockCount: number;
          inactiveCount: number;
          isActive: boolean;
          routePath: string;
        };

    const buildBoxEntry = (builder: BoxBuilderConfig): AdminStorefrontCategory => {
      const subs = data.subcategories
        .filter(
          (s) =>
            s.defaultSellingMode === 'box_filling' &&
            resolveSubcategoryBoxBuilderId(s, configuredBoxBuilders) === builder.id,
        )
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const subIds = new Set(subs.map((s) => s.id));
      const prods = data.products.filter((p) => subIds.has(p.subcategoryId));
      let activeCount = 0;
      let outOfStockCount = 0;
      let inactiveCount = 0;
      for (const p of prods) {
        const st = getProductStatus(p);
        if (st === 'inactive') inactiveCount += 1;
        else if (st === 'out_of_stock') outOfStockCount += 1;
        else activeCount += 1;
      }
      return {
        key: builder.id,
        kind: 'box_builder',
        builder,
        name: builder.name,
        shortName: builder.shortName || builder.name,
        imageUrl: builder.imageUrl,
        subcategories: subs,
        subIds,
        products: prods,
        activeCount,
        outOfStockCount,
        inactiveCount,
        isActive: builder.active !== false,
        routePath: `/build-box?builder=${builder.slug || builder.id}`,
      };
    };

    const unitEntries: AdminStorefrontCategory[] = data.subcategories
      .filter((s) => s.defaultSellingMode === 'unit_bar')
      .sort((a, b) => {
        if (a.id === 'sub-plates' && b.id !== 'sub-plates') return -1;
        if (b.id === 'sub-plates' && a.id !== 'sub-plates') return 1;
        if (a.id === 'sub-bars' && b.id !== 'sub-bars') return -1;
        if (b.id === 'sub-bars' && a.id !== 'sub-bars') return 1;
        return a.sortOrder - b.sortOrder;
      })
      .map((sub) => {
        const prods = data.products.filter((p) => p.subcategoryId === sub.id);
        let activeCount = 0;
        let outOfStockCount = 0;
        let inactiveCount = 0;
        for (const p of prods) {
          const st = getProductStatus(p);
          if (st === 'inactive') inactiveCount += 1;
          else if (st === 'out_of_stock') outOfStockCount += 1;
          else activeCount += 1;
        }
        const unitSlug =
          sub.id === 'sub-plates' ? 'plates' : sub.id === 'sub-bars' ? 'bars' : sub.id;
        return {
          key: `unit:${sub.id}`,
          kind: 'unit_category',
          subcategory: sub,
          name: sub.name,
          shortName: sub.name,
          imageUrl: sub.imageUrl || prods[0]?.imageUrl || '',
          subcategories: [sub],
          subIds: new Set([sub.id]),
          products: prods,
          activeCount,
          outOfStockCount,
          inactiveCount,
          isActive: prods.length === 0 || activeCount + outOfStockCount > 0,
          routePath: `/build-box?builder=${unitSlug}`,
        };
      });

    const boxEntries = configuredBoxBuilders.map(buildBoxEntry);
    // Exact storefront order: Primary Chocolate Box -> Chocolate Plates & Bars -> Specialty Boxes
    return [
      ...(boxEntries[0] ? [boxEntries[0]] : []),
      ...unitEntries,
      ...boxEntries.slice(1),
    ];
  }, [configuredBoxBuilders, data.subcategories, data.products]);

  const storefrontCategoryBySubId = useMemo(() => {
    const map = new Map<string, (typeof storefrontCategories)[number]>();
    for (const cat of storefrontCategories) {
      for (const s of cat.subcategories) {
        map.set(s.id, cat);
      }
    }
    return map;
  }, [storefrontCategories]);

  const activeStorefrontCategory = useMemo(
    () =>
      catalogStorefrontFilter === 'all'
        ? undefined
        : storefrontCategories.find((c) => c.key === catalogStorefrontFilter),
    [storefrontCategories, catalogStorefrontFilter],
  );

  const jumpToCategoryProducts = (storefrontKey: string, subId = 'all') => {
    setCatalogStorefrontFilter(storefrontKey);
    setCatalogSubFilter(subId);
    setCatalogStatusFilter('all');
    setCatalogQuery('');
    setCatalogSubTab('products');
  };

  const saveBoxBuilder = (builder: BoxBuilderConfig) => {
    const cleanSlug =
      (builder.slug || builder.name.en || builder.id)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || builder.id;
    const normalized: BoxBuilderConfig = {
      ...builder,
      slug: cleanSlug,
      name: {
        en: builder.name.en.trim() || builder.name.ar.trim() || 'Custom Box',
        ar: builder.name.ar.trim() || builder.name.en.trim() || 'علبة خاصة',
      },
      shortName: {
        en: builder.shortName?.en?.trim() || builder.name.en.trim() || 'Box',
        ar: builder.shortName?.ar?.trim() || builder.name.ar.trim() || 'علبة',
      },
      description: {
        en: builder.description.en.trim(),
        ar: builder.description.ar.trim(),
      },
      qualityTiers: !builder.usesChocolateTypeTier && Array.isArray(builder.qualityTiers)
        ? builder.qualityTiers
            .map((t, idx) => ({
              id: (t.id || `tier-${idx + 1}`).trim(),
              name: {
                en: t.name.en.trim() || t.name.ar.trim() || `Grade ${idx + 1}`,
                ar: t.name.ar.trim() || t.name.en.trim() || `جودة ${idx + 1}`,
              },
              description:
                t.description && (t.description.en.trim() || t.description.ar.trim())
                  ? { en: t.description.en.trim(), ar: t.description.ar.trim() }
                  : undefined,
              badge:
                t.badge && (t.badge.en.trim() || t.badge.ar.trim())
                  ? { en: t.badge.en.trim(), ar: t.badge.ar.trim() }
                  : undefined,
              pricePerKg: Math.max(0.5, Math.round(Number(t.pricePerKg || 0) * 100) / 100),
            }))
            .filter((t) => Number.isFinite(t.pricePerKg) && t.pricePerKg > 0)
        : undefined,
      fixedPricePerKg:
        !builder.usesChocolateTypeTier &&
        (!builder.qualityTiers || builder.qualityTiers.length === 0) &&
        builder.fixedPricePerKg !== undefined &&
        Number.isFinite(builder.fixedPricePerKg) &&
        builder.fixedPricePerKg > 0
          ? Math.round(builder.fixedPricePerKg * 100) / 100
          : undefined,
      boxSizeImages: (() => {
        if (!builder.boxSizeImages) return undefined;
        const cleaned: Record<string, string> = {};
        for (const k of ['0.5', '1', '1.5', '2'] as const) {
          const v = builder.boxSizeImages[k]?.trim();
          if (v) cleaned[k] = v;
        }
        return Object.keys(cleaned).length > 0 ? cleaned : undefined;
      })(),
    };
    const exists = configuredBoxBuilders.some((b) => b.id === normalized.id);
    const next = exists
      ? configuredBoxBuilders.map((b) => (b.id === normalized.id ? normalized : b))
      : [...configuredBoxBuilders, normalized];
    updateSettings({ boxBuilders: next });
  };

  const toggleBoxBuilderActive = (builderId: string) => {
    const next = configuredBoxBuilders.map((b) =>
      b.id === builderId ? { ...b, active: b.active === false ? true : false } : b,
    );
    updateSettings({ boxBuilders: next });
  };

  const deleteBoxBuilder = (builderId: string) => {
    if (configuredBoxBuilders.length <= 1) return;
    const next = configuredBoxBuilders.filter((b) => b.id !== builderId);
    const fallbackId = next[0]?.id;
    updateSettings({ boxBuilders: next });
    if (fallbackId) {
      data.subcategories.forEach((sub) => {
        if (sub.boxBuilderId === builderId) {
          upsertSubcategory({ ...sub, boxBuilderId: fallbackId });
        }
      });
    }
  };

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

  const orderQueueCounts = useMemo(() => {
    const needsAction = activeOrders.filter(
      (o) =>
        o.status === 'new' ||
        (o.status !== 'cancelled' &&
          o.paymentMethod === 'whish' &&
          o.paymentStatus !== 'whish_paid'),
    ).length;
    const inProgress = activeOrders.filter(
      (o) => o.status === 'confirmed' || o.status === 'preparing',
    ).length;
    const ready = activeOrders.filter((o) => o.status === 'ready_or_delivering').length;
    const completed = activeOrders.filter((o) => o.status === 'completed').length;
    return { needsAction, inProgress, ready, completed, all: activeOrders.length };
  }, [activeOrders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return activeOrders.filter((o) => {
      if (orderQueue === 'needs_action') {
        const isNeedsAction =
          o.status === 'new' ||
          (o.status !== 'cancelled' &&
            o.paymentMethod === 'whish' &&
            o.paymentStatus !== 'whish_paid');
        if (!isNeedsAction) return false;
      } else if (orderQueue === 'in_progress') {
        if (o.status !== 'confirmed' && o.status !== 'preparing') return false;
      } else if (orderQueue === 'ready') {
        if (o.status !== 'ready_or_delivering') return false;
      } else if (orderQueue === 'completed') {
        if (o.status !== 'completed') return false;
      }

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
  }, [activeOrders, orderQueue, paymentFilter, orderSearch]);

  const catalogScopedProducts = useMemo(() => {
    return data.products.filter((p) => {
      if (activeStorefrontCategory && !activeStorefrontCategory.subIds.has(p.subcategoryId)) {
        return false;
      }
      if (catalogSubFilter !== 'all' && p.subcategoryId !== catalogSubFilter) return false;
      return true;
    });
  }, [data.products, activeStorefrontCategory, catalogSubFilter]);

  const catalogStatusCounts = useMemo(() => {
    let active = 0;
    let outOfStock = 0;
    let inactive = 0;
    for (const p of catalogScopedProducts) {
      const st = getProductStatus(p);
      if (st === 'inactive') inactive += 1;
      else if (st === 'out_of_stock') outOfStock += 1;
      else active += 1;
    }
    return { active, outOfStock, inactive };
  }, [catalogScopedProducts]);

  const filteredCatalog = useMemo(() => {
    return catalogScopedProducts.filter((p) => {
      const st = getProductStatus(p);
      if (catalogStatusFilter !== 'all' && st !== catalogStatusFilter) return false;
      return matchesBilingualSearch(catalogQuery, [
        p.name.en,
        p.name.ar,
        p.description.en,
        p.description.ar,
        p.skuCode,
      ]);
    });
  }, [catalogScopedProducts, catalogQuery, catalogStatusFilter]);

  useEffect(() => {
    setCatalogVisibleCount(CATALOG_PAGE_SIZE);
  }, [catalogQuery, catalogStorefrontFilter, catalogSubFilter, catalogStatusFilter, catalogSubTab]);

  const displayedCatalog = useMemo(
    () => filteredCatalog.slice(0, catalogVisibleCount),
    [filteredCatalog, catalogVisibleCount],
  );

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
      const targetList = (res.recipients || ['peyrano.orders@gmail.com']).join(', ');
      if (res.mode === 'resend' && !res.ok) {
        return {
          ok: false,
          message: isAr
            ? `فشل إرسال البريد إلى ${targetList}: ${res.error || 'تحقق من مفتاح Resend والعنوان المسموح'}`
            : `Email failed to ${targetList}: ${res.error || 'Check RESEND_API_KEY and verified recipient/domain'}`,
        };
      }
      const sentLive = res.mode === 'resend' && res.ok;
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
    { id: 'orders', ar: 'الطلبات', en: 'Orders', icon: ShoppingBag, badge: orderQueueCounts.needsAction || activeOrders.length },
    { id: 'catalog', ar: 'الكتالوج', en: 'Catalog', icon: Layers, badge: data.products.length },
    { id: 'inquiries', ar: 'الرسائل', en: 'Inquiries', icon: Mail, badge: newInquiriesCount || undefined },
    { id: 'analytics', ar: 'التقارير', en: 'Analytics', icon: BarChart3 },
    { id: 'settings', ar: 'الإعدادات', en: 'Settings', icon: SettingsIcon },
  ];

  const createNewProduct = () => {
    const targetSub =
      (catalogSubFilter !== 'all'
        ? data.subcategories.find((s) => s.id === catalogSubFilter)
        : undefined) ||
      activeStorefrontCategory?.subcategories[0] ||
      data.subcategories[0];
    const mode: SellingMode = targetSub?.defaultSellingMode || 'box_filling';
    setEditingProduct({
      id: `prod-${Date.now().toString(36)}`,
      categoryId: targetSub?.categoryId || 'cat-chocolates',
      subcategoryId: targetSub?.id || 'sub-peyrano',
      name: { en: '', ar: '' },
      description: { en: '', ar: '' },
      sellingMode: mode,
      pricePerKg: 25,
      pieceWeightGrams: 18,
      pricePerUnit: mode === 'unit_bar' ? 15 : 10,
      unitWeightGrams: mode === 'unit_bar' ? 500 : 250,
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
      className="min-h-screen bg-[var(--bg-surface)]"
    >
      {/* TOP-PINNED FLASHING RED TRAINING MODE RIBBON (NEVER OVERLAPS ORDER CARDS!) */}
      {trainingMode && (
        <div
          role="status"
          aria-live="assertive"
          className="sticky top-0 z-50 animate-training-flash text-white border-b-2 border-red-200/40 px-4 py-2"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-extrabold">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
              </span>
              <span>وضع التدريب مفعّل</span>
              <span className="opacity-65">·</span>
              <span className="uppercase tracking-wider" dir="ltr">
                TRAINING MODE (ISOLATED FROM LIVE ORDERS)
              </span>
            </div>
            <button
              type="button"
              onClick={toggleTrainingMode}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-red-700 hover:bg-red-50 text-xs font-extrabold shadow-xs transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isAr ? 'إنهاء التدريب / Exit' : 'Exit Training'}</span>
            </button>
          </div>
        </div>
      )}

      {/* DEDICATED ADMIN WORKSPACE HEADER (NO DOUBLE STOREFRONT NAVBAR!) */}
      <header className="bg-[#1B100B] text-[#FAF6F0] border-b border-[#C4A472]/30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Brand + Status Badges */}
            <div className="flex items-center gap-3 min-w-0">
              <BrandEmblem size={38} activeTheme={data.settings.activeTheme} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-extrabold tracking-tight leading-tight truncate">
                    {isAr ? 'إدارة مصنع بيرانو' : 'Peyrano Operations'}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      dbConnected
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                        : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                    }`}
                  >
                    <Database className="w-3 h-3" />
                    <span>{dbConnected ? 'D1 Live' : 'Offline'}</span>
                  </span>
                  {saveState !== 'idle' && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        saveState === 'saved'
                          ? 'bg-emerald-500 text-white'
                          : saveState === 'error'
                            ? 'bg-rose-500 text-white'
                            : 'bg-white/15 text-[#E5C282]'
                      }`}
                    >
                      {saveState === 'saving'
                        ? isAr
                          ? 'جاري الحفظ...'
                          : 'Saving...'
                        : saveState === 'saved'
                          ? isAr
                            ? 'تم الحفظ ✓'
                            : 'Saved ✓'
                          : isAr
                            ? 'تعذر الحفظ!'
                            : 'Save failed'}
                    </span>
                  )}
                  {data.settings.catalogOnlyMode && (
                    <button
                      type="button"
                      onClick={() => setStoreControlsOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-[#180E09] text-[10px] font-black cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>{isAr ? 'وضع الكتالوج فقط' : 'Catalogue Only'}</span>
                    </button>
                  )}
                  {!data.settings.showPrices && (
                    <button
                      type="button"
                      onClick={() => setStoreControlsOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/25 border border-amber-300/50 text-amber-200 text-[10px] font-bold cursor-pointer"
                    >
                      <EyeOff className="w-3 h-3" />
                      <span>{isAr ? 'الأسعار مخفية' : 'Prices Hidden'}</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#DFD5C7]/70 truncate" dir="ltr">
                  {adminEmail}
                </p>
              </div>
            </div>

            {/* Compact, Mistake-Proof Utility Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleTrainingMode}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                  trainingMode
                    ? 'bg-violet-500 text-white border-violet-300'
                    : 'bg-violet-500/15 border-violet-300/35 text-violet-100 hover:bg-violet-500/30'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>{trainingMode ? (isAr ? 'التدريب: مفعّل' : 'Training: ON') : isAr ? 'تدريب الموظفين' : 'Training'}</span>
              </button>

              <button
                type="button"
                onClick={() => setStoreControlsOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                  storeControlsOpen
                    ? 'bg-[#FAF6F0] text-[#180E09] border-[#FAF6F0]'
                    : 'bg-white/10 hover:bg-white/20 border-white/15 text-[#FAF6F0]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'التحكم بالمتجر' : 'Store Controls'}</span>
              </button>

              <Link
                to="/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-[#FAF6F0] transition"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#E5C282]" />
                <span className="hidden sm:inline">{isAr ? 'عرض المتجر' : 'View Store'}</span>
              </Link>

              <button
                type="button"
                onClick={toggleLang}
                className="px-3 py-2 rounded-xl text-xs font-extrabold bg-[#C4A472] text-[#1B100B] hover:bg-[#D4B684] transition cursor-pointer"
              >
                {isAr ? 'EN' : 'عربي'}
              </button>

              <button
                type="button"
                onClick={() => onLogout()}
                title={isAr ? 'تسجيل الخروج' : 'Sign Out'}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-rose-500/35 border border-white/15 text-[#FAF6F0] transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{isAr ? 'خروج' : 'Sign Out'}</span>
              </button>
            </div>
          </div>

          {/* Expandable Safe Storefront Controls Bar (Requires Confirmation for Risky Store Mode Switches!) */}
          {storeControlsOpen && (
            <div className="p-3.5 rounded-2xl bg-white/8 border border-[#C4A472]/35 flex flex-wrap items-center justify-between gap-3 animate-card-in">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingStoreToggle('catalogOnlyMode')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    data.settings.catalogOnlyMode
                      ? 'bg-amber-400 text-[#180E09] border-amber-200'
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
                        ? 'وضع الكتالوج فقط: مفعّل (اضغط لإعادة التسوق)'
                        : 'Catalogue Mode ONLY (Click to Re-Enable)'
                      : isAr
                        ? 'التسوق الإلكتروني: مفعّل (اضغط للإيقاف المؤقت)'
                        : 'E-Commerce: ON (Pause Orders)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPendingStoreToggle('showPrices')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    data.settings.showPrices
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-amber-500/25 border-amber-400/50 text-amber-200 hover:bg-amber-500/35'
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
                        ? 'Prices: VISIBLE'
                        : 'Prices: HIDDEN'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      boxBuilderMode:
                        (data.settings.boxBuilderMode ?? 'simplified_flavors') === 'simplified_flavors'
                          ? 'piece_weight'
                          : 'simplified_flavors',
                    })
                  }
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer border ${
                    (data.settings.boxBuilderMode ?? 'simplified_flavors') === 'simplified_flavors'
                      ? 'bg-[#D9AA5C]/25 border-[#D9AA5C]/60 text-[#F3D79E] hover:bg-[#D9AA5C]/35'
                      : 'bg-sky-500/20 border-sky-400/40 text-sky-200 hover:bg-sky-500/30'
                  }`}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {(data.settings.boxBuilderMode ?? 'simplified_flavors') === 'simplified_flavors'
                      ? isAr
                        ? 'وضع العلب: المبسط (نكهات)'
                        : 'Box Mode: Simplified Flavors'
                      : isAr
                        ? 'وضع العلب: تفصيلي (قطعة/100غ)'
                        : 'Box Mode: Piece / 100g'}
                  </span>
                </button>

                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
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
              </div>

              <button
                type="button"
                onClick={() => setStoreControlsOpen(false)}
                className="text-xs font-bold text-[#DFC291] hover:text-white cursor-pointer"
              >
                {isAr ? 'إغلاق' : 'Done'}
              </button>
            </div>
          )}

          {/* SINGLE-ROW 5-TAB WORKSPACE NAVIGATION */}
          <nav className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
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
          </nav>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-20 space-y-6">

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
                setOrderQueue(orderQueue === 'needs_action' ? 'all' : 'needs_action');
              }}
              className={`p-4 sm:p-5 rounded-2xl text-start border transition cursor-pointer ${
                orderQueue === 'needs_action' && paymentFilter === 'all'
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
                setOrderQueue('all');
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
                setOrderQueue('all');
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
                setOrderQueue('all');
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

          {/* STREAMLINED WORKFLOW QUEUE BAR (5 Queues + Search + Payment Dropdown + Refresh) */}
          <div className="atelier-card rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* 5 Clear Shop Workflow Queues */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {(
                  [
                    { id: 'all', ar: 'الكل', en: 'All', count: orderQueueCounts.all },
                    { id: 'needs_action', ar: 'بانتظار الإجراء', en: 'Needs Action', count: orderQueueCounts.needsAction },
                    { id: 'in_progress', ar: 'قيد التحضير', en: 'Preparing', count: orderQueueCounts.inProgress },
                    { id: 'ready', ar: 'جاهز / للتوصيل', en: 'Ready / Delivery', count: orderQueueCounts.ready },
                    { id: 'completed', ar: 'مكتمل', en: 'Completed', count: orderQueueCounts.completed },
                  ] as Array<{ id: OrderQueueTab; ar: string; en: string; count: number }>
                ).map((q) => {
                  const active = orderQueue === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setOrderQueue(q.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                        active
                          ? 'bg-[#1B100B] text-[#FAF6F0] shadow-xs'
                          : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)]'
                      }`}
                    >
                      <span>{isAr ? q.ar : q.en}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          active ? 'bg-white/20 text-white' : 'bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                        }`}
                      >
                        {q.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search + Compact Payment Filter + Manual Refresh */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <div className="relative flex-1 min-w-[190px]">
                  <Search className="w-4 h-4 text-[var(--ink-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder={
                      isAr
                        ? 'بحث برقم الطلب، العميل، الهاتف...'
                        : 'Search order ID, customer, phone...'
                    }
                    className="w-full ps-9 pe-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as PaymentFilter)}
                  aria-label={isAr ? 'تصفية حسب الدفع' : 'Filter by payment method'}
                  className="px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] cursor-pointer"
                >
                  <option value="all">{isAr ? 'كل طرق الدفع' : 'All Payments'}</option>
                  <option value="whish_pending">{isAr ? 'ويش بانتظار التحقق' : 'Verify Whish'}</option>
                  <option value="whish_paid">{isAr ? 'ويش مدفوع ✓' : 'Whish Paid ✓'}</option>
                  <option value="cod">{isAr ? 'الدفع عند الاستلام' : 'Cash / COD'}</option>
                  <option value="hidden_quote">{isAr ? 'تسعير واتساب' : 'WhatsApp Quote'}</option>
                </select>

                {!trainingMode && (
                  <button
                    type="button"
                    disabled={refreshingOrders}
                    onClick={handleManualRefresh}
                    title={
                      isAr
                        ? `آخر تحديث: ${lastSyncedAt.toLocaleTimeString()}`
                        : `Last synced: ${lastSyncedAt.toLocaleTimeString()}`
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingOrders ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">{isAr ? 'تحديث' : 'Refresh'}</span>
                  </button>
                )}
              </div>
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

                const customBoxItems = order.items.filter((i) => i.type === 'custom_box');
                const boxCount = customBoxItems.length;
                const allSimplifiedBoxes =
                  boxCount > 0 &&
                  customBoxItems.every((i) => i.type === 'custom_box' && isSimplifiedBoxItem(i));
                const simplifiedChocLabels = Array.from(
                  new Set(
                    customBoxItems
                      .filter((i) => i.type === 'custom_box' && isSimplifiedBoxItem(i))
                      .map((i) => {
                        if (i.type !== 'custom_box') return '';
                        const mshakkalSuffix = i.isMshakkal ? (isAr ? ' (مشكّل)' : ' (Mixed Box)') : '';
                        if (i.boxChocolateTypeLabel) {
                          return `${tLoc(i.boxChocolateTypeLabel, adminLang)}${mshakkalSuffix}`;
                        }
                        if (i.boxChocolateType) {
                          const opt = getChocolateTypeOption(i.boxChocolateType);
                          if (opt) return `${tLoc(opt.shortName, adminLang)}${mshakkalSuffix}`;
                        }
                        const parts = [
                          i.boxBuilderName ? tLoc(i.boxBuilderName, adminLang) : '',
                          i.boxQualityTierLabel ? tLoc(i.boxQualityTierLabel, adminLang) : '',
                          i.isMshakkal ? (isAr ? 'مشكّل' : 'Mixed Box') : '',
                        ].filter(Boolean);
                        return parts.join(' · ');
                      })
                      .filter(Boolean),
                  ),
                );
                const unitCount = order.items
                  .filter((i) => i.type === 'unit_bar')
                  .reduce((sum, i) => sum + (i.type === 'unit_bar' ? i.quantity : 0), 0);
                const flavorCount = order.items.reduce(
                  (sum, i) => sum + (i.type === 'custom_box' ? i.flavors.length : 0),
                  0,
                );
                const totalPiecesCount = order.items.reduce(
                  (sum, i) =>
                    sum +
                    (i.type === 'custom_box' && !isSimplifiedBoxItem(i)
                      ? computeBoxTotalPieces(i.flavors, data.products)
                      : 0),
                  0,
                );
                const hasGift = order.items.some((i) => i.type === 'custom_box' && i.isGift);
                const customizedChocCount = order.items.reduce(
                  (sum, i) =>
                    sum +
                    (i.type === 'custom_box' && !isSimplifiedBoxItem(i)
                      ? i.flavors.filter((f) => resolveFlavorChocolateMeta(f, data.products).isCustomized).length
                      : 0),
                  0,
                );
                const itemSummaryParts: string[] = [];
                if (boxCount > 0) {
                  if (allSimplifiedBoxes) {
                    const chocSuffix = simplifiedChocLabels.length ? ` · ${simplifiedChocLabels.join(', ')}` : '';
                    itemSummaryParts.push(
                      isAr
                        ? `${boxCount} علبة تشكيلة${chocSuffix} (${flavorCount} نكهات)`
                        : `${boxCount} Assorted Box${boxCount > 1 ? 'es' : ''}${chocSuffix} (${flavorCount} flavors)`,
                    );
                  } else {
                    itemSummaryParts.push(
                      isAr
                        ? `${boxCount} علبة (${flavorCount} نكهات · ${totalPiecesCount} قطعة)`
                        : `${boxCount} Box${boxCount > 1 ? 'es' : ''} (${flavorCount} flavors · ${totalPiecesCount} pcs)`,
                    );
                  }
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
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-secondary)]">
                          <Clock className="w-3 h-3 text-[var(--accent)]" />
                          <span>{formatRelativeOrderAge(order.createdAt, isAr)}</span>
                        </span>
                        <span>·</span>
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
                        {(order.customer.preferredDate || order.customer.deliveryTimeSlot) && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                              <Calendar className="w-3 h-3" />
                              <span dir="ltr">
                                {[order.customer.preferredDate, order.customer.deliveryTimeSlot]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </span>
                          </>
                        )}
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
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#FFF0F3] text-[#B8183F] hover:bg-[#D61F4B] hover:text-white border border-[#D61F4B]/25 text-xs font-bold transition cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>{isAr ? 'إيصال' : 'Receipt'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setPackingSlipOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--ink-primary)] hover:text-white border border-[var(--accent)]/35 text-xs font-bold transition cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{isAr ? 'تعبئة / طباعة' : 'Pack / Print'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWhatsappOrder(order)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#123524] hover:bg-[#1A4D34] text-[#25D366] text-xs font-bold transition cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{isAr ? 'واتساب' : 'WhatsApp'}</span>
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
      {/* TAB 2: UNIFIED CATALOG WORKSPACE (PRODUCTS / CATEGORIES / PACKAGING)  */}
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
          {/* Sub-Navigation Pills for Catalog */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-soft)] border border-[var(--border-subtle)]">
              {(
                [
                  { id: 'products', ar: `المنتجات (${data.products.length})`, en: `Products (${data.products.length})`, icon: Layers },
                  {
                    id: 'categories',
                    ar: `أقسام المتجر (${storefrontCategories.length})`,
                    en: `Storefront Categories (${storefrontCategories.length})`,
                    icon: Store,
                  },
                  { id: 'packaging', ar: `العلب والتغليف (${data.packagingOptions.length})`, en: `Packaging (${data.packagingOptions.length})`, icon: Package },
                ] as Array<{ id: CatalogSubTab; ar: string; en: string; icon: React.ElementType }>
              ).map((st) => {
                const SubIcon = st.icon;
                const active = catalogSubTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setCatalogSubTab(st.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#1B100B] text-[#FAF6F0] shadow-xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <SubIcon className="w-3.5 h-3.5" />
                    <span>{isAr ? st.ar : st.en}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {catalogSubTab === 'products' && (
          <>
          {/* COLLAPSIBLE MASTER PRICING BAR ($/KG FOR ALL BOX BUILDERS) */}
          <div className="atelier-card rounded-2xl p-3.5 sm:p-4 border border-[var(--accent)]/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-extrabold text-[var(--ink-primary)]">
                  {isAr ? 'أسعار العلب ($/كغ):' : 'Box Rates ($/kg):'}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[var(--bg-soft)] font-bold" dir="ltr">
                  Chocolate: Belgian ${chocPrices.belgian_milk} · Peyrano ${chocPrices.peyrano_milk} · Yummy ${chocPrices.special_milk}
                </span>
                {configuredBoxBuilders
                  .filter((b) => !b.usesChocolateTypeTier && b.active !== false)
                  .map((b) => {
                    const rateSummary =
                      b.qualityTiers && b.qualityTiers.length > 0
                        ? b.qualityTiers.map((t) => `$${t.pricePerKg}`).join(' / ')
                        : b.fixedPricePerKg
                          ? `$${b.fixedPricePerKg}/kg`
                          : 'Auto';
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setEditingBoxBuilder(b)}
                        title={isAr ? 'اضغط لتعديل السعر' : 'Click to edit rate'}
                        className="px-2.5 py-1 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] font-bold transition cursor-pointer"
                        dir="ltr"
                      >
                        {b.shortName?.en || b.name.en}: <span className="text-[var(--accent)]">{rateSummary}</span>
                      </button>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={() => setPricingPanelOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--ink-primary)] hover:text-[#170D08] text-xs font-bold transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>
                  {pricingPanelOpen
                    ? isAr
                      ? 'إخفاء الأسعار'
                      : 'Hide Rates'
                    : isAr
                      ? 'تعديل أسعار الكيلو'
                      : 'Edit $/kg Rates'}
                </span>
                {pricingPanelOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {pricingPanelOpen && (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3 animate-card-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--ink-muted)]">
                  {isAr
                    ? 'يُحسب سعر كل قطعة شوكولا تلقائياً حسب نوع الشوكولا المختار.'
                    : 'Every chocolate piece is auto-priced by its chocolate type rather than individually.'}
                </p>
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

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {ACTIVE_CHOCOLATE_TYPES.map((ct) => {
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
            )}
          </div>

          <div className="atelier-card rounded-2xl p-4 space-y-3.5">
            {/* Storefront Category Visual Filter Strip (1-to-1 Mirror of Homepage & Order Hub) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>
                    {isAr ? 'تصفية حسب أقسام المتجر:' : 'Filter by Storefront Category:'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setCatalogSubTab('categories')}
                  className="text-[11px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {isAr ? 'إدارة الأقسام والأسعار ←' : 'Manage Categories & Pricing →'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCatalogStorefrontFilter('all');
                    setCatalogSubFilter('all');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer border ${
                    catalogStorefrontFilter === 'all'
                      ? 'bg-[#180E09] text-[#FAF4EC] border-[#C89B4F] shadow-xs'
                      : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                  }`}
                >
                  <span>{isAr ? 'جميع الأقسام' : 'All Categories'}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      catalogStorefrontFilter === 'all'
                        ? 'bg-[#C89B4F] text-[#170D08]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {data.products.length}
                  </span>
                </button>

                {storefrontCategories.map((cat) => {
                  const selected = catalogStorefrontFilter === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setCatalogStorefrontFilter(cat.key);
                        setCatalogSubFilter('all');
                      }}
                      className={`inline-flex items-center gap-1.5 ps-1.5 pe-2.5 py-1 rounded-full text-xs font-bold transition cursor-pointer border ${
                        selected
                          ? 'bg-[#180E09] text-[#FAF4EC] border-[#C89B4F] shadow-xs'
                          : !cat.isActive
                            ? 'bg-red-50/50 text-red-700 border-red-200 hover:border-red-400'
                            : 'bg-[var(--bg-soft)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full overflow-hidden bg-white shrink-0 border border-black/10">
                        <SmartImage
                          src={cat.imageUrl}
                          alt={tLoc(cat.shortName, adminLang)}
                          className="w-full h-full object-cover"
                        />
                      </span>
                      <span className="truncate max-w-[165px]">
                        {tLoc(cat.shortName, adminLang)}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          selected
                            ? 'bg-[#C89B4F] text-[#170D08]'
                            : 'bg-[var(--bg-elevated)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {cat.products.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Cascading Sub-Collection Pills when a multi-collection Storefront Category is active */}
              {activeStorefrontCategory && activeStorefrontCategory.subcategories.length > 1 && (
                <div className="pt-2 flex flex-wrap items-center gap-1.5 border-t border-dashed border-[var(--border-subtle)]">
                  <span className="text-[11px] font-bold text-[var(--ink-muted)] me-1">
                    {isAr ? 'التشكيلات الفرعية:' : 'Sub-Collections:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCatalogSubFilter('all')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                      catalogSubFilter === 'all'
                        ? 'bg-[var(--accent)] text-[#170D08] shadow-2xs'
                        : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-subtle)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {isAr
                      ? `كل ${tLoc(activeStorefrontCategory.shortName, 'ar')} (${activeStorefrontCategory.products.length})`
                      : `All ${tLoc(activeStorefrontCategory.shortName, 'en')} (${activeStorefrontCategory.products.length})`}
                  </button>
                  {activeStorefrontCategory.subcategories.map((sub) => {
                    const count = data.products.filter((p) => p.subcategoryId === sub.id).length;
                    const active = catalogSubFilter === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCatalogSubFilter(sub.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] text-[#170D08] shadow-2xs'
                            : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-subtle)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {tLoc(sub.name, adminLang)} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[var(--border-subtle)]">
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
                  onChange={(e) => {
                    const nextSubId = e.target.value;
                    setCatalogSubFilter(nextSubId);
                    if (nextSubId !== 'all') {
                      const parentCat = storefrontCategoryBySubId.get(nextSubId);
                      if (parentCat) setCatalogStorefrontFilter(parentCat.key);
                    }
                  }}
                  aria-label={isAr ? 'تصفية بالتشكيلة الفرعية' : 'Filter by sub-collection'}
                  className="px-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold"
                >
                  <option value="all">
                    {activeStorefrontCategory
                      ? isAr
                        ? `جميع تشكيلات ${tLoc(activeStorefrontCategory.shortName, 'ar')}`
                        : `All in ${tLoc(activeStorefrontCategory.shortName, 'en')}`
                      : isAr
                        ? 'جميع التشكيلات الفرعية'
                        : 'All Sub-Collections'}
                  </option>
                  {(activeStorefrontCategory ? [activeStorefrontCategory] : storefrontCategories).map(
                    (cat) => (
                      <optgroup key={cat.key} label={tLoc(cat.shortName, adminLang)}>
                        {cat.subcategories.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {tLoc(sub.name, adminLang)}
                          </option>
                        ))}
                      </optgroup>
                    ),
                  )}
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
                  {
                    id: 'all',
                    ar: `الكل (${catalogScopedProducts.length})`,
                    en: `All (${catalogScopedProducts.length})`,
                  },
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

            {/* Bulk Deactivate / Activate Bar whenever ANY catalog filter is active */}
            {(catalogQuery.trim() !== '' ||
              catalogStorefrontFilter !== 'all' ||
              catalogSubFilter !== 'all' ||
              catalogStatusFilter !== 'all') &&
              filteredCatalog.length > 0 && (() => {
                const activeFilteredIds = filteredCatalog
                  .filter((p) => getProductStatus(p) !== 'inactive')
                  .map((p) => p.id);
                const inactiveFilteredIds = filteredCatalog
                  .filter((p) => getProductStatus(p) === 'inactive')
                  .map((p) => p.id);
                const activeSub =
                  catalogSubFilter !== 'all'
                    ? data.subcategories.find((s) => s.id === catalogSubFilter)
                    : undefined;
                const summaryParts: string[] = [];
                if (activeStorefrontCategory) {
                  summaryParts.push(tLoc(activeStorefrontCategory.shortName, adminLang));
                }
                if (activeSub && activeSub.id !== activeStorefrontCategory?.subcategories[0]?.id || (activeSub && (activeStorefrontCategory?.subcategories.length ?? 0) > 1)) {
                  summaryParts.push(tLoc(activeSub.name, adminLang));
                }
                if (catalogQuery.trim()) summaryParts.push(`"${catalogQuery.trim()}"`);
                if (catalogStatusFilter !== 'all') {
                  summaryParts.push(
                    catalogStatusFilter === 'active'
                      ? isAr
                        ? 'فعّال'
                        : 'Active'
                      : catalogStatusFilter === 'out_of_stock'
                        ? isAr
                          ? 'نفد المخزون'
                          : 'Out of Stock'
                        : isAr
                          ? 'غير فعّال'
                          : 'Inactive',
                  );
                }
                const filterSummary = summaryParts.join(' · ');

                return (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-[var(--ink-primary)]">
                        {isAr
                          ? `نتائج التصفية (${filteredCatalog.length}):`
                          : `Filtered Results (${filteredCatalog.length}):`}
                      </span>
                      {filterSummary && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--bg-soft)] text-[11px] font-semibold text-[var(--ink-secondary)]">
                          {filterSummary}
                        </span>
                      )}
                      {activeFilteredIds.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          {isAr
                            ? `${activeFilteredIds.length} فعّال`
                            : `${activeFilteredIds.length} active`}
                        </span>
                      )}
                      {inactiveFilteredIds.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800">
                          {isAr
                            ? `${inactiveFilteredIds.length} غير فعّال`
                            : `${inactiveFilteredIds.length} inactive`}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {inactiveFilteredIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingBulkFilterAction({
                              ids: inactiveFilteredIds,
                              nextStatus: 'active',
                              filterSummary,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition cursor-pointer shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {isAr
                              ? `جعل الكل فعّال (${inactiveFilteredIds.length})`
                              : `Set All Active (${inactiveFilteredIds.length})`}
                          </span>
                        </button>
                      )}

                      {activeFilteredIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingBulkFilterAction({
                              ids: activeFilteredIds,
                              nextStatus: 'inactive',
                              filterSummary,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold transition cursor-pointer shadow-2xs"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>
                            {isAr
                              ? `جعل الكل غير فعّال (${activeFilteredIds.length})`
                              : `Set All Inactive (${activeFilteredIds.length})`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] px-1">
            <span>
              {isAr
                ? `عرض ${displayedCatalog.length} من أصل ${filteredCatalog.length} صنفاً`
                : `Showing ${displayedCatalog.length} of ${filteredCatalog.length} products`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {displayedCatalog.map((prod) => {
              const status = getProductStatus(prod);
              const isChocTyped = supportsChocolateTypeSelection(prod);
              const defaultChocId = isChocTyped ? getDefaultChocolateType(prod) : undefined;
              const defaultChocOpt = getChocolateTypeOption(defaultChocId);
              const effectiveKg = getEffectivePricePerKg(prod, data.settings);
              const prodStorefrontCat = storefrontCategoryBySubId.get(prod.subcategoryId);
              const prodSub = data.subcategories.find((s) => s.id === prod.subcategoryId);
              const showSubCrumb =
                prodStorefrontCat &&
                prodSub &&
                prodStorefrontCat.subcategories.length > 1;
              return (
                <div
                  key={prod.id}
                  className={`atelier-card rounded-2xl p-3.5 flex flex-col gap-3 border-s-4 ${
                    status === 'active'
                      ? 'border-s-emerald-500'
                      : status === 'out_of_stock'
                        ? 'border-s-orange-500 bg-orange-50/25'
                        : 'border-s-red-500 bg-red-50/20 opacity-85'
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
                      {prodStorefrontCat && (
                        <p className="text-[10px] font-bold text-[var(--accent)] truncate">
                          {tLoc(prodStorefrontCat.shortName, adminLang)}
                          {showSubCrumb ? ` › ${tLoc(prodSub.name, adminLang)}` : ''}
                        </p>
                      )}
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
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-red-100 text-red-800'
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
                        {ACTIVE_CHOCOLATE_TYPES.map((ct) => (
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
                        {
                          id: 'active',
                          ar: 'فعّال',
                          en: 'Active',
                          activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-2xs',
                          idleCls:
                            'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
                        },
                        {
                          id: 'out_of_stock',
                          ar: 'نفد المخزون',
                          en: 'Out of Stock',
                          activeCls: 'bg-orange-500 text-white border-orange-500 shadow-2xs',
                          idleCls:
                            'bg-orange-50/70 text-orange-800 border-orange-200 hover:bg-orange-100',
                        },
                        {
                          id: 'inactive',
                          ar: 'غير فعّال',
                          en: 'Inactive',
                          activeCls: 'bg-red-600 text-white border-red-600 shadow-2xs',
                          idleCls: 'bg-red-50/70 text-red-700 border-red-200 hover:bg-red-100',
                        },
                      ] as Array<{
                        id: ProductStatus;
                        ar: string;
                        en: string;
                        activeCls: string;
                        idleCls: string;
                      }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => requestProductStatusChange(prod, opt.id)}
                        className={`inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                          status === opt.id ? opt.activeCls : opt.idleCls
                        }`}
                      >
                        {opt.id === 'active' && <Eye className="w-3 h-3 shrink-0" />}
                        {opt.id === 'inactive' && <EyeOff className="w-3 h-3 shrink-0" />}
                        <span>{isAr ? opt.ar : opt.en}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {catalogVisibleCount < filteredCatalog.length && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setCatalogVisibleCount((c) => c + CATALOG_PAGE_SIZE)}
                className="px-6 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-bold text-[var(--ink-primary)] shadow-2xs transition cursor-pointer"
              >
                {isAr
                  ? `عرض المزيد (${filteredCatalog.length - displayedCatalog.length} متبقي)`
                  : `Load More (${filteredCatalog.length - displayedCatalog.length} remaining)`}
              </button>
            </div>
          )}
          </>
          )}

          {/* SUB-TAB: UNIFIED STOREFRONT CATEGORIES & NESTED SUB-COLLECTIONS */}
          {catalogSubTab === 'categories' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold inline-flex items-center gap-2">
                    <Store className="w-5 h-5 text-[var(--accent)]" />
                    <span>
                      {isAr
                        ? `أقسام المتجر (${storefrontCategories.length})`
                        : `Storefront Categories (${storefrontCategories.length})`}
                    </span>
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    {isAr
                      ? 'تطابق هذه الأقسام الـ 8 تماماً ما يراه العملاء في الصفحة الرئيسية وصفحة الطلب — يمكنك تعديل الأسعار والتشكيلات الفرعية والأصناف من مكان واحد.'
                      : 'Matches the exact categories customers see on your Homepage & Order Hub. Manage pricing tiers, visibility, sub-collections, and items in one place.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSubcategory({
                        id: `sub-${Date.now().toString(36)}`,
                        categoryId: data.categories[0]?.id || 'cat-chocolates',
                        name: { en: '', ar: '' },
                        description: { en: '', ar: '' },
                        defaultSellingMode: 'box_filling',
                        boxBuilderId: configuredBoxBuilders[0]?.id || 'builder-chocolate',
                        imageUrl: '',
                        sortOrder: data.subcategories.length + 1,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] cursor-pointer transition"
                  >
                    <FolderTree className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>{isAr ? '+ تشكيلة فرعية' : '+ Sub-Collection'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingBoxBuilder({
                        id: `builder-${Date.now().toString(36)}`,
                        slug: '',
                        name: { en: '', ar: '' },
                        shortName: { en: '', ar: '' },
                        description: { en: '', ar: '' },
                        imageUrl: '/media/ChatGPT_Image_Jan_22_2026_05_26_05_AM_1776b6.webp',
                        usesChocolateTypeTier: false,
                        fixedPricePerKg: undefined,
                        sortOrder: configuredBoxBuilders.length + 1,
                        active: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#241610] hover:bg-[var(--accent)] text-white text-xs font-bold cursor-pointer transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isAr ? 'قسم علب جديد' : 'Add Box Category'}</span>
                  </button>
                </div>
              </div>

              {(() => {
                const boxStorefrontCats = storefrontCategories.filter((c) => c.kind === 'box_builder');
                const unitStorefrontCats = storefrontCategories.filter((c) => c.kind === 'unit_category');
                const anyBoxExpanded = boxStorefrontCats.some((c) => expandedCategoryKeys[c.key]);

                const renderStorefrontCategoryCard = (
                  cat: (typeof storefrontCategories)[number],
                  extraClass = '',
                ) => {
                  const totalCount = cat.products.length;
                  const visibleCount = cat.activeCount + cat.outOfStockCount;
                  const allInactive = totalCount > 0 && visibleCount === 0;
                  const isBox = cat.kind === 'box_builder';
                  const builder = isBox ? cat.builder : undefined;
                  const unitSub = !isBox ? cat.subcategory : undefined;
                  const isExpanded = Boolean(expandedCategoryKeys[cat.key]);

                  return (
                    <div
                      key={cat.key}
                      className={`atelier-card rounded-2xl p-4 space-y-3 border-s-4 ${
                        cat.isActive && !allInactive
                          ? 'border-s-emerald-500'
                          : 'border-s-red-500 bg-red-50/20 opacity-90'
                      } ${extraClass}`}
                    >
                      {/* Category Header */}
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-white shrink-0 border border-[var(--border-subtle)]">
                          <SmartImage
                            src={cat.imageUrl}
                            alt={tLoc(cat.name, adminLang)}
                            className={`w-full h-full object-cover ${!cat.isActive || allInactive ? 'grayscale-[55%]' : ''}`}
                          />
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm sm:text-base font-extrabold truncate">
                              {tLoc(cat.name, adminLang)}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                cat.isActive && !allInactive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {cat.isActive && !allInactive
                                ? isAr
                                  ? 'فعّال'
                                  : 'Active'
                                : isAr
                                  ? 'غير فعّال'
                                  : 'Inactive'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-soft)] text-[var(--ink-secondary)]">
                              {isBox
                                ? isAr
                                  ? 'مصمّم علب'
                                  : 'Custom Box'
                                : isAr
                                  ? 'جاهز · بالقطعة'
                                  : 'Ready · By Piece'}
                            </span>
                          </div>

                          <p className="text-[11px] text-[var(--ink-muted)] truncate">
                            {isAr ? cat.name.en : cat.name.ar}
                          </p>

                          {/* Pricing & Counts Row */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {isBox && builder ? (
                              builder.usesChocolateTypeTier ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#180E09] text-[#E5C282]">
                                  {isAr
                                    ? `بلجيكي $${chocPrices.belgian_milk} · بيرانو $${chocPrices.peyrano_milk} · يامي $${chocPrices.special_milk}/كغ`
                                    : `Belgian $${chocPrices.belgian_milk} · Peyrano $${chocPrices.peyrano_milk} · Yummy $${chocPrices.special_milk}/kg`}
                                </span>
                              ) : builder.qualityTiers && builder.qualityTiers.length > 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#180E09] text-[#E5C282]">
                                  {builder.qualityTiers
                                    .map((qt) => `${tLoc(qt.name, adminLang)} ($${qt.pricePerKg}/kg)`)
                                    .join(' · ')}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] text-[var(--ink-primary)]">
                                  {builder.fixedPricePerKg
                                    ? isAr
                                      ? `سعر ثابت: $${builder.fixedPricePerKg}/كغ`
                                      : `Fixed Rate: $${builder.fixedPricePerKg}/kg`
                                    : isAr
                                      ? 'تسعير حسب الأصناف ($/كغ)'
                                      : 'Auto-priced ($/kg)'}
                                </span>
                              )
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] text-[var(--ink-primary)]">
                                {isAr ? 'تسعير فردي لكل قطعة' : 'Individual item pricing'}
                              </span>
                            )}

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                allInactive
                                  ? 'bg-red-100 text-red-800'
                                  : visibleCount < totalCount
                                    ? 'bg-orange-100 text-orange-800'
                                    : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isAr
                                ? `${visibleCount} / ${totalCount} صنف فعّال`
                                : `${visibleCount} / ${totalCount} active items`}
                            </span>
                          </div>
                        </div>

                        {/* Edit / Delete Icons */}
                        <div className="flex flex-col gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (builder) setEditingBoxBuilder(builder);
                              else if (unitSub) setEditingSubcategory(unitSub);
                            }}
                            aria-label="Edit storefront category"
                            title={isAr ? 'تعديل القسم والأسعار' : 'Edit category & pricing'}
                            className="p-2 rounded-lg bg-[var(--bg-soft)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {((builder && configuredBoxBuilders.length > 1) || unitSub) && (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingEntityDelete(
                                  builder
                                    ? {
                                        kind: 'box_builder',
                                        id: builder.id,
                                        name: tLoc(builder.name, adminLang),
                                      }
                                    : {
                                        kind: 'subcategory',
                                        id: unitSub!.id,
                                        name: tLoc(unitSub!.name, adminLang),
                                      },
                                )
                              }
                              aria-label="Delete storefront category"
                              className="p-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Quick Action Bar: Jump to Products + Toggle Category Active */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => jumpToCategoryProducts(cat.key)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#180E09] hover:bg-[#2C1A11] text-[#FAF4EC] text-xs font-extrabold shadow-2xs transition cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5 text-[#E5C282]" />
                            <span>
                              {isAr
                                ? `إدارة الأصناف (${totalCount})`
                                : `Manage Items (${totalCount})`}
                            </span>
                            {isAr ? (
                              <ArrowLeft className="w-3.5 h-3.5 text-[#E5C282]" />
                            ) : (
                              <ArrowRight className="w-3.5 h-3.5 text-[#E5C282]" />
                            )}
                          </button>

                          {builder && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingSubcategory({
                                  id: `sub-${Date.now().toString(36)}`,
                                  categoryId: data.categories[0]?.id || 'cat-chocolates',
                                  name: { en: '', ar: '' },
                                  description: { en: '', ar: '' },
                                  defaultSellingMode: 'box_filling',
                                  boxBuilderId: builder.id,
                                  imageUrl: '',
                                  sortOrder: data.subcategories.length + 1,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--ink-primary)] cursor-pointer transition"
                            >
                              <Plus className="w-3 h-3 text-[var(--accent)]" />
                              <span>{isAr ? 'تشكيلة فرعية' : 'Add Sub-Collection'}</span>
                            </button>
                          )}
                        </div>

                        {builder ? (
                          <button
                            type="button"
                            onClick={() => toggleBoxBuilderActive(builder.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                              cat.isActive
                                ? 'bg-red-600 hover:bg-red-700 text-white'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            {cat.isActive ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {cat.isActive
                                ? isAr
                                  ? 'إخفاء القسم'
                                  : 'Set Inactive'
                                : isAr
                                  ? 'تفعيل القسم'
                                  : 'Set Active'}
                            </span>
                          </button>
                        ) : (
                          unitSub &&
                          totalCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextStatus: 'active' | 'inactive' =
                                  visibleCount > 0 ? 'inactive' : 'active';
                                if (nextStatus === 'inactive') {
                                  setPendingSubcategoryToggle({
                                    sub: unitSub,
                                    nextStatus,
                                    totalCount,
                                  });
                                } else {
                                  setSubcategoryProductsStatus(unitSub.id, 'active');
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                                visibleCount > 0
                                  ? 'bg-red-600 hover:bg-red-700 text-white'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              {visibleCount > 0 ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {visibleCount > 0
                                  ? isAr
                                    ? 'جعل الكل غير فعّال'
                                    : 'Set All Inactive'
                                  : isAr
                                    ? 'جعل الكل فعّال'
                                    : 'Set All Active'}
                              </span>
                            </button>
                          )
                        )}
                      </div>

                      {/* Compact Sub-Collection Chips + Collapsible Detailed Manager (Zero Vertical Bloat) */}
                      {isBox && (
                        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                              <FolderTree className="w-3.5 h-3.5 text-[var(--accent)]" />
                              <span>
                                {isAr
                                  ? `التشكيلات الفرعية (${cat.subcategories.length})`
                                  : `Sub-Collections (${cat.subcategories.length})`}
                              </span>
                            </span>

                            {cat.subcategories.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCategoryKeys((prev) => ({
                                    ...prev,
                                    [cat.key]: !prev[cat.key],
                                  }))
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--ink-primary)] transition cursor-pointer"
                              >
                                <span>
                                  {isExpanded
                                    ? isAr
                                      ? 'إخفاء التفاصيل'
                                      : 'Hide Details'
                                    : isAr
                                      ? 'إدارة ونقل التشكيلات'
                                      : 'Manage & Move'}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-[var(--accent)]" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-[var(--accent)]" />
                                )}
                              </button>
                            )}
                          </div>

                          {cat.subcategories.length === 0 ? (
                            <p className="text-xs text-[var(--ink-muted)] italic py-0.5">
                              {isAr
                                ? 'لا توجد تشكيلات فرعية بعد — اضغط "+ تشكيلة فرعية" لإضافة واحدة.'
                                : 'No sub-collections assigned yet — click "+ Add Sub-Collection" above.'}
                            </p>
                          ) : !isExpanded ? (
                            <div className="flex flex-wrap gap-1.5">
                              {cat.subcategories.map((sub) => {
                                const subProds = data.products.filter(
                                  (p) => p.subcategoryId === sub.id,
                                );
                                const subActive = subProds.filter(
                                  (p) => getProductStatus(p) !== 'inactive',
                                ).length;
                                const subTotal = subProds.length;
                                const subAllInactive = subTotal > 0 && subActive === 0;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => jumpToCategoryProducts(cat.key, sub.id)}
                                    title={isAr ? 'اضغط لعرض أصناف التشكيلة' : 'Click to view items'}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                                      subAllInactive
                                        ? 'bg-red-50 text-red-700 border-red-200 hover:border-red-400'
                                        : 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        subAllInactive
                                          ? 'bg-red-500'
                                          : subActive < subTotal
                                            ? 'bg-orange-500'
                                            : 'bg-emerald-500'
                                      }`}
                                    />
                                    <span className="truncate max-w-[155px]">
                                      {tLoc(sub.name, adminLang)}
                                    </span>
                                    <span className="text-[10px] text-[var(--ink-muted)] font-extrabold">
                                      {subActive}/{subTotal}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="space-y-1.5 animate-card-in">
                              {cat.subcategories.map((sub) => {
                                const subProds = data.products.filter(
                                  (p) => p.subcategoryId === sub.id,
                                );
                                const subActive = subProds.filter(
                                  (p) => getProductStatus(p) !== 'inactive',
                                ).length;
                                const subTotal = subProds.length;
                                const subAnyActive = subActive > 0;
                                const subAllInactive = subTotal > 0 && subActive === 0;

                                return (
                                  <div
                                    key={sub.id}
                                    className={`rounded-xl p-2 bg-[var(--bg-surface)] border flex flex-wrap items-center justify-between gap-2 ${
                                      subAllInactive
                                        ? 'border-red-300 bg-red-50/30 opacity-85'
                                        : 'border-[var(--border-subtle)]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-white shrink-0 border border-black/10">
                                        <SmartImage
                                          src={sub.imageUrl || subProds[0]?.imageUrl || cat.imageUrl}
                                          alt={tLoc(sub.name, adminLang)}
                                          className={`w-full h-full object-cover ${subAllInactive ? 'grayscale-[60%]' : ''}`}
                                        />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <button
                                          type="button"
                                          onClick={() => jumpToCategoryProducts(cat.key, sub.id)}
                                          className="text-xs font-extrabold text-[var(--ink-primary)] hover:text-[var(--accent)] truncate block text-start cursor-pointer"
                                        >
                                          {tLoc(sub.name, adminLang)}
                                        </button>
                                        <span
                                          className={`text-[10px] font-bold ${
                                            subAllInactive
                                              ? 'text-red-700'
                                              : subActive < subTotal
                                                ? 'text-orange-700'
                                                : 'text-emerald-700'
                                          }`}
                                        >
                                          {isAr
                                            ? `${subActive}/${subTotal} فعّال`
                                            : `${subActive}/${subTotal} active`}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                      <select
                                        aria-label={`Move ${sub.name.en} to box category`}
                                        value={
                                          resolveSubcategoryBoxBuilderId(
                                            sub,
                                            configuredBoxBuilders,
                                          ) || configuredBoxBuilders[0]?.id
                                        }
                                        onChange={(e) =>
                                          upsertSubcategory({
                                            ...sub,
                                            boxBuilderId: e.target.value,
                                          })
                                        }
                                        className="px-2 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--ink-secondary)] max-w-[130px] truncate cursor-pointer"
                                      >
                                        {configuredBoxBuilders.map((b) => (
                                          <option key={b.id} value={b.id}>
                                            {tLoc(b.shortName || b.name, adminLang)}
                                          </option>
                                        ))}
                                      </select>

                                      {subTotal > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextStatus: 'active' | 'inactive' = subAnyActive
                                              ? 'inactive'
                                              : 'active';
                                            if (nextStatus === 'inactive') {
                                              setPendingSubcategoryToggle({
                                                sub,
                                                nextStatus,
                                                totalCount: subTotal,
                                              });
                                            } else {
                                              setSubcategoryProductsStatus(sub.id, 'active');
                                            }
                                          }}
                                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-extrabold text-white cursor-pointer transition ${
                                            subAnyActive
                                              ? 'bg-red-600 hover:bg-red-700'
                                              : 'bg-emerald-600 hover:bg-emerald-700'
                                          }`}
                                        >
                                          {subAnyActive ? (
                                            <EyeOff className="w-3 h-3" />
                                          ) : (
                                            <Eye className="w-3 h-3" />
                                          )}
                                          <span>
                                            {subAnyActive
                                              ? isAr
                                                ? 'إيقاف'
                                                : 'Hide'
                                              : isAr
                                                ? 'تفعيل'
                                                : 'Show'}
                                          </span>
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => setEditingSubcategory(sub)}
                                        aria-label="Edit sub-collection"
                                        className="p-1.5 rounded-lg bg-[var(--bg-soft)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPendingEntityDelete({
                                            kind: 'subcategory',
                                            id: sub.id,
                                            name: tLoc(sub.name, adminLang),
                                          })
                                        }
                                        aria-label="Delete sub-collection"
                                        className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                };

                return (
                  <div className="space-y-5">
                    {/* Row 1: Ready-to-Order Unit Categories Side-by-Side (Plates & Bars — Matched Height) */}
                    {unitStorefrontCats.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>
                            {isAr
                              ? `أقسام جاهزة للطلب بالقطعة (${unitStorefrontCats.length})`
                              : `Ready-to-Order By Piece (${unitStorefrontCats.length})`}
                          </span>
                        </h3>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {unitStorefrontCats.map((cat) => renderStorefrontCategoryCard(cat))}
                        </div>
                      </div>
                    )}

                    {/* Row 2: Custom Box Categories in Tight 2-Column Masonry (Zero Empty Voids) */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>
                            {isAr
                              ? `أقسام العلب المخصّصة (${boxStorefrontCats.length})`
                              : `Custom Box Builder Categories (${boxStorefrontCats.length})`}
                          </span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            if (anyBoxExpanded) {
                              setExpandedCategoryKeys({});
                            } else {
                              const next: Record<string, boolean> = {};
                              boxStorefrontCats.forEach((c) => {
                                next[c.key] = true;
                              });
                              setExpandedCategoryKeys(next);
                            }
                          }}
                          className="text-[11px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          {anyBoxExpanded
                            ? isAr
                              ? 'طيّ جميع التشكيلات'
                              : 'Collapse All Details'
                            : isAr
                              ? 'توسيع جميع التشكيلات'
                              : 'Expand All Details'}
                        </button>
                      </div>

                      <div className="columns-1 xl:columns-2 gap-4">
                        {boxStorefrontCats.map((cat) =>
                          renderStorefrontCategoryCard(cat, 'break-inside-avoid mb-4'),
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Collapsed Legacy DB Categories Drawer (Optional Advanced Reference) */}
              <div className="atelier-card rounded-2xl p-3.5 border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowLegacyDbCategories((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-xs font-bold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Database className="w-3.5 h-3.5" />
                    <span>
                      {isAr
                        ? `متقدم: تصنيفات قاعدة البيانات الأساسية (${data.categories.length})`
                        : `Advanced: Underlying Database Category Groups (${data.categories.length})`}
                    </span>
                  </span>
                  {showLegacyDbCategories ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showLegacyDbCategories && (
                  <div className="pt-3 mt-3 border-t border-[var(--border-subtle)] space-y-3 animate-card-in">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {isAr
                          ? 'تُستخدم داخلياً لقاعدة البيانات فقط؛ التنظيم الظاهر للعملاء يُدار بالكامل من أقسام المتجر أعلاه.'
                          : 'Used internally for database grouping only — customer-facing storefront organization is controlled entirely by Storefront Categories above.'}
                      </p>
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
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-soft)] text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{isAr ? 'إضافة مجموعة' : 'Add Group'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {data.categories.map((cat) => (
                        <div
                          key={cat.id}
                          className="rounded-xl p-3 bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{tLoc(cat.name, adminLang)}</p>
                            <p className="text-[10px] text-[var(--ink-muted)] truncate">
                              {isAr ? cat.name.en : cat.name.ar}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setEditingCategory(cat)}
                              aria-label="Edit legacy group"
                              className="p-1.5 rounded-lg bg-[var(--bg-soft)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingEntityDelete({
                                  kind: 'category',
                                  id: cat.id,
                                  name: tLoc(cat.name, adminLang),
                                })
                              }
                              aria-label="Delete legacy group"
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB: PACKAGING & BOX SIZE PHOTOS */}
          {catalogSubTab === 'packaging' && (
        <div className="space-y-8">
          {/* 0.5 / 1 / 1.5 / 2 KG BOX SIZE PHOTOS MANAGER */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold inline-flex items-center gap-2">
                  <Gift className="w-5 h-5 text-[var(--accent)]" />
                  <span>
                    {isAr
                      ? 'صور أحجام العلب (0.5 · 1 · 1.5 · 2 كغ)'
                      : 'Box Size Photos (0.5 · 1 · 1.5 · 2 kg)'}
                  </span>
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  {isAr
                    ? 'ارفع الصور الحقيقية لعلب النصف كيلو والكيلو والكيلو ونصف والكيلوين — تظهر مباشرة للعملاء في الخطوة الأولى من تصميم العلبة (ويمكنك تخصيص صور مختلفة لكل قسم علب من تعديل القسم).'
                    : 'Upload real photos of your 0.5 kg, 1 kg, 1.5 kg, and 2 kg boxes — shown directly to customers in Step 1 of every Box Builder (and optionally overridable per box category).'}
                </p>
              </div>
              {data.settings.boxSizeImages &&
                Object.values(data.settings.boxSizeImages).some((v) => Boolean(v?.trim())) && (
                  <button
                    type="button"
                    onClick={() => updateSettings({ boxSizeImages: undefined })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] cursor-pointer transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isAr ? 'استعادة الصور الافتراضية' : 'Reset Defaults'}</span>
                  </button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {BOX_SIZE_SLOTS.map((slot) => {
                const customUrl = data.settings.boxSizeImages?.[slot.key]?.trim() || '';
                const effectiveUrl = getBoxSizeImageUrl(slot.kg, data.settings);
                return (
                  <div
                    key={slot.key}
                    className="atelier-card rounded-2xl p-3.5 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-[#1D120D] border border-[var(--border-subtle)]">
                        <SmartImage
                          src={effectiveUrl}
                          alt={isAr ? slot.labelAr : slot.labelEn}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <span className="absolute bottom-2 start-2.5 font-display text-lg font-bold text-white drop-shadow">
                          {formatWeight(slot.grams, adminLang)}
                        </span>
                        {customUrl && (
                          <span className="absolute top-2 end-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold shadow">
                            {isAr ? 'مخصّصة' : 'Custom'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">
                            {isAr ? slot.labelAr : slot.labelEn}
                          </h3>
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            {isAr
                              ? `حتى ${slot.maxFlavors} نكهات`
                              : `Up to ${slot.maxFlavors} flavors`}
                          </p>
                        </div>
                        {customUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...(data.settings.boxSizeImages || {}) };
                              delete next[slot.key];
                              updateSettings({
                                boxSizeImages: Object.keys(next).length > 0 ? next : undefined,
                              });
                            }}
                            title={isAr ? 'استعادة الافتراضي لهذا الحجم' : 'Reset this size photo'}
                            className="p-1.5 rounded-lg bg-[var(--bg-soft)] hover:bg-rose-100 text-[var(--ink-muted)] hover:text-rose-700 cursor-pointer transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <ImageUploaderField
                      label={isAr ? `صورة علبة ${slot.kg} كغ` : `${slot.kg} kg Box Photo`}
                      value={customUrl}
                      onChange={(url) =>
                        updateSettings({
                          boxSizeImages: {
                            ...(data.settings.boxSizeImages || {}),
                            [slot.key]: url.trim() || undefined,
                          },
                        })
                      }
                      lang={adminLang}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-[var(--border-subtle)]">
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
                      onClick={() =>
                        setPendingEntityDelete({
                          kind: 'packaging',
                          id: pkg.id,
                          name: tLoc(pkg.name, adminLang),
                        })
                      }
                      aria-label="Delete packaging"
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
        </div>
          )}
        </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* TAB 5: UNIFIED SETTINGS WORKSPACE (STORE & WHISH / THEMES / DELIVERY / ALERTS) */}
      {/* ===================================================================== */}
      {tab === 'settings' && (
        <div className="space-y-6">
          {/* Clean Settings Sub-Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-soft)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'general', ar: 'وضع المتجر وويش', en: 'Store Mode & Whish', icon: Wallet },
                { id: 'themes', ar: 'المواسم والصور', en: 'Themes & Media', icon: Palette },
                { id: 'delivery', ar: 'التوصيل والليرة', en: 'Delivery & LBP', icon: Truck },
                { id: 'alerts', ar: 'إشعارات الموظفين', en: 'Staff Alerts', icon: BellRing },
              ] as Array<{ id: SettingsSubTab; ar: string; en: string; icon: React.ElementType }>
            ).map((st) => {
              const SubIcon = st.icon;
              const active = settingsSubTab === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSettingsSubTab(st.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[#1B100B] text-[#FAF6F0] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <SubIcon className="w-3.5 h-3.5" />
                  <span>{isAr ? st.ar : st.en}</span>
                </button>
              );
            })}
          </div>

          {settingsSubTab === 'themes' && (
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

          {settingsSubTab === 'general' && (
          <div className="space-y-6">
          {/* Box Shopping Experience Mode Toggle: Simplified Flavor-Pick vs Detailed Piece/100g */}
          <div className="atelier-card rounded-3xl p-6 border border-[var(--accent)]/40 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#180E09] text-[#E5C282] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                    {isAr
                      ? 'تجربة تسوق العلب: الوضع المبسط (نكهات) أم التفصيلي (بالقطعة/100غ)'
                      : 'Box Shopping Experience: Simplified Flavors vs. Piece / 100g'}
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)] max-w-2xl leading-relaxed">
                    {isAr
                      ? 'اختر كيف يطلب العملاء علب الشوكولا على الموقع. يمكنك التبديل بين الوضعين في أي وقت دون التأثير على الطلبات السابقة.'
                      : 'Choose how customers compose custom boxes on the storefront. You can switch between both modes anytime without affecting past orders.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'simplified_flavors' as const,
                    titleAr: 'الوضع المبسط — حجم العلبة + نوع الشوكولا + النكهات',
                    titleEn: 'Simplified Mode — Box Size + Chocolate Type + Flavors',
                    descAr:
                      'يختار العميل حجم العلبة (0.5 / 1 / 1.5 / 2 كغ) ثم نوع الشوكولا (بلجيكي، بيرانو، أو يامي) ثم حتى 7 / 12 / 15 / 18 نكهة بدون حساب القطع أو الغرامات.',
                    descEn:
                      'Customers choose box size (0.5–2 kg), chocolate type (Belgian, Peyrano, or Yummy), and pick up to 7 / 12 / 15 / 18 flavors — no gram or piece math.',
                  },
                  {
                    id: 'piece_weight' as const,
                    titleAr: 'الوضع التفصيلي — تعبئة بالقطعة أو ~100غ',
                    titleEn: 'Detailed Mode — Fill by Piece or ~100g Steps',
                    descAr:
                      'يضيف العميل كل قطعة على حدة أو بمضاعفات ~100غ مع إمكانية تغيير نوع الشوكولا لكل قطعة بشكل مستقل حتى يمتلئ الوزن المطلوب.',
                    descEn:
                      'Customers add chocolates piece-by-piece or in ~100g steps with per-piece chocolate-type customization until reaching target weight.',
                  },
                ]
              ).map((opt) => {
                const active = (data.settings.boxBuilderMode ?? 'simplified_flavors') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSettings({ boxBuilderMode: opt.id })}
                    className={`p-4 rounded-2xl border-2 text-start transition cursor-pointer space-y-1.5 ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/55 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                        {isAr ? opt.titleAr : opt.titleEn}
                      </span>
                      {active && (
                        <span className="px-2 py-0.5 rounded-full bg-[#180E09] text-[#E5C282] text-[10px] font-black shrink-0">
                          {isAr ? 'مفعّل ✓' : 'ACTIVE ✓'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                      {isAr ? opt.descAr : opt.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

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
                onClick={() => setPendingStoreToggle('catalogOnlyMode')}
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
          </div>
          )}

          {/* Automated Staff WhatsApp Summaries & Order Email Alerts */}
          {settingsSubTab === 'alerts' && (
          <div className="atelier-card rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">
                  {isAr
                    ? 'ملخصات واتساب التلقائية للموظفين وإشعارات البريد الإلكتروني'
                    : 'Automated Staff WhatsApp Digests & Email Alerts'}
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  {isAr
                    ? 'توزيع الـ 1,000 رسالة مجانية شهرياً كملخصات دورية للطلبات المعلّقة وتحقق ويش، مع إرسال إشعار لكل طلب + ملخص نهاية اليوم بالبريد.'
                    : 'Split your 1,000 free monthly WhatsApp API messages into periodic staff order summaries, plus instant order alerts & End-of-Day emails.'}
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
                  value={data.settings.notificationEmail || 'peyrano.orders@gmail.com'}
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
                  {isAr ? 'تفعيل تقرير نهاية اليوم بالبريد الإلكتروني' : 'Enable End-of-Day Summary Email'}
                </span>
              </label>
            </div>
          </div>
          )}

          {/* General Store Rules & Lebanese Delivery Zones */}
          {settingsSubTab === 'delivery' && (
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
          )}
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
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الاسم بالعربية *' : 'Product Name (Arabic) *'}
                </label>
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
                  placeholder="مثال: روشيه بلجيكي بالحليب"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الاسم بالإنجليزية *' : 'Product Name (English) *'}
                </label>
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
                  placeholder="e.g. Belgian Milk Rocher"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الوصف بالعربية' : 'Description (Arabic)'}
                </label>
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
                  placeholder="وصف مختصر للنكهة..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الوصف بالإنجليزية' : 'Description (English)'}
                </label>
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
                  placeholder="Short tasting notes..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'قسم المتجر والتشكيلة' : 'Storefront Category & Collection'}
                </label>
                <select
                  value={editingProduct.subcategoryId}
                  onChange={(e) => {
                    const sub = data.subcategories.find((s) => s.id === e.target.value);
                    setEditingProduct({
                      ...editingProduct,
                      subcategoryId: e.target.value,
                      categoryId: sub?.categoryId || editingProduct.categoryId,
                      sellingMode: sub?.defaultSellingMode || editingProduct.sellingMode,
                    });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-semibold"
                >
                  {storefrontCategories.map((cat) => (
                    <optgroup key={cat.key} label={tLoc(cat.shortName, adminLang)}>
                      {cat.subcategories.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {tLoc(sub.name, adminLang)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'طريقة البيع' : 'Selling Mode'}
                </label>
                <select
                  value={editingProduct.sellingMode}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, sellingMode: e.target.value as SellingMode })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                >
                  <option value="box_filling">{isAr ? 'بالوزن (تعبئة العلبة)' : 'By Weight (Box Filling)'}</option>
                  <option value="unit_bar">{isAr ? 'بالقطعة (لوح / صينية)' : 'By Piece (Bar / Plate)'}</option>
                </select>
              </div>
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
                          {ACTIVE_CHOCOLATE_TYPES.map((ct) => (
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
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'نوع البيع في المتجر' : 'Storefront Selling Mode'}
                </label>
                <select
                  value={editingSubcategory.defaultSellingMode}
                  onChange={(e) =>
                    setEditingSubcategory({
                      ...editingSubcategory,
                      defaultSellingMode: e.target.value as SellingMode,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-semibold"
                >
                  <option value="box_filling">{isAr ? 'تعبئة علب بالوزن (ينتمي لقسم علب)' : 'Custom Box Filling (Belongs to a Box Category)'}</option>
                  <option value="unit_bar">{isAr ? 'بيع جاهز بالقطعة (قسم مستقل: صواني / ألواح)' : 'Ready-to-Order By Piece (Standalone Category: Plates / Bars)'}</option>
                </select>
              </div>
              {editingSubcategory.defaultSellingMode === 'box_filling' && (
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                    {isAr ? 'قسم المتجر (مصمّم العلب)' : 'Storefront Box Category'}
                  </label>
                  <select
                    value={
                      editingSubcategory.boxBuilderId ||
                      resolveSubcategoryBoxBuilderId(editingSubcategory, configuredBoxBuilders) ||
                      configuredBoxBuilders[0]?.id ||
                      'builder-chocolate'
                    }
                    onChange={(e) =>
                      setEditingSubcategory({
                        ...editingSubcategory,
                        boxBuilderId: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-bold"
                  >
                    {configuredBoxBuilders.map((b) => (
                      <option key={b.id} value={b.id}>
                        {tLoc(b.name, adminLang)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
      {/* CONFIRMATION DIALOG FOR RISKY GLOBAL STORE TOGGLES (CATALOGUE MODE / HIDE PRICES) */}
      {pendingStoreToggle && (
        <div
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingStoreToggle(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            dir={isAr ? 'rtl' : 'ltr'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden animate-card-in"
          >
            <div className="px-5 py-4 bg-amber-500 text-[#180E09] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>
                  {pendingStoreToggle === 'catalogOnlyMode'
                    ? isAr
                      ? 'تأكيد تغيير وضع المتجر الإلكتروني'
                      : 'Confirm Storefront Mode Change'
                    : isAr
                      ? 'تأكيد إظهار / إخفاء الأسعار'
                      : 'Confirm Price Visibility Change'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingStoreToggle(null)}
                className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs sm:text-sm text-[var(--ink-secondary)]">
              <p className="leading-relaxed">
                {pendingStoreToggle === 'catalogOnlyMode'
                  ? data.settings.catalogOnlyMode
                    ? isAr
                      ? 'سيتم إعادة تفعيل السلة والطلب الإلكتروني لجميع الزوار فوراً.'
                      : 'This will immediately re-enable online ordering and checkout for all customers.'
                    : isAr
                      ? 'سيتم إيقاف الطلب الإلكتروني والسلة وتحويل الموقع إلى كتالوج للعرض فقط لجميع الزوار!'
                      : 'This will pause online ordering & checkout and switch the live website to Catalogue-Only Mode for all visitors!'
                  : data.settings.showPrices
                    ? isAr
                      ? 'سيتم إخفاء الأسعار عن جميع الزوار وتحويل الطلبات إلى وضع التسعير عبر واتساب.'
                      : 'This will hide prices across the live storefront and switch checkout to WhatsApp Custom Quote mode.'
                    : isAr
                      ? 'سيتم إظهار جميع الأسعار والدفع المباشر لجميع الزوار فوراً.'
                      : 'This will display all USD prices and totals across the live storefront immediately.'}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingStoreToggle(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bg-soft)] text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingStoreToggle === 'catalogOnlyMode') {
                      updateSettings({ catalogOnlyMode: !data.settings.catalogOnlyMode });
                    } else {
                      updateSettings({ showPrices: !data.settings.showPrices });
                    }
                    setPendingStoreToggle(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-[#1B100B] hover:bg-[var(--accent)] text-white hover:text-[#180E09] text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'نعم، تأكيد التغيير' : 'Yes, Apply Change'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG FOR BULK FILTERED PRODUCTS ACTIVATE / DEACTIVATE */}
      {pendingBulkFilterAction && (() => {
        const isDeactivate = pendingBulkFilterAction.nextStatus === 'inactive';
        const count = pendingBulkFilterAction.ids.length;
        return (
          <div
            className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPendingBulkFilterAction(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              dir={isAr ? 'rtl' : 'ltr'}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden animate-card-in"
            >
              <div
                className={`px-5 py-4 text-white flex items-center justify-between gap-2 ${
                  isDeactivate ? 'bg-red-600' : 'bg-emerald-700'
                }`}
              >
                <div className="flex items-center gap-2 font-extrabold text-sm">
                  {isDeactivate ? (
                    <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-emerald-100 shrink-0" />
                  )}
                  <span>
                    {isDeactivate
                      ? isAr
                        ? `تأكيد جعل ${count} صنفاً غير فعّال`
                        : `Confirm Set ${count} Filtered Item${count > 1 ? 's' : ''} Inactive`
                      : isAr
                        ? `تأكيد جعل ${count} صنفاً فعّال`
                        : `Confirm Set ${count} Filtered Item${count > 1 ? 's' : ''} Active`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingBulkFilterAction(null)}
                  className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-4 text-xs sm:text-sm text-[var(--ink-secondary)]">
                {pendingBulkFilterAction.filterSummary && (
                  <p className="px-3 py-2 rounded-xl bg-[var(--bg-soft)] text-xs font-bold text-[var(--ink-primary)]">
                    {isAr ? 'التصفية الحالية: ' : 'Active Filter: '}
                    {pendingBulkFilterAction.filterSummary}
                  </p>
                )}
                <p className="leading-relaxed">
                  {isDeactivate
                    ? isAr
                      ? `سيتم إيقاف وإخفاء جميع الأصناف المطابقة للتصفية (${count} صنفاً) عن الموقع ومصمم العلب فوراً. يمكنك إعادة تفعيلها في أي وقت.`
                      : `All ${count} matching active items from your current filter will be deactivated and hidden from the storefront and Box Builder immediately.`
                    : isAr
                      ? `سيتم إعادة تفعيل جميع الأصناف الموقوفة المطابقة للتصفية (${count} صنفاً) لتظهر فوراً للعملاء على الموقع ومصمم العلب.`
                      : `All ${count} deactivated items matching your current filter will be reactivated and become visible on the storefront and Box Builder immediately.`}
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingBulkFilterAction(null)}
                    className="px-4 py-2 rounded-xl bg-[var(--bg-soft)] text-xs font-bold cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProductsBulkStatus(
                        pendingBulkFilterAction.ids,
                        pendingBulkFilterAction.nextStatus,
                      );
                      setPendingBulkFilterAction(null);
                    }}
                    className={`px-5 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer ${
                      isDeactivate
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {isDeactivate
                      ? isAr
                        ? `نعم، جعل الكل غير فعّال (${count})`
                        : `Yes, Set All Inactive (${count})`
                      : isAr
                        ? `نعم، جعل الكل فعّال (${count})`
                        : `Yes, Set All Active (${count})`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CONFIRMATION DIALOG FOR BULK SUBCATEGORY DEACTIVATION */}
      {pendingSubcategoryToggle && (
        <div
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingSubcategoryToggle(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            dir={isAr ? 'rtl' : 'ltr'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden animate-card-in"
          >
            <div className="px-5 py-4 bg-red-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <AlertTriangle className="w-5 h-5 text-white shrink-0" />
                <span>
                  {isAr
                    ? 'تأكيد جعل جميع أصناف التشكيلة غير فعّالة'
                    : 'Confirm Set Entire Collection Inactive'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingSubcategoryToggle(null)}
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs sm:text-sm text-[var(--ink-secondary)]">
              <p className="leading-relaxed">
                {isAr
                  ? `سيتم إيقاف وإخفاء جميع الأصناف (${pendingSubcategoryToggle.totalCount} صنفاً) ضمن تشكيلة «${tLoc(pendingSubcategoryToggle.sub.name, adminLang)}» عن الموقع ومصمم العلب فوراً. يمكنك إعادة تفعيلها كلها بضغطة واحدة في أي وقت.`
                  : `All ${pendingSubcategoryToggle.totalCount} chocolate items under "${tLoc(pendingSubcategoryToggle.sub.name, adminLang)}" will be deactivated and hidden from the storefront and Box Builder immediately. You can reactivate them all in one click anytime.`}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingSubcategoryToggle(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bg-soft)] text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubcategoryProductsStatus(
                      pendingSubcategoryToggle.sub.id,
                      pendingSubcategoryToggle.nextStatus,
                    );
                    setPendingSubcategoryToggle(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'نعم، جعل الكل غير فعّال' : 'Yes, Set All Inactive'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT / CREATE BOX BUILDER MODAL */}
      {editingBoxBuilder && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingBoxBuilder(null)}
        >
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[var(--bg-elevated)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xl font-bold">
                {isAr ? 'تحرير مصمّم العلب' : 'Edit Box Builder'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingBoxBuilder(null)}
                className="p-1.5 rounded-full hover:bg-[var(--bg-soft)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الاسم الكامل (عربي)' : 'Full Title (AR)'}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={editingBoxBuilder.name.ar}
                  onChange={(e) =>
                    setEditingBoxBuilder({
                      ...editingBoxBuilder,
                      name: { ...editingBoxBuilder.name, ar: e.target.value },
                    })
                  }
                  placeholder="مثال: علبة الملبن والنوغا والتمور"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الاسم الكامل (إنكليزي)' : 'Full Title (EN)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={editingBoxBuilder.name.en}
                  onChange={(e) =>
                    setEditingBoxBuilder({
                      ...editingBoxBuilder,
                      name: { ...editingBoxBuilder.name, en: e.target.value },
                    })
                  }
                  placeholder="e.g. Malban, Nouga & Dates Box"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'اسم الزر المختصر (عربي)' : 'Short Tab Label (AR)'}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={editingBoxBuilder.shortName?.ar || ''}
                  onChange={(e) =>
                    setEditingBoxBuilder({
                      ...editingBoxBuilder,
                      shortName: {
                        en: editingBoxBuilder.shortName?.en || '',
                        ar: e.target.value,
                      },
                    })
                  }
                  placeholder="مثال: ملبن وتمور"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'اسم الزر المختصر (إنكليزي)' : 'Short Tab Label (EN)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={editingBoxBuilder.shortName?.en || ''}
                  onChange={(e) =>
                    setEditingBoxBuilder({
                      ...editingBoxBuilder,
                      shortName: {
                        en: e.target.value,
                        ar: editingBoxBuilder.shortName?.ar || '',
                      },
                    })
                  }
                  placeholder="e.g. Malban & Dates"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الوصف (عربي)' : 'Description (AR)'}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={editingBoxBuilder.description.ar}
                  onChange={(e) =>
                    setEditingBoxBuilder({
                      ...editingBoxBuilder,
                      description: { ...editingBoxBuilder.description, ar: e.target.value },
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'الوصف (إنكليزي)' : 'Description (EN)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={editingBoxBuilder.description.en}
                  onChange={(e) =>
                    setEditingBoxBuilder({
                      ...editingBoxBuilder,
                      description: { ...editingBoxBuilder.description, en: e.target.value },
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
            </div>

            {/* Pricing & Chocolate-Type Mode */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs sm:text-sm font-extrabold block">
                    {isAr
                      ? 'إظهار خطوة اختيار نوع الشوكولا (بلجيكي / بيرانو / يامي)'
                      : 'Show Chocolate Type Step (Belgian / Peyrano / Yummy)'}
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    {isAr
                      ? 'فعّلها لعلب الشوكولا، وأوقفها لعلب الملبن والتمور وفيردي والحلويات الخاصة.'
                      : 'Enable for Chocolate boxes; disable for Malban, Dates, Verdi & non-chocolate specialty boxes.'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={editingBoxBuilder.usesChocolateTypeTier}
                  onChange={(e) =>
                    setEditingBoxBuilder({
                      ...editingBoxBuilder,
                      usesChocolateTypeTier: e.target.checked,
                    })
                  }
                  className="w-4 h-4 mt-1 accent-[#C89B4F]"
                />
              </label>

              {!editingBoxBuilder.usesChocolateTypeTier && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
                  {/* Quality Grades (e.g., Premium vs Normal) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-extrabold text-[var(--ink-primary)] block">
                          {isAr
                            ? 'درجات الجودة (مثال: فاخر / عادي)'
                            : 'Quality Grades (e.g. Premium vs Normal)'}
                        </span>
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          {isAr
                            ? 'عند إضافة درجات جودة، يختار العميل الجودة ويكون السعر حسب سعر الكيلو لكل درجة.'
                            : 'When added, customers pick a quality grade and the box prices by its $/kg rate.'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {(!editingBoxBuilder.qualityTiers || editingBoxBuilder.qualityTiers.length === 0) && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingBoxBuilder({
                                ...editingBoxBuilder,
                                qualityTiers: [
                                  {
                                    id: 'premium',
                                    name: { en: 'Premium Quality', ar: 'جودة فاخرة (بريميوم)' },
                                    description: {
                                      en: 'Extra whole pistachios & luxury nuts',
                                      ar: 'فستق حلبي ومكسرات فاخرة إضافية',
                                    },
                                    badge: { en: 'Extra Nuts', ar: 'إكسترا مكسرات' },
                                    pricePerKg: 26,
                                  },
                                  {
                                    id: 'normal',
                                    name: { en: 'Normal Quality', ar: 'جودة عادية (كلاسيك)' },
                                    description: {
                                      en: 'Classic everyday assortment',
                                      ar: 'تشكيلة كلاسيكية يومية',
                                    },
                                    pricePerKg: 18,
                                  },
                                ],
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#180E09] text-[#E5C282] text-[11px] font-bold cursor-pointer"
                          >
                            {isAr ? '+ فاخر وعادي' : '+ Premium & Normal'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEditingBoxBuilder({
                              ...editingBoxBuilder,
                              qualityTiers: [
                                ...(editingBoxBuilder.qualityTiers || []),
                                {
                                  id: `tier-${Date.now().toString(36)}`,
                                  name: { en: '', ar: '' },
                                  pricePerKg: 22,
                                },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-soft)] border border-[var(--border-subtle)] text-[11px] font-bold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{isAr ? 'إضافة درجة' : 'Add Grade'}</span>
                        </button>
                      </div>
                    </div>

                    {editingBoxBuilder.qualityTiers && editingBoxBuilder.qualityTiers.length > 0 && (
                      <div className="space-y-2">
                        {editingBoxBuilder.qualityTiers.map((tier, tIdx) => (
                          <div
                            key={tier.id}
                            className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                          >
                            <input
                              type="text"
                              dir="rtl"
                              value={tier.name.ar}
                              onChange={(e) => {
                                const next = [...(editingBoxBuilder.qualityTiers || [])];
                                next[tIdx] = {
                                  ...tier,
                                  name: { ...tier.name, ar: e.target.value },
                                };
                                setEditingBoxBuilder({ ...editingBoxBuilder, qualityTiers: next });
                              }}
                              placeholder="الاسم بالعربي (فاخر)"
                              className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                            />
                            <input
                              type="text"
                              dir="ltr"
                              value={tier.name.en}
                              onChange={(e) => {
                                const next = [...(editingBoxBuilder.qualityTiers || [])];
                                next[tIdx] = {
                                  ...tier,
                                  name: { ...tier.name, en: e.target.value },
                                };
                                setEditingBoxBuilder({ ...editingBoxBuilder, qualityTiers: next });
                              }}
                              placeholder="Name (EN)"
                              className="sm:col-span-4 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                            />
                            <div className="sm:col-span-3 flex items-center gap-1" dir="ltr">
                              <span className="text-xs font-bold text-[var(--ink-muted)]">$</span>
                              <input
                                type="number"
                                min="1"
                                step="0.5"
                                value={tier.pricePerKg}
                                onChange={(e) => {
                                  const next = [...(editingBoxBuilder.qualityTiers || [])];
                                  next[tIdx] = {
                                    ...tier,
                                    pricePerKg: Number(e.target.value) || 0,
                                  };
                                  setEditingBoxBuilder({ ...editingBoxBuilder, qualityTiers: next });
                                }}
                                className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-extrabold"
                              />
                              <span className="text-[10px] font-bold text-[var(--ink-muted)]">/kg</span>
                            </div>
                            <button
                              type="button"
                              aria-label="Remove quality grade"
                              onClick={() => {
                                const next = (editingBoxBuilder.qualityTiers || []).filter(
                                  (_, i) => i !== tIdx,
                                );
                                setEditingBoxBuilder({ ...editingBoxBuilder, qualityTiers: next });
                              }}
                              className="sm:col-span-1 p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Fallback Optional Fixed Rate (only when no qualityTiers) */}
                  {(!editingBoxBuilder.qualityTiers || editingBoxBuilder.qualityTiers.length === 0) && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                      <label className="text-[11px] font-bold text-[var(--ink-secondary)]">
                        {isAr
                          ? 'سعر ثابت للكيلو بالدولار (اختياري — اتركه فارغاً لحساب متوسط أسعار الأصناف تلقائياً)'
                          : 'Optional Fixed Price per kg in USD (leave blank to auto-average selected items)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        dir="ltr"
                        value={editingBoxBuilder.fixedPricePerKg ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setEditingBoxBuilder({
                            ...editingBoxBuilder,
                            fixedPricePerKg: raw === '' ? undefined : Number(raw),
                          });
                        }}
                        placeholder="Auto (from items $/kg)"
                        className="w-full sm:w-56 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm font-bold"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <ImageUploaderField
              label={isAr ? 'صورة مصمّم العلب' : 'Box Builder Cover Image'}
              value={editingBoxBuilder.imageUrl}
              onChange={(url) => setEditingBoxBuilder({ ...editingBoxBuilder, imageUrl: url })}
              lang={adminLang}
            />

            {/* Optional Per-Category Box Size Photos Override (0.5 / 1 / 1.5 / 2 kg) */}
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3.5 space-y-3">
              <button
                type="button"
                onClick={() => setShowBuilderSizeImages((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-xs font-extrabold text-[var(--ink-primary)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-[var(--accent)]" />
                  <span>
                    {isAr
                      ? 'صور أحجام العلب الخاصة بهذا القسم (اختياري: 0.5 / 1 / 1.5 / 2 كغ)'
                      : 'Custom Box Size Photos for This Category (Optional: 0.5 / 1 / 1.5 / 2 kg)'}
                  </span>
                </span>
                {showBuilderSizeImages ? (
                  <ChevronUp className="w-4 h-4 text-[var(--ink-muted)]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
                )}
              </button>

              {showBuilderSizeImages && (
                <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)] animate-card-in">
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {isAr
                      ? 'اترك أي حجم فارغاً لاستخدام الصورة الافتراضية من تبويب «العلب والتغليف».'
                      : 'Leave any size blank to inherit the default box size photo from Catalog → Packaging.'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {BOX_SIZE_SLOTS.map((slot) => (
                      <div
                        key={slot.key}
                        className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2"
                      >
                        <ImageUploaderField
                          label={isAr ? slot.labelAr : slot.labelEn}
                          value={editingBoxBuilder.boxSizeImages?.[slot.key] || ''}
                          onChange={(url) =>
                            setEditingBoxBuilder({
                              ...editingBoxBuilder,
                              boxSizeImages: {
                                ...(editingBoxBuilder.boxSizeImages || {}),
                                [slot.key]: url.trim() || undefined,
                              },
                            })
                          }
                          lang={adminLang}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingBoxBuilder(null);
                  setShowBuilderSizeImages(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--bg-soft)] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  saveBoxBuilder(editingBoxBuilder);
                  setEditingBoxBuilder(null);
                  setShowBuilderSizeImages(false);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#241610] text-white cursor-pointer"
              >
                {isAr ? 'حفظ' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG FOR CATEGORY / COLLECTION / PACKAGING / BOX BUILDER DELETE */}
      {pendingEntityDelete && (
        <div
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingEntityDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            dir={isAr ? 'rtl' : 'ltr'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden animate-card-in"
          >
            <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{isAr ? 'تأكيد الحذف النهائي' : 'Confirm Permanent Delete'}</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingEntityDelete(null)}
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs sm:text-sm text-[var(--ink-secondary)]">
              <p className="leading-relaxed">
                {isAr
                  ? `هل أنت متأكد من حذف «${pendingEntityDelete.name}» نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`
                  : `Are you sure you want to permanently delete "${pendingEntityDelete.name}"? This action cannot be undone.`}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingEntityDelete(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bg-soft)] text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingEntityDelete.kind === 'category') deleteCategory(pendingEntityDelete.id);
                    else if (pendingEntityDelete.kind === 'subcategory') deleteSubcategory(pendingEntityDelete.id);
                    else if (pendingEntityDelete.kind === 'box_builder') deleteBoxBuilder(pendingEntityDelete.id);
                    else deletePackaging(pendingEntityDelete.id);
                    setPendingEntityDelete(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? 'نعم، حذف نهائي' : 'Yes, Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
