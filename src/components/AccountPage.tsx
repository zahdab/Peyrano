import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Gift,
  LogOut,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Truck,
  User,
  Wallet,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useStore } from '../context/StoreContext';
import type { Order, OrderStatus } from '../types';
import { buildWhatsappUrl, formatUsd, formatWeight, tLoc } from '../utils/calculations';
import { getChocolateTypeOption, isSimplifiedBoxItem } from '../utils/chocolateTypes';

const TRACK_STEPS: Array<{ id: OrderStatus; en: string; ar: string }> = [
  { id: 'new', en: 'Received', ar: 'تم الاستلام' },
  { id: 'confirmed', en: 'Confirmed', ar: 'مؤكّد' },
  { id: 'preparing', en: 'Hand-Packing', ar: 'قيد التحضير' },
  { id: 'ready_or_delivering', en: 'On the Way / Ready', ar: 'للتوصيل / جاهز' },
  { id: 'completed', en: 'Delivered', ar: 'مكتمل' },
];

function getStepIndex(status: OrderStatus): number {
  const idx = TRACK_STEPS.findIndex((s) => s.id === status);
  return idx >= 0 ? idx : 0;
}

const GoogleLogoSvg: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const AccountPage: React.FC = () => {
  const {
    data,
    lang,
    currentUser,
    googleSsoEnabled,
    refreshCustomerAuth,
    logoutCustomer,
  } = useStore();
  const isAr = lang === 'ar';
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const ssoParam = searchParams.get('sso');

  // Auth form state
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Signed-in orders state
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Guest tracker state
  const [trackId, setTrackId] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');

  const loadMyOrders = async () => {
    setOrdersLoading(true);
    try {
      const res = await api.fetchMyOrders();
      setMyOrders(res.orders || []);
    } catch {
      setMyOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadMyOrders();
    } else {
      setMyOrders([]);
    }
  }, [currentUser?.id]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authTab === 'register') {
        await api.registerCustomer({ name, email, phone, password });
      } else {
        await api.loginCustomer({ email, password });
      }
      await refreshCustomerAuth();
      setPassword('');
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تسجيل الدخول، يرجى التحقق من البيانات.'
            : 'Unable to sign in. Please verify your details.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleTrackGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackedOrder(null);
    if (!trackId.trim() || !trackPhone.trim()) {
      setTrackError(
        isAr ? 'يرجى إدخال رقم الطلب ورقم الهاتف.' : 'Please enter both your Order ID and Phone number.',
      );
      return;
    }
    setTrackLoading(true);
    try {
      const res = await api.trackGuestOrder(trackId.trim(), trackPhone.trim());
      setTrackedOrder(res.order);
    } catch (err) {
      setTrackError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'لم يتم العثور على طلب مطابق لهذه البيانات.'
            : 'No matching order found for that ID and phone number.',
      );
    } finally {
      setTrackLoading(false);
    }
  };

  const renderOrderCard = (order: Order) => {
    const isCancelled = order.status === 'cancelled';
    const currentIdx = getStepIndex(order.status);

    return (
      <div
        key={order.id}
        className="atelier-card rounded-3xl p-5 sm:p-6 space-y-4 border border-[var(--border-subtle)]"
      >
        {/* Top Summary Row */}
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-2.5 py-0.5 rounded-lg bg-[var(--bg-soft)] font-mono text-xs font-extrabold text-[var(--ink-primary)]"
                dir="ltr"
              >
                {order.id}
              </span>
              {order.paymentMethod === 'whish' ? (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    order.paymentStatus === 'whish_paid'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-[#FFF0F3] text-[#A8163A] border border-[#D61F4B]/30'
                  }`}
                >
                  <Wallet className="w-3 h-3" />
                  <span>
                    {order.paymentStatus === 'whish_paid'
                      ? isAr
                        ? 'ويش موني: مدفوع ✓'
                        : 'Whish Paid ✓'
                      : isAr
                        ? 'ويش موني: قيد التحقق'
                        : 'Whish Verifying'}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--bg-soft)] text-[var(--ink-secondary)]">
                  <Banknote className="w-3 h-3" />
                  <span>
                    {order.fulfillmentMethod === 'pickup'
                      ? isAr
                        ? 'الدفع نقداً في المتجر'
                        : 'Cash at Pickup'
                      : isAr
                        ? 'الدفع عند الاستلام'
                        : 'Pay on Delivery'}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--ink-muted)]" dir="ltr">
              {new Date(order.createdAt).toLocaleString()} · {formatWeight(order.totalWeightGrams, lang)}
            </p>
          </div>

          <div className="text-end">
            {order.placedWithPricesHidden ? (
              <span className="text-xs font-bold text-[var(--accent)]">
                {isAr ? 'تسعير عبر واتساب' : 'WhatsApp Quote'}
              </span>
            ) : (
              <p className="text-lg font-extrabold text-[var(--ink-primary)]" dir="ltr">
                {formatUsd(order.internalEstimateTotalUsd)}
              </p>
            )}
            <p className="text-[11px] text-[var(--ink-muted)] flex items-center justify-end gap-1 mt-0.5">
              <Truck className="w-3 h-3 text-[var(--accent)]" />
              <span>
                {order.fulfillmentMethod === 'pickup'
                  ? isAr
                    ? 'استلام من صالة الطيونة'
                    : 'Tayyouneh Showroom Pickup'
                  : order.customer.area || (isAr ? 'توصيل' : 'Delivery')}
              </span>
            </p>
          </div>
        </div>

        {/* Live 5-Step Status Tracker */}
        {isCancelled ? (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{isAr ? 'تم إلغاء هذا الطلب.' : 'This order has been cancelled.'}</span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {TRACK_STEPS.map((st, idx) => {
                const done = idx <= currentIdx;
                const isCurrent = idx === currentIdx;
                return (
                  <div key={st.id} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        done ? 'bg-[var(--accent)]' : 'bg-[var(--bg-soft)]'
                      } ${isCurrent ? 'ring-2 ring-[var(--accent)]/40' : ''}`}
                    />
                    <div className="flex items-center gap-1">
                      {done ? (
                        <Check className="w-3 h-3 text-[var(--accent)] shrink-0" />
                      ) : (
                        <Clock className="w-3 h-3 text-[var(--ink-muted)] opacity-50 shrink-0" />
                      )}
                      <span
                        className={`text-[10px] sm:text-[11px] leading-tight truncate ${
                          done ? 'font-bold text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {isAr ? st.ar : st.en}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Order Items Breakdown */}
        <div className="space-y-2.5 pt-1">
          {order.items.map((item, idx) =>
            item.type === 'custom_box' ? (() => {
              const simplified = isSimplifiedBoxItem(item);
              const boxChocOpt = getChocolateTypeOption(item.boxChocolateType);
              const boxChocName = item.boxChocolateTypeLabel
                ? tLoc(item.boxChocolateTypeLabel, lang)
                : boxChocOpt
                  ? tLoc(boxChocOpt.name, lang)
                  : '';
              return (
                <div
                  key={item.boxId || idx}
                  className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[var(--ink-primary)] inline-flex flex-wrap items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>
                        {item.boxBuilderName
                          ? tLoc(item.boxBuilderName, lang)
                          : simplified
                            ? isAr
                              ? 'علبة تشكيلة نكهات'
                              : 'Assorted Box'
                            : isAr
                              ? 'علبة خاصة'
                              : 'Custom Box'}{' '}
                        ({formatWeight(item.actualWeightGrams ?? item.targetWeightGrams, lang)}) —{' '}
                        {tLoc(item.packagingNameSnapshot, lang)}
                      </span>
                      {simplified && boxChocName && (
                        <span className="px-2 py-0.5 rounded-full bg-[#180E09] text-[#E5C282] text-[10px] font-extrabold">
                          {boxChocName}
                        </span>
                      )}
                      {item.isMshakkal && (
                        <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#C89B4F] to-[#E5C282] text-[#170D08] text-[10px] font-black">
                          {isAr ? 'مشكّل' : 'Mixed Box'}
                        </span>
                      )}
                      {item.boxQualityTierLabel && (
                        <span className="px-2 py-0.5 rounded-full bg-[#180E09] text-[#E5C282] text-[10px] font-extrabold">
                          {tLoc(item.boxQualityTierLabel, lang)}
                        </span>
                      )}
                    </span>
                    {!order.placedWithPricesHidden && (
                      <span className="font-bold text-[var(--ink-secondary)]" dir="ltr">
                        {formatUsd(item.computedSubtotalUsd)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.flavors.map((f, fIdx) => {
                      if (simplified) {
                        return (
                          <span
                            key={`${f.productId}-${fIdx}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-primary)] font-semibold"
                          >
                            {tLoc(f.nameSnapshot, lang)}
                          </span>
                        );
                      }
                      const chocOpt = getChocolateTypeOption(f.chocolateType);
                      const chocLabel = f.chocolateTypeLabel
                        ? tLoc(f.chocolateTypeLabel, lang)
                        : chocOpt
                          ? tLoc(chocOpt.name, lang)
                          : '';
                      return (
                        <span
                          key={`${f.productId}-${f.chocolateType || fIdx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]"
                        >
                          {chocOpt && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/25 shrink-0"
                              style={{ backgroundColor: chocOpt.swatch }}
                            />
                          )}
                          <span>
                            <strong className="text-[var(--ink-primary)]">
                              {f.pieces ? `${f.pieces} ${isAr ? 'قطعة' : 'pcs'} · ` : ''}
                              {f.grams}g
                            </strong>{' '}
                            {tLoc(f.nameSnapshot, lang)}
                            {chocLabel ? ` · ${chocLabel}` : ''}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })() : (
              <div
                key={`${item.productId}-${idx}`}
                className="p-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
              >
                <span className="font-semibold text-[var(--ink-primary)]">
                  {item.quantity} × {tLoc(item.nameSnapshot, lang)}
                  {item.variant ? ` (${item.variant})` : ''}
                </span>
                {!order.placedWithPricesHidden && (
                  <span className="font-bold" dir="ltr">
                    {formatUsd(item.computedSubtotalUsd)}
                  </span>
                )}
              </div>
            ),
          )}
        </div>

        {/* WhatsApp Support Link */}
        <div className="flex justify-end pt-1">
          <a
            href={buildWhatsappUrl(
              data.settings.whatsappNumber,
              `Hello Peyrano, I'm checking on my order ${order.id}.`,
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{isAr ? 'استفسر عن هذا الطلب عبر واتساب' : 'Ask about this order on WhatsApp'}</span>
          </a>
        </div>
      </div>
    );
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-28 md:pb-16 space-y-8"
    >
      {/* Header */}
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
          <User className="w-3.5 h-3.5" />
          <span>{isAr ? 'حساب عميل بيرانو وتتبع الطلبات' : 'Peyrano Customer Account & Order Tracking'}</span>
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)]">
          {currentUser
            ? isAr
              ? `أهلاً بك، ${currentUser.name}`
              : `Welcome back, ${currentUser.name}`
            : isAr
              ? 'حسابي وتتبع الطلبات'
              : 'My Account & Order History'}
        </h1>
        <p className="text-sm text-[var(--ink-muted)] max-w-2xl">
          {googleSsoEnabled
            ? isAr
              ? 'سجّل الدخول بحساب Google أو البريد الإلكتروني لمتابعة حالة طلباتك مباشرة وحفظ سجل علبتك، أو تتبع أي طلب عبر رقمه.'
              : 'Sign in with Google or email to track live order status and view your full Peyrano history — or look up any order as a guest.'
            : isAr
              ? 'سجّل الدخول ببريدك الإلكتروني لمتابعة حالة طلباتك مباشرة وعرض سجل طلباتك، أو تتبع أي طلب عبر رقمه.'
              : 'Sign in with your email to track live order status and view your full Peyrano history — or look up any order as a guest.'}
        </p>
      </div>

      {/* SSO Callback Notices (Clean customer-facing copy, no internal env var names) */}
      {ssoParam === 'error' && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {isAr
              ? 'تعذر إكمال تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى أو استخدام البريد الإلكتروني.'
              : 'Could not complete Google Sign-In. Please try again or use Email & Password.'}
          </span>
        </div>
      )}

      {currentUser ? (
        /* SIGNED-IN CUSTOMER DASHBOARD */
        <div className="space-y-6">
          <div className="atelier-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  className="w-12 h-12 rounded-full object-cover border border-[var(--border-subtle)]"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] font-display text-lg font-bold flex items-center justify-center">
                  {currentUser.name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-base text-[var(--ink-primary)]">{currentUser.name}</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] text-[var(--accent)]">
                    {currentUser.provider === 'google' ? 'Google SSO ✓' : isAr ? 'حساب بريد إلكتروني' : 'Email Account'}
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5" dir="ltr">
                  {currentUser.email}
                  {currentUser.phone ? ` · ${currentUser.phone}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadMyOrders}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] text-xs font-bold text-[var(--ink-primary)] transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'تحديث الحالة' : 'Refresh Status'}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate(data.settings.catalogOnlyMode ? '/catalog' : '/build-box')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-xs font-bold transition cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>
                  {data.settings.catalogOnlyMode
                    ? isAr
                      ? 'تصفح الكتالوج'
                      : 'Browse Catalogue'
                    : isAr
                      ? 'صمّم علبة جديدة'
                      : 'Build a New Box'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => logoutCustomer()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--border-subtle)] hover:bg-rose-50 hover:text-rose-700 text-xs font-bold transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          </div>

          {/* Orders History List */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--ink-primary)]">
                {isAr ? `طلباتي (${myOrders.length})` : `My Order History (${myOrders.length})`}
              </h2>
            </div>

            {ordersLoading ? (
              <div className="py-12 text-center text-sm text-[var(--ink-muted)]">
                {isAr ? 'جاري تحميل طلباتك...' : 'Loading your orders...'}
              </div>
            ) : myOrders.length === 0 ? (
              <div className="atelier-card rounded-3xl p-12 text-center space-y-3">
                <ShoppingBag className="w-9 h-9 mx-auto text-[var(--accent)] opacity-60" />
                <p className="font-bold text-base text-[var(--ink-primary)]">
                  {isAr ? 'لا توجد طلبات مسجلة في حسابك بعد' : 'No orders linked to your account yet'}
                </p>
                <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
                  {isAr
                    ? 'أي طلب جديد تضعه أثناء تسجيل الدخول (أو بنفس بريدك الإلكتروني) سيظهر هنا تلقائياً مع تتبع مباشر لحالته.'
                    : 'Every order you place while signed in (or with your email address) appears here automatically with live status tracking.'}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(data.settings.catalogOnlyMode ? '/catalog' : '/build-box')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-bold hover:bg-[var(--accent)] hover:text-[#170D08] transition cursor-pointer"
                >
                  <Gift className="w-4 h-4" />
                  <span>
                    {data.settings.catalogOnlyMode
                      ? isAr
                        ? 'تصفح الكتالوج'
                        : 'Browse Catalogue'
                      : isAr
                        ? 'ابدأ تصميم أول علبة'
                        : 'Compose Your First Box'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">{myOrders.map((ord) => renderOrderCard(ord))}</div>
            )}
          </div>
        </div>
      ) : (
        /* SIGNED-OUT: SSO + EMAIL ACCOUNT CREATION + GUEST ORDER TRACKER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sign In / Create Account Card */}
          <div className="lg:col-span-7 atelier-card rounded-3xl p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold text-[var(--ink-primary)]">
                {authTab === 'login'
                  ? isAr
                    ? 'تسجيل الدخول إلى حسابك'
                    : 'Sign In to Your Account'
                  : isAr
                    ? 'إنشاء حساب عميل جديد'
                    : 'Create Your Peyrano Account'}
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                {isAr
                  ? 'احفظ بيانات التوصيل وتابع كل طلباتك بضغطة واحدة.'
                  : 'Save your delivery info and track all your chocolate orders in one place.'}
              </p>
            </div>

            {/* Google SSO Button (Only shown to customers once live OAuth is enabled) */}
            {googleSsoEnabled && (
              <>
                <a
                  href="/api/auth/google"
                  className="w-full py-3 px-4 rounded-2xl bg-[var(--bg-surface)] hover:bg-[var(--bg-soft)] border border-[var(--border-subtle)] text-[var(--ink-primary)] font-bold text-sm flex items-center justify-center gap-2.5 shadow-xs transition"
                >
                  <GoogleLogoSvg />
                  <span>
                    {isAr ? 'المتابعة باستخدام Google' : 'Continue with Google'}
                  </span>
                </a>

                <div className="relative flex items-center justify-center">
                  <div className="border-t border-[var(--border-subtle)] w-full" />
                  <span className="px-3 bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--ink-muted)] whitespace-nowrap">
                    {isAr ? 'أو بالبريد الإلكتروني' : 'or with email'}
                  </span>
                  <div className="border-t border-[var(--border-subtle)] w-full" />
                </div>
              </>
            )}

            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-soft)]">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setAuthError('');
                }}
                className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  authTab === 'login'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-xs'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                {isAr ? 'تسجيل الدخول' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setAuthError('');
                }}
                className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  authTab === 'register'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-xs'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                {isAr ? 'إنشاء حساب' : 'Create Account'}
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authTab === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                      {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isAr ? 'مثال: ريم خوري' : 'e.g. Reem Khoury'}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                      {isAr ? 'رقم الهاتف / واتساب' : 'Phone / WhatsApp'}
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+961 71 ..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'البريد الإلكتروني *' : 'Email Address *'}
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'كلمة المرور * (6 أحرف على الأقل)' : 'Password * (min 6 characters)'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {authError && (
                <p className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] font-bold text-sm transition shadow-sm cursor-pointer disabled:opacity-60"
              >
                {authLoading
                  ? isAr
                    ? 'جاري التحقق...'
                    : 'Please wait...'
                  : authTab === 'login'
                    ? isAr
                      ? 'تسجيل الدخول'
                      : 'Sign In'
                    : isAr
                      ? 'إنشاء الحساب ومتابعة الطلبات'
                      : 'Create Account & Track Orders'}
              </button>
            </form>
          </div>

          {/* Guest Order Lookup Card */}
          <div className="lg:col-span-5 atelier-card rounded-3xl p-6 sm:p-7 space-y-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                <Package className="w-3.5 h-3.5" />
                <span>{isAr ? 'تتبع سريع بدون حساب' : 'Quick Guest Order Tracker'}</span>
              </div>
              <h2 className="font-display text-2xl font-semibold text-[var(--ink-primary)]">
                {isAr ? 'تتبع طلبك برقم الطلب' : 'Track Any Order Live'}
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                {isAr
                  ? 'أدخل رقم الطلب (مثل PEY-...) ورقم الهاتف المستخدم عند الطلب.'
                  : 'Enter your Order ID (e.g. PEY-...) and the phone number used at checkout.'}
              </p>
            </div>

            <form onSubmit={handleTrackGuest} className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'رقم الطلب' : 'Order ID'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={trackId}
                  onChange={(e) => setTrackId(e.target.value)}
                  placeholder="PEY-20261227-1234"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[var(--ink-muted)]">
                  {isAr ? 'رقم الهاتف' : 'Phone Number'}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={trackPhone}
                  onChange={(e) => setTrackPhone(e.target.value)}
                  placeholder="+961 71 ..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {trackError && (
                <p className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {trackError}
                </p>
              )}

              <button
                type="submit"
                disabled={trackLoading}
                className="w-full py-2.5 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--ink-primary)] text-[var(--ink-primary)] hover:text-[var(--bg-surface)] border border-[var(--border-subtle)] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <Search className="w-4 h-4" />
                <span>
                  {trackLoading
                    ? isAr
                      ? 'جاري البحث...'
                      : 'Searching...'
                    : isAr
                      ? 'تتبع حالة الطلب'
                      : 'Check Order Status'}
                </span>
              </button>
            </form>

            {trackedOrder && (
              <div className="pt-2 animate-card-in">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 mb-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isAr ? 'تم العثور على طلبك' : 'Order Found'}</span>
                </div>
                {renderOrderCard(trackedOrder)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
