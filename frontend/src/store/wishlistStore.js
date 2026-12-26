/**
 * Eternal Sundari - WishlistStore
 * Client-side Wishlist state manager using versioned localStorage ('es_wishlist_v1').
 * Dispatches 'es:wishlist-updated' CustomEvent and supports listener subscriptions.
 */

const STORAGE_KEY = 'es_wishlist_v1';
const CURRENT_VERSION = 1;

class WishlistStore {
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
      console.error('[WishlistStore] Error reading storage:', e);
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
      console.error('[WishlistStore] Failed to write storage:', e);
    }
    this._notify();
  }

  _notify() {
    const count = this._items.length;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('es:wishlist-updated', {
          detail: {
            items: [...this._items],
            count
          }
        })
      );
    }
    this._listeners.forEach((listener) => {
      try {
        listener(this._items, count);
      } catch (err) {
        console.error('[WishlistStore] Listener error:', err);
      }
    });
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  getItems() {
    this._init();
    return [...this._items];
  }

  getCount() {
    this._init();
    return this._items.length;
  }

  isInWishlist(productId) {
    this._init();
    if (!productId) return false;
    return this._items.some((item) => item.productId === productId || item.id === productId);
  }

  toggle(product) {
    this._init();
    if (!product || !product.id) return false;
    const exists = this.isInWishlist(product.id);
    if (exists) {
      this.removeItem(product.id);
      return false; // removed
    } else {
      this.addItem(product);
      return true; // added
    }
  }

  addItem(product) {
    this._init();
    if (!product || !product.id) return;
    if (this.isInWishlist(product.id)) return;

    const primaryImage =
      Array.isArray(product.images) && product.images.length > 0
        ? product.images[0]
        : product.thumbnail || '/assets/luxury-book/lookbook-1.png';

    const item = {
      productId: product.id,
      id: product.id,
      sku: product.sku || '',
      name: product.name || '',
      slug: product.slug || '',
      price: Number(product.price) || 0,
      comparePrice: Number(product.comparePrice) || 0,
      image: primaryImage,
      category: product.category || '',
      addedAt: new Date().toISOString()
    };

    this._items.push(item);
    this._persist();
  }

  removeItem(productId) {
    this._init();
    const initialLen = this._items.length;
    this._items = this._items.filter(
      (item) => item.productId !== productId && item.id !== productId
    );
    if (this._items.length !== initialLen) {
      this._persist();
      return true;
    }
    return false;
  }

  replaceFromServer(items) {
    this._items = items.map(item => ({ ...item }));
    this._persist();
  }

  clear() {
    this._items = [];
    this._persist();
  }
}

export const wishlistStore = new WishlistStore();
export default wishlistStore;
