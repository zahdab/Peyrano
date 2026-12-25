import React, { useState } from 'react';
import { AboutPage } from './components/AboutPage';
import { AdminPortal } from './components/AdminPortal';
import { BoxBuilder } from './components/BoxBuilder';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { CatalogBrowser } from './components/CatalogBrowser';
import { ContactPage } from './components/ContactPage';
import { FestiveBanner } from './components/FestiveBanner';
import { Navbar, type ActivePage } from './components/Navbar';
import { Storefront } from './components/Storefront';
import { StoreProvider } from './context/StoreContext';

const AppShell: React.FC = () => {
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [builderSubId, setBuilderSubId] = useState<string | undefined>(undefined);
  const [catalogSubId, setCatalogSubId] = useState<string | undefined>(undefined);
  const [cartOpen, setCartOpen] = useState(false);

  const handleStartBoxBuilder = (subId?: string) => {
    setBuilderSubId(subId);
    setActivePage('builder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCatalog = (subId?: string) => {
    setCatalogSubId(subId);
    setActivePage('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (page: ActivePage) => {
    if (page === 'builder') setBuilderSubId(undefined);
    if (page === 'catalog') setCatalogSubId(undefined);
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors duration-300">
      <FestiveBanner />
      <Navbar
        activePage={activePage}
        onNavigate={handleNavigate}
        onOpenCart={() => setCartOpen(true)}
      />

      <main>
        {activePage === 'home' && (
          <Storefront
            onStartBoxBuilder={handleStartBoxBuilder}
            onOpenFullCatalog={handleOpenCatalog}
            onOpenAbout={() => handleNavigate('about')}
            onOpenContact={() => handleNavigate('contact')}
          />
        )}
        {activePage === 'builder' && (
          <BoxBuilder
            initialSubcategoryId={builderSubId}
            onBoxAdded={() => setCartOpen(true)}
          />
        )}
        {activePage === 'catalog' && (
          <CatalogBrowser
            initialSubcategoryId={catalogSubId}
            onStartBoxWithSubcategory={(subId) => handleStartBoxBuilder(subId)}
          />
        )}
        {activePage === 'about' && (
          <AboutPage
            onStartBoxBuilder={() => handleStartBoxBuilder()}
            onOpenContact={() => handleNavigate('contact')}
          />
        )}
        {activePage === 'contact' && <ContactPage />}
        {activePage === 'admin' && <AdminPortal />}
      </main>

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onStartBuilding={() => handleStartBoxBuilder()}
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
