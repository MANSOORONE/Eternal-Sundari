import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useCart from '../../hooks/useCart';
import useWishlist from '../../hooks/useWishlist';

export default function Header({ onOpenCart, onToggleMobileMenu, isMobileMenuOpen }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const location = useLocation();
  const { count: cartCount } = useCart();
  const { count: wishlistCount } = useWishlist();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 80);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isHome = location.pathname === '/';

  return (
    <header className={`site-header ${isScrolled ? 'scrolled' : ''}`} id="siteHeader">
      <div className="header-inner">
        {/* LEFT: Circular Logo Pill + Brand Name */}
        <div className="brand-group">
          <Link to="/" className="brand-mark" aria-label="Eternal Sundari home">
            <img className="brand-logo" src="/assets/main_logo.png" alt="Eternal Sundari" />
          </Link>
          <Link to="/" className="brand-name" aria-label="Eternal Sundari home">
            Eternal Sundari
          </Link>
        </div>

        {/* CENTRE: Floating Nav Pill */}
        <nav className="primary-nav" id="primaryNav">
          {isHome ? (
            <>
              <a href="#collections">Collections</a>
              <a href="#story">Our Story</a>
              <a href="#lookbook">Lookbook</a>
              <a href="#arrivals">New Arrivals</a>
              <Link to="/collections">All Catalog</Link>
              <a href="#contact">Contact</a>
            </>
          ) : (
            <>
              <Link to="/">Home</Link>
              <Link to="/collections" className={location.pathname === '/collections' ? 'active' : ''}>
                Collections
              </Link>
              <Link to="/#story">Our Story</Link>
              <Link to="/#lookbook">Lookbook</Link>
              <Link to="/#contact">Contact</Link>
            </>
          )}
        </nav>

        {/* RIGHT: Icon buttons + mobile toggle */}
        <div className="header-actions">
          <button className="icon-btn" id="searchToggle" aria-label="Search">
            <img src="/assets/nav-icons/search.png" alt="Search" className="nav-icon" />
          </button>

          <Link to="/collections" className="icon-btn" id="wishlistToggle" aria-label={`View wishlist (${wishlistCount} items)`}>
            <img src="/assets/nav-icons/favorite.png" alt="Wishlist" className="nav-icon" />
            {wishlistCount > 0 && (
              <span className="header-badge badge-pop">
                {wishlistCount > 99 ? '99+' : wishlistCount}
              </span>
            )}
          </Link>

          <button
            className="icon-btn"
            id="cartToggle"
            aria-label={`View cart (${cartCount} items)`}
            onClick={onOpenCart}
          >
            <img src="/assets/nav-icons/cart.png" alt="Cart" className="nav-icon" />
            {cartCount > 0 && (
              <span className="header-badge badge-pop">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </button>

          <Link to="/account" className="icon-btn" id="accountToggle" aria-label="Account">
            <img src="/assets/nav-icons/profile.png" alt="Account" className="nav-icon" />
          </Link>

          <button
            className={`menu-toggle ${isMobileMenuOpen ? 'open' : ''}`}
            id="menuToggle"
            aria-label="Toggle menu"
            aria-expanded={isMobileMenuOpen}
            onClick={onToggleMobileMenu}
          >
            <img src="/assets/nav-icons/menu.png" alt="Menu" className="nav-icon nav-icon--menu" />
          </button>
        </div>
      </div>
    </header>
  );
}
