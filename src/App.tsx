import React, { Suspense, lazy, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from './api/client';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { FestiveBanner } from './components/FestiveBanner';
import { FloatingWhatsappButton } from './components/FloatingWhatsappButton';
import { Navbar } from './components/Navbar';
import { SiteFooter } from './components/SiteFooter';
import { Storefront } from './components/Storefront';
import { StoreProvider, useStore } from './context/StoreContext';

const AboutPage = lazy(() =>
  import('./components/AboutPage').then((m) => ({ default: m.AboutPage })),
);
const AccountPage = lazy(() =>
  import('./components/AccountPage').then((m) => ({ default: m.AccountPage })),
);
const AdminAuthGate = lazy(() =>
  import('./components/AdminAuthGate').then((m) => ({ default: m.AdminAuthGate })),
);
const AdminPortal = lazy(() =>
  import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal })),
);
const BoxBuilder = lazy(() =>
  import('./components/BoxBuilder').then((m) => ({ default: m.BoxBuilder })),
);
const CatalogBrowser = lazy(() =>
  import('./components/CatalogBrowser').then((m) => ({ default: m.CatalogBrowser })),
);
const ContactPage = lazy(() =>
  import('./components/ContactPage').then((m) => ({ default: m.ContactPage })),
);
const LegalPage = lazy(() =>
  import('./components/LegalPage').then((m) => ({ default: m.LegalPage })),
);
const PublicPackingFormPage = lazy(() =>
  import('./components/PublicPackingFormPage').then((m) => ({
    default: m.PublicPackingFormPage,
  })),
);
const ProductDetailPage = lazy(() =>
  import('./components/ProductDetailPage').then((m) => ({
    default: m.ProductDetailPage,
  })),
);

const PageLoader: React.FC = () => (
  <div className="min-h-[55vh] flex items-center justify-center p-8">
    <div className="w-8 h-8 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
  </div>
);

const BuildBoxRoute: React.FC<{ onBoxAdded: () => void }> = ({ onBoxAdded }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const builderParam = searchParams.get('builder') || undefined;
  const collection = searchParams.get('collection') || undefined;
  const weightParam = searchParams.get('weight');
  const initialWeightKg = weightParam ? Number(weightParam) : undefined;

  return (
    <BoxBuilder
      initialBuilderId={builderParam}
      initialSubcategoryId={collection}
      initialWeightKg={initialWeightKg && Number.isFinite(initialWeightKg) ? initialWeightKg : undefined}
      onBuilderChange={(builderIdOrSlug) => {
        const next = new URLSearchParams(searchParams);
        if (!builderIdOrSlug) {
          next.delete('builder');
        } else {
          next.set('builder', builderIdOrSlug);
        }
        next.delete('collection');
        setSearchParams(next, { replace: true });
      }}
      onSubcategoryChange={(subId) => {
        const next = new URLSearchParams(searchParams);
        if (!subId || subId === 'all') {
          next.delete('collection');
        } else {
          next.set('collection', subId);
        }
        setSearchParams(next, { replace: true });
      }}
      onBoxAdded={onBoxAdded}
    />
  );
};

const CatalogRoute: React.FC<{ onStartBoxWithSubcategory: (subId: string) => void }> = ({
  onStartBoxWithSubcategory,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const collection = searchParams.get('collection') || undefined;

  return (
    <CatalogBrowser
      initialSubcategoryId={collection}
      onSubcategoryChange={(subId) => {
        if (!subId || subId === 'all') {
          setSearchParams({}, { replace: true });
        } else {
          setSearchParams({ collection: subId }, { replace: true });
        }
      }}
      onStartBoxWithSubcategory={onStartBoxWithSubcategory}
    />
  );
};

const AppShell: React.FC = () => {
  const { data, lang } = useStore();
  const catalogOnly = Boolean(data.settings.catalogOnlyMode);
  const location = useLocation();
  const navigate = useNavigate();
  const [cartOpen, setCartOpen] = useState(false);
  const [whishBanner, setWhishBanner] = useState<{
    state: 'verifying' | 'paid' | 'pending' | 'failed';
    orderId: string;
    ref?: string;
  } | null>(null);

  // Verify Whish Money redirect return server-to-server (?whish_status=success|failure&orderId=...)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const whishStatus = params.get('whish_status');
    const orderId = params.get('orderId');
    if (!whishStatus || !orderId) return;

    // Clean query params immediately so refresh doesn't re-trigger
    params.delete('whish_status');
    params.delete('orderId');
    const nextSearch = params.toString();
    navigate(nextSearch ? `${location.pathname}?${nextSearch}` : location.pathname, { replace: true });

    setWhishBanner({ state: 'verifying', orderId });
    api
      .verifyWhishPayment(orderId)
      .then((res) => {
        if (res.paymentStatus === 'whish_paid' || res.collectStatus === 'success') {
          setWhishBanner({ state: 'paid', orderId, ref: res.whishReference });
        } else if (whishStatus === 'failure' || res.collectStatus === 'failed') {
          setWhishBanner({ state: 'failed', orderId });
        } else {
          setWhishBanner({ state: 'pending', orderId });
        }
      })
      .catch(() => {
        setWhishBanner({
          state: whishStatus === 'failure' ? 'failed' : 'pending',
          orderId,
        });
      });
  }, [location.pathname, location.search, navigate]);

  useEffect(() => {
    if (catalogOnly && cartOpen) {
      setCartOpen(false);
    }
  }, [catalogOnly, cartOpen]);

  const isStandalonePackRoute = location.pathname.startsWith('/pack/');
  const isAdminRoute = location.pathname.startsWith('/admin');

  // Scroll to top & update browser tab title per route
  useEffect(() => {
    if (isStandalonePackRoute) return;
    const isDirectBuilderLanding =
      location.pathname === '/build-box' &&
      (location.search.includes('builder=') || location.search.includes('collection='));
    if (isDirectBuilderLanding) {
      window.scrollTo({ top: 0 });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    const titles: Record<string, { en: string; ar: string }> = {
      '/': {
        en: 'Peyrano Chocolate Factory — Beirut Boutique (Est. 1996)',
        ar: 'مصنع بيرانو للشوكولا — بيروت منذ 1996',
      },
      '/build-box': {
        en: 'Build Your Custom Box | Peyrano Chocolate Factory',
        ar: 'صمّم علبتك الخاصة | مصنع بيرانو للشوكولا',
      },
      '/catalog': {
        en: 'Complete Chocolate Catalog | Peyrano Chocolate Factory',
        ar: 'الكتالوج الكامل | مصنع بيرانو للشوكولا',
      },
      '/about': {
        en: 'Our Story Since 1996 | Peyrano Chocolate Factory',
        ar: 'قصتنا منذ 1996 | مصنع بيرانو للشوكولا',
      },
      '/contact': {
        en: 'Contact & Tayyouneh Showroom | Peyrano Chocolate Factory',
        ar: 'اتصل بنا وصالة العرض | مصنع بيرانو للشوكولا',
      },
      '/account': {
        en: 'My Account & Order Tracking | Peyrano Chocolate Factory',
        ar: 'حسابي وتتبع الطلبات | مصنع بيرانو للشوكولا',
      },
      '/privacy': {
        en: 'Privacy Policy | Peyrano Chocolate Factory',
        ar: 'سياسة الخصوصية | مصنع بيرانو للشوكولا',
      },
      '/terms': {
        en: 'Terms of Service | Peyrano Chocolate Factory',
        ar: 'شروط الاستخدام | مصنع بيرانو للشوكولا',
      },
      '/admin': {
        en: 'Admin Portal | Peyrano Chocolate Factory',
        ar: 'بوابة الإدارة | مصنع بيرانو للشوكولا',
      },
    };
    const match = titles[location.pathname] || titles['/'];
    document.title = lang === 'ar' ? match.ar : match.en;
  }, [location.pathname, lang, isStandalonePackRoute]);

  const goToBoxBuilder = (subId?: string, weightKg?: number, builderId?: string) => {
    const params = new URLSearchParams();
    if (builderId) params.set('builder', builderId);
    if (subId) params.set('collection', subId);
    if (weightKg && Number.isFinite(weightKg)) params.set('weight', String(weightKg));
    const qs = params.toString();
    navigate(qs ? `/build-box?${qs}` : '/build-box');
  };

  const goToCatalog = (subId?: string) => {
    navigate(subId ? `/catalog?collection=${encodeURIComponent(subId)}` : '/catalog');
  };

  if (isStandalonePackRoute) {
    return (
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/pack/:orderId/:token" element={<PublicPackingFormPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors duration-300">
      {!isAdminRoute && <FestiveBanner />}
      {!isAdminRoute && <Navbar onOpenCart={() => setCartOpen(true)} />}

      {whishBanner && (
        <div className="max-w-5xl mx-auto px-4 pt-3">
          <div
            className={`rounded-2xl px-4 py-3.5 border shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm ${
              whishBanner.state === 'paid'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : whishBanner.state === 'failed'
                  ? 'bg-rose-50 border-rose-300 text-rose-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {whishBanner.state === 'verifying' ? (
                <Loader2 className="w-5 h-5 animate-spin shrink-0 text-amber-700" />
              ) : whishBanner.state === 'paid' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
              )}
              <div className="space-y-0.5">
                <p className="font-extrabold">
                  {whishBanner.state === 'verifying'
                    ? lang === 'ar'
                      ? `جاري التحقق التلقائي من دفعة ويش موني للطلب ${whishBanner.orderId}...`
                      : `Verifying Whish Money payment for order ${whishBanner.orderId}...`
                    : whishBanner.state === 'paid'
                      ? lang === 'ar'
                        ? `تم تأكيد الدفع عبر ويش موني تلقائياً للطلب ${whishBanner.orderId} ✓`
                        : `Whish Money Payment Verified Automatically for ${whishBanner.orderId} ✓`
                      : whishBanner.state === 'failed'
                        ? lang === 'ar'
                          ? `لم تكتمل عملية الدفع عبر ويش موني للطلب ${whishBanner.orderId}. طلبك محفوظ ويمكنك التواصل معنا عبر واتساب.`
                          : `Whish Money payment was not completed for ${whishBanner.orderId}. Your order is saved — contact us on WhatsApp if needed.`
                        : lang === 'ar'
                          ? `عملية ويش موني للطلب ${whishBanner.orderId} قيد المعالجة وسيتم تأكيدها تلقائياً فور اكتمالها.`
                          : `Whish Money payment for ${whishBanner.orderId} is still pending and will auto-verify once completed.`}
                </p>
                {whishBanner.ref && (
                  <p className="text-[11px] opacity-80 font-mono" dir="ltr">
                    Ref: {whishBanner.ref}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/account"
                onClick={() => setWhishBanner(null)}
                className="px-3.5 py-1.5 rounded-full bg-[#170D08] text-white text-xs font-bold hover:opacity-90 transition"
              >
                {lang === 'ar' ? 'تتبع طلبي' : 'Track My Order'}
              </Link>
              <button
                type="button"
                onClick={() => setWhishBanner(null)}
                aria-label="Dismiss payment notice"
                className="p-1.5 rounded-full hover:bg-black/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route
              path="/"
              element={
                <Storefront
                  onStartBoxBuilder={(subId, weightKg, builderId) =>
                    catalogOnly ? goToCatalog(subId) : goToBoxBuilder(subId, weightKg, builderId)
                  }
                  onOpenFullCatalog={goToCatalog}
                  onOpenAbout={() => navigate('/about')}
                  onOpenContact={() => navigate('/contact')}
                  onOpenCart={() => setCartOpen(true)}
                />
              }
            />
            <Route path="/build-box" element={<BuildBoxRoute onBoxAdded={() => setCartOpen(true)} />} />
            <Route
              path="/catalog"
              element={
                <CatalogRoute
                  onStartBoxWithSubcategory={(subId) =>
                    catalogOnly ? goToCatalog(subId) : goToBoxBuilder(subId)
                  }
                />
              }
            />
            <Route
              path="/p/:productId"
              element={
                <ProductDetailPage
                  onStartBoxWithSubcategory={(subId) =>
                    catalogOnly ? goToCatalog(subId) : goToBoxBuilder(subId)
                  }
                  onOpenCart={() => setCartOpen(true)}
                />
              }
            />
            <Route
              path="/about"
              element={
                <AboutPage
                  onStartBoxBuilder={() => (catalogOnly ? goToCatalog() : goToBoxBuilder())}
                  onOpenContact={() => navigate('/contact')}
                />
              }
            />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/privacy" element={<LegalPage mode="privacy" />} />
            <Route path="/terms" element={<LegalPage mode="terms" />} />
            <Route
              path="/admin"
              element={
                <AdminAuthGate>
                  {({ adminEmail, onLogout }) => (
                    <AdminPortal adminEmail={adminEmail} onLogout={onLogout} />
                  )}
                </AdminAuthGate>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      <CartCheckoutDrawer
        open={cartOpen && !catalogOnly}
        onClose={() => setCartOpen(false)}
        onStartBuilding={() => (catalogOnly ? goToCatalog() : goToBoxBuilder())}
      />

      {!location.pathname.startsWith('/admin') && <SiteFooter />}
      <FloatingWhatsappButton />
    </div>
  );
};

export function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}

export default App;
