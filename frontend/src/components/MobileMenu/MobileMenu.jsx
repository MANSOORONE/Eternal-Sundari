import React from 'react';
import { Link, useLocation } from 'react-router-dom';

export default function MobileMenu({ isOpen, onClose }) {
  const location = useLocation();
  const isHome = location.pathname === '/';

  const handleLinkClick = () => {
    onClose();
  };

  return (
    <div className={`mobile-menu ${isOpen ? 'open' : ''}`} id="mobileMenu">
      <nav>
        {isHome ? (
          <>
            <a href="#collections" onClick={handleLinkClick}>Collections</a>
            <a href="#story" onClick={handleLinkClick}>Our Story</a>
            <a href="#lookbook" onClick={handleLinkClick}>Lookbook</a>
            <a href="#arrivals" onClick={handleLinkClick}>New Arrivals</a>
            <Link to="/collections" onClick={handleLinkClick}>All Catalog</Link>
            <a href="#contact" onClick={handleLinkClick}>Contact</a>
          </>
        ) : (
          <>
            <Link to="/" onClick={handleLinkClick}>Home</Link>
            <Link to="/collections" onClick={handleLinkClick}>Collections</Link>
            <Link to="/#story" onClick={handleLinkClick}>Our Story</Link>
            <Link to="/#lookbook" onClick={handleLinkClick}>Lookbook</Link>
            <Link to="/#contact" onClick={handleLinkClick}>Contact</Link>
          </>
        )}
      </nav>
      <p className="mobile-menu-tag">Where Elegance Meets Eternity</p>
    </div>
  );
}
