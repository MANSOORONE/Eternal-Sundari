import React, { useState, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import useLenis from './hooks/useLenis';

// Global Components
import Header from './components/Header/Header';
import Footer from './components/Footer/Footer';
import CartDrawer from './components/CartDrawer/CartDrawer';
import MobileMenu from './components/MobileMenu/MobileMenu';
import CustomCursor from './components/CustomCursor/CustomCursor';
import Preloader from './components/Preloader/Preloader';

// Pages
import Home from './pages/Home/Home';
import Collection from './pages/Collection/Collection';
import ProductDetail from './pages/ProductDetail/ProductDetail';
import Checkout from './customer/Checkout';
import Account from './customer/Account';
import Dashboard from './admin/Dashboard';
import NotFound from './pages/NotFound/NotFound';

function ScrollManager() {
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    let cancelled = false;

    const scroll = () => {
      if (cancelled) return;

      if (hash) {
        const target = document.getElementById(decodeURIComponent(hash.slice(1)));
        if (target) {
          if (window.__lenis) {
            window.__lenis.scrollTo(target, { immediate: true });
          } else {
            target.scrollIntoView({ behavior: 'auto', block: 'start' });
          }
          return;
        }
      }

      if (window.__lenis) {
        window.__lenis.scrollTo(0, { immediate: true });
      } else {
        window.scrollTo(0, 0);
      }
    };

    requestAnimationFrame(scroll);
    return () => { cancelled = true; };
  }, [pathname, search, hash]);

  return null;
}

export default function App() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showPreloader, setShowPreloader] = useState(true);

  // Initialize Lenis smooth scroll
  useLenis();

  return (
    <div className="app-root">
      {/* Scroll restoration */}
      <ScrollManager />

      {/* Preloader */}
      {showPreloader && <Preloader onComplete={() => setShowPreloader(false)} />}

      {/* Custom Desktop Luxury Cursor */}
      <CustomCursor />

      {/* Site Header */}
      <Header
        onOpenCart={() => setIsCartOpen(true)}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        isMobileMenuOpen={isMobileMenuOpen}
      />

      {/* Mobile Drawer Menu */}
      <MobileMenu
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
      />

      {/* Main View Routes */}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/collections" element={<Collection />} />
        <Route
          path="/product/:slug"
          element={<ProductDetail onOpenCart={() => setIsCartOpen(true)} />}
        />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/account" element={<Account />} />
        <Route path="/admin" element={<Dashboard />} />
        <Route path="*" element={<NotFound />} />
      </Routes>

      {/* Site Footer */}
      <Footer />

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
      />
    </div>
  );
}