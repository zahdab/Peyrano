import React from 'react';
import { FileText, Mail, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

interface LegalPageProps {
  mode: 'privacy' | 'terms';
}

export const LegalPage: React.FC<LegalPageProps> = ({ mode }) => {
  const { data, lang } = useStore();
  const isAr = lang === 'ar';
  const contactEmail =
    data.settings.notificationEmail || data.settings.adminEmail || 'peyrano.orders@gmail.com';
  const isPrivacy = mode === 'privacy';

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-28 md:pb-20 space-y-8"
    >
      {/* Header */}
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-6">
        <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
          {isPrivacy ? <ShieldCheck className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
          <span>
            {isAr ? 'مصنع بيرانو للشوكولا · مؤسسة شلوف' : 'Peyrano Chocolate Factory · Challouf Est.'}
          </span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink-primary)]">
          {isPrivacy
            ? isAr
              ? 'سياسة الخصوصية'
              : 'Privacy Policy'
            : isAr
              ? 'شروط الاستخدام والطلب'
              : 'Terms of Service'}
        </h1>
        <p className="text-xs text-[var(--ink-muted)]">
          {isAr ? 'آخر تحديث: ديسمبر 2026 · بيروت، لبنان' : 'Last updated: December 2026 · Beirut, Lebanon'}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            to="/privacy"
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
              isPrivacy
                ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </Link>
          <Link
            to="/terms"
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
              !isPrivacy
                ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                : 'bg-[var(--bg-soft)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {isAr ? 'شروط الاستخدام' : 'Terms of Service'}
          </Link>
        </div>
      </div>

      {isPrivacy ? (
        <div className="atelier-card rounded-3xl p-6 sm:p-8 space-y-6 text-sm text-[var(--ink-secondary)] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isAr ? '1. المعلومات التي نجمعها' : '1. Information We Collect'}
            </h2>
            <p>
              {isAr
                ? 'عند تصفح متجر مصنع بيرانو للشوكولا أو إنشاء حساب أو إتمام طلب، نجمع فقط المعلومات اللازمة لتجهيز وتوصيل طلباتك:'
                : 'When you browse Peyrano Chocolate Factory, create a customer account, or place an order, we collect only the information needed to prepare and deliver your order:'}
            </p>
            <ul className="list-disc ps-5 space-y-1.5">
              <li>
                {isAr
                  ? 'بيانات الحساب (بما في ذلك تسجيل الدخول عبر Google SSO): الاسم، البريد الإلكتروني، وصورة الملف الشخصي التي تمنحنا إياها من خلال Google (النطاقات القياسية openid و email و profile فقط).'
                  : 'Account & Google Sign-In (SSO) data: your name, email address, and profile photo provided via standard Google OAuth scopes (openid, email, profile) solely to authenticate your account and link your order history.'}
              </li>
              <li>
                {isAr
                  ? 'بيانات الطلب والتوصيل: رقم الهاتف/واتساب، العنوان في لبنان (المنطقة، البناية، الطابق، المعلم القريب)، وتفاصيل العلب والهدايا.'
                  : 'Order & delivery details: phone/WhatsApp number, Lebanese delivery address (area, building, floor, landmark), custom box selections, and optional gift messages.'}
              </li>
              <li>
                {isAr
                  ? 'إثبات الدفع عبر ويش موني: رقم المرجع أو لقطة شاشة التحويل عند اختيار الدفع عبر ويش موني للتحقق من الاستلام.'
                  : 'Whish Money verification details: optional transfer reference number or receipt screenshot uploaded to confirm payment.'}
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isAr ? '2. كيف نستخدم معلوماتك' : '2. How We Use Your Information'}
            </h2>
            <ul className="list-disc ps-5 space-y-1.5">
              <li>
                {isAr
                  ? 'تحضير علب الشوكولا المخصصة وتوصيلها أو تجهيزها للاستلام من صالة عرض الطيونة.'
                  : 'Preparing, packing, and delivering your custom chocolate orders or coordinating pickup at our Tayyouneh, Beirut showroom.'}
              </li>
              <li>
                {isAr
                  ? 'تمكينك من تسجيل الدخول وتتبع حالة طلباتك مباشرة وعرض سجل طلباتك السابقة في صفحة «حسابي».'
                  : 'Allowing you to sign in, view live 5-step order status updates, and access your order history under My Account.'}
              </li>
              <li>
                {isAr
                  ? 'إرسال تأكيدات الطلبات والتواصل معك عبر البريد الإلكتروني أو واتساب بخصوص طلبك فقط.'
                  : 'Sending order confirmations and communicating with you via email or WhatsApp strictly regarding your orders or inquiries.'}
              </li>
            </ul>
            <p className="font-semibold text-[var(--ink-primary)] pt-1">
              {isAr
                ? 'نحن لا نبيع ولا نؤجر ولا نشارك بياناتك الشخصية أو بيانات حساب Google مع أي جهات إعلانية أو أطراف ثالثة.'
                : 'We never sell, rent, or share your personal data or Google account information with advertisers or third-party data brokers.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isAr ? '3. التخزين والأمان وملفات الارتباط (Cookies)' : '3. Data Storage, Security & Cookies'}
            </h2>
            <p>
              {isAr
                ? 'تُخزَّن بيانات الطلبات والحسابات بأمان في قاعدة بيانات Cloudflare D1، ونستخدم ملفات ارتباط أساسية مشفّرة (HttpOnly Cookies) فقط للحفاظ على جلسة تسجيل الدخول بشكل آمن، وتخزيناً محلياً لحفظ سلة التسوق وتفضيلات اللغة والوضع الليلي.'
                : 'Orders and account records are stored securely on Cloudflare infrastructure (Cloudflare Workers & D1). We use essential signed HttpOnly session cookies solely to keep you logged in securely, plus local browser storage for your shopping cart, language, and light/dark theme preferences.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isAr ? '4. حقوقك وطلب حذف البيانات' : '4. Your Rights & Data Deletion'}
            </h2>
            <p>
              {isAr
                ? 'يمكنك في أي وقت طلب الاطلاع على بياناتك الشخصية أو تعديلها أو حذف حسابك بالكامل عبر مراسلتنا على البريد الإلكتروني أدناه أو التواصل عبر واتساب.'
                : 'You may request access to, correction of, or complete deletion of your account and personal data at any time by contacting us via email or WhatsApp below.'}
            </p>
          </section>

          <section className="p-4 rounded-2xl bg-[var(--bg-soft)]/70 border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[var(--ink-primary)]">
                {isAr ? 'التواصل بخصوص الخصوصية:' : 'Privacy & Data Inquiries:'}
              </p>
              <p dir="ltr" className="text-[var(--ink-secondary)]">
                {contactEmail} · {data.settings.whatsappNumber}
              </p>
            </div>
            <a
              href={`mailto:${contactEmail}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-bold hover:bg-[var(--accent)] hover:text-[#170D08] transition"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{isAr ? 'مراسلتنا بالبريد' : 'Email Us'}</span>
            </a>
          </section>
        </div>
      ) : (
        <div className="atelier-card rounded-3xl p-6 sm:p-8 space-y-6 text-sm text-[var(--ink-secondary)] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isAr ? '1. الطلبات وتصميم العلب' : '1. Orders & Custom Box Weights'}
            </h2>
            <p>
              {isAr
                ? 'تُعبّأ علب الشوكولا المخصصة (0.5 كغ، 1 كغ، 1.5 كغ، و2 كغ) بقطع شوكولا كاملة حسب الوزن الفعلي لكل قطعة، ولذلك قد يزيد الوزن النهائي للعلبة قليلاً عن الوزن المختار بأقل من وزن قطعة واحدة.'
                : 'Custom chocolate boxes (0.5 kg, 1 kg, 1.5 kg, and 2 kg) are hand-packed with whole pieces using real per-piece weights, so the final packed weight may slightly exceed the target weight by less than one piece.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isAr ? '2. الدفع والتوصيل في لبنان' : '2. Payment & Delivery Across Lebanon'}
            </h2>
            <p>
              {isAr
                ? 'نقبل الدفع عبر ويش موني (بعد التحقق من التحويل) أو الدفع نقداً عند الاستلام أو في صالة العرض بالطيونة، بيروت. تخضع الطلبات الكبيرة لتنسيق مسبق عبر واتساب.'
                : 'We accept Whish Money transfers (subject to transfer verification) as well as Cash on Delivery or showroom pickup in Tayyouneh, Beirut. Bulk or event orders may require advance coordination via WhatsApp.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isAr ? '3. المنتجات الغذائية وحساسية المكسرات' : '3. Fresh Confections & Allergens'}
            </h2>
            <p>
              {isAr
                ? 'تُصنع منتجاتنا طازجة في مصنع يتعامل مع المكسرات (الفستق، البندق، اللوز، الكاجو)، ومنتجات الألبان، والغلوتين. يُرجى إبلاغنا بأي حساسية غذائية قبل إتمام الطلب.'
                : 'All chocolates are crafted fresh in a facility that handles tree nuts (pistachio, hazelnut, almond, cashew), dairy, soy, and gluten. Please contact us prior to ordering if you have food allergies.'}
            </p>
          </section>

          <section className="p-4 rounded-2xl bg-[var(--bg-soft)]/70 border border-[var(--border-subtle)] text-xs">
            <p className="font-bold text-[var(--ink-primary)]">
              {isAr ? 'مصنع بيرانو للشوكولا (مؤسسة شلوف) — الطيونة، بيروت، لبنان' : 'Peyrano Chocolate Factory (Challouf Establishment) — Tayyouneh, Beirut, Lebanon'}
            </p>
            <p className="mt-1" dir="ltr">
              {contactEmail} · {data.settings.whatsappNumber}
            </p>
          </section>
        </div>
      )}
    </div>
  );
};
