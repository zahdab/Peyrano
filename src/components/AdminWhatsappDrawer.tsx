import React, { useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  MessageCircle,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { api, type WhatsappMessageRecord, type WhatsappQuotaStatus } from '../api/client';
import type { Language, Order } from '../types';
import { buildWhatsappUrl, formatUsd, formatWeight } from '../utils/calculations';

interface AdminWhatsappDrawerProps {
  order: Order | null;
  lang: Language;
  trainingMode: boolean;
  onClose: () => void;
}

function buildTrainingThread(order: Order): WhatsappMessageRecord[] {
  const baseTime = new Date(order.createdAt).getTime();
  return [
    {
      id: `trn-wa-1-${order.id}`,
      phoneNormalized: order.customer.phone.replace(/[^\d]/g, ''),
      orderId: order.id,
      direction: 'inbound',
      body:
        order.paymentMethod === 'whish'
          ? `مرحباً بيرانو، سجلت الطلب رقم ${order.id} وحوّلت المبلغ عبر ويش موني${order.whishReference ? ` (${order.whishReference})` : ''}. هل وصل التحويل؟`
          : `مرحباً بيرانو، بخصوص الطلب رقم ${order.id}، متى تقريباً بيوصل التوصيل؟`,
      deliveryMode: 'cloud_api',
      createdAt: new Date(baseTime + 90_000).toISOString(),
    },
    {
      id: `trn-wa-2-${order.id}`,
      phoneNormalized: order.customer.phone.replace(/[^\d]/g, ''),
      orderId: order.id,
      direction: 'outbound',
      body: `أهلاً بك ${order.customer.name}! استلمنا طلبك رقم ${order.id} وسنقوم بتأكيده ومباشرة التحضير حالاً.`,
      deliveryMode: 'manual_log',
      createdAt: new Date(baseTime + 210_000).toISOString(),
    },
  ];
}

export const AdminWhatsappDrawer: React.FC<AdminWhatsappDrawerProps> = ({
  order,
  lang,
  trainingMode,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const [messages, setMessages] = useState<WhatsappMessageRecord[]>([]);
  const [cloudConfigured, setCloudConfigured] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [quota, setQuota] = useState<WhatsappQuotaStatus>(() => {
    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
    return {
      used: 0,
      limit: 1000,
      remaining: 1000,
      locked: false,
      resetsAt: nextMonth.toISOString(),
    };
  });
  const [loading, setLoading] = useState(false);
  const [selectedTemplateIdx, setSelectedTemplateIdx] = useState(0);
  const [error, setError] = useState('');
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  const loadHistory = async () => {
    if (!order) return;
    setError('');
    if (trainingMode) {
      const now = new Date();
      const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
      setCloudConfigured(true);
      setWebhookUrl(`${window.location.origin}/api/webhooks/whatsapp`);
      setQuota({
        used: 24,
        limit: 1000,
        remaining: 976,
        locked: false,
        resetsAt: nextMonth.toISOString(),
      });
      setMessages(buildTrainingThread(order));
      return;
    }
    setLoading(true);
    try {
      const res = await api.fetchWhatsappHistory(order.customer.phone);
      setMessages(res.messages || []);
      setCloudConfigured(res.cloudApiConfigured);
      setWebhookUrl(res.webhookUrl);
      if (res.quota) setQuota(res.quota);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load WhatsApp history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (order) {
      setSelectedTemplateIdx(0);
      setMessages([]);
      loadHistory();
    }
  }, [order?.id, trainingMode]);

  if (!order) return null;

  const quickTemplates = [
    {
      label: isAr ? 'تأكيد الطلب والمجموع' : 'Confirm Order & Total',
      text: isAr
        ? `مرحباً ${order.customer.name}، من مصنع بيرانو للشوكولا بخصوص طلبك رقم ${order.id} (${formatWeight(order.totalWeightGrams, 'ar')}): الإجمالي هو ${formatUsd(order.internalEstimateTotalUsd)}.`
        : `Hello ${order.customer.name}, from Peyrano Chocolate Factory regarding order ${order.id} (${formatWeight(order.totalWeightGrams, 'en')}): total is ${formatUsd(order.internalEstimateTotalUsd)}.`,
    },
    {
      label: isAr ? 'تأكيد استلام ويش ✓' : 'Confirm Whish Paid',
      text: isAr
        ? `شكراً ${order.customer.name}! تم تأكيد استلام تحويل ويش موني لطلبك رقم ${order.id}، وبدأنا التحضير.`
        : `Thank you ${order.customer.name}! Your Whish Money payment for order ${order.id} is confirmed and we are preparing your chocolates.`,
    },
    {
      label: isAr ? 'جاهز للتوصيل / الاستلام' : 'Ready / Out for Delivery',
      text:
        order.fulfillmentMethod === 'pickup'
          ? isAr
            ? `طلبك رقم ${order.id} جاهز للاستلام الآن من صالة عرض بيرانو في الطيونة، بيروت.`
            : `Your Peyrano order ${order.id} is ready for pickup at our Tayyouneh, Beirut showroom.`
          : isAr
            ? `طلبك رقم ${order.id} أصبح مع المندوب وفي طريقه إليك الآن!`
            : `Your Peyrano order ${order.id} is out for delivery and on its way to you now!`,
    },
  ];

  const activeTemplate = quickTemplates[selectedTemplateIdx] || quickTemplates[0];
  const resetDisplay = new Date(quota.resetsAt).toLocaleString(isAr ? 'ar-LB' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const quotaPct = Math.min(100, Math.round((quota.used / Math.max(quota.limit, 1)) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl border-s border-[var(--border-subtle)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#123524] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#25D366] shrink-0" />
              <h3 className="font-bold text-sm sm:text-base truncate">{order.customer.name}</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-emerald-100">
                {isAr ? 'سجل للقراءة فقط' : 'Read-Only History'}
              </span>
              {trainingMode && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500 text-white">
                  PRACTICE
                </span>
              )}
            </div>
            <p className="text-[11px] text-emerald-100/85 mt-0.5" dir="ltr">
              {order.customer.phone} · {order.id}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadHistory}
              title={isAr ? 'تحديث المحادثة' : 'Refresh history'}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close WhatsApp history"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Webhook Status Bar */}
        <div className="px-4 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {cloudConfigured ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {trainingMode
                  ? isAr
                    ? 'سجل واتساب الوارد (وضع التدريب)'
                    : 'Incoming WhatsApp Log (Training Mode)'
                  : isAr
                    ? 'Meta Webhook متصل — يتم تسجيل رسائل العملاء الواردة تلقائياً'
                    : 'Meta Webhook Connected — Customer messages archived automatically'}
              </span>
            </span>
          ) : (
            <span className="font-semibold text-amber-700">
              {isAr
                ? 'سجل المحادثات — اربط Meta Webhook لاستقبال رسائل العملاء تلقائياً'
                : 'Chat Archive — Connect Meta Webhook to stream customer messages here'}
            </span>
          )}

          {!trainingMode && (
            <button
              type="button"
              onClick={() => setShowSetupGuide((s) => !s)}
              className="inline-flex items-center gap-1 font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{isAr ? 'إعداد الربط' : 'Webhook Setup'}</span>
            </button>
          )}
        </div>

        {/* Quota Reservation Notice: 1,000 Free Cloud API Messages Reserved for Staff Periodic Summaries */}
        <div className="px-4 py-3 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] space-y-2">
          <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-950 text-[11px] leading-relaxed flex items-start gap-2">
            <BellRing className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-900">
                {isAr
                  ? 'الإرسال المباشر عبر Cloud API متوقف — مخصّص لملخصات الفريق الدورية'
                  : 'Direct Cloud API Chat Disabled — Quota Reserved for Staff Summaries'}
              </p>
              <p className="mt-0.5">
                {isAr
                  ? 'تُستخدم الـ 1,000 رسالة مجانية شهرياً حصراً لإرسال ملخصات الطلبات الدورية للموظفين (الطلبات الجديدة، بانتظار التحضير، وتحقق ويش). للرد على العميل مجاناً استخدم زر «فتح في تطبيق واتساب» بالأسفل.'
                  : 'Your 1,000 free monthly Cloud API messages are reserved exclusively for automated staff order summaries (pending orders & Whish verifications). To reply to customers for free, open WhatsApp directly below.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
              {quota.locked ? (
                <Lock className="w-3.5 h-3.5 text-rose-600" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              <span>
                {isAr
                  ? `رصيد ملخصات الفريق (API): ${quota.used} / ${quota.limit} (متبقي ${quota.remaining})`
                  : `Staff Summary API Quota: ${quota.used} / ${quota.limit} (${quota.remaining} left)`}
              </span>
            </span>
            <span className="text-[10px] text-[var(--ink-muted)]">
              {isAr ? `يتجدد: ${resetDisplay}` : `Resets: ${resetDisplay}`}
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[var(--bg-soft)] overflow-hidden">
            <div
              style={{ width: `${quotaPct}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                quota.locked
                  ? 'bg-rose-600'
                  : quotaPct >= 85
                    ? 'bg-amber-500'
                    : 'bg-emerald-600'
              }`}
            />
          </div>
        </div>

        {/* Collapsible Meta Cloud API Setup Guide */}
        {showSetupGuide && !trainingMode && (
          <div className="p-4 bg-sky-50/90 text-sky-950 border-b border-sky-200 text-xs space-y-2">
            <p className="font-bold">
              {isAr
                ? 'ربط Meta WhatsApp Business Cloud API (للملخصات الدورية وسجل الرسائل الواردة):'
                : 'Connect Meta WhatsApp Cloud API (Incoming Archive + Staff Summaries):'}
            </p>
            <ol className="list-decimal ps-4 space-y-1 text-[11px] leading-relaxed">
              <li>
                {isAr
                  ? 'أضف هذه الأسرار الثلاثة في Cloudflare Worker → Settings → Variables & Secrets:'
                  : 'Add these 3 secrets in Cloudflare Worker → Settings → Variables & Secrets:'}{' '}
                <code className="font-mono font-bold">WHATSAPP_ACCESS_TOKEN</code>,{' '}
                <code className="font-mono font-bold">WHATSAPP_PHONE_NUMBER_ID</code>,{' '}
                <code className="font-mono font-bold">WHATSAPP_WEBHOOK_VERIFY_TOKEN</code>.
              </li>
              <li>
                {isAr
                  ? 'في Meta Developers → WhatsApp → Configuration ضع رابط الـ Webhook:'
                  : 'In Meta Developers → WhatsApp → Configuration, set Callback URL to:'}{' '}
                <code className="font-mono font-bold break-all" dir="ltr">
                  {webhookUrl || `${window.location.origin}/api/webhooks/whatsapp`}
                </code>
              </li>
              <li>
                {isAr
                  ? 'اشترك بحقل messages — وستظهر كل رسائل هذا العميل الواردة هنا تلقائياً للقراءة فقط.'
                  : 'Subscribe to the "messages" webhook field — incoming customer replies archive automatically here.'}
              </li>
            </ol>
          </div>
        )}

        {/* Read-Only Messages Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--bg-soft)]/50">
          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 font-semibold">
              {error}
            </p>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-[var(--ink-muted)]">
              {isAr ? 'جاري تحميل سجل المحادثة...' : 'Loading WhatsApp history...'}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-[var(--ink-muted)]">
              <MessageCircle className="w-8 h-8 mx-auto opacity-35" />
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                {isAr ? 'لا توجد رسائل مسجلة لهذا الرقم بعد' : 'No WhatsApp messages recorded for this phone yet'}
              </p>
              <p className="text-[11px] max-w-xs mx-auto leading-relaxed">
                {isAr
                  ? 'ستظهر هنا رسائل العميل الواردة تلقائياً عبر Webhook. للرد المجاني الفوري استخدم تطبيق واتساب بالأسفل.'
                  : 'Incoming customer messages appear here automatically via Webhook. Use the free WhatsApp app button below to message this customer.'}
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isOut = m.direction === 'outbound';
              return (
                <div key={m.id} className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 shadow-xs ${
                      isOut
                        ? 'bg-[#175B3A] text-white rounded-ee-sm'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] border border-[var(--border-subtle)] rounded-es-sm'
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                    <div
                      className={`flex items-center justify-between gap-3 text-[10px] ${
                        isOut ? 'text-emerald-100/75' : 'text-[var(--ink-muted)]'
                      }`}
                      dir="ltr"
                    >
                      <span>{new Date(m.createdAt).toLocaleString()}</span>
                      <span>{isOut ? 'Outbound' : 'Customer'}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer: Free WhatsApp Phone / Web App Launcher with Ready Templates */}
        <div className="p-4 bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] space-y-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-[var(--ink-muted)]">
              {isAr
                ? 'اختر رسالة جاهزة للفتح المجاني في تطبيق واتساب (بدون استهلاك API):'
                : 'Choose a quick message to open free in WhatsApp App (zero API usage):'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {quickTemplates.map((tpl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedTemplateIdx(i)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                    selectedTemplateIdx === i
                      ? 'bg-[#123524] text-white border-[#123524]'
                      : 'bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] border-[var(--border-subtle)]'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--ink-secondary)] leading-relaxed">
            {activeTemplate.text}
          </div>

          <a
            href={buildWhatsappUrl(order.customer.phone, activeTemplate.text)}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3 px-4 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition"
          >
            <ExternalLink className="w-4 h-4" />
            <span>
              {isAr
                ? 'فتح والرد مجاناً عبر تطبيق واتساب (الهاتف / الويب)'
                : 'Open & Reply Free in WhatsApp App (Phone / Web)'}
            </span>
          </a>
        </div>
      </div>
    </div>
  );
};
