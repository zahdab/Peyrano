import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Factory,
  Gift,
  Heart,
  MapPin,
  MessageCircle,
  Sparkles,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsappUrl } from '../utils/calculations';
import { Reveal } from './Reveal';
import { SmartImage } from './SmartImage';


interface AboutPageProps {
  onStartBoxBuilder: () => void;
  onOpenContact: () => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ onStartBoxBuilder, onOpenContact }) => {
  const { data, lang } = useStore();
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  const milestones = [
    {
      year: '1996',
      titleEn: 'The Founding in Tayyouneh, Beirut',
      titleAr: 'التأسيس في قلب الطيونة، بيروت',
      descEn:
        'Challouf Establishment opened its doors with a single vision: crafting fine artisanal chocolate rooted in Lebanese generosity.',
      descAr:
        'انطلقت مؤسسة شلوف برؤية واضحة: صناعة شوكولا حرفية فاخرة تنبض بكرم الضيافة اللبنانية الأصيلة.',
    },
    {
      year: '2006',
      titleEn: 'Belgian Couverture & Heritage Confectionery',
      titleAr: 'الشوكولا البلجيكية والحلويات التراثية',
      descEn:
        'Expanded our factory lines to unite pure Belgian chocolate with handmade Lebanese malban, sculpted marzipan, and stuffed dates.',
      descAr:
        'توسعت خطوط الإنتاج لتجمع بين الشوكولا البلجيكية النقية والملبن اللبناني والمرصبان المنحوت والتمور المحشوة.',
    },
    {
      year: '2016',
      titleEn: '500+ Tons & Regional Wholesale Leadership',
      titleAr: 'أكثر من 500 طن سنوياً وريادة في الجملة',
      descEn:
        'Became a trusted manufacturing partner for luxury weddings, hotels, corporate gifting, and private-label brands across the region.',
      descAr:
        'أصبح مصنع بيرانو شريكاً موثوقاً للأعراس الفاخرة والفنادق وهدايا الشركات والتصنيع الخاص في لبنان والمنطقة.',
    },
    {
      year: '2026',
      titleEn: 'The Modern Digital Atelier',
      titleAr: 'الأتيليه الرقمي الحديث',
      descEn:
        'Bringing over 215 creations online with 100g-precision custom box mixing, Whish Money payments, and Lebanon-wide delivery.',
      descAr:
        'أكثر من 215 ابتكاراً متاحاً الآن عبر الإنترنت مع تصميم العلب بدقة 100غ، الدفع عبر ويش موني، والتوصيل لكافة المناطق.',
    },
  ];

  const pillars = [
    {
      icon: Award,
      titleEn: 'Pure Belgian Couverture',
      titleAr: 'كاكاو وشوكولا بلجيكية نقية',
      descEn: 'Tempered in small batches for an unmistakable glossy snap and velvety melt.',
      descAr: 'تُحضّر بدقة عالية لتمنحك لمعاناً مثالياً وقرمشة ناعمة تذوب برقي.',
    },
    {
      icon: Heart,
      titleEn: 'Rooted in Lebanese Gatherings',
      titleAr: 'مستوحاة من دفء الجمعات اللبنانية',
      descEn: 'From Mafrooke, Kunafa, and Chocolate Ashta to wedding dragees and Meghli spoons.',
      descAr: 'من المفروكة والكنافة وشوكولا القشطة إلى الملبّس وملاعق المغلي للمناسبات.',
    },
    {
      icon: Factory,
      titleEn: 'Factory-Direct Value',
      titleAr: 'جودة فاخرة مباشرة من المصنع',
      descEn: 'Zero middlemen — making true artisanal luxury affordable for every Lebanese home.',
      descAr: 'مباشرة من مصنعنا إلى مائدتكم لنضمن أعلى جودة فاخرة بأسعار عادلة للجميع.',
    },
    {
      icon: Users,
      titleEn: 'Bespoke Events & Private Label',
      titleAr: 'مناسبات خاصة وتصنيع للشركات',
      descEn: 'Custom foil wraps, reception trays, and branded corporate assortments at any scale.',
      descAr: 'تغليف خاص وصواني استقبال فخمة وعلب شركات بشعاركم الخاص وبأي كمية.',
    },
  ];

  const gallery = [
    {
      src: data.settings.siteMedia.heroBannerUrl,
      captionEn: 'Tayyouneh Flagship Showroom',
      captionAr: 'صالة العرض الرئيسية في الطيونة',
    },
    {
      src: '/media/R6II4649_9cedd4.webp',
      captionEn: 'Hand-Finished Gift Boxes',
      captionAr: 'علب هدايا منسقة يدوياً',
    },
    {
      src: '/media/R6II4999_137564.webp',
      captionEn: 'Luxury Dates & Roasted Nuts',
      captionAr: 'تمور فاخرة ومكسرات محمصة',
    },
    {
      src: '/media/plates_8fcacb.webp',
      captionEn: 'Beirut Reception Platters',
      captionAr: 'صواني الاستقبال والمناسبات',
    },
  ];

  const whatsappUrl = buildWhatsappUrl(
    data.settings.whatsappNumber,
    lang === 'ar'
      ? 'مرحباً مصنع بيرانو للشوكولا، يسعدني التواصل معكم.'
      : 'Hello Peyrano Chocolate Factory, I would love to connect with your team.',
  );

  return (
    <div className="space-y-12 sm:space-y-16 pb-24 md:pb-16">
      {/* HERO */}
      <section className="relative overflow-hidden bg-[#1D110C] text-[#FAF6F0]">
        <div className="absolute inset-0">
          <SmartImage
            src={data.settings.siteMedia.heroBannerUrl}
            alt="Peyrano Chocolate Factory Story"
            loading="eager"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1A0F0A] via-[#1A0F0A]/80 to-[#1A0F0A]/55" />
        </div>

        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 text-center space-y-4 animate-card-in">
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-[#DFC291]/35 text-[#DFC291] text-[11px] font-bold uppercase tracking-[0.2em]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'قصة دار بيرانو · منذ 1996' : 'The House of Peyrano · Est. 1996'}</span>
          </span>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-tight">
            {lang === 'ar'
              ? 'ثلاثون عاماً من الشغف، الفن، والضيافة اللبنانية'
              : 'Three Decades of Craft, Warmth & Lebanese Hospitality'}
          </h1>

          <p className="text-sm sm:text-base text-[#EAE0D2]/90 max-w-2xl mx-auto leading-relaxed italic">
            {lang === 'ar'
              ? '«لكل إنسان إنجاز، وإنجازنا هو مؤسستنا التي تقدم لكم أفخر ما توصلت إليه خبرتنا في صناعة الشوكولا والسكاكر.»'
              : '“Peyrano Chocolate is proudly connected to Lebanon — inspired by its warmth, its gatherings, and its love for sharing sweetness.”'}
          </p>
        </div>
      </section>

      {/* METRICS RIBBON */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 sm:-mt-10 relative z-10">
        <Reveal>
          <div className="atelier-card rounded-2xl p-5 sm:p-6 grid grid-cols-2 lg:grid-cols-4 gap-5 text-center">
            {[
              { value: '1996', labelEn: 'Founded in Beirut', labelAr: 'تأسست في بيروت' },
              { value: '500+', labelEn: 'Tons Produced Yearly', labelAr: 'طن إنتاج سنوي' },
              { value: '20M+', labelEn: 'Artisan Bites Annually', labelAr: 'قطعة شوكولا سنوياً' },
              { value: '215+', labelEn: 'Signature Creations', labelAr: 'صنف وتشكيلة مميزة' },
            ].map((m, i) => (
              <div key={i} className="space-y-0.5">
                <p className="font-display text-2xl sm:text-3xl font-bold text-[var(--accent)]">
                  {m.value}
                </p>
                <p className="text-xs font-semibold text-[var(--ink-secondary)]">
                  {lang === 'ar' ? m.labelAr : m.labelEn}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* CRAFT PILLARS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <Reveal>
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              {lang === 'ar' ? 'فلسفة التصنيع' : 'Our Craft Philosophy'}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
              {lang === 'ar' ? 'لماذا يختار لبنان بيرانو؟' : 'What Makes Peyrano Unmistakable'}
            </h2>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {pillars.map((p, i) => (
            <Reveal key={i} delayMs={i * 75}>
              <div className="atelier-card rounded-3xl p-6 h-full space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                  <p.icon className="w-6 h-6" />
                </div>
                <h3 className="font-semibold text-base text-[var(--ink-primary)]">
                  {lang === 'ar' ? p.titleAr : p.titleEn}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
                  {lang === 'ar' ? p.descAr : p.descEn}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* TIMELINE */}
      <section className="bg-[var(--bg-soft)]/75 border-y border-[var(--border-subtle)] py-16 sm:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <Reveal>
            <div className="text-center space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                {lang === 'ar' ? 'مسيرتنا' : 'Our Journey'}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
                {lang === 'ar' ? 'من ورشة عائلية إلى معلم بيروتي' : 'From Family Atelier to Beirut Landmark'}
              </h2>
            </div>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {milestones.map((m, i) => (
              <Reveal key={m.year} delayMs={i * 80}>
                <div className="atelier-card rounded-3xl p-6 space-y-2 h-full">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#241610] text-[#DFC291] text-xs font-extrabold tracking-widest">
                    {m.year}
                  </span>
                  <h3 className="font-semibold text-base sm:text-lg text-[var(--ink-primary)] pt-1">
                    {lang === 'ar' ? m.titleAr : m.titleEn}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--ink-muted)] leading-relaxed">
                    {lang === 'ar' ? m.descAr : m.descEn}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ATELIER GALLERY */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                {lang === 'ar' ? 'من داخل المصنع والصالة' : 'Inside The Atelier'}
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink-primary)]">
                {lang === 'ar' ? 'لمحات من صالة عرض الطيونة' : 'Snapshots from Our Beirut Showroom'}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)]">
              <MapPin className="w-4 h-4 text-[var(--accent)]" />
              {lang === 'ar' ? 'الطيونة، بيروت، لبنان' : 'Tayyouneh, Beirut, Lebanon'}
            </span>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {gallery.map((g, idx) => (
            <Reveal key={idx} delayMs={idx * 70}>
              <div className="atelier-card rounded-2xl overflow-hidden group">
                <div className="aspect-[4/3] overflow-hidden">
                  <SmartImage
                    src={g.src}
                    alt={lang === 'ar' ? g.captionAr : g.captionEn}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-700"
                  />
                </div>
                <p className="p-3.5 text-xs sm:text-sm font-semibold text-[var(--ink-primary)] text-center">
                  {lang === 'ar' ? g.captionAr : g.captionEn}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* CLOSING CTA */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="rounded-2xl bg-[#241610] text-[#FAF6F0] p-7 sm:p-10 text-center space-y-5 shadow-xl border border-[#967D59]/30">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold">
              {lang === 'ar' ? 'هل أنت مستعد لتذوق الفن؟' : 'Ready to Taste the Craft?'}
            </h2>
            <p className="text-sm sm:text-base text-[#EAE0D2]/85 max-w-xl mx-auto">
              {lang === 'ar'
                ? 'صمّم علبتك الخاصة بوحدات 100غ أو تواصل مع فريقنا لتنسيق مناسبتك القادمة.'
                : 'Design your custom 100g assortment online or speak with our Beirut concierge for weddings, events & wholesale.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onStartBoxBuilder}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#C4A472] hover:bg-[#D4B684] text-[#241610] font-bold text-sm transition cursor-pointer"
              >
                <Gift className="w-4 h-4" />
                <span>
                  {data.settings.catalogOnlyMode
                    ? lang === 'ar'
                      ? 'تصفح الكتالوج الكامل'
                      : 'Explore Full Catalogue'
                    : lang === 'ar'
                      ? 'صمّم علبتك الآن'
                      : 'Build Your Custom Box'}
                </span>
                <ArrowIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenContact}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-sm font-semibold transition cursor-pointer"
              >
                <span>{lang === 'ar' ? 'تواصل معنا' : 'Contact & Visit Us'}</span>
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-[#25D366] text-[#0D2917] font-bold text-sm hover:bg-[#1FB858] transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
};
