/**
 * Eternal Sundari - CartStore
 * Client-side Cart state manager using versioned localStorage ('es_cart_v1').
 * Dispatches 'es:cart-updated' CustomEvent and supports listener subscriptions.
 */

const STORAGE_KEY = 'es_cart_v1';
const CURRENT_VERSION = 1;
export const FREE_SHIPPING_THRESHOLD = 15000;

class CartStore {
  constructor() {
    this._items = [];
    this._listeners = new Set();
    this._isInitialized = false;
    this._init();
  }

  _init() {
    if (this._isInitialized) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === CURRENT_VERSION && Array.isArray(parsed.items)) {
            this._items = parsed.items;
          } else {
            this._items = [];
            this._persist();
          }
        }
      }
    } catch (e) {
      console.error('[CartStore] Error reading storage:', e);
      this._items = [];
    } finally {
      this._isInitialized = true;
    }
  }

  _persist() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const payload = {
          version: CURRENT_VERSION,
          items: this._items
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      }
    } catch (e) {
      console.error('[CartStore] Failed to write storage:', e);
    }
    this._notify();
  }

  _notify() {
    const summary = this.getSummary();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('es:cart-updated', {
          detail: {
            items: [...this._items],
            ...summary
          }
        })
      );
    }
    this._listeners.forEach((listener) => {
      try {
        listener(this._items, summary);
      } catch (err) {
        console.error('[CartStore] Listener error:', err);
      }
    });
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  generateVariantKey(sku, colorCode, size) {
    const s = (sku || 'SKU').trim().toUpperCase();
    const c = (colorCode || 'DEF').trim().toUpperCase();
    let sz = (size || 'FS').trim().replace(/\s+/g, '').toUpperCase();
    if (sz === 'FREESIZE' || sz === 'FREE') {
      sz = 'FS';
    }
    return `${s}-${c}-${sz}`;
  }

  getItems() {
    this._init();
    return [...this._items];
  }

  getItem(variantKey) {
    this._init();
    return this._items.find((item) => item.variantKey === variantKey) || null;
  }

  getSummary() {
    this._init();
    const count = this._items.reduce((sum, item) => sum + (item.quantity || 0), 0);
    const subtotal = this._items.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (item.quantity || 0),
      0
    );
    const savings = this._items.reduce((sum, item) => {
      const cmp = Number(item.comparePrice);
      const prc = Number(item.price);
      if (cmp > prc) {
        return sum + (cmp - prc) * (item.quantity || 0);
      }
      return sum;
    }, 0);

    const freeShippingRemaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
    const eligibleForFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;
    const freeShippingPercent = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));

    return {
      count,
      subtotal,
      savings,
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      freeShippingRemaining,
      eligibleForFreeShipping,
      freeShippingPercent
    };
  }

  addItem(product, variant = {}, quantity = 1) {
    this._init();
    if (!product || !product.id) {
      throw new Error('Valid product required to add to cart');
    }

    const qtyToAdd = Math.max(1, parseInt(quantity, 10) || 1);
    const color = variant.color || product.colors?.[0] || { name: 'Default', hex: '#000', code: 'DEF' };
    const size = variant.size || product.sizes?.[0] || 'Free Size';
    const variantKey = variant.variantKey || this.generateVariantKey(product.sku, color.code, size);

    const existingIndex = this._items.findIndex((item) => item.variantKey === variantKey);

    if (existingIndex >= 0) {
      this._items[existingIndex].quantity += qtyToAdd;
      this._items[existingIndex].updatedAt = new Date().toISOString();
    } else {
      const primaryImage =
        Array.isArray(product.images) && product.images.length > 0
          ? product.images[0]
          : product.thumbnail || '/assets/luxury-book/lookbook-1.png';

      const newItem = {
        variantKey,
        productId: product.id,
        sku: product.sku || '',
        name: product.name || '',
        slug: product.slug || '',
        color: {
          name: color.name || 'Default',
          hex: color.hex || '#000000',
          code: color.code || 'DEF'
        },
        size: size,
        price: Number(product.price) || 0,
        comparePrice: Number(product.comparePrice) || 0,
        currency: product.currency || 'INR',
        image: primaryImage,
        quantity: qtyToAdd,
        addedAt: new Date().toISOString()
      };
      this._items.push(newItem);
    }

    this._persist();
    return [...this._items];
  }

  updateQuantity(variantKey, quantity) {
    this._init();
    const newQty = parseInt(quantity, 10);
    const idx = this._items.findIndex((item) => item.variantKey === variantKey);
    if (idx === -1) return false;

    if (isNaN(newQty) || newQty <= 0) {
      this._items.splice(idx, 1);
    } else {
      this._items[idx].quantity = Math.min(newQty, 99);
      this._items[idx].updatedAt = new Date().toISOString();
    }

    this._persist();
    return true;
  }

  removeItem(variantKey) {
    this._init();
    const initialLen = this._items.length;
    this._items = this._items.filter((item) => item.variantKey !== variantKey);
    if (this._items.length !== initialLen) {
      this._persist();
      return true;
    }
    return false;
  }

  clear() {
    this._items = [];
    this._persist();
  }
}

export const cartStore = new CartStore();
export default cartStore;