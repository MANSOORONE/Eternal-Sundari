import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main className="container pdp-page" style={{ textAlign: 'center', padding: '160px 20px' }}>
      <p style={{ color: 'var(--color-gold)', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
        404 — Atelier Passage Not Found
      </p>
      <h1 style={{ fontFamily: 'var(--font-display)', color: 'var(--color-emerald)', marginTop: '12px' }}>
        This Curated Path Does Not Exist
      </h1>
      <p style={{ marginTop: '16px', color: 'var(--color-text-muted)' }}>
        The page you requested may have moved or is not part of the current collection.
      </p>
      <Link to="/collections?category=sarees" className="btn btn-primary" style={{ marginTop: '28px' }}>
        Explore Sarees
      </Link>
    </main>
  );
}
