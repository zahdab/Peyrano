import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_STORE_DATA } from '../data/seedData';
import { FESTIVE_THEMES } from '../styles/themes';
import type {
  CartItem,
  Category,
  CustomBoxOrderItem,
  DeliveryZone,
  Language,
  Order,
  OrderStatus,
  PackagingOption,
  PaymentStatus,
  Product,
  StoreData,
  StoreSettings,
  Subcategory,
} from '../types';

const STORAGE_KEY = 'peyrano_v15_cloudflare_ready';
const CART_KEY = 'peyrano_v12_cart';
const LANG_KEY = 'peyrano_v12_lang';

interface StoreContextValue {
  data: StoreData;
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  cart: CartItem[];
  addCustomBoxToCart: (box: CustomBoxOrderItem) => void;
  updateUnitBarQuantity: (product: Product, delta: number, variant?: string) => void;
  removeCartItem: (index: number) => void;
  clearCart: () => void;
  // Admin CRUD & settings
  updateSettings: (patch: Partial<StoreSettings>) => void;
  updateSiteMedia: (patch: Partial<StoreSettings['siteMedia']>) => void;
  upsertCategory: (cat: Category) => void;
  deleteCategory: (id: string) => void;
  upsertSubcategory: (sub: Subcategory) => void;
  deleteSubcategory: (id: string) => void;
  upsertProduct: (prod: Product) => void;
  deleteProduct: (id: string) => void;
  upsertPackaging: (pkg: PackagingOption) => void;
  deletePackaging: (id: string) => void;
  updateDeliveryZones: (zones: DeliveryZone[]) => void;
  placeOrder: (order: Order) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentStatus) => void;
  resetStoreData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadInitialData(): StoreData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STORE_DATA;
    const parsed = JSON.parse(raw) as StoreData;
    if (!parsed || !Array.isArray(parsed.products) || parsed.products.length === 0) {
      return INITIAL_STORE_DATA;
    }
    return {
      ...INITIAL_STORE_DATA,
      ...parsed,
      settings: {
        ...INITIAL_STORE_DATA.settings,
        ...(parsed.settings || {}),
        siteMedia: {
          ...INITIAL_STORE_DATA.settings.siteMedia,
          ...(parsed.settings?.siteMedia || {}),
        },
      },
    };
  } catch {
    return INITIAL_STORE_DATA;
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<StoreData>(loadInitialData);
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'ar' ? 'ar' : 'en';
  });
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  // Persist store data
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors on very large base64 uploads
    }
  }, [data]);

  // Persist cart
  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  // Sync HTML dir & lang for full RTL parity
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  // Sync Festive Theme CSS variables
  useEffect(() => {
    const theme = FESTIVE_THEMES[data.settings.activeTheme] || FESTIVE_THEMES.classic;
    const root = document.documentElement;
    for (const [key, val] of Object.entries(theme.vars)) {
      root.style.setProperty(key, val);
    }
  }, [data.settings.activeTheme]);

  const setLang = (next: Language) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'ar' : 'en'));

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

  const updateSettings = (patch: Partial<StoreSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const updateSiteMedia = (patch: Partial<StoreSettings['siteMedia']>) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        siteMedia: { ...prev.settings.siteMedia, ...patch },
      },
    }));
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
  };

  const deleteCategory = (id: string) => {
    setData((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
    }));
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
  };

  const deleteSubcategory = (id: string) => {
    setData((prev) => ({
      ...prev,
      subcategories: prev.subcategories.filter((s) => s.id !== id),
    }));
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
  };

  const deleteProduct = (id: string) => {
    setData((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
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
  };

  const deletePackaging = (id: string) => {
    setData((prev) => ({
      ...prev,
      packagingOptions: prev.packagingOptions.filter((p) => p.id !== id),
    }));
  };

  const updateDeliveryZones = (zones: DeliveryZone[]) => {
    setData((prev) => ({ ...prev, deliveryZones: zones }));
  };

  const placeOrder = (order: Order) => {
    setData((prev) => ({
      ...prev,
      orders: [order, ...prev.orders],
    }));
    clearCart();
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    setData((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
    }));
  };

  const updateOrderPaymentStatus = (orderId: string, paymentStatus: PaymentStatus) => {
    setData((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? { ...o, paymentStatus } : o)),
    }));
  };

  const resetStoreData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setData(INITIAL_STORE_DATA);
  };

  const value = useMemo<StoreContextValue>(
    () => ({
      data,
      lang,
      setLang,
      toggleLang,
      cart,
      addCustomBoxToCart,
      updateUnitBarQuantity,
      removeCartItem,
      clearCart,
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
      placeOrder,
      updateOrderStatus,
      updateOrderPaymentStatus,
      resetStoreData,
    }),
    [data, lang, cart],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
