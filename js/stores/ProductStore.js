/**
 * Eternal Sundari - ProductStore (Singleton)
 * Abstraction layer for product catalog data.
 * Designed with an async Promise-based interface to enable zero-refactor UI migration from JSON to Firestore.
 */

import { AppError, errorHandler } from '../utils/errorHandler.js';
import { validateProductCatalog } from '../utils/productValidator.js';

class ProductStore {
  constructor() {
    if (ProductStore.instance) {
      return ProductStore.instance;
    }

    this._products = [];
    this._isLoaded = false;
    this._loadPromise = null;
    this._dataPath = '/data/products.json';

    ProductStore.instance = this;
  }

  /**
   * Configure the product data source path or URL (useful for relative routing or CDN)
   * @param {string} path
   */
  setDataPath(path) {
    this._dataPath = path;
  }

  /**
   * Loads products from the data source with memoization.
   * Concurrent calls reuse the in-flight Promise.
   * @param {boolean} forceReload - Bypass cache if true
   * @returns {Promise<Array<Object>>}
   */
  async loadProducts(forceReload = false) {
    if (this._isLoaded && !forceReload) {
      return this._products;
    }

    if (this._loadPromise && !forceReload) {
      return this._loadPromise;
    }

    this._loadPromise = (async () => {
      try {
        let response;
        try {
          response = await fetch(this._dataPath, {
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            cache: forceReload ? 'reload' : 'default'
          });
        } catch {
          // If root path fetch fails in local/relative contexts, try relative fallbacks
          const fallbackPath = typeof window !== 'undefined' && window.location.pathname.includes('/pages/')
            ? '../data/products.json'
            : './data/products.json';
          response = await fetch(fallbackPath, {
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }
          });
        }

        if (!response || !response.ok) {
          // Second fallback attempt for sub-page contexts
          const secondFallback = typeof window !== 'undefined' && window.location.pathname.includes('/pages/')
            ? '../data/products.json'
            : './data/products.json';
          const fallbackRes = await fetch(secondFallback);
          if (fallbackRes.ok) {
            response = fallbackRes;
          } else {
            throw new AppError(
              `Failed to load product catalog (HTTP ${response?.status || 'ERR'})`,
              'CATALOG_FETCH_ERROR',
              response?.status || 500,
              { url: this._dataPath }
            );
          }
        }

        const data = await response.json();

        // Validate data integrity
        const validation = validateProductCatalog(data);
        if (!validation.isValid) {
          console.warn('[ProductStore] Catalog validation warnings/errors:', validation.errors);
        }

        // Store active products
        this._products = Array.isArray(data) ? data : [];
        this._isLoaded = true;
        return this._products;
      } catch (err) {
        this._isLoaded = false;
        throw errorHandler.handle(err, 'ProductStore.loadProducts', true);
      } finally {
        this._loadPromise = null;
      }
    })();

    return this._loadPromise;
  }

  /**
   * Helper to ensure products are loaded before querying
   * @private
   */
  async _ensureLoaded() {
    if (!this._isLoaded) {
      await this.loadProducts();
    }
  }

  /**
   * Retrieve all active products
   * @param {boolean} includeInactive - Whether to include soft-disabled products
   * @returns {Promise<Array<Object>>}
   */
  async getAllProducts(includeInactive = false) {
    await this._ensureLoaded();
    if (includeInactive) {
      return [...this._products];
    }
    return this._products.filter((p) => p.active !== false);
  }

  /**
   * Retrieve a single product by unique ID
   * @param {string} id
   * @returns {Promise<Object|null>}
   */
  async getProductById(id) {
    await this._ensureLoaded();
    if (!id) return null;
    return this._products.find((p) => p.id === id) || null;
  }

  /**
   * Retrieve a single product by unique URL slug
   * @param {string} slug
   * @returns {Promise<Object|null>}
   */
  async getProductBySlug(slug) {
    await this._ensureLoaded();
    if (!slug) return null;
    const normalized = slug.trim().toLowerCase();
    return this._products.find((p) => p.slug.toLowerCase() === normalized) || null;
  }

  /**
   * Retrieve products matching category (case-insensitive)
   * @param {string} category
   * @returns {Promise<Array<Object>>}
   */
  async getProductsByCategory(category) {
    await this._ensureLoaded();
    if (!category) return [];
    const target = category.trim().toLowerCase();
    return this._products.filter(
      (p) => p.active !== false && p.category?.toLowerCase() === target
    );
  }

  /**
   * Retrieve products marked as featured
   * @returns {Promise<Array<Object>>}
   */
  async getFeaturedProducts() {
    await this._ensureLoaded();
    return this._products.filter((p) => p.active !== false && Boolean(p.featured));
  }

  /**
   * Retrieve products marked as bestsellers
   * @returns {Promise<Array<Object>>}
   */
  async getBestSellerProducts() {
    await this._ensureLoaded();
    return this._products.filter((p) => p.active !== false && Boolean(p.bestseller));
  }

  /**
   * Retrieve products marked as new arrivals
   * @returns {Promise<Array<Object>>}
   */
  async getNewArrivals() {
    await this._ensureLoaded();
    return this._products.filter((p) => p.active !== false && Boolean(p.newArrival));
  }

  /**
   * Perform client-side full-text search across product metadata
   * Performance: <5ms for up to 1000 items
   * @param {string} query
   * @returns {Promise<Array<Object>>}
   */
  async searchProducts(query) {
    await this._ensureLoaded();
    if (!query || typeof query !== 'string' || query.trim() === '') {
      return this.getAllProducts();
    }

    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return this._products.filter((product) => {
      if (product.active === false) return false;

      const searchableText = [
        product.name,
        product.category,
        product.subcategory,
        product.brand,
        product.shortDescription,
        product.description,
        product.fabric,
        product.occasion,
        Array.isArray(product.tags) ? product.tags.join(' ') : '',
        Array.isArray(product.colors) ? product.colors.map((c) => c.name).join(' ') : ''
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      // Every search token must match somewhere in the product metadata
      return tokens.every((token) => searchableText.includes(token));
    });
  }

  /**
   * Filter product list by multi-attribute faceted criteria
   * @param {Object} filters
   * @param {string} [filters.category]
   * @param {string} [filters.subcategory]
   * @param {number} [filters.minPrice]
   * @param {number} [filters.maxPrice]
   * @param {string[]} [filters.colors]
   * @param {string[]} [filters.sizes]
   * @param {string[]} [filters.tags]
   * @param {string} [filters.fabric]
   * @param {string} [filters.occasion]
   * @param {boolean} [filters.inStockOnly]
   * @param {Array<Object>} [productsToFilter] - Optional pre-filtered product subset
   * @returns {Promise<Array<Object>>}
   */
  async filterProducts(filters = {}, productsToFilter = null) {
    const list = productsToFilter || (await this.getAllProducts());

    return list.filter((product) => {
      // Category
      if (filters.category && product.category?.toLowerCase() !== filters.category.toLowerCase()) {
        return false;
      }

      // Subcategory
      if (filters.subcategory && product.subcategory?.toLowerCase() !== filters.subcategory.toLowerCase()) {
        return false;
      }

      // Price range
      if (typeof filters.minPrice === 'number' && product.price < filters.minPrice) {
        return false;
      }
      if (typeof filters.maxPrice === 'number' && product.price > filters.maxPrice) {
        return false;
      }

      // Color filter
      if (Array.isArray(filters.colors) && filters.colors.length > 0) {
        const prodColors = (product.colors || []).map((c) => c.name?.toLowerCase());
        const hasColorMatch = filters.colors.some((col) => prodColors.includes(col.toLowerCase()));
        if (!hasColorMatch) return false;
      }

      // Size filter
      if (Array.isArray(filters.sizes) && filters.sizes.length > 0) {
        const prodSizes = (product.sizes || []).map((s) => s.toLowerCase());
        const hasSizeMatch = filters.sizes.some((sz) => prodSizes.includes(sz.toLowerCase()));
        if (!hasSizeMatch) return false;
      }

      // Tags filter
      if (Array.isArray(filters.tags) && filters.tags.length > 0) {
        const prodTags = (product.tags || []).map((t) => t.toLowerCase());
        const hasTagMatch = filters.tags.some((tag) => prodTags.includes(tag.toLowerCase()));
        if (!hasTagMatch) return false;
      }

      // Fabric filter
      if (filters.fabric && !product.fabric?.toLowerCase().includes(filters.fabric.toLowerCase())) {
        return false;
      }

      // Occasion filter
      if (filters.occasion && !product.occasion?.toLowerCase().includes(filters.occasion.toLowerCase())) {
        return false;
      }

      // In-stock only
      if (filters.inStockOnly) {
        const totalStock = Object.values(product.stockByVariant || {}).reduce((sum, q) => sum + q, 0);
        if (totalStock <= 0) return false;
      }

      return true;
    });
  }

  /**
   * Sorts product array by given criteria without mutating original array.
   * Returns a Promise to maintain unified async interface across all public methods.
   * If products array is omitted, defaults to retrieving and sorting all active products.
   * @param {Array<Object>|null} [products=null]
   * @param {'featured'|'newest'|'price-asc'|'price-desc'|'bestseller'|'name-asc'|'name-desc'} [sortBy='featured']
   * @returns {Promise<Array<Object>>}
   */
  async sortProducts(products = null, sortBy = 'featured') {
    const list = products !== null ? products : await this.getAllProducts();
    if (!Array.isArray(list)) return [];

    const sorted = [...list];

    switch (sortBy) {
      case 'price-asc':
        return sorted.sort((a, b) => (a.price || 0) - (b.price || 0));

      case 'price-desc':
        return sorted.sort((a, b) => (b.price || 0) - (a.price || 0));

      case 'newest':
        return sorted.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

      case 'bestseller':
        return sorted.sort((a, b) => (b.bestseller ? 1 : 0) - (a.bestseller ? 1 : 0));

      case 'name-asc':
        return sorted.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

      case 'name-desc':
        return sorted.sort((a, b) => (b.name || '').localeCompare(a.name || ''));

      case 'featured':
      default:
        return sorted.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }
  }
}

// Export singleton instance and class
export { ProductStore };
export const productStore = new ProductStore();
export default productStore;

