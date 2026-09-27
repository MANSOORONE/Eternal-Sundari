/**
 * Eternal Sundari - CartStore (Singleton)
 * Decoupled client-side Cart repository using versioned localStorage.
 * Architectural Invariant: Cart is NOT inventory. Only stores customer's desired quantities.
 * Dispatches 'es:cart-updated' on window upon any mutation.
 */

import { AppError, errorHandler } from '../utils/errorHandler.js';

const STORAGE_KEY = 'es_cart_v1';
const CURRENT_VERSION = 1;

class CartStore {
  constructor() {
    if (CartStore.instance) {
      return CartStore.instance;
    }

    this._items = [];
    this._isInitialized = false;

    CartStore.instance = this;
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
            console.warn('[CartStore] Invalid or outdated storage schema, resetting.');
            this._items = [];
            this._persist();
          }
        } else {
          this._items = [];
        }
      }
    } catch (err) {
      console.error('[CartStore] Failed to read localStorage:', err);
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
        new AppError('Failed to persist cart to storage', 'STORAGE_WRITE_ERROR', 500, { err }),
        'CartStore._persist',
        false
      );
    }

    this._dispatchUpdate();
  }

  /**
   * Dispatches CustomEvent 'es:cart-updated'
   * @private
   */
  _dispatchUpdate() {
    if (typeof window !== 'undefined') {
      const count = this._calculateCount();
      const subtotal = this._calculateSubtotal();
      const savings = this._calculateSavings();

      window.dispatchEvent(
        new CustomEvent('es:cart-updated', {
          detail: {
            items: [...this._items],
            count,
            subtotal,
            savings
          }
        })
      );
    }
  }

  _calculateCount() {
    return this._items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  }

  _calculateSubtotal() {
    return this._items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 0), 0);
  }

  _calculateSavings() {
    return this._items.reduce((sum, item) => {
      if (item.comparePrice && item.comparePrice > item.price) {
        return sum + (item.comparePrice - item.price) * (item.quantity || 0);
      }
      return sum;
    }, 0);
  }

  /**
   * Generates a deterministic variant key
   * Format: ${sku}-${colorCode}-${size}
   * @param {string} sku
   * @param {string} colorCode
   * @param {string} size
   * @returns {string}
   */
  generateVariantKey(sku, colorCode, size) {
    const s = (sku || 'SKU').trim().toUpperCase();
    const c = (colorCode || 'DEF').trim().toUpperCase();
    let sz = (size || 'FS').trim().replace(/\s+/g, '').toUpperCase();
    if (sz === 'FREESIZE' || sz === 'FREE') {
      sz = 'FS';
    }
    return `${s}-${c}-${sz}`;
  }

  /**
   * Get all items in cart
   * @returns {Promise<Array<Object>>}
   */
  async getItems() {
    await this._init();
    return [...this._items];
  }

  /**
   * Get a single cart item by variant key
   * @param {string} variantKey
   * @returns {Promise<Object|null>}
   */
  async getItem(variantKey) {
    await this._init();
    if (!variantKey) return null;
    return this._items.find((item) => item.variantKey === variantKey) || null;
  }

  /**
   * Check if a variant key is in cart
   * @param {string} variantKey
   * @returns {Promise<boolean>}
   */
  async isInCart(variantKey) {
    await this._init();
    if (!variantKey) return false;
    return this._items.some((item) => item.variantKey === variantKey);
  }

  /**
   * Add a product variant to the cart
   * @param {Object} product - Product object
   * @param {Object} variant - Variant details { color: Object, size: string, variantKey?: string }
   * @param {number} [quantity=1] - Quantity to add
   * @returns {Promise<Array<Object>>}
   */
  async addItem(product, variant = {}, quantity = 1) {
    await this._init();

    if (!product || !product.id) {
      throw new AppError('Valid product is required to add to cart', 'INVALID_PRODUCT', 400);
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
      const newItem = {
        variantKey,
        productId: product.id,
        sku: product.sku || '',
        name: product.name || '',
        slug: product.slug || '',
        color: {
          name: color.name || 'Default',
          hex: color.hex || '#000',
          code: color.code || 'DEF'
        },
        size: size,
        price: typeof product.price === 'number' ? product.price : 0,
        comparePrice: typeof product.comparePrice === 'number' ? product.comparePrice : null,
        image: product.thumbnail || product.images?.[0] || '',
        quantity: qtyToAdd,
        addedAt: new Date().toISOString()
      };
      this._items.push(newItem);
    }

    this._persist();
    return [...this._items];
  }

  /**
   * Update quantity of an existing variant item in cart
   * @param {string} variantKey
   * @param {number} quantity - New target quantity (if <= 0, item is removed)
   * @returns {Promise<Array<Object>>}
   */
  async updateQuantity(variantKey, quantity) {
    await this._init();
    if (!variantKey) return [...this._items];

    const targetQty = parseInt(quantity, 10);
    const index = this._items.findIndex((item) => item.variantKey === variantKey);

    if (index >= 0) {
      if (isNaN(targetQty) || targetQty <= 0) {
        this._items.splice(index, 1);
      } else {
        this._items[index].quantity = targetQty;
        this._items[index].updatedAt = new Date().toISOString();
      }
      this._persist();
    }

    return [...this._items];
  }

  /**
   * Remove item from cart by variantKey
   * @param {string} variantKey
   * @returns {Promise<Array<Object>>}
   */
  async removeItem(variantKey) {
    await this._init();
    if (!variantKey) return [...this._items];

    const initialLength = this._items.length;
    this._items = this._items.filter((item) => item.variantKey !== variantKey);

    if (this._items.length !== initialLength) {
      this._persist();
    }

    return [...this._items];
  }

  /**
   * Returns calculated subtotal
   * @returns {Promise<number>}
   */
  async getSubtotal() {
    await this._init();
    return this._calculateSubtotal();
  }

  /**
   * Returns total item quantity count
   * @returns {Promise<number>}
   */
  async getItemCount() {
    await this._init();
    return this._calculateCount();
  }

  /**
   * Returns total savings amount based on comparePrice
   * @returns {Promise<number>}
   */
  async getSavings() {
    await this._init();
    return this._calculateSavings();
  }

  /**
   * Clear the entire cart
   * @returns {Promise<void>}
   */
  async clear() {
    await this._init();
    this._items = [];
    this._persist();
  }
}

export { CartStore };
export const cartStore = new CartStore();
export default cartStore;

