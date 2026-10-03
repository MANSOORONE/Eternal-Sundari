import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer" id="contact">
      <div className="footer-top container">
        <div className="footer-brand">
          <Link to="/" className="footer-brand-mark footer-logo-link" aria-label="Eternal Sundari home">
            <img className="footer-logo" src="/assets/main_logo.png" alt="Eternal Sundari" />
            <span className="footer-brand-name">
              <span className="brand-line">Eternal</span>
              <span className="brand-line">Sundari</span>
            </span>
          </Link>
          <p>Where Elegance Meets Eternity</p>
        </div>

        <div className="footer-links">
          <div className="footer-col">
            <h4>Explore</h4>
            <Link to="/">Home</Link>
            <Link to="/collections">Collections</Link>
            <a href="/#story">About</a>
            <a href="#contact">Contact</a>
          </div>
          <div className="footer-col">
            <h4>Follow</h4>
            <a href="https://instagram.com" target="_blank" rel="noopener noreferrer">
              Instagram
            </a>
            <a href="https://whatsapp.com" target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </div>
          <div className="footer-col">
            <h4>Legal</h4>
            <Link to="/#privacy">Privacy Policy</Link>
          </div>
        </div>
      </div>

      <div className="footer-bottom container">
        <p>&copy; 2026 EternalSundari. All Rights Reserved.</p>
      </div>
    </footer>
  );
}
