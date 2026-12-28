import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { buildWhatsappUrl } from '../utils/calculations';

export const FloatingWhatsappButton: React.FC = () => {
  const { data, lang } = useStore();
  const location = useLocation();
  const isAr = lang === 'ar';

  // Hide on Admin, Packing Form, and Build-Box (which has its own compact bottom dock on mobile)
  if (
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/pack/')
  ) {
    return null;
  }

  const isBuildBox = location.pathname === '/build-box';
  const greeting = isAr
    ? 'مرحباً مصنع بيرانو للشوكولا، أود الاستفسار عن طلب شوكولا.'
    : 'Hello Peyrano Chocolate Factory, I would like to inquire about a chocolate order.';

  return (
    <a
      href={buildWhatsappUrl(data.settings.whatsappNumber, greeting)}
      target="_blank"
      rel="noreferrer"
      aria-label={isAr ? 'تواصل معنا عبر واتساب' : 'Chat with Peyrano on WhatsApp'}
      className={`fixed z-40 start-4 sm:start-6 ${
        isBuildBox ? 'hidden md:inline-flex md:bottom-6' : 'bottom-[74px] md:bottom-6 inline-flex'
      } items-center gap-2 px-3.5 sm:px-4 h-11 sm:h-12 rounded-full bg-[#25D366] hover:bg-[#1FB858] text-[#0B2915] font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-950/25 ring-2 ring-white/75 transition active:scale-95`}
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline">{isAr ? 'واتساب بيرانو' : 'WhatsApp Us'}</span>
    </a>
  );
};
