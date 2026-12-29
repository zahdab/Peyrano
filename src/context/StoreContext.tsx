import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, type ContactInquiry, type WhatsappQuotaStatus } from '../api/client';
import { INITIAL_STORE_DATA } from '../data/seedData';
import { DARK_MODE_BASE_VARS, FESTIVE_THEMES } from '../styles/themes';
import type {
  CartItem,
  Category,
  CustomBoxOrderItem,
  DeliveryZone,
  Language,
  NotificationLogRecord,
  Order,
  OrderStatus,
  PackagingOption,
  PaymentMethod,
  PaymentStatus,
  Product,
  StoreData,
  StoreSettings,
  Subcategory,
  UserAccount,
} from '../types';

const CART_KEY = 'peyrano_prod_cart_v1';
const LANG_KEY = 'peyrano_prod_lang_v1';
const COLOR_MODE_KEY = 'peyrano_prod_color_mode_v1';

export type ColorMode = 'light' | 'dark';
export type AdminSaveState = 'idle' | 'saving' | 'saved' | 'error';

interface SubmitOrderInput {
  fulfillmentMethod: 'delivery' | 'pickup';
  paymentMethod: PaymentMethod;
  whishAlreadySent: boolean;
  whishReference?: string;
  whishReceiptUrl?: string;
  deliveryZoneId?: string;
  customer: Order['customer'];
}

interface StoreContextValue {
  data: StoreData;
  inquiries: ContactInquiry[];
  notificationLogs: NotificationLogRecord[];
  whatsappQuota: WhatsappQuotaStatus | null;
  currentUser: UserAccount | null;
  googleSsoEnabled: boolean;
  whishApiConfigured: boolean;
  whishEnv: 'production' | 'sandbox';
  refreshCustomerAuth: () => Promise<void>;
  logoutCustomer: () => Promise<void>;
  setNotificationLogs: React.Dispatch<React.SetStateAction<NotificationLogRecord[]>>;
  setWhatsappQuota: React.Dispatch<React.SetStateAction<WhatsappQuotaStatus | null>>;
  loadingStore: boolean;
  dbConnected: boolean;
  saveState: AdminSaveState;
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  colorMode: ColorMode;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  cart: CartItem[];
  addCustomBoxToCart: (box: CustomBoxOrderItem) => void;
  updateUnitBarQuantity: (product: Product, delta: number, variant?: string) => void;
  removeCartItem: (index: number) => void;
  clearCart: () => void;
  submitCheckoutOrder: (input: SubmitOrderInput) => Promise<{ order: Order; whishCollectUrl?: string }>;
  syncWhishOrderPayment: (orderId: string) => Promise<{ ok: boolean; collectStatus: string; paymentStatus?: PaymentStatus }>;
  refreshPublicStore: () => Promise<void>;
  loadAdminBootstrap: () => Promise<void>;
  // Admin mutations (persisted to Cloudflare D1)
  updateSettings: (patch: Partial<StoreSettings>) => void;
  updateSiteMedia: (patch: Partial<StoreSettings['siteMedia']>) => void;
  upsertCategory: (cat: Category) => void;
  deleteCategory: (id: string) => void;
  upsertSubcategory: (sub: Subcategory) => void;
  deleteSubcategory: (id: string) => void;
  setSubcategoryProductsStatus: (subcategoryId: string, status: 'active' | 'inactive') => Promise<void>;
  upsertProduct: (prod: Product) => void;
  deleteProduct: (id: string) => void;
  setProductsBulkStatus: (productIds: string[], status: 'active' | 'inactive') => Promise<void>;
  upsertPackaging: (pkg: PackagingOption) => void;
  deletePackaging: (id: string) => void;
  updateDeliveryZones: (zones: DeliveryZone[]) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentStatus) => void;
  updateInquiryStatus: (id: string, status: 'new' | 'replied') => void;
  resetStoreData: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const EMPTY_ORDERS_FALLBACK: StoreData = {
  ...INITIAL_STORE_DATA,
  orders: [],
};

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<StoreData>(EMPTY_ORDERS_FALLBACK);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLogRecord[]>([]);
  const [whatsappQuota, setWhatsappQuota] = useState<WhatsappQuotaStatus | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [googleSsoEnabled, setGoogleSsoEnabled] = useState(false);
  const [whishApiConfigured, setWhishApiConfigured] = useState(false);
  const [whishEnv, setWhishEnv] = useState<'production' | 'sandbox'>('production');
  const [loadingStore, setLoadingStore] = useState(true);
  const [dbConnected, setDbConnected] = useState(false);
  const [saveState, setSaveState] = useState<AdminSaveState>('idle');
  const settingsDebounceRef = useRef<number | null>(null);
  const zonesDebounceRef = useRef<number | null>(null);
  const savedResetRef = useRef<number | null>(null);

  const markSaved = useCallback((ok: boolean) => {
    setSaveState(ok ? 'saved' : 'error');
    if (savedResetRef.current) window.clearTimeout(savedResetRef.current);
    savedResetRef.current = window.setTimeout(() => setSaveState('idle'), ok ? 2400 : 4500);
  }, []);

  const scheduleSettingsSave = useCallback(
    (nextSettings: StoreSettings) => {
      setSaveState('saving');
      if (settingsDebounceRef.current) window.clearTimeout(settingsDebounceRef.current);
      settingsDebounceRef.current = window.setTimeout(() => {
        api
          .saveSettings(nextSettings)
          .then(() => markSaved(true))
          .catch((err) => {
            console.error('Failed to save settings', err);
            markSaved(false);
          });
      }, 380);
    },
    [markSaved],
  );

  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'ar' ? 'ar' : 'en';
  });

  const [colorMode, setColorModeState] = useState<ColorMode>(() => {
    const saved = localStorage.getItem(COLOR_MODE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const refreshPublicStore = useCallback(async () => {
    try {
      const remote = await api.fetchPublicStore();
      setData((prev) => ({
        ...prev,
        categories: remote.categories,
        subcategories: remote.subcategories,
        products: remote.products,
        packagingOptions: remote.packagingOptions,
        deliveryZones: remote.deliveryZones,
        settings: remote.settings,
      }));
      setWhishApiConfigured(Boolean(remote.whishApiConfigured));
      setWhishEnv(remote.whishEnv === 'sandbox' ? 'sandbox' : 'production');
      setDbConnected(true);
    } catch {
      setDbConnected(false);
    } finally {
      setLoadingStore(false);
    }
  }, []);

  const loadAdminBootstrap = useCallback(async () => {
    const full = await api.fetchAdminBootstrap();
    setData({
      categories: full.categories,
      subcategories: full.subcategories,
      products: full.products,
      packagingOptions: full.packagingOptions,
      deliveryZones: full.deliveryZones,
      settings: full.settings,
      orders: full.orders,
    });
    setInquiries(full.inquiries || []);
    setNotificationLogs(full.notificationLogs || []);
    if (full.whatsappQuota) setWhatsappQuota(full.whatsappQuota);
    setWhishApiConfigured(Boolean(full.whishApiConfigured));
    setWhishEnv(full.whishEnv === 'sandbox' ? 'sandbox' : 'production');
    setDbConnected(true);
  }, []);

  const refreshCustomerAuth = useCallback(async () => {
    try {
      const res = await api.fetchAuthMe();
      setCurrentUser(res.user);
      setGoogleSsoEnabled(res.googleSsoEnabled);
    } catch {
      setCurrentUser(null);
    }
  }, []);

  const logoutCustomer = useCallback(async () => {
    await api.logoutCustomer();
    setCurrentUser(null);
  }, []);

  // Hydrate storefront & customer session from live D1 database on mount
  useEffect(() => {
    refreshPublicStore();
    refreshCustomerAuth();
  }, [refreshPublicStore, refreshCustomerAuth]);

  // Persist customer shopping cart locally across reloads
  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  // Sync HTML dir & lang for RTL parity
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  // Sync Festive Theme + Light/Dark Mode CSS variables
  useEffect(() => {
    const theme = FESTIVE_THEMES[data.settings.activeTheme] || FESTIVE_THEMES.classic;
    const root = document.documentElement;
    root.dataset.colorMode = colorMode;
    localStorage.setItem(COLOR_MODE_KEY, colorMode);

    const activeVars =
      colorMode === 'dark'
        ? {
            ...DARK_MODE_BASE_VARS,
            ...(data.settings.activeTheme !== 'classic'
              ? {
                  '--banner-bg': theme.vars['--banner-bg'],
                  '--banner-ink': theme.vars['--banner-ink'],
                }
              : {}),
          }
        : theme.vars;

    for (const [key, val] of Object.entries(activeVars)) {
      root.style.setProperty(key, val);
    }
  }, [data.settings.activeTheme, colorMode]);

  const setLang = (next: Language) => {
    try {
      sessionStorage.setItem('peyrano_lang_explicit', '1');
    } catch {
      // ignore
    }
    setLangState(next);
  };
  const toggleLang = () => {
    try {
      sessionStorage.setItem('peyrano_lang_explicit', '1');
    } catch {
      // ignore
    }
    setLangState((prev) => (prev === 'en' ? 'ar' : 'en'));
  };
  const setColorMode = (next: ColorMode) => setColorModeState(next);
  const toggleColorMode = () => setColorModeState((prev) => (prev === 'light' ? 'dark' : 'light'));

  const addCustomBoxToCart = (box: CustomBoxOrderItem) => {
    setCart((prev) => [...prev, box]);
  };

  const updateUnitBarQuantity = (product: Product, delta: number, variant?: string) => {
    const chosenVariant = variant || product.variants?.[0];
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.type === 'unit_bar' &&
          item.productId === product.id &&
          (item.variant || '') === (chosenVariant || ''),
      );
      if (idx === -1) {
        if (delta <= 0) return prev;
        const unitPrice = product.pricePerUnit ?? 0;
        const unitWeight = product.unitWeightGrams ?? 250;
        return [
          ...prev,
          {
            type: 'unit_bar',
            productId: product.id,
            nameSnapshot: product.name,
            variant: chosenVariant,
            quantity: delta,
            unitWeightGrams: unitWeight,
            unitPriceUsd: unitPrice,
            computedSubtotalUsd: Math.round(unitPrice * delta * 100) / 100,
            imageUrl: product.imageUrl,
          },
        ];
      }
      const existing = prev[idx];
      if (existing.type !== 'unit_bar') return prev;
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((_, i) => i !== idx);
      }
      const next = [...prev];
      next[idx] = {
        ...existing,
        quantity: nextQty,
        computedSubtotalUsd: Math.round(existing.unitPriceUsd * nextQty * 100) / 100,
      };
      return next;
    });
  };

  const removeCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const clearCart = () => setCart([]);

  const submitCheckoutOrder = async (
    input: SubmitOrderInput,
  ): Promise<{ order: Order; whishCollectUrl?: string }> => {
    const result = await api.submitOrder({
      ...input,
      items: cart,
    });
    setData((prev) => ({ ...prev, orders: [result.order, ...prev.orders] }));
    clearCart();
    return result;
  };

  const syncWhishOrderPayment = async (orderId: string) => {
    const result = await api.adminVerifyWhishOrder(orderId);
    if (result.order) {
      setData((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === orderId ? result.order! : o)),
      }));
    }
    return {
      ok: result.ok,
      collectStatus: result.collectStatus,
      paymentStatus: result.paymentStatus,
    };
  };

  const updateSettings = (patch: Partial<StoreSettings>) => {
    setData((prev) => {
      const nextSettings = { ...prev.settings, ...patch };
      scheduleSettingsSave(nextSettings);
      return { ...prev, settings: nextSettings };
    });
  };

  const updateSiteMedia = (patch: Partial<StoreSettings['siteMedia']>) => {
    setData((prev) => {
      const nextSettings: StoreSettings = {
        ...prev.settings,
        siteMedia: { ...prev.settings.siteMedia, ...patch },
      };
      scheduleSettingsSave(nextSettings);
      return { ...prev, settings: nextSettings };
    });
  };

  const upsertCategory = (cat: Category) => {
    setData((prev) => {
      const exists = prev.categories.some((c) => c.id === cat.id);
      return {
        ...prev,
        categories: exists
          ? prev.categories.map((c) => (c.id === cat.id ? cat : c))
          : [...prev.categories, cat],
      };
    });
    api.upsertCategory(cat).catch((err) => console.error('Failed to save category', err));
  };

  const deleteCategory = (id: string) => {
    setData((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
    }));
    api.deleteCategory(id).catch((err) => console.error('Failed to delete category', err));
  };

  const upsertSubcategory = (sub: Subcategory) => {
    setData((prev) => {
      const exists = prev.subcategories.some((s) => s.id === sub.id);
      return {
        ...prev,
        subcategories: exists
          ? prev.subcategories.map((s) => (s.id === sub.id ? sub : s))
          : [...prev.subcategories, sub],
      };
    });
    api.upsertSubcategory(sub).catch((err) => console.error('Failed to save subcategory', err));
  };

  const deleteSubcategory = (id: string) => {
    setData((prev) => ({
      ...prev,
      subcategories: prev.subcategories.filter((s) => s.id !== id),
    }));
    api.deleteSubcategory(id).catch((err) => console.error('Failed to delete subcategory', err));
  };

  const setSubcategoryProductsStatus = async (
    subcategoryId: string,
    status: 'active' | 'inactive',
  ) => {
    setData((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.subcategoryId === subcategoryId
          ? { ...p, status, inStock: status === 'active' }
          : p,
      ),
    }));
    setSaveState('saving');
    try {
      await api.setSubcategoryProductsStatus(subcategoryId, status);
      markSaved(true);
    } catch (err) {
      console.error('Failed to update subcategory products status', err);
      markSaved(false);
    }
  };

  const upsertProduct = (prod: Product) => {
    setData((prev) => {
      const exists = prev.products.some((p) => p.id === prod.id);
      return {
        ...prev,
        products: exists
          ? prev.products.map((p) => (p.id === prod.id ? prod : p))
          : [prod, ...prev.products],
      };
    });
    api.upsertProduct(prod).catch((err) => console.error('Failed to save product', err));
  };

  const deleteProduct = (id: string) => {
    setData((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
    api.deleteProduct(id).catch((err) => console.error('Failed to delete product', err));
  };

  const setProductsBulkStatus = async (
    productIds: string[],
    status: 'active' | 'inactive',
  ) => {
    if (productIds.length === 0) return;
    const idSet = new Set(productIds);
    setData((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        idSet.has(p.id) ? { ...p, status, inStock: status === 'active' } : p,
      ),
    }));
    setSaveState('saving');
    try {
      await api.setProductsBulkStatus(productIds, status);
      markSaved(true);
    } catch (err) {
      console.error('Failed to bulk update products status', err);
      markSaved(false);
    }
  };

  const upsertPackaging = (pkg: PackagingOption) => {
    setData((prev) => {
      const exists = prev.packagingOptions.some((p) => p.id === pkg.id);
      return {
        ...prev,
        packagingOptions: exists
          ? prev.packagingOptions.map((p) => (p.id === pkg.id ? pkg : p))
          : [...prev.packagingOptions, pkg],
      };
    });
    api.upsertPackaging(pkg).catch((err) => console.error('Failed to save packaging', err));
  };

  const deletePackaging = (id: string) => {
    setData((prev) => ({
      ...prev,
      packagingOptions: prev.packagingOptions.filter((p) => p.id !== id),
    }));
    api.deletePackaging(id).catch((err) => console.error('Failed to delete packaging', err));
  };

  const updateDeliveryZones = (zones: DeliveryZone[]) => {
    setData((prev) => ({ ...prev, deliveryZones: zones }));
    setSaveState('saving');
    if (zonesDebounceRef.current) window.clearTimeout(zonesDebounceRef.current);
    zonesDebounceRef.current = window.setTimeout(() => {
      api
        .saveDeliveryZones(zones)
        .then(() => markSaved(true))
        .catch((err) => {
          console.error('Failed to save zones', err);
          markSaved(false);
        });
    }, 380);
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    setData((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
    }));
    api.updateOrderStatus(orderId, status).catch((err) => console.error('Failed to update status', err));
  };

  const updateOrderPaymentStatus = (orderId: string, paymentStatus: PaymentStatus) => {
    setData((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? { ...o, paymentStatus } : o)),
    }));
    api
      .updateOrderPaymentStatus(orderId, paymentStatus)
      .catch((err) => console.error('Failed to update payment status', err));
  };

  const updateInquiryStatus = (id: string, status: 'new' | 'replied') => {
    setInquiries((prev) => prev.map((q) => (q.id === id ? { ...q, status } : q)));
    api.markInquiryReplied(id, status).catch((err) => console.error('Failed to update inquiry', err));
  };

  const resetStoreData = async () => {
    await api.resetCatalog();
    await loadAdminBootstrap();
  };

  const value = useMemo<StoreContextValue>(
    () => ({
      data,
      inquiries,
      notificationLogs,
      whatsappQuota,
      currentUser,
      googleSsoEnabled,
      whishApiConfigured,
      whishEnv,
      refreshCustomerAuth,
      logoutCustomer,
      setNotificationLogs,
      setWhatsappQuota,
      loadingStore,
      dbConnected,
      saveState,
      lang,
      setLang,
      toggleLang,
      colorMode,
      setColorMode,
      toggleColorMode,
      cart,
      addCustomBoxToCart,
      updateUnitBarQuantity,
      removeCartItem,
      clearCart,
      submitCheckoutOrder,
      syncWhishOrderPayment,
      refreshPublicStore,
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
      updateInquiryStatus,
      resetStoreData,
    }),
    [
      data,
      inquiries,
      notificationLogs,
      whatsappQuota,
      currentUser,
      googleSsoEnabled,
      whishApiConfigured,
      whishEnv,
      loadingStore,
      dbConnected,
      saveState,
      lang,
      colorMode,
      cart,
      refreshPublicStore,
      loadAdminBootstrap,
      refreshCustomerAuth,
      logoutCustomer,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
