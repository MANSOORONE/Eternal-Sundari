import React from 'react';
import { Link } from 'react-router-dom';

export default function Dashboard() {
  return (
    <main className="container" style={{ padding: '140px 24px 80px', minHeight: '80vh' }}>
      <h1 className="section-heading" style={{ marginBottom: '16px' }}>Atelier Admin Portal</h1>
      <p style={{ color: 'var(--color-text-muted)', marginBottom: '32px' }}>
        Phase 8 Admin Management: Products, Categories, Stock Inventory, and Orders will be managed here.
      </p>
      <div style={{ background: 'var(--color-white)', padding: '32px', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-soft)' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', color: 'var(--color-emerald)', marginBottom: '12px' }}>
          Platform Architecture Status
        </h3>
        <ul style={{ lineHeight: '2', color: 'var(--color-text-muted)' }}>
          <li>✓ Phase 0 — Architecture Blueprint Complete</li>
          <li>✓ Phase 1 — React + Vite UI Foundation Established</li>
          <li>⏳ Phase 2 — FastAPI Backend (Pending)</li>
          <li>⏳ Phase 3 — Supabase PostgreSQL Schema (Pending)</li>
          <li>⏳ Phase 8 — Admin Portal Implementation (Pending)</li>
        </ul>
        <div style={{ marginTop: '24px' }}>
          <Link to="/" className="btn btn-primary">
            Return to Storefront
          </Link>
        </div>
      </div>
    </main>
  );
}
