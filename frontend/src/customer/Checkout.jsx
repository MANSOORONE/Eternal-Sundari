import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import useCart from '../hooks/useCart';
import { createOrderClient, orderEnabled } from '../services/phase1Orders';
import { cartIdentities } from '../services/phase1Commerce';
import { getProductById } from '../services/api';
import { selectVariant } from '../services/variantIdentity';

export default function Checkout() {
  const { items, subtotal, savings, count } = useCart();
  const [pin, setPin] = useState('');
  const [method, setMethod] = useState('online');
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bagKey = JSON.stringify(items.map(i => [i.variantKey, i.quantity]));
  const preview = quote?.bagKey === bagKey && quote?.pin === pin && quote?.method === method ? quote.data : null;
  async function estimate() {
    setBusy(true); setError(''); setQuote(null);
    try {
      const lines = await cartIdentities(items, getProductById, selectVariant);
      const data = await createOrderClient().quote(lines, pin, method);
      setQuote({ bagKey, pin, method, data });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="container" style={{ padding: '140px 24px 80px', minHeight: '80vh' }}>
      <nav className="collection-hero-breadcrumb" style={{ marginBottom: '24px' }}>
        <Link to="/">Atelier</Link> &bull; <Link to="/collections">Collections</Link> &bull; <span>Checkout</span>
      </nav>

      <h1 className="section-heading" style={{ marginBottom: '16px' }}>Atelier Checkout</h1>
      <p style={{ color: 'var(--color-text-muted)', marginBottom: '40px' }}>
        Checkout is currently in development. No order or payment will be submitted from this page.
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
              <input type="text" inputMode="numeric" maxLength={6} aria-label="Delivery PIN" value={pin} onChange={e => setPin(e.target.value)} placeholder="PIN Code" style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid #ddd' }} />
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

          {orderEnabled && (
            <div style={{ marginTop: '24px' }}>
              <label htmlFor="checkout-method">Payment method (estimate only)</label>
              <select id="checkout-method" value={method} onChange={e => setMethod(e.target.value)}>
                <option value="online">Online — test only</option>
                <option value="cod">Cash on delivery — OTP required</option>
              </select>
              <button className="btn btn-primary" type="button" disabled={busy || count === 0 || !/^[0-9]{6}$/.test(pin)}
                onClick={estimate} style={{ width: '100%', marginTop: '12px' }}>
                {busy ? 'Checking…' : 'Check delivery and estimate'}
              </button>
              {error && <p role="alert">{error}</p>}
              {preview && <div aria-live="polite" style={{ marginTop: '16px' }}>
                <p>Items: ₹{preview.subtotal}</p>
                <p>Delivery: ₹{preview.shipping}</p>
                <p>COD fee: ₹{preview.cod_fee}</p>
                <strong>Server estimate: ₹{preview.grand_total}</strong>
                <p>Subject to final stock, tax and pricing checks.</p>
              </div>}
            </div>
          )}
          <button className="btn btn-primary" type="button" disabled style={{ width: '100%', marginTop: '28px' }}>
            Order placement unavailable
          </button>
        </div>
      </div>
    </main>
  );
}
