import React, { useState, useEffect, useRef } from 'react';
import { commerceEnabled, createCommerceClient, cartIdentities } from '../services/phase1Commerce';
import { getProductById } from '../services/api';
import { readAuthSession } from '../services/customerProfile';
import { selectVariant } from '../services/variantIdentity';
import cartStore from '../store/cartStore';
import wishlistStore from '../store/wishlistStore';

// No background synchronization or destructive implicit merge. Each direction is an
// explicit operation with latest revision and confirmation; conflict retains local data.
export default function CommerceSyncPanel({ accessToken = null }) {
  const [client] = useState(() => commerceEnabled ? createCommerceClient() : null);
  const [snapshot, setSnapshot] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [hasGuest, setHasGuest] = useState(() => client?.hasGuest() || false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { setSnapshot(null); setNotice(''); setError(''); }, [accessToken]);
  if (!client) return null;

  function assertIdentity() {
    if (!mounted.current || (readAuthSession()?.access_token || null) !== accessToken) throw new Error('Account changed. Reopen saved lists.');
  }

  async function run(action) {
    setBusy(true); setError(''); setNotice('');
    try { assertIdentity(); await action(); assertIdentity(); }
    catch (err) { setError(err.message); if (err.status === 409) setSnapshot(null); }
    finally { setBusy(false); setHasGuest(client.hasGuest()); }
  }

  async function upload(kind) {
    if (!snapshot || !window.confirm(`Replace your saved ${kind} with the items on this device?`)) return;
    if (kind === 'cart') {
      const lines = await cartIdentities(cartStore.getItems(), getProductById, selectVariant);
      assertIdentity();
      setSnapshot(await client.replaceCart(snapshot.cart.revision, lines, accessToken));
    } else {
      // Current storefront wishlist is product-level; never silently discard a
      // server-side variant-specific wishlist entry.
      if (snapshot.wishlist.items.some(item => item.variant_id)) throw new Error('Saved wishlist has variant-specific entries; review before replacing.');
      const lines = wishlistStore.getItems().map(item => ({ product_id: item.productId || item.id, variant_id: null }));
      assertIdentity();
      setSnapshot(await client.replaceWishlist(snapshot.wishlist.revision, lines, accessToken));
    }
    setNotice('Saved successfully.');
  }

  async function download(kind) {
    if (!window.confirm(`Replace the local ${kind} with your saved ${kind}?`)) return;
    const fresh = await client.read(accessToken);
    const rows = await Promise.all(fresh[kind].items.map(async line => {
      const product = await getProductById(line.product_id);
      if (!product) throw new Error('A saved product is currently unavailable. Your local list was not changed.');
      const base = { productId: product.id, id: product.id, sku: product.sku, name: product.name, slug: product.slug,
        price: Number(product.price), comparePrice: Number(product.comparePrice || 0), image: product.images?.[0] || product.thumbnail, category: product.category };
      if (kind === 'wishlist') {
        if (line.variant_id) throw new Error('Variant-specific wishlist display is not available yet; local list preserved.');
        return base;
      }
      const variant = product.variants?.find(v => v.id === line.variant_id);
      if (!variant) throw new Error('A saved variant is currently unavailable. Your local bag was not changed.');
      return { ...base, variantId: variant.id, variantKey: variant.id, quantity: line.quantity, size: variant.size,
        color: { code: variant.color_code, name: variant.color_name, hex: variant.color_hex }, currency: product.currency,
        price: Number(variant.price_override ?? product.price) };
    }));
    assertIdentity();
    if (kind === 'cart') cartStore.replaceFromServer(rows);
    else wishlistStore.replaceFromServer(rows);
    setSnapshot(fresh); setNotice('Loaded saved list.');
  }

  return (
    <section className="es-account-form" style={{ marginTop: '20px' }}>
      <h3>Saved shopping bag and wishlist</h3>
      {!accessToken && !hasGuest && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(async () => { await client.createGuest(); setSnapshot(await client.read()); })}>Start guest session</button>}
      {(accessToken || hasGuest) && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(async () => setSnapshot(await client.read(accessToken)))}>Check saved lists</button>}
      {accessToken && hasGuest && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(async () => { setSnapshot(await client.merge(accessToken)); setNotice('Guest lists merged into your account. Load saved lists to this device when ready.'); })}>Merge saved guest lists</button>}
      {snapshot && ['cart','wishlist'].map(kind => <div key={kind}>
        <p>{kind === 'cart' ? 'Saved bag' : 'Saved wishlist'}: {snapshot[kind].items.length} line(s)</p>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(() => upload(kind))}>Save local {kind}</button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(() => download(kind))}>Load saved {kind}</button>
      </div>)}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
