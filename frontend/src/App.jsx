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

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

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
      <ScrollToTop />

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
