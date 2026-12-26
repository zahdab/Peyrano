import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { api } from '../api/client';
import { buildWhatsappUrl } from '../utils/calculations';
import { Reveal } from './Reveal';

const TOPICS = [
  { id: 'general', en: 'General Question', ar: 'استفسار عام' },
  { id: 'events', en: 'Weddings & Events', ar: 'أعراس ومناسبات' },
  { id: 'wholesale', en: 'Wholesale / Private Label', ar: 'جملة وتصنيع خاص' },
  { id: 'order', en: 'Custom Order Support', ar: 'دعم طلب خاص' },
];

const FAQS = [
  {
    qEn: 'How does the 100g Custom Box Builder work?',
    qAr: 'كيف يعمل مصمم العلب بوحدات 100 غرام؟',
    aEn: 'Choose any weight from 0.5 kg up to 10,000 kg, then mix flavors from Belgian Chocolate, Malban, Marzipan, Dates, and more in exact 100g increments. Your total updates automatically by tier.',
    aAr: 'اختر أي وزن من 0.5 كغ حتى 10,000 كغ، ثم وزّع نكهاتك المفضلة من البلجيكي والملبن والمرصبان والتمور بوحدات 100غ دقيقة، ويُحسب السعر تلقائياً لكل صنف.',
  },
  {
    qEn: 'Can I pay using Whish Money or Cash on Delivery?',
    qAr: 'هل يمكنني الدفع عبر ويش موني أو عند الاستلام؟',
    aEn: 'Yes! At checkout you can pay instantly via Whish Money (with reference & optional receipt screenshot) or choose Pay on Delivery / Cash at our Tayyouneh showroom.',
    aAr: 'نعم! يمكنك الدفع فوراً عبر ويش موني (مع إدخال رقم العملية أو إرفاق الإيصال) أو اختيار الدفع نقداً عند الاستلام أو في صالة العرض بالطيونة.',
  },
  {
    qEn: 'What are your delivery areas and weight limits in Lebanon?',
    qAr: 'ما هي مناطق التوصيل وحدود الوزن في لبنان؟',
    aEn: 'We deliver across Greater Beirut, Extended Beirut/Metn/Keserwan, and all Lebanese regions up to 15 kg. Orders above 15 kg are prepared for direct pickup from our Tayyouneh, Beirut showroom.',
    aAr: 'نوصل إلى بيروت الكبرى، الضواحي والمتن وكسروان، وكافة المناطق اللبنانية حتى وزن 15 كغ. أما الطلبات التي تتجاوز 15 كغ فتُجهز للاستلام المباشر من صالة العرض في الطيونة.',
  },
  {
    qEn: 'Do bulk orders require a deposit?',
    qAr: 'هل تتطلب طلبات الكميات الكبيرة عربوناً؟',
    aEn: 'Orders of 10 kg or more require store confirmation and a deposit via Whish Money, OMT, or in-store before production begins.',
    aAr: 'الطلبات بوزن 10 كغ فأكثر تتطلب تأكيد المصنع ودفع عربون عبر ويش موني أو OMT أو في المتجر قبل بدء التحضير.',
  },
  {
    qEn: 'Do you offer a gift card without prices on the receipt?',
    qAr: 'هل تتوفر بطاقة إهداء بدون إظهار الأسعار؟',
    aEn: 'Yes — simply toggle "Is this a gift?" inside the Box Builder to add a complimentary Peyrano gift card and automatically omit prices from the delivery slip.',
    aAr: 'بالتأكيد — فعّل خيار «هل هذه العلبة هدية؟» داخل مصمم العلب لإضافة بطاقة إهداء مجانية وإخفاء الأسعار تلقائياً من إيصال التوصيل.',
  },
];

export const ContactPage: React.FC = () => {
  const { data, lang } = useStore();
  const [topic, setTopic] = useState('general');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const selectedTopicObj = TOPICS.find((t) => t.id === topic) || TOPICS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !message.trim()) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      await api.submitContactInquiry({
        topic,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        message: message.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر إرسال الرسالة، يرجى المحاولة مجدداً أو التواصل عبر واتساب.'
            : 'Unable to send message right now. Please try again or reach us on WhatsApp.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappDirect = buildWhatsappUrl(
    data.settings.whatsappNumber,
    `Hello Peyrano Chocolate Factory — Topic: ${selectedTopicObj.en}\nName: ${name || '-'}\nPhone: ${phone || '-'}\nMessage: ${message || 'I would like to inquire about Peyrano chocolates.'}`,
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-24 md:pb-16 space-y-10">
      {/* HEADER */}
      <div className="text-center max-w-2xl mx-auto space-y-3 animate-card-in">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold uppercase tracking-[0.18em]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'تواصل مع دار بيرانو · بيروت' : 'Peyrano Concierge · Beirut'}</span>
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)] tracking-tight">
          {lang === 'ar' ? 'نحن هنا لخدمتكم بكل سرور' : 'Visit Our Showroom or Reach Us Anytime'}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
          {lang === 'ar'
            ? 'سواء كنت تخطط لعرس أو مناسبة خاصة، تبحث عن طلب جملة، أو ترغب بزيارة صالة العرض في الطيونة — فريقنا جاهز للرد الفوري.'
            : 'Whether you are curating a wedding reception, inquiring about wholesale & private label, or visiting our Tayyouneh flagship — our team responds promptly.'}
        </p>
      </div>

      {/* 4 QUICK CONTACT CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Reveal delayMs={0}>
          <a
            href={buildWhatsappUrl(data.settings.whatsappNumber, 'Hello Peyrano Chocolate Factory!')}
            target="_blank"
            rel="noreferrer"
            className="atelier-card rounded-2xl p-5 flex flex-col justify-between gap-4 h-full group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[#25D366]/15 text-[#178A43] flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                {lang === 'ar' ? 'واتساب مباشر' : 'WhatsApp Concierge'}
              </p>
              <p className="text-base font-bold text-[var(--ink-primary)] mt-1 group-hover:text-[var(--accent)] transition" dir="ltr">
                {data.settings.whatsappNumber}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {lang === 'ar' ? 'رد فوري وتأكيد الطلبات' : 'Instant replies & quotes'}
              </p>
            </div>
          </a>
        </Reveal>

        <Reveal delayMs={60}>
          <div className="atelier-card rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Phone className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                {lang === 'ar' ? 'الهواتف الأرضية' : 'Showroom Landlines'}
              </p>
              <div className="mt-1 space-y-0.5" dir="ltr">
                {data.settings.landlines.map((line) => (
                  <a
                    key={line}
                    href={`tel:${line.replace(/\s+/g, '')}`}
                    className="block text-sm font-bold text-[var(--ink-primary)] hover:text-[var(--accent)] transition"
                  >
                    {line}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delayMs={120}>
          <a
            href={`mailto:${data.settings.adminEmail}`}
            className="atelier-card rounded-2xl p-5 flex flex-col justify-between gap-4 h-full group"
          >
            <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                {lang === 'ar' ? 'البريد الإلكتروني' : 'Official Email'}
              </p>
              <p className="text-base font-bold text-[var(--ink-primary)] mt-1 group-hover:text-[var(--accent)] transition" dir="ltr">
                {data.settings.adminEmail}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {lang === 'ar' ? 'للشركات والتصنيع الخاص' : 'Corporate & private label'}
              </p>
            </div>
          </a>
        </Reveal>

        <Reveal delayMs={180}>
          <div className="atelier-card rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF0F3] text-[#D61F4B] flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                {lang === 'ar' ? 'حساب ويش موني الرسمي' : 'Official Whish Money'}
              </p>
              <p className="text-base font-bold text-[var(--ink-primary)] mt-1" dir="ltr">
                {data.settings.whishNumber}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                {lang === 'ar' ? 'مؤسسة شلوف — بيرانو' : 'Challouf Est. — Peyrano'}
              </p>
            </div>
          </div>
        </Reveal>
      </div>

      {/* SPLIT: INTERACTIVE FORM + LIVE MAP & SHOWROOM */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Interactive Contact Form */}
        <Reveal className="lg:col-span-7">
          <div className="atelier-card rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-semibold text-[var(--ink-primary)]">
                {lang === 'ar' ? 'أرسل لنا رسالة' : 'Send Us a Message'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
                {lang === 'ar'
                  ? 'اختر نوع الاستفسار وسنتواصل معك في أسرع وقت.'
                  : 'Select a topic below and our Beirut team will get right back to you.'}
              </p>
            </div>

            {submitted ? (
              <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-4 animate-card-in">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-semibold text-emerald-950">
                    {lang === 'ar' ? 'تم استلام رسالتك بنجاح!' : 'Message Received!'}
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-900/80">
                    {lang === 'ar'
                      ? `شكراً ${name}، سنتواصل معك قريباً على الرقم ${phone}. يمكنك أيضاً متابعة المحادثة فوراً عبر واتساب.`
                      : `Thank you ${name}, we will reach out shortly at ${phone}. You can also continue directly on WhatsApp.`}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  <a
                    href={whatsappDirect}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#25D366] text-[#0D2917] font-bold text-xs"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'أرسلها عبر واتساب أيضاً' : 'Send via WhatsApp Too'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(false);
                      setMessage('');
                    }}
                    className="px-5 py-2.5 rounded-full bg-white border border-emerald-300 text-emerald-900 font-semibold text-xs cursor-pointer"
                  >
                    {lang === 'ar' ? 'إرسال رسالة أخرى' : 'Send Another'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {TOPICS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTopic(t.id)}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                        topic === t.id
                          ? 'bg-[#241610] text-[#FAF6F0]'
                          : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)]'
                      }`}
                    >
                      {lang === 'ar' ? t.ar : t.en}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'ar' ? 'الاسم الكامل *' : 'Full Name *'}
                    className="w-full px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={lang === 'ar' ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp * (+961...)'}
                    className="w-full px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={lang === 'ar' ? 'البريد الإلكتروني (اختياري)' : 'Email Address (Optional)'}
                  className="w-full px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                />

                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'أخبرنا عن مناسبتك، الكمية المطلوبة، أو سؤالك...'
                      : 'Tell us about your event, desired weights, or question...'
                  }
                  className="w-full px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
                />

                {submitError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                    {submitError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[var(--ink-primary)] hover:bg-[var(--accent)] disabled:opacity-60 text-[var(--bg-surface)] hover:text-[#170D08] text-sm font-semibold shadow-md transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {submitting
                        ? lang === 'ar'
                          ? 'جاري الإرسال...'
                          : 'Sending...'
                        : lang === 'ar'
                          ? 'إرسال الرسالة'
                          : 'Send Message'}
                    </span>
                  </button>

                  <a
                    href={whatsappDirect}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-[#25D366]/15 hover:bg-[#25D366] text-[#116932] hover:text-[#0D2917] text-sm font-bold transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'أو أرسل عبر واتساب' : 'Or Send on WhatsApp'}</span>
                  </a>
                </div>
              </form>
            )}
          </div>
        </Reveal>

        {/* Showroom Location + Embedded Map + Socials */}
        <Reveal delayMs={90} className="lg:col-span-5 space-y-5">
          <div className="atelier-card rounded-3xl overflow-hidden">
            <div className="h-64 w-full bg-[var(--bg-soft)] relative">
              <iframe
                title="Peyrano Chocolate Factory Tayyouneh Beirut Map"
                src="https://www.openstreetmap.org/export/embed.html?bbox=35.504%2C33.868%2C35.524%2C33.884&layer=mapnik&marker=33.876%2C35.514"
                loading="lazy"
                className="w-full h-full border-0"
              />
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
                    {lang === 'ar' ? 'صالة عرض الطيونة — بيروت' : 'Tayyouneh Flagship Showroom'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5">
                    {lang === 'ar'
                      ? 'مؤسسة شلوف — مصنع بيرانو للشوكولا، الطيونة، بيروت، لبنان'
                      : 'Challouf Establishment — Peyrano Chocolate Factory, Tayyouneh, Beirut, Lebanon'}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--bg-soft)]/80 space-y-1.5 text-xs sm:text-sm">
                <div className="flex items-center gap-2 font-bold text-[var(--ink-primary)]">
                  <Clock className="w-4 h-4 text-[var(--accent)]" />
                  <span>{lang === 'ar' ? 'ساعات العمل' : 'Opening Hours'}</span>
                </div>
                <div className="flex justify-between text-[var(--ink-secondary)]">
                  <span>{lang === 'ar' ? 'الإثنين – السبت' : 'Monday – Saturday'}</span>
                  <span className="font-semibold" dir="ltr">9:00 AM – 8:00 PM</span>
                </div>
                <div className="flex justify-between text-[var(--ink-secondary)]">
                  <span>{lang === 'ar' ? 'الأحد' : 'Sunday'}</span>
                  <span className="font-semibold" dir="ltr">9:00 AM – 5:00 PM</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <a
                  href="https://maps.google.com/?q=Peyrano+Chocolate+Factory+Tayyouneh+Beirut"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent)] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'افتح في خرائط Google' : 'Open in Google Maps'}</span>
                </a>

                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  <a
                    href="https://www.instagram.com/chocolatepeyrano/"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)] transition"
                  >
                    Instagram
                  </a>
                  <a
                    href="https://www.facebook.com/profile.php?id=61579405877771"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)] transition"
                  >
                    Facebook
                  </a>
                  <a
                    href="https://www.tiktok.com/@peyranochocolate?lang=en"
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-full bg-[var(--bg-soft)] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)] transition"
                  >
                    TikTok
                  </a>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>

      {/* FAQ ACCORDION */}
      <section className="max-w-4xl mx-auto space-y-6">
        <Reveal>
          <div className="text-center space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              {lang === 'ar' ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
              {lang === 'ar' ? 'كل ما تحتاج معرفته قبل الطلب' : 'Everything You Need to Know'}
            </h2>
          </div>
        </Reveal>

        <div className="space-y-3">
          {FAQS.map((f, idx) => {
            const open = openFaq === idx;
            return (
              <div key={idx} className="atelier-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  className="w-full px-5 py-4 text-start flex items-center justify-between gap-4 cursor-pointer"
                >
                  <span className="font-semibold text-sm sm:text-base text-[var(--ink-primary)]">
                    {lang === 'ar' ? f.qAr : f.qEn}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--accent)] shrink-0 transition-transform duration-300 ${
                      open ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {open && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed border-t border-[var(--border-subtle)] pt-3 animate-card-in">
                    {lang === 'ar' ? f.aAr : f.aEn}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
