/**
 * Eternal Sundari - Dynamic Catalog Grid Controller
 * Fetches products via ProductStore and renders luxury cards with live sorting and filtering.
 */

import { productStore } from '../stores/ProductStore.js';
import { wishlistStore } from '../stores/WishlistStore.js';

export class CatalogGrid {
  /**
   * @param {HTMLElement|string} mountElement - Target container element or selector
   * @param {Object} [options={}] - { initialCategory, initialSort }
   */
  constructor(mountElement, options = {}) {
    this.container = typeof mountElement === 'string'
      ? document.querySelector(mountElement)
      : mountElement;

    if (!this.container) {
      console.warn('[CatalogGrid] Mount container not found.');
      return;
    }

    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const paramCat = urlParams?.get('category');
    this.currentCategory = options.initialCategory || paramCat || 'all';
    this.currentSort = options.initialSort || 'featured';
    this.products = [];

    this.init();
  }

  async init() {
    this.renderSkeleton();
    try {
      this.products = await productStore.getAllProducts();
      this.render();
      this.bindEvents();
    } catch (err) {
      console.error('[CatalogGrid] Failed to initialize:', err);
      this.renderError();
    }
  }

  renderSkeleton() {
    this.container.innerHTML = `
      <div class="catalog-controls">
        <div class="catalog-tabs">
          <button class="catalog-tab active" data-category="all">All Creations</button>
        </div>
      </div>
      <div class="dynamic-catalog-grid">
        <div class="catalog-skeleton-card"></div>
        <div class="catalog-skeleton-card"></div>
        <div class="catalog-skeleton-card"></div>
      </div>
    `;
  }

  renderError() {
    this.container.innerHTML = `
      <div class="catalog-empty-state">
        <h3>Atelier Offline</h3>
        <p>We are currently updating our online collection. Please refresh in a moment.</p>
      </div>
    `;
  }

  async getFilteredAndSortedProducts() {
    const target = this.currentCategory.toLowerCase().replace(/-/g, ' ');
    let list = target === 'all'
      ? [...this.products]
      : this.products.filter((p) => {
          const pCat = p.category?.toLowerCase().replace(/-/g, ' ');
          return pCat === target;
        });

    return productStore.sortProducts(list, this.currentSort);
  }

  async render() {
    const displayedProducts = await this.getFilteredAndSortedProducts();
    const wishlistItems = await wishlistStore.getItems();
    const wishlistedIds = new Set(wishlistItems.map((i) => i.productId));

    // Extract categories
    const categories = ['all', ...new Set(this.products.map((p) => p.category).filter(Boolean))];

    this.container.innerHTML = `
      <div class="catalog-controls">
        <!-- Category Filter Tabs -->
        <div class="catalog-tabs" role="tablist">
          ${categories
            .map((cat) => {
              const label = cat === 'all' ? 'All Creations' : cat;
              const isActive = cat.toLowerCase().replace(/-/g, ' ') === this.currentCategory.toLowerCase().replace(/-/g, ' ');
              return `
                <button
                  class="catalog-tab ${isActive ? 'active' : ''}"
                  role="tab"
                  aria-selected="${isActive}"
                  data-category="${cat}">
                  ${label}
                </button>
              `;
            })
            .join('')}
        </div>

        <!-- Sort Selector -->
        <div class="catalog-sort-wrap">
          <label for="catalogSortSelect" class="catalog-sort-label">Sort by:</label>
          <select id="catalogSortSelect" class="catalog-sort-select" aria-label="Sort products">
            <option value="featured" ${this.currentSort === 'featured' ? 'selected' : ''}>Featured Curation</option>
            <option value="newest" ${this.currentSort === 'newest' ? 'selected' : ''}>New Arrivals</option>
            <option value="price-asc" ${this.currentSort === 'price-asc' ? 'selected' : ''}>Price: Low to High</option>
            <option value="price-desc" ${this.currentSort === 'price-desc' ? 'selected' : ''}>Price: High to Low</option>
            <option value="bestseller" ${this.currentSort === 'bestseller' ? 'selected' : ''}>Bestsellers</option>
          </select>
        </div>
      </div>

      <!-- Grid Cards -->
      <div class="dynamic-catalog-grid" id="catalogCardsGrid">
        ${
          displayedProducts.length === 0
            ? `
              <div class="catalog-empty-state">
                <h3>No Pieces Found</h3>
                <p>There are currently no pieces matching this curation category.</p>
              </div>
            `
            : displayedProducts.map((p) => this.renderCard(p, wishlistedIds.has(p.id))).join('')
        }
      </div>
    `;

    this.bindDynamicEvents();
  }

  renderCard(product, isWishlisted = false) {
    const formattedPrice = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: product.currency || 'INR',
      maximumFractionDigits: 0
    }).format(product.price);

    const hasComparePrice = product.comparePrice && product.comparePrice > product.price;
    const formattedComparePrice = hasComparePrice
      ? new Intl.NumberFormat('en-IN', {
          style: 'currency',
          currency: product.currency || 'INR',
          maximumFractionDigits: 0
        }).format(product.comparePrice)
      : '';

    const detailUrl = `pages/product.html?slug=${encodeURIComponent(product.slug)}`;
    const rawImage = product.thumbnail || product.images?.[0] || 'assets/main_logo.png';
    const imageSrc = rawImage.startsWith('/') ? rawImage.slice(1) : rawImage;

    return `
      <article class="luxury-card" data-id="${product.id}" data-slug="${product.slug}">
        <div class="luxury-card-media">
          <a href="${detailUrl}" aria-label="View ${product.name}">
            <img src="${imageSrc}" alt="${product.name}" loading="lazy" />
          </a>

          <!-- Badges -->
          <div class="card-badges">
            ${product.bestseller ? '<span class="badge-tag badge-bestseller">Bestseller</span>' : ''}
            ${product.newArrival ? '<span class="badge-tag badge-new">New In</span>' : ''}
            ${product.discountPercentage > 0 ? `<span class="badge-tag badge-discount">-${product.discountPercentage}%</span>` : ''}
          </div>

          <!-- Quick Action Bar -->
          <div class="card-quick-actions">
            <a href="${detailUrl}" class="btn-card-action">View Atelier Piece</a>
            <button class="btn-card-wishlist ${isWishlisted ? 'active' : ''}" data-wishlist-id="${product.id}" aria-label="${isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}">
              <svg viewBox="0 0 24 24">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </button>
          </div>
        </div>

        <div class="luxury-card-info">
          <span class="card-category">${product.category} &bull; ${product.subcategory || ''}</span>
          <h3 class="card-title">
            <a href="${detailUrl}">${product.name}</a>
          </h3>
          <p class="card-short-desc">${product.shortDescription || ''}</p>

          <div class="card-price-row">
            <span class="card-price">${formattedPrice}</span>
            ${hasComparePrice ? `<span class="card-compare-price">${formattedComparePrice}</span>` : ''}
            ${product.discountPercentage > 0 ? `<span class="card-discount-tag">Save ${product.discountPercentage}%</span>` : ''}
          </div>
        </div>
      </article>
    `;
  }

  bindEvents() {
    this.container.addEventListener('click', async (e) => {
      // Category Tab Clicks
      const tabBtn = e.target.closest('.catalog-tab');
      if (tabBtn) {
        const cat = tabBtn.dataset.category;
        if (cat && cat !== this.currentCategory) {
          this.currentCategory = cat;
          await this.render();
        }
        return;
      }

      // Wishlist Click handler
      const wishlistBtn = e.target.closest('.btn-card-wishlist');
      if (wishlistBtn) {
        e.preventDefault();
        e.stopPropagation();
        const prodId = wishlistBtn.dataset.wishlistId;
        const product = await productStore.getProductById(prodId);
        if (product) {
          const res = await wishlistStore.toggleItem(product);
          wishlistBtn.classList.toggle('active', res.added);
          wishlistBtn.setAttribute('aria-label', res.added ? 'Remove from Wishlist' : 'Add to Wishlist');
        }
      }
    });

    this.container.addEventListener('change', async (e) => {
      if (e.target.id === 'catalogSortSelect') {
        this.currentSort = e.target.value;
        const grid = this.container.querySelector('#catalogCardsGrid');
        if (grid) {
          const sortedProducts = await this.getFilteredAndSortedProducts();
          const wishlistItems = await wishlistStore.getItems();
          const wishlistedIds = new Set(wishlistItems.map((i) => i.productId));
          grid.innerHTML = sortedProducts.length === 0
            ? '<div class="catalog-empty-state"><h3>No Pieces Found</h3></div>'
            : sortedProducts.map((p) => this.renderCard(p, wishlistedIds.has(p.id))).join('');
        }
      }
    });

    // Reactive synchronization when wishlist is modified from anywhere (e.g., PDP, badge, etc.)
    window.addEventListener('es:wishlist-updated', (e) => {
      const items = e.detail?.items || [];
      const wishlistedIds = new Set(items.map((i) => i.productId));
      this.container.querySelectorAll('.btn-card-wishlist').forEach((btn) => {
        const id = btn.dataset.wishlistId;
        const active = wishlistedIds.has(id);
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-label', active ? 'Remove from Wishlist' : 'Add to Wishlist');
      });
    });
  }

  bindDynamicEvents() {
    // Dynamic bindings after re-render if required
  }
}

export function initCatalogGrid(selector = '#arrivalsCatalogMount') {
  return new CatalogGrid(selector);
}
