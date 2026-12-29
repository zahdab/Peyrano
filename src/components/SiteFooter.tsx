import React from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export const SiteFooter: React.FC = () => {
  const { data, lang } = useStore();
  const isAr = lang === 'ar';
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);

  return (
    <footer className="bg-[#120A06] text-[#D8CBBF] border-t border-[#D9AA5C]/25 pb-20 md:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8 space-y-8 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-2">
            <p className="font-display text-lg font-semibold text-[#FAF4EC]">
              {isAr ? 'مصنع بيرانو للشوكولا' : 'Peyrano Chocolate Factory'}
            </p>
            <p className="leading-relaxed text-[#C7B8AA]">
              {isAr
                ? 'مؤسسة شلوف — الطيونة، بيروت، لبنان. صناعة الشوكولا والسكاكر الفاخرة منذ 1996.'
                : 'Challouf Establishment — Tayyouneh, Beirut, Lebanon. Handcrafted chocolate & confections since 1996.'}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#E5C282]">
              {isAr ? 'تصفح' : 'Explore'}
            </p>
            <div className="flex flex-col gap-2 items-start">
              {!catalogOnly && (
                <Link to="/build-box" className="hover:text-[#E5C282] transition">
                  {isAr ? 'صمّم علبتك الخاصة' : 'Build a Custom Box'}
                </Link>
              )}
              {catalogOnly && (
                <Link to="/catalog" className="hover:text-[#E5C282] transition">
                  {isAr ? 'الكتالوج الكامل' : 'Full Catalog'}
                </Link>
              )}
              <Link to="/about" className="hover:text-[#E5C282] transition">
                {isAr ? 'من نحن' : 'About Us'}
              </Link>
              <Link to="/contact" className="hover:text-[#E5C282] transition">
                {isAr ? 'اتصل بنا' : 'Contact Us'}
              </Link>
              {!catalogOnly && (
                <Link to="/account" className="hover:text-[#E5C282] transition">
                  {isAr ? 'حسابي وتتبع الطلبات' : 'My Account & Tracking'}
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#E5C282]">
              {isAr ? 'تواصل مباشر' : 'Direct Concierge'}
            </p>
            <div className="space-y-1.5 text-[#C7B8AA]" dir="ltr">
              <p>WhatsApp: {data.settings.whatsappNumber}</p>
              <p>{data.settings.landlines.join(' · ')}</p>
              <p>{data.settings.adminEmail}</p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#E5C282]">
              {isAr ? 'تابعنا' : 'Connect'}
            </p>
            <div className="flex flex-col gap-2 items-start">
              <a
                href="https://www.instagram.com/chocolatepeyrano/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#E5C282] transition"
              >
                Instagram
              </a>
              <a
                href="https://www.facebook.com/profile.php?id=61579405877771"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#E5C282] transition"
              >
                Facebook
              </a>
              <a
                href="https://www.tiktok.com/@peyranochocolate?lang=en"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#E5C282] transition"
              >
                TikTok
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[#A8988A]">
          <p>
            © {new Date().getFullYear()}{' '}
            {isAr
              ? 'مصنع بيرانو للشوكولا (مؤسسة شلوف) — بيروت، لبنان.'
              : 'Peyrano Chocolate Factory (Challouf Establishment) — Beirut, Lebanon.'}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/privacy" className="hover:text-[#E5C282] transition">
              {isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
            </Link>
            <Link to="/terms" className="hover:text-[#E5C282] transition">
              {isAr ? 'شروط الاستخدام' : 'Terms of Service'}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
