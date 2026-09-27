/**
 * Eternal Sundari - WishlistStore (Singleton)
 * Decoupled client-side Wishlist repository using versioned localStorage.
 * Dispatches 'es:wishlist-updated' on window upon mutations.
 */

import { AppError, errorHandler } from '../utils/errorHandler.js';

const STORAGE_KEY = 'es_wishlist_v1';
const CURRENT_VERSION = 1;

class WishlistStore {
  constructor() {
    if (WishlistStore.instance) {
      return WishlistStore.instance;
    }

    this._items = [];
    this._isInitialized = false;

    WishlistStore.instance = this;
  }

  /**
   * Initializes store and reads from localStorage
   * @private
   */
  async _init() {
    if (this._isInitialized) return;

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === CURRENT_VERSION && Array.isArray(parsed.items)) {
            this._items = parsed.items;
          } else {
            console.warn('[WishlistStore] Invalid or outdated storage schema, resetting.');
            this._items = [];
            this._persist();
          }
        } else {
          this._items = [];
        }
      }
    } catch (err) {
      console.error('[WishlistStore] Failed to read localStorage:', err);
      this._items = [];
    } finally {
      this._isInitialized = true;
    }
  }

  /**
   * Persists items to localStorage and dispatches event
   * @private
   */
  _persist() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const payload = {
          version: CURRENT_VERSION,
          items: this._items
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      }
    } catch (err) {
      errorHandler.handle(
        new AppError('Failed to persist wishlist to storage', 'STORAGE_WRITE_ERROR', 500, { err }),
        'WishlistStore._persist',
        false
      );
    }

    this._dispatchUpdate();
  }

  /**
   * Dispatches CustomEvent 'es:wishlist-updated'
   * @private
   */
  _dispatchUpdate() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('es:wishlist-updated', {
          detail: {
            items: [...this._items],
            count: this._items.length
          }
        })
      );
    }
  }

  /**
   * Returns copy of all wishlist items
   * @returns {Promise<Array<Object>>}
   */
  async getItems() {
    await this._init();
    return [...this._items];
  }

  /**
   * Checks if product exists in wishlist
   * @param {string} productId
   * @returns {Promise<boolean>}
   */
  async isInWishlist(productId) {
    await this._init();
    if (!productId) return false;
    return this._items.some((item) => item.productId === productId);
  }

  /**
   * Alias for isInWishlist
   * @param {string} productId
   * @returns {Promise<boolean>}
   */
  async hasItem(productId) {
    return this.isInWishlist(productId);
  }

  /**
   * Add a product to wishlist
   * @param {Object} product
   * @returns {Promise<boolean>} - true if added, false if already present
   */
  async addItem(product) {
    await this._init();

    if (!product || !product.id) {
      throw new AppError('Valid product with id is required to add to wishlist', 'INVALID_PRODUCT', 400);
    }

    const exists = this._items.some((item) => item.productId === product.id);
    if (exists) {
      return false;
    }

    const item = {
      productId: product.id,
      sku: product.sku || '',
      name: product.name || '',
      slug: product.slug || '',
      price: product.price || 0,
      comparePrice: product.comparePrice || null,
      image: product.thumbnail || product.images?.[0] || '',
      addedAt: new Date().toISOString()
    };

    this._items.push(item);
    this._persist();
    return true;
  }

  /**
   * Remove a product from wishlist
   * @param {string} productId
   * @returns {Promise<boolean>} - true if removed, false if not found
   */
  async removeItem(productId) {
    await this._init();
    if (!productId) return false;

    const initialLength = this._items.length;
    this._items = this._items.filter((item) => item.productId !== productId);

    if (this._items.length !== initialLength) {
      this._persist();
      return true;
    }

    return false;
  }

  /**
   * Toggles product in wishlist (adds if absent, removes if present)
   * @param {Object} product
   * @returns {Promise<{ added: boolean, count: number }>}
   */
  async toggleItem(product) {
    await this._init();
    if (!product || !product.id) {
      throw new AppError('Valid product is required to toggle wishlist', 'INVALID_PRODUCT', 400);
    }

    const index = this._items.findIndex((item) => item.productId === product.id);
    let added = false;

    if (index >= 0) {
      this._items.splice(index, 1);
      added = false;
    } else {
      this._items.push({
        productId: product.id,
        sku: product.sku || '',
        name: product.name || '',
        slug: product.slug || '',
        price: product.price || 0,
        comparePrice: product.comparePrice || null,
        image: product.thumbnail || product.images?.[0] || '',
        addedAt: new Date().toISOString()
      });
      added = true;
    }

    this._persist();
    return {
      added,
      count: this._items.length
    };
  }

  /**
   * Returns total count of items in wishlist
   * @returns {Promise<number>}
   */
  async getItemCount() {
    await this._init();
    return this._items.length;
  }

  /**
   * Alias for getItemCount
   * @returns {Promise<number>}
   */
  async getCount() {
    return this.getItemCount();
  }

  /**
   * Clears all items from wishlist
   * @returns {Promise<void>}
   */
  async clear() {
    await this._init();
    this._items = [];
    this._persist();
  }
}

export { WishlistStore };
export const wishlistStore = new WishlistStore();
export default wishlistStore;

