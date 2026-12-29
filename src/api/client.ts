import type {
  CartItem,
  Category,
  ChocolateTypeId,
  DeliveryZone,
  LocalizedText,
  NotificationLogRecord,
  Order,
  OrderPackingProgress,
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

export interface ContactInquiry {
  id: string;
  createdAt: string;
  topic: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  status: 'new' | 'replied';
}

export interface AdminStatusResponse {
  configured: boolean;
  authenticated: boolean;
  email: string;
  database: string;
  emailConfigured: boolean;
}

export interface AdminBootstrapResponse extends StoreData {
  inquiries: ContactInquiry[];
  notificationLogs: NotificationLogRecord[];
  whatsappQuota: WhatsappQuotaStatus;
  whishApiConfigured?: boolean;
  whishEnv?: 'production' | 'sandbox';
}

export interface PublicStoreResponse extends Omit<StoreData, 'orders'> {
  whishApiConfigured?: boolean;
  whishEnv?: 'production' | 'sandbox';
}

export interface CustomerAuthMeResponse {
  authenticated: boolean;
  user: UserAccount | null;
  googleSsoEnabled: boolean;
}

export interface PublicPackingOrderPayload {
  order: {
    id: string;
    createdAt: string;
    status: OrderStatus;
    fulfillmentMethod: 'delivery' | 'pickup';
    totalWeightGrams: number;
    deliveryZoneName?: LocalizedText;
    items: CartItem[];
    packing: OrderPackingProgress;
    customer: {
      name: string;
      area?: string;
      preferredDate?: string;
      notes?: string;
    };
  };
  products: Array<{
    id: string;
    imageUrl: string;
    pieceWeightGrams?: number;
    defaultChocolateType?: ChocolateTypeId;
    categoryId: string;
    subcategoryId: string;
  }>;
}

export interface WhatsappMessageRecord {
  id: string;
  phoneNormalized: string;
  orderId?: string;
  direction: 'inbound' | 'outbound';
  body: string;
  waMessageId?: string;
  deliveryMode: 'cloud_api' | 'manual_log';
  createdAt: string;
}

export interface WhatsappQuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  locked: boolean;
  resetsAt: string;
}

export interface WhatsappHistoryResponse {
  phoneNormalized: string;
  cloudApiConfigured: boolean;
  webhookUrl: string;
  quota: WhatsappQuotaStatus;
  messages: WhatsappMessageRecord[];
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  fetchPublicStore: () => apiJson<PublicStoreResponse>('/api/store'),

  uploadImageDataUrl: (dataUrl: string) =>
    apiJson<{ url: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  submitOrder: (payload: {
    fulfillmentMethod: 'delivery' | 'pickup';
    paymentMethod: PaymentMethod;
    whishAlreadySent: boolean;
    whishReference?: string;
    whishReceiptUrl?: string;
    deliveryZoneId?: string;
    items: CartItem[];
    customer: Order['customer'];
  }) =>
    apiJson<{ order: Order; whishCollectUrl?: string }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyWhishPayment: (orderId: string) =>
    apiJson<{
      ok: boolean;
      collectStatus: string;
      paymentStatus: PaymentStatus;
      orderId: string;
      whishReference?: string;
    }>('/api/payments/whish/verify', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    }),

  // Public Online Packing Form (no admin login — token-authenticated)
  fetchPublicPackingOrder: (orderId: string, token: string) =>
    apiJson<PublicPackingOrderPayload>(
      `/api/pack/${encodeURIComponent(orderId)}/${encodeURIComponent(token)}`,
    ),
  savePackingProgress: (orderId: string, token: string, payload: Partial<OrderPackingProgress>) =>
    apiJson<{ ok: boolean; status: OrderStatus; packing: OrderPackingProgress }>(
      `/api/pack/${encodeURIComponent(orderId)}/${encodeURIComponent(token)}/progress`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  completePublicPacking: (orderId: string, token: string, payload: Partial<OrderPackingProgress>) =>
    apiJson<{ ok: boolean; status: OrderStatus; packing: OrderPackingProgress }>(
      `/api/pack/${encodeURIComponent(orderId)}/${encodeURIComponent(token)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  submitContactInquiry: (payload: {
    topic: string;
    name: string;
    phone: string;
    email?: string;
    message: string;
  }) =>
    apiJson<{ ok: boolean; id: string }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Customer accounts, SSO & order tracking
  fetchAuthMe: () => apiJson<CustomerAuthMeResponse>('/api/auth/me'),
  registerCustomer: (payload: { name: string; email: string; password: string; phone?: string }) =>
    apiJson<{ ok: boolean; user: UserAccount }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  loginCustomer: (payload: { email: string; password: string }) =>
    apiJson<{ ok: boolean; user: UserAccount }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logoutCustomer: () => apiJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  fetchMyOrders: () => apiJson<{ orders: Order[] }>('/api/orders/mine'),
  trackGuestOrder: (id: string, phone: string) =>
    apiJson<{ order: Order }>(
      `/api/orders/track?id=${encodeURIComponent(id)}&phone=${encodeURIComponent(phone)}`,
    ),

  // Admin auth
  fetchAdminStatus: () => apiJson<AdminStatusResponse>('/api/admin/status'),
  adminSetup: (email: string, password: string) =>
    apiJson<{ ok: boolean; email: string }>('/api/admin/setup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  adminLogin: (email: string, password: string) =>
    apiJson<{ ok: boolean; email: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  adminLogout: () => apiJson<{ ok: boolean }>('/api/admin/logout', { method: 'POST' }),

  // Protected Admin CRUD
  fetchAdminBootstrap: () => apiJson<AdminBootstrapResponse>('/api/admin/bootstrap'),
  saveSettings: (settings: StoreSettings) =>
    apiJson<{ ok: boolean }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),
  saveDeliveryZones: (zones: DeliveryZone[]) =>
    apiJson<{ ok: boolean }>('/api/admin/delivery-zones', {
      method: 'PUT',
      body: JSON.stringify(zones),
    }),
  upsertCategory: (cat: Category) =>
    apiJson<{ ok: boolean }>('/api/admin/categories', {
      method: 'PUT',
      body: JSON.stringify(cat),
    }),
  deleteCategory: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  upsertSubcategory: (sub: Subcategory) =>
    apiJson<{ ok: boolean }>('/api/admin/subcategories', {
      method: 'PUT',
      body: JSON.stringify(sub),
    }),
  deleteSubcategory: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/subcategories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  setSubcategoryProductsStatus: (id: string, status: 'active' | 'inactive') =>
    apiJson<{ ok: boolean; subcategoryId: string; status: 'active' | 'inactive'; updatedCount: number }>(
      `/api/admin/subcategories/${encodeURIComponent(id)}/status`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      },
    ),
  upsertProduct: (prod: Product) =>
    apiJson<{ ok: boolean }>('/api/admin/products', {
      method: 'PUT',
      body: JSON.stringify(prod),
    }),
  deleteProduct: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  setProductsBulkStatus: (ids: string[], status: 'active' | 'inactive') =>
    apiJson<{ ok: boolean; status: 'active' | 'inactive'; updatedCount: number }>(
      '/api/admin/products/bulk-status',
      {
        method: 'POST',
        body: JSON.stringify({ ids, status }),
      },
    ),
  upsertPackaging: (pkg: PackagingOption) =>
    apiJson<{ ok: boolean }>('/api/admin/packaging', {
      method: 'PUT',
      body: JSON.stringify(pkg),
    }),
  deletePackaging: (id: string) =>
    apiJson<{ ok: boolean }>(`/api/admin/packaging/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  updateOrderStatus: (orderId: string, status: OrderStatus) =>
    apiJson<{ ok: boolean }>(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  updateOrderPaymentStatus: (orderId: string, paymentStatus: PaymentStatus) =>
    apiJson<{ ok: boolean }>(`/api/admin/orders/${encodeURIComponent(orderId)}/payment`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus }),
    }),
  adminVerifyWhishOrder: (orderId: string) =>
    apiJson<{
      ok: boolean;
      collectStatus: string;
      paymentStatus?: PaymentStatus;
      order?: Order;
    }>(`/api/admin/orders/${encodeURIComponent(orderId)}/verify-whish`, {
      method: 'POST',
    }),
  createOrderPackingLink: (orderId: string) =>
    apiJson<{ ok: boolean; token: string; url: string }>(
      `/api/admin/orders/${encodeURIComponent(orderId)}/packing-link`,
      {
        method: 'POST',
      },
    ),
  markInquiryReplied: (id: string, status: 'new' | 'replied') =>
    apiJson<{ ok: boolean }>(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  fetchWhatsappHistory: (phone: string) =>
    apiJson<WhatsappHistoryResponse>(`/api/admin/whatsapp?phone=${encodeURIComponent(phone)}`),
  triggerWhatsappStaffSummary: () =>
    apiJson<{
      ok: boolean;
      locked?: boolean;
      mode?: string;
      quota: WhatsappQuotaStatus;
      summaryText: string;
      notificationLogs: NotificationLogRecord[];
    }>('/api/admin/notifications/whatsapp-summary', { method: 'POST' }),
  triggerEodEmailSummary: () =>
    apiJson<{
      ok: boolean;
      mode?: string;
      summary: string;
      recipients: string[];
      error?: string;
      notificationLogs: NotificationLogRecord[];
    }>('/api/admin/notifications/eod-email', { method: 'POST' }),
  resetCatalog: () => apiJson<{ ok: boolean }>('/api/admin/reset', { method: 'POST' }),
};
