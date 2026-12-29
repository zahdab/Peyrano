import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BellRing,
  CheckCircle2,
  Clock,
  DollarSign,
  Lock,
  Mail,
  MessageCircle,
  Package,
  Scale,
  Send,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { WhatsappQuotaStatus } from '../api/client';
import type {
  Language,
  NotificationLogRecord,
  Order,
  Product,
  StoreSettings,
  Subcategory,
} from '../types';
import { formatUsd, formatWeight, tLoc } from '../utils/calculations';

type Granularity = 'daily' | 'weekly' | 'monthly';

interface AdminAnalyticsDashboardProps {
  orders: Order[];
  products: Product[];
  subcategories: Subcategory[];
  settings: StoreSettings;
  lang: Language;
  trainingMode: boolean;
  whatsappQuota: WhatsappQuotaStatus | null;
  notificationLogs: NotificationLogRecord[];
  onTriggerWhatsappSummary: () => Promise<{ ok: boolean; message: string }>;
  onTriggerEodEmail: () => Promise<{ ok: boolean; message: string }>;
}

interface ChartBucket {
  key: string;
  label: string;
  fullLabel: string;
  revenueUsd: number;
  orderCount: number;
  weightGrams: number;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function getMondayUtc(date: Date): Date {
  const d = startOfUtcDay(date);
  const day = d.getUTCDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d;
}

export const AdminAnalyticsDashboard: React.FC<AdminAnalyticsDashboardProps> = ({
  orders,
  products,
  subcategories,
  settings,
  lang,
  trainingMode,
  whatsappQuota,
  notificationLogs,
  onTriggerWhatsappSummary,
  onTriggerEodEmail,
}) => {
  const isAr = lang === 'ar';
  const [granularity, setGranularity] = useState<Granularity>('daily');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [sendingWa, setSendingWa] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const validOrders = useMemo(() => orders.filter((o) => o.status !== 'cancelled'), [orders]);

  // Build time-series buckets for Daily (14d), Weekly (8w), Monthly (6m)
  const buckets = useMemo<ChartBucket[]>(() => {
    const now = new Date();
    const list: ChartBucket[] = [];
    const map = new Map<string, ChartBucket>();

    if (granularity === 'daily') {
      const today = startOfUtcDay(now);
      for (let i = 13; i >= 0; i--) {
        const d = new Date(today);
        d.setUTCDate(today.getUTCDate() - i);
        const key = d.toISOString().slice(0, 10);
        const bucket: ChartBucket = {
          key,
          label: d.toLocaleDateString(isAr ? 'ar-LB' : 'en-US', { day: 'numeric', month: 'short' }),
          fullLabel: d.toLocaleDateString(isAr ? 'ar-LB' : 'en-US', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }),
          revenueUsd: 0,
          orderCount: 0,
          weightGrams: 0,
        };
        list.push(bucket);
        map.set(key, bucket);
      }

      for (const ord of validOrders) {
        const key = new Date(ord.createdAt).toISOString().slice(0, 10);
        const b = map.get(key);
        if (b) {
          b.revenueUsd += ord.internalEstimateTotalUsd;
          b.orderCount += 1;
          b.weightGrams += ord.totalWeightGrams;
        }
      }
    } else if (granularity === 'weekly') {
      const thisMonday = getMondayUtc(now);
      for (let i = 7; i >= 0; i--) {
        const d = new Date(thisMonday);
        d.setUTCDate(thisMonday.getUTCDate() - i * 7);
        const key = d.toISOString().slice(0, 10);
        const end = new Date(d);
        end.setUTCDate(d.getUTCDate() + 6);
        const bucket: ChartBucket = {
          key,
          label: d.toLocaleDateString(isAr ? 'ar-LB' : 'en-US', { day: 'numeric', month: 'short' }),
          fullLabel: `${d.toLocaleDateString(isAr ? 'ar-LB' : 'en-US', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString(isAr ? 'ar-LB' : 'en-US', { day: 'numeric', month: 'short' })}`,
          revenueUsd: 0,
          orderCount: 0,
          weightGrams: 0,
        };
        list.push(bucket);
        map.set(key, bucket);
      }

      for (const ord of validOrders) {
        const mondayKey = getMondayUtc(new Date(ord.createdAt)).toISOString().slice(0, 10);
        const b = map.get(mondayKey);
        if (b) {
          b.revenueUsd += ord.internalEstimateTotalUsd;
          b.orderCount += 1;
          b.weightGrams += ord.totalWeightGrams;
        }
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
        const key = d.toISOString().slice(0, 7);
        const bucket: ChartBucket = {
          key,
          label: d.toLocaleDateString(isAr ? 'ar-LB' : 'en-US', { month: 'short' }),
          fullLabel: d.toLocaleDateString(isAr ? 'ar-LB' : 'en-US', { month: 'long', year: 'numeric' }),
          revenueUsd: 0,
          orderCount: 0,
          weightGrams: 0,
        };
        list.push(bucket);
        map.set(key, bucket);
      }

      for (const ord of validOrders) {
        const monthKey = new Date(ord.createdAt).toISOString().slice(0, 7);
        const b = map.get(monthKey);
        if (b) {
          b.revenueUsd += ord.internalEstimateTotalUsd;
          b.orderCount += 1;
          b.weightGrams += ord.totalWeightGrams;
        }
      }
    }

    return list.map((b) => ({
      ...b,
      revenueUsd: Math.round(b.revenueUsd * 100) / 100,
    }));
  }, [validOrders, granularity, isAr]);

  const periodTotals = useMemo(() => {
    const revenue = buckets.reduce((s, b) => s + b.revenueUsd, 0);
    const count = buckets.reduce((s, b) => s + b.orderCount, 0);
    const grams = buckets.reduce((s, b) => s + b.weightGrams, 0);
    const avg = count > 0 ? revenue / count : 0;
    const allTimeRevenue = validOrders.reduce((s, o) => s + o.internalEstimateTotalUsd, 0);
    return {
      revenue: Math.round(revenue * 100) / 100,
      count,
      grams,
      avg: Math.round(avg * 100) / 100,
      allTimeRevenue: Math.round(allTimeRevenue * 100) / 100,
    };
  }, [buckets, validOrders]);

  const paymentSplit = useMemo(() => {
    let whishPaid = 0;
    let whishPending = 0;
    let cod = 0;
    for (const o of validOrders) {
      if (o.paymentMethod === 'whish') {
        if (o.paymentStatus === 'whish_paid') whishPaid += o.internalEstimateTotalUsd;
        else whishPending += o.internalEstimateTotalUsd;
      } else {
        cod += o.internalEstimateTotalUsd;
      }
    }
    const total = Math.max(whishPaid + whishPending + cod, 0.01);
    return {
      whishPaid: Math.round(whishPaid * 100) / 100,
      whishPending: Math.round(whishPending * 100) / 100,
      cod: Math.round(cod * 100) / 100,
      whishPaidPct: Math.round((whishPaid / total) * 100),
      whishPendingPct: Math.round((whishPending / total) * 100),
      codPct: Math.round((cod / total) * 100),
    };
  }, [validOrders]);

  const topItems = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const subMap = new Map(subcategories.map((s) => [s.id, s]));
    const totals = new Map<
      string,
      { id: string; nameEn: string; nameAr: string; subName: string; grams: number; revenue: number; orders: number }
    >();

    for (const ord of validOrders) {
      for (const item of ord.items) {
        if (item.type === 'custom_box') {
          for (const f of item.flavors) {
            const prod = productMap.get(f.productId);
            const sub = prod ? subMap.get(prod.subcategoryId) : undefined;
            const prev = totals.get(f.productId) || {
              id: f.productId,
              nameEn: f.nameSnapshot.en,
              nameAr: f.nameSnapshot.ar,
              subName: sub ? tLoc(sub.name, lang) : '',
              grams: 0,
              revenue: 0,
              orders: 0,
            };
            prev.grams += f.grams;
            prev.revenue += (f.grams / 100) * f.unitPricePer100g;
            prev.orders += 1;
            totals.set(f.productId, prev);
          }
        } else {
          const prod = productMap.get(item.productId);
          const sub = prod ? subMap.get(prod.subcategoryId) : undefined;
          const prev = totals.get(item.productId) || {
            id: item.productId,
            nameEn: item.nameSnapshot.en,
            nameAr: item.nameSnapshot.ar,
            subName: sub ? tLoc(sub.name, lang) : '',
            grams: 0,
            revenue: 0,
            orders: 0,
          };
          prev.grams += item.unitWeightGrams * item.quantity;
          prev.revenue += item.computedSubtotalUsd;
          prev.orders += item.quantity;
          totals.set(item.productId, prev);
        }
      }
    }

    return Array.from(totals.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [validOrders, products, subcategories, lang]);

  const maxRevenue = Math.max(...buckets.map((b) => b.revenueUsd), 10);
  const activeBucket = hoveredIdx !== null ? buckets[hoveredIdx] : buckets[buckets.length - 1];

  const quota = whatsappQuota || {
    used: 0,
    limit: 1000,
    remaining: 1000,
    locked: false,
    resetsAt: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString(),
  };
  const quotaPct = Math.min(100, Math.round((quota.used / Math.max(quota.limit, 1)) * 100));
  const quotaResetStr = new Date(quota.resetsAt).toLocaleString(isAr ? 'ar-LB' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const handleRunWhatsappSummary = async () => {
    setSendingWa(true);
    setActionFeedback(null);
    try {
      const res = await onTriggerWhatsappSummary();
      setActionFeedback({ ok: res.ok, text: res.message });
    } finally {
      setSendingWa(false);
    }
  };

  const handleRunEodEmail = async () => {
    setSendingEmail(true);
    setActionFeedback(null);
    try {
      const res = await onTriggerEodEmail();
      setActionFeedback({ ok: res.ok, text: res.message });
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Granularity Switcher */}
      <div className="atelier-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>
              {trainingMode
                ? isAr
                  ? 'تحليلات بيانات التدريب'
                  : 'Training Sandbox Analytics'
                : isAr
                  ? 'لوحة الأداء والمبيعات (Cloudflare D1)'
                  : 'Sales & Performance Dashboard (Live D1)'}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
            {isAr ? 'تقارير المبيعات اليومية والأسبوعية والشهرية' : 'Daily, Weekly & Monthly Performance'}
          </h2>
        </div>

        <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--bg-soft)] border border-[var(--border-subtle)] self-start md:self-auto">
          {(
            [
              { id: 'daily', ar: 'يومي (14 يوم)', en: 'Daily (14d)' },
              { id: 'weekly', ar: 'أسبوعي (8 أسابيع)', en: 'Weekly (8w)' },
              { id: 'monthly', ar: 'شهري (6 أشهر)', en: 'Monthly (6m)' },
            ] as Array<{ id: Granularity; ar: string; en: string }>
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setGranularity(g.id);
                setHoveredIdx(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                granularity === g.id
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {isAr ? g.ar : g.en}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="atelier-card rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--ink-muted)]">
              {isAr ? 'مبيعات الفترة' : 'Period Revenue'}
            </span>
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[var(--ink-primary)]" dir="ltr">
            {formatUsd(periodTotals.revenue)}
          </p>
          <p className="text-[11px] text-[var(--ink-muted)]">
            {isAr ? 'الإجمالي الكلي: ' : 'All-time: '}
            <strong dir="ltr">{formatUsd(periodTotals.allTimeRevenue)}</strong>
          </p>
        </div>

        <div className="atelier-card rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--ink-muted)]">
              {isAr ? 'عدد الطلبات' : 'Orders in Period'}
            </span>
            <span className="p-2 rounded-xl bg-sky-100 text-sky-700">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[var(--ink-primary)]">{periodTotals.count}</p>
          <p className="text-[11px] text-[var(--ink-muted)]">
            {isAr
              ? `إجمالي السجل: ${validOrders.length} طلب فعّال`
              : `${validOrders.length} active total orders`}
          </p>
        </div>

        <div className="atelier-card rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--ink-muted)]">
              {isAr ? 'متوسط قيمة الطلب' : 'Avg. Order Value'}
            </span>
            <span className="p-2 rounded-xl bg-amber-100 text-amber-800">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[var(--ink-primary)]" dir="ltr">
            {formatUsd(periodTotals.avg)}
          </p>
          <p className="text-[11px] text-[var(--ink-muted)]">
            {isAr ? 'لكل طلب غير ملغى' : 'Per non-cancelled order'}
          </p>
        </div>

        <div className="atelier-card rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--ink-muted)]">
              {isAr ? 'كمية الشوكولا المباعة' : 'Chocolate Volume'}
            </span>
            <span className="p-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Scale className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-[var(--ink-primary)]">
            {formatWeight(periodTotals.grams, lang)}
          </p>
          <p className="text-[11px] text-[var(--ink-muted)]">
            {isAr ? 'وزن حقيقي للعلب والألواح' : 'Actual packed box & bar weight'}
          </p>
        </div>
      </div>

      {/* Main Revenue Chart + Payment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Responsive SVG Revenue Bar Chart */}
        <div className="lg:col-span-8 atelier-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-[var(--ink-primary)]">
                {isAr ? 'تطور المبيعات ($)' : 'Revenue Trend (USD)'}
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                {isAr ? 'مرّر أو اضغط على أي عمود لعرض التفاصيل' : 'Hover or tap any bar for exact period details'}
              </p>
            </div>
            {activeBucket && (
              <div className="px-3.5 py-2 rounded-2xl bg-[var(--bg-soft)] border border-[var(--border-subtle)] text-xs flex flex-wrap items-center gap-3">
                <span className="font-bold text-[var(--ink-primary)]">{activeBucket.fullLabel}</span>
                <span className="font-extrabold text-emerald-700" dir="ltr">
                  {formatUsd(activeBucket.revenueUsd)}
                </span>
                <span className="text-[var(--ink-muted)]">
                  {activeBucket.orderCount} {isAr ? 'طلب' : 'ord'} · {formatWeight(activeBucket.weightGrams, lang)}
                </span>
              </div>
            )}
          </div>

          <div className="w-full overflow-x-auto pt-2">
            <div className="min-w-[460px] h-56 flex items-end gap-2 sm:gap-3 px-2 pb-2 border-b border-[var(--border-subtle)]">
              {buckets.map((b, idx) => {
                const heightPct = Math.max(4, Math.round((b.revenueUsd / maxRevenue) * 100));
                const isSelected = hoveredIdx === idx || (hoveredIdx === null && idx === buckets.length - 1);
                return (
                  <button
                    key={b.key}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer"
                  >
                    <span
                      className={`text-[10px] font-bold transition ${
                        isSelected ? 'text-[var(--ink-primary)] opacity-100' : 'text-[var(--ink-muted)] opacity-70 group-hover:opacity-100'
                      }`}
                      dir="ltr"
                    >
                      {b.revenueUsd > 0 ? `$${Math.round(b.revenueUsd)}` : '—'}
                    </span>
                    <div className="w-full max-w-[38px] h-40 flex items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-xl transition-all duration-300 ${
                          b.revenueUsd === 0
                            ? 'bg-[var(--bg-soft)]'
                            : isSelected
                              ? 'bg-[var(--accent)] shadow-md'
                              : 'bg-[var(--ink-primary)]/75 group-hover:bg-[var(--accent)]'
                        }`}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-[var(--ink-muted)] truncate max-w-full">
                      {b.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Whish vs Pay on Delivery Split + Top Items */}
        <div className="lg:col-span-4 space-y-5">
          <div className="atelier-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#D61F4B]" />
              <h3 className="font-bold text-sm text-[var(--ink-primary)]">
                {isAr ? 'توزيع طرق الدفع' : 'Payment Channel Mix'}
              </h3>
            </div>

            <div className="w-full h-3 rounded-full overflow-hidden flex bg-[var(--bg-soft)]">
              <div style={{ width: `${paymentSplit.whishPaidPct}%` }} className="bg-emerald-600 h-full" />
              <div style={{ width: `${paymentSplit.whishPendingPct}%` }} className="bg-[#D61F4B] h-full" />
              <div style={{ width: `${paymentSplit.codPct}%` }} className="bg-amber-500 h-full" />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  {isAr ? 'ويش مدفوع' : 'Whish Paid'}
                </span>
                <strong dir="ltr">
                  {formatUsd(paymentSplit.whishPaid)} ({paymentSplit.whishPaidPct}%)
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D61F4B]" />
                  {isAr ? 'ويش بانتظار التحقق' : 'Whish Pending'}
                </span>
                <strong dir="ltr">
                  {formatUsd(paymentSplit.whishPending)} ({paymentSplit.whishPendingPct}%)
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  {isAr ? 'الدفع عند الاستلام' : 'Pay on Delivery'}
                </span>
                <strong dir="ltr">
                  {formatUsd(paymentSplit.cod)} ({paymentSplit.codPct}%)
                </strong>
              </div>
            </div>
          </div>

          <div className="atelier-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="font-bold text-sm text-[var(--ink-primary)]">
                {isAr ? 'الأصناف الأكثر طلباً' : 'Top-Selling Creations'}
              </h3>
            </div>
            {topItems.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-3">
                {isAr ? 'لا توجد بيانات مبيعات كافية بعد.' : 'No sales items recorded yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {topItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[var(--border-subtle)] last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--ink-primary)] truncate">
                        {idx + 1}. {isAr ? item.nameAr : item.nameEn}
                      </p>
                      <p className="text-[10px] text-[var(--ink-muted)] truncate">
                        {formatWeight(item.grams, lang)}
                        {item.subName ? ` · ${item.subName}` : ''}
                      </p>
                    </div>
                    <span className="font-extrabold text-[var(--accent)] shrink-0" dir="ltr">
                      {formatUsd(item.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AUTOMATED STAFF SUMMARIES & EMAIL NOTIFICATION HUB */}
      <div className="atelier-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
              <BellRing className="w-3.5 h-3.5" />
              <span>{isAr ? 'التقارير التلقائية للموظفين والإدارة' : 'Automated Staff & Email Summaries'}</span>
            </div>
            <h3 className="text-lg font-bold text-[var(--ink-primary)]">
              {isAr
                ? `ملخصات واتساب الدورية (ضمن 1,000 رسالة مجانية) وتقرير نهاية اليوم إلى ${settings.notificationEmail || 'peyrano.orders@gmail.com'}`
                : `Periodic Staff WhatsApp Digests & End-of-Day Email (${settings.notificationEmail || 'peyrano.orders@gmail.com'})`}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={trainingMode || sendingWa || quota.locked}
              onClick={handleRunWhatsappSummary}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#123524] hover:bg-[#1B4F36] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              {quota.locked ? <Lock className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />}
              <span>
                {sendingWa
                  ? isAr
                    ? 'جاري الإرسال...'
                    : 'Sending...'
                  : isAr
                    ? 'إرسال ملخص واتساب للموظفين الآن'
                    : 'Send Staff WhatsApp Summary Now'}
              </span>
            </button>

            <button
              type="button"
              disabled={trainingMode || sendingEmail}
              onClick={handleRunEodEmail}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--ink-primary)] hover:bg-[var(--accent)] text-[var(--bg-surface)] hover:text-[#170D08] text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {sendingEmail
                  ? isAr
                    ? 'جاري الإرسال...'
                    : 'Sending...'
                  : isAr
                    ? 'إرسال تقرير نهاية اليوم بالبريد الآن'
                    : `Send EOD Email (${settings.notificationEmail || 'peyrano.orders@gmail.com'})`}
              </span>
            </button>
          </div>
        </div>

        {actionFeedback && (
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 ${
              actionFeedback.ok
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border border-amber-200 text-amber-950'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* WhatsApp Free Quota Tracker */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-[#25D366]" />
                <span>
                  {isAr ? 'رصيد واتساب Cloud API المجاني' : 'Free WhatsApp Cloud API Quota'}
                </span>
              </span>
              <span className="font-extrabold" dir="ltr">
                {quota.used} / {quota.limit}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--bg-soft)] overflow-hidden">
              <div
                style={{ width: `${quotaPct}%` }}
                className={`h-full rounded-full ${
                  quota.locked ? 'bg-rose-600' : quotaPct >= 85 ? 'bg-amber-500' : 'bg-emerald-600'
                }`}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
              <span>
                {isAr
                  ? `كل ${settings.whatsappSummaryIntervalHours || 4} ساعات إلى ${(settings.staffWhatsappNumbers || []).length} رقم`
                  : `Every ${settings.whatsappSummaryIntervalHours || 4}h to ${(settings.staffWhatsappNumbers || []).length} staff number(s)`}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {isAr ? `يتجدد: ${quotaResetStr}` : `Resets: ${quotaResetStr}`}
              </span>
            </div>
          </div>

          {/* Email Notification Summary */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-[var(--accent)]" />
                <span>{isAr ? 'إشعارات البريد الإلكتروني وتقرير نهاية اليوم' : 'Order & End-of-Day Email Alerts'}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                {settings.eodSummaryEnabled !== false ? (isAr ? 'مفعّل' : 'Active') : isAr ? 'متوقف' : 'Paused'}
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              {isAr
                ? `يتم إرسال إشعار فوري لكل طلب جديد + ملخص نهاية اليوم الساعة ${settings.eodSummaryHourBeirut ?? 21}:00 بتوقيت بيروت إلى:`
                : `Instant alert on every new order + daily End-of-Day digest at ${settings.eodSummaryHourBeirut ?? 21}:00 Beirut time to:`}{' '}
              <strong dir="ltr">{settings.notificationEmail || 'peyrano.orders@gmail.com'}</strong>
            </p>
          </div>
        </div>

        {/* Recent Notification Delivery Log */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
            {isAr ? 'سجل الإشعارات والتقارير المرسلة' : 'Recent Notification Delivery Log'}
          </h4>
          {notificationLogs.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              {isAr
                ? 'لم يتم تسجيل إشعارات بعد. اضغط على أحد أزرار الإرسال أعلاه لاختبار الملخص فوراً.'
                : 'No notifications logged yet. Click either trigger button above to test a live summary.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {notificationLogs.slice(0, 12).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-soft)] text-[var(--ink-primary)] uppercase">
                        {log.channel}
                      </span>
                      <span className="font-bold text-[var(--ink-primary)]">{log.kind}</span>
                      <span className="text-[var(--ink-muted)] font-mono text-[11px]" dir="ltr">
                        {log.recipient}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-secondary)] line-clamp-1">{log.summary}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        log.status === 'sent'
                          ? 'bg-emerald-100 text-emerald-800'
                          : log.status === 'locked' || log.status === 'failed'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="text-[10px] text-[var(--ink-muted)]" dir="ltr">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
