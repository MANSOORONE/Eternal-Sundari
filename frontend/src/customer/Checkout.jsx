import React from 'react';
import { Link } from 'react-router-dom';
import useCart from '../hooks/useCart';

export default function Checkout() {
  const { items, subtotal, savings, count } = useCart();

  return (
    <main className="container" style={{ padding: '140px 24px 80px', minHeight: '80vh' }}>
      <nav className="collection-hero-breadcrumb" style={{ marginBottom: '24px' }}>
        <Link to="/">Atelier</Link> &bull; <Link to="/collections">Collections</Link> &bull; <span>Checkout</span>
      </nav>

      <h1 className="section-heading" style={{ marginBottom: '16px' }}>Atelier Checkout</h1>
      <p style={{ color: 'var(--color-text-muted)', marginBottom: '40px' }}>
        Phase 1 Frontend Foundation: Backend order processing, Razorpay integration, and Cash on Delivery will be connected in subsequent phases.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '40px' }}>
        <div style={{ background: 'var(--color-white)', padding: '32px', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-soft)' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--color-emerald)', marginBottom: '20px', fontSize: '1.4rem' }}>
            Shipping & Guest Details
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <input type="text" placeholder="Full Name" style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid #ddd' }} />
            <input type="email" placeholder="Email Address" style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid #ddd' }} />
            <input type="tel" placeholder="Mobile Number (+91)" style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid #ddd' }} />
            <input type="text" placeholder="Address (House/Flat, Street)" style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid #ddd' }} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <input type="text" placeholder="City" style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid #ddd' }} />
              <input type="text" placeholder="PIN Code" style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid #ddd' }} />
            </div>
          </div>
        </div>

        <div style={{ background: 'var(--color-white)', padding: '32px', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-soft)' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--color-emerald)', marginBottom: '20px', fontSize: '1.4rem' }}>
            Order Summary ({count} items)
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', borderBottom: '1px solid #eee', paddingBottom: '20px' }}>
            {items.map((item) => (
              <div key={item.variantKey} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong style={{ fontSize: '0.9rem' }}>{item.name}</strong>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                    Qty: {item.quantity} | {item.size}
                  </div>
                </div>
                <span>₹{(item.price * item.quantity).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
            <span>Estimated Total:</span>
            <span style={{ color: 'var(--color-emerald)', fontSize: '1.2rem' }}>₹{subtotal.toLocaleString('en-IN')}</span>
          </div>

          {savings > 0 && (
            <p style={{ color: 'var(--color-gold-deep)', fontSize: '0.85rem', marginTop: '8px' }}>
              ✦ Total savings: ₹{savings.toLocaleString('en-IN')}
            </p>
          )}

          <button
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '28px' }}
            onClick={() => alert('Order processing and payment gateways will be activated in Phase 7.')}
          >
            Complete Order (Phase 7 Gateway)
          </button>
        </div>
      </div>
    </main>
  );
}
