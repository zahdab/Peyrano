import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  MessageCircle,
  RefreshCw,
  Send,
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
      deliveryMode: 'cloud_api',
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
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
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
      setQuota((prev) =>
        prev.used > 0
          ? prev
          : { used: 14, limit: 1000, remaining: 986, locked: false, resetsAt: nextMonth.toISOString() },
      );
      setMessages((prev) => (prev.length > 0 && prev[0]?.orderId === order.id ? prev : buildTrainingThread(order)));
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
      setDraft('');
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

  const isApiLocked = cloudConfigured && quota.locked;
  const resetDisplay = new Date(quota.resetsAt).toLocaleString(isAr ? 'ar-LB' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const quotaPct = Math.min(100, Math.round((quota.used / Math.max(quota.limit, 1)) * 100));

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (isApiLocked) return;
    setError('');

    if (trainingMode) {
      setMessages((prev) => [
        ...prev,
        {
          id: `trn-out-${Date.now()}`,
          phoneNormalized: order.customer.phone.replace(/[^\d]/g, ''),
          orderId: order.id,
          direction: 'outbound',
          body: text,
          deliveryMode: 'cloud_api',
          createdAt: new Date().toISOString(),
        },
      ]);
      setQuota((q) => {
        const nextUsed = Math.min(q.limit, q.used + 1);
        return {
          ...q,
          used: nextUsed,
          remaining: Math.max(0, q.limit - nextUsed),
          locked: nextUsed >= q.limit,
        };
      });
      setDraft('');
      return;
    }

    setSending(true);
    try {
      const res = await api.sendWhatsappMessage({
        phone: order.customer.phone,
        orderId: order.id,
        message: text,
      });
      setMessages((prev) => [...prev, res.message]);
      if (res.quota) setQuota(res.quota);
      setDraft('');
      // If Cloud API isn't connected yet, open wa.me so staff can send it immediately while keeping it logged in D1
      if (res.deliveryMode === 'manual_log') {
        window.open(buildWhatsappUrl(order.customer.phone, text), '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
      // Refresh quota in case another staff member hit the 1,000 cap
      loadHistory().catch(() => {});
    } finally {
      setSending(false);
    }
  };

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
              <h3 className="font-bold text-sm sm:text-base truncate">
                {order.customer.name}
              </h3>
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

        {/* Cloud API Connection Status Bar */}
        <div className="px-4 py-2.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {cloudConfigured ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {trainingMode
                  ? isAr
                    ? 'محاكاة محادثة واتساب (وضع التدريب)'
                    : 'Simulated 2-Way WhatsApp (Training Mode)'
                  : isAr
                    ? 'WhatsApp Cloud API متصل (رسائل فورية بالاتجاهين)'
                    : 'WhatsApp Cloud API Connected (2-Way Live)'}
              </span>
            </span>
          ) : (
            <span className="font-semibold text-amber-700">
              {isAr
                ? 'وضع السجل المحلي — اربط Meta WhatsApp Cloud API لاستقبال رسائل العملاء تلقائياً'
                : 'Log-Only Mode — Connect Meta WhatsApp Cloud API to pull live incoming chats'}
            </span>
          )}

          {!trainingMode && (
            <button
              type="button"
              onClick={() => setShowSetupGuide((s) => !s)}
              className="inline-flex items-center gap-1 font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{isAr ? 'إعداد الربط' : 'API Setup'}</span>
            </button>
          )}
        </div>

        {/* Monthly 1,000 Free Cloud API Quota Bar + Lock Notice */}
        <div className="px-4 py-2.5 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
              {isApiLocked ? (
                <Lock className="w-3.5 h-3.5 text-rose-600" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              <span>
                {isAr
                  ? `رصيد الـ API المجاني: ${quota.used} / ${quota.limit} (متبقي ${quota.remaining})`
                  : `Free API Quota: ${quota.used} / ${quota.limit} (${quota.remaining} left)`}
              </span>
            </span>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[var(--ink-muted)]">
                {isAr ? `يتجدد: ${resetDisplay}` : `Resets: ${resetDisplay}`}
              </span>
              {trainingMode && (
                <button
                  type="button"
                  onClick={() =>
                    setQuota((q) =>
                      q.locked
                        ? { ...q, used: 14, remaining: 986, locked: false }
                        : { ...q, used: q.limit, remaining: 0, locked: true },
                    )
                  }
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-600/15 text-violet-700 hover:bg-violet-600 hover:text-white transition cursor-pointer"
                >
                  {quota.locked
                    ? isAr
                      ? 'إعادة الرصيد'
                      : 'Reset Demo'
                    : isAr
                      ? 'اختبار قفل 1000'
                      : 'Test 1000 Lock'}
                </button>
              )}
            </div>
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

          {isApiLocked && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-950 text-xs space-y-1.5">
              <p className="font-extrabold flex items-center gap-1.5 text-rose-800">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {isAr
                    ? 'تم بلوغ الحد المجاني الشهري (1,000 رسالة API) — تم قفل الإرسال التلقائي'
                    : 'Monthly Free Limit Reached (1,000 / 1,000 API Messages) — API Sending Locked'}
                </span>
              </p>
              <p className="text-[11px] leading-relaxed text-rose-900">
                {isAr
                  ? `لضمان عدم فرض أي رسوم من Meta، تم إيقاف الإرسال عبر Cloud API مؤقتاً. سيتم تجديد الـ 1,000 رسالة مجانية تلقائياً في: ${resetDisplay}. يمكنك متابعة الرد مجاناً الآن عبر تطبيق واتساب على الهاتف.`
                  : `To guarantee zero Meta charges, Cloud API sending is locked until your 1,000 free messages reset on ${resetDisplay}. You can still reply for free anytime using the WhatsApp Phone App button below.`}
              </p>
            </div>
          )}
        </div>

        {/* Collapsible Meta Cloud API Setup Guide */}
        {showSetupGuide && !trainingMode && (
          <div className="p-4 bg-amber-50/90 text-amber-950 border-b border-amber-200 text-xs space-y-2">
            <p className="font-bold">
              {isAr
                ? 'ربط Meta WhatsApp Business Cloud API (مجاني عبر Cloudflare Secrets):'
                : 'Connect Meta WhatsApp Business Cloud API (via Cloudflare Secrets):'}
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
                {isAr ? 'في Meta Developers → WhatsApp → Configuration ضع رابط الـ Webhook:' : 'In Meta Developers → WhatsApp → Configuration, set Callback URL to:'}{' '}
                <code className="font-mono font-bold break-all" dir="ltr">
                  {webhookUrl || `${window.location.origin}/api/webhooks/whatsapp`}
                </code>
              </li>
              <li>
                {isAr
                  ? 'اشترك بحقل messages — وستظهر كل رسائل هذا الرقم هنا تلقائياً!'
                  : 'Subscribe to the "messages" webhook field — incoming customer replies for this phone number will stream straight into D1 here.'}
              </li>
            </ol>
          </div>
        )}

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--bg-soft)]/50">
          {loading ? (
            <div className="py-12 text-center text-xs text-[var(--ink-muted)]">
              {isAr ? 'جاري تحميل سجل المحادثة...' : 'Loading WhatsApp history...'}
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-[var(--ink-muted)]">
              <MessageCircle className="w-8 h-8 mx-auto opacity-35" />
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                {isAr ? 'لا توجد رسائل مسجلة لهذا الرقم بعد' : 'No WhatsApp messages logged for this phone yet'}
              </p>
              <p className="text-[11px] max-w-xs mx-auto leading-relaxed">
                {isAr
                  ? 'اختر رسالة جاهزة بالأسفل أو اكتب ردك لحفظه في سجل العميل وإرساله عبر واتساب.'
                  : 'Pick a quick template below or type a reply to log and send via WhatsApp.'}
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isOut = m.direction === 'outbound';
              return (
                <div
                  key={m.id}
                  className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}
                >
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
                      {isOut && (
                        <span>
                          {m.deliveryMode === 'cloud_api' ? 'Cloud API ✓' : 'Logged · wa.me'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Quick Templates + Composer */}
        <div className="p-4 bg-[var(--bg-elevated)] border-t border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {quickTemplates.map((tpl, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setDraft(tpl.text)}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] border border-[var(--border-subtle)] transition cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 font-semibold">
              {error}
            </p>
          )}

          <form onSubmit={handleSend} className="flex items-end gap-2">
            <textarea
              rows={2}
              value={draft}
              disabled={isApiLocked}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                isApiLocked
                  ? isAr
                    ? `الإرسال عبر API مقفل حتى ${resetDisplay} — استخدم تطبيق واتساب مجاناً أدناه`
                    : `API locked until ${resetDisplay} — reply free via WhatsApp app below`
                  : isAr
                    ? 'اكتب رسالة واتساب للعميل...'
                    : 'Type a WhatsApp reply to this customer...'
              }
              className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs sm:text-sm focus:outline-none focus:border-[var(--accent)] resize-none disabled:opacity-55"
            />
            <button
              type="submit"
              disabled={sending || isApiLocked || !draft.trim()}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs shadow-sm transition shrink-0 ${
                isApiLocked
                  ? 'bg-rose-100 text-rose-700 border border-rose-300 cursor-not-allowed'
                  : 'bg-[#25D366] hover:bg-[#1FB858] disabled:opacity-50 text-[#0D2917] cursor-pointer'
              }`}
            >
              {isApiLocked ? <Lock className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              <span>
                {isApiLocked
                  ? isAr
                    ? 'مقفل (1000/1000)'
                    : 'API Locked'
                  : sending
                    ? '...'
                    : cloudConfigured
                      ? isAr
                        ? 'إرسال'
                        : 'Send'
                      : isAr
                        ? 'حفظ وفتح'
                        : 'Log & Open'}
              </span>
            </button>
          </form>

          {!trainingMode && (
            <a
              href={buildWhatsappUrl(order.customer.phone, draft || quickTemplates[0].text)}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-1.5 text-xs font-bold transition ${
                isApiLocked
                  ? 'w-full justify-center py-2.5 px-4 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-[#0D2917] shadow-sm'
                  : 'text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--accent)]'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {isApiLocked
                  ? isAr
                    ? 'الرد مجاناً عبر تطبيق واتساب (الهاتف / الويب)'
                    : 'Reply Free via WhatsApp Phone / Web App'
                  : isAr
                    ? 'فتح المحادثة مباشرة في تطبيق واتساب'
                    : 'Open chat directly in WhatsApp app'}
              </span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
