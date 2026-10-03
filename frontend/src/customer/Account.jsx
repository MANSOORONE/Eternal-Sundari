import React from 'react';
import { Link } from 'react-router-dom';

export default function Account() {
  return (
    <main className="container" style={{ padding: '140px 24px 80px', minHeight: '80vh', textAlign: 'center' }}>
      <h1 className="section-heading" style={{ margin: '0 auto 16px' }}>Atelier Account</h1>
      <p style={{ color: 'var(--color-text-muted)', maxWidth: '540px', margin: '0 auto 32px' }}>
        Supabase Authentication (Email/Password & Google OAuth) and customer profile synchronization will be activated in Phase 5.
      </p>
      <div style={{ display: 'inline-flex', gap: '16px' }}>
        <Link to="/collections" className="btn btn-primary">
          Explore Collections
        </Link>
        <Link to="/" className="btn btn-ghost">
          Return Home
        </Link>
      </div>
    </main>
  );
}
