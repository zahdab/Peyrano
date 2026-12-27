import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { FestiveBanner } from './components/FestiveBanner';
import { Navbar } from './components/Navbar';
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

const PageLoader: React.FC = () => (
  <div className="min-h-[55vh] flex items-center justify-center p-8">
    <div className="w-8 h-8 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
  </div>
);

const BuildBoxRoute: React.FC<{ onBoxAdded: () => void }> = ({ onBoxAdded }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const collection = searchParams.get('collection') || undefined;
  const weightParam = searchParams.get('weight');
  const initialWeightKg = weightParam ? Number(weightParam) : undefined;

  return (
    <BoxBuilder
      initialSubcategoryId={collection}
      initialWeightKg={initialWeightKg && Number.isFinite(initialWeightKg) ? initialWeightKg : undefined}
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

  useEffect(() => {
    if (catalogOnly && cartOpen) {
      setCartOpen(false);
    }
  }, [catalogOnly, cartOpen]);

  // Scroll to top & update browser tab title per route
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
  }, [location.pathname, lang]);

  const goToBoxBuilder = (subId?: string, weightKg?: number) => {
    const params = new URLSearchParams();
    if (subId) params.set('collection', subId);
    if (weightKg && Number.isFinite(weightKg)) params.set('weight', String(weightKg));
    const qs = params.toString();
    navigate(qs ? `/build-box?${qs}` : '/build-box');
  };

  const goToCatalog = (subId?: string) => {
    navigate(subId ? `/catalog?collection=${encodeURIComponent(subId)}` : '/catalog');
  };

  return (
    <div className="min-h-screen bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors duration-300">
      <FestiveBanner />
      <Navbar onOpenCart={() => setCartOpen(true)} />

      <main>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route
              path="/"
              element={
                <Storefront
                  onStartBoxBuilder={(subId, weightKg) =>
                    catalogOnly ? goToCatalog(subId) : goToBoxBuilder(subId, weightKg)
                  }
                  onOpenFullCatalog={goToCatalog}
                  onOpenAbout={() => navigate('/about')}
                  onOpenContact={() => navigate('/contact')}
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
