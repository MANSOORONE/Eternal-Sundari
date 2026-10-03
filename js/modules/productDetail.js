/**
 * Eternal Sundari - Dynamic Product Detail Page Controller
 * Reads URL query params, renders product gallery, options, real-time stock, and accordions.
 */

import { productStore } from '../stores/ProductStore.js';
import { wishlistStore } from '../stores/WishlistStore.js';
import { resolveVariantStock } from './inventory.js';

export class ProductDetailPage {
  constructor(mountElement = '#pdpMount') {
    this.mount = typeof mountElement === 'string'
      ? document.querySelector(mountElement)
      : mountElement;

    this.product = null;
    this.selectedColor = null;
    this.selectedSize = null;
    this.quantity = 1;
    this.activeImageIndex = 0;

    if (this.mount) {
      this.init();
    }
  }

  async init() {
    try {
      // Ensure products are loaded
      await productStore.loadProducts();

      // Read query parameters
      const urlParams = new URLSearchParams(window.location.search);
      const slug = urlParams.get('slug');
      const id = urlParams.get('id');

      if (slug) {
        this.product = await productStore.getProductBySlug(slug);
      } else if (id) {
        this.product = await productStore.getProductById(id);
      } else {
        // Fallback to first available featured piece
        const featured = await productStore.getFeaturedProducts();
        this.product = featured[0] || (await productStore.getAllProducts())[0];
      }

      if (!this.product) {
        this.renderNotFound();
        return;
      }

      // Initial state
      this.selectedColor = this.product.colors?.[0] || { name: 'Default', hex: '#000', code: 'DEF' };
      this.selectedSize = this.product.sizes?.[0] || 'Free Size';
      this.quantity = 1;
      this.activeImageIndex = 0;
      this.isWishlisted = await wishlistStore.isInWishlist(this.product.id);

      // Update document SEO meta
      this.updateSeo();

      // Render view
      this.render();
      this.bindEvents();
    } catch (err) {
      console.error('[ProductDetailPage] Failed to render:', err);
      this.renderError();
    }
  }

  updateSeo() {
    if (this.product.seoTitle) {
      document.title = this.product.seoTitle;
    } else {
      document.title = `${this.product.name} | Eternal Sundari`;
    }

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && this.product.seoDescription) {
      metaDesc.setAttribute('content', this.product.seoDescription);
    }
  }

  _resolveAsset(src) {
    if (!src) return '../assets/main_logo.png';
    if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) {
      return src;
    }
    if (src.startsWith('/assets/')) {
      return `..${src}`;
    }
    if (src.startsWith('assets/')) {
      return `../${src}`;
    }
    return src;
  }

  getVariantKey() {
    let sizeCode = this.selectedSize.replace(/\s+/g, '').toUpperCase();
    if (sizeCode === 'FREESIZE' || sizeCode === 'FREE') sizeCode = 'FS';
    const colorCode = this.selectedColor.code || 'VAR';
    return `${this.product.sku}-${colorCode}-${sizeCode}`;
  }

  getVariantStock() {
    return resolveVariantStock(this.product, this.getVariantKey(), {
      colorCode: this.selectedColor?.code,
      size: this.selectedSize
    });
  }

  formatPrice(amount) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: this.product.currency || 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  }

  render() {
    const rawImages = this.product.images?.length > 0
      ? this.product.images
      : [this.product.thumbnail || '/assets/main_logo.png'];
    const images = rawImages.map((src) => this._resolveAsset(src));

    const activeImageSrc = images[this.activeImageIndex] || images[0];

    const currentStock = this.getVariantStock();
    const isOutOfStock = currentStock <= 0;

    const hasComparePrice = this.product.comparePrice && this.product.comparePrice > this.product.price;
    const formattedPrice = this.formatPrice(this.product.price);
    const formattedComparePrice = hasComparePrice ? this.formatPrice(this.product.comparePrice) : '';

    this.mount.innerHTML = `
      <!-- Breadcrumbs -->
      <nav class="pdp-breadcrumbs" aria-label="Breadcrumbs">
        <a href="../index.html">Atelier</a>
        <span class="sep">/</span>
        <a href="../collection.html?category=${encodeURIComponent(this.product.category.toLowerCase())}">${this.product.category}</a>
        <span class="sep">/</span>
        <span class="current">${this.product.name}</span>
      </nav>

      <!-- Main Layout -->
      <div class="pdp-layout">

        <!-- Left Column: Gallery -->
        <div class="pdp-gallery">
          ${
            images.length > 1
              ? `
                <div class="pdp-thumbnails">
                  ${images
                    .map(
                      (img, idx) => `
                        <div class="pdp-thumb-item ${idx === this.activeImageIndex ? 'active' : ''}" data-thumb-index="${idx}">
                          <img src="${img}" alt="${this.product.name} angle ${idx + 1}" loading="lazy" />
                        </div>
                      `
                    )
                    .join('')}
                </div>
              `
              : ''
          }

          <div class="pdp-main-image-wrap">
            <img class="pdp-main-image" id="pdpMainImage" src="${activeImageSrc}" alt="${this.product.name}" />
          </div>
        </div>

        <!-- Right Column: Product Info & Actions -->
        <div class="pdp-info">
          <span class="pdp-category-tag">${this.product.category} &bull; ${this.product.subcategory || ''}</span>
          <h1 class="pdp-title">${this.product.name}</h1>
          <p class="pdp-sku">SKU: ${this.product.sku}</p>

          <!-- Price Row -->
          <div class="pdp-price-row">
            <span class="pdp-price">${formattedPrice}</span>
            ${hasComparePrice ? `<span class="pdp-compare-price">${formattedComparePrice}</span>` : ''}
            ${
              this.product.discountPercentage > 0
                ? `<span class="pdp-discount-badge">Save ${this.product.discountPercentage}%</span>`
                : ''
            }
          </div>
          <p class="pdp-tax-note">Inclusive of all duties & taxes. Complimentary Pan-India white-glove delivery.</p>

          <!-- Color Swatches -->
          ${
            this.product.colors?.length > 0
              ? `
                <div class="pdp-option-group">
                  <div class="pdp-option-header">
                    <span class="pdp-option-label">Color:</span>
                    <span class="pdp-selected-value" id="selectedColorLabel">${this.selectedColor.name}</span>
                  </div>
                  <div class="pdp-swatches">
                    ${this.product.colors
                      .map(
                        (col) => `
                          <button
                            class="pdp-color-swatch ${col.code === this.selectedColor.code ? 'active' : ''}"
                            style="background-color: ${col.hex};"
                            data-color-code="${col.code}"
                            aria-label="Select ${col.name}"
                            title="${col.name}">
                          </button>
                        `
                      )
                      .join('')}
                  </div>
                </div>
              `
              : ''
          }

          <!-- Size Pills -->
          ${
            this.product.sizes?.length > 0
              ? `
                <div class="pdp-option-group">
                  <div class="pdp-option-header">
                    <span class="pdp-option-label">Select Size:</span>
                    <span class="pdp-selected-value" id="selectedSizeLabel">${this.selectedSize}</span>
                  </div>
                  <div class="pdp-size-list">
                    ${this.product.sizes
                      .map(
                        (sz) => `
                          <button
                            class="pdp-size-pill ${sz === this.selectedSize ? 'active' : ''}"
                            data-size="${sz}">
                            ${sz}
                          </button>
                        `
                      )
                      .join('')}
                  </div>
                </div>
              `
              : ''
          }

          <!-- Live Stock Indicator -->
          <div class="pdp-stock-status ${
            isOutOfStock ? 'pdp-stock-out' : currentStock <= 5 ? 'pdp-stock-low' : 'pdp-stock-in'
          }" id="stockIndicator">
            ${
              isOutOfStock
                ? '✕ Sold Out for Selected Variant'
                : currentStock <= 5
                ? `⚡ Only ${currentStock} left in atelier — Order soon`
                : '✓ In Stock — Ships within 24 hours'
            }
          </div>

          <!-- Quantity Stepper & Add to Bag -->
          <div class="pdp-actions-row">
            <div class="pdp-qty-stepper">
              <button class="pdp-qty-btn" id="qtyMinus" ${this.quantity <= 1 || isOutOfStock ? 'disabled' : ''} aria-label="Decrease quantity">&minus;</button>
              <span class="pdp-qty-display" id="qtyDisplay">${this.quantity}</span>
              <button class="pdp-qty-btn" id="qtyPlus" ${this.quantity >= currentStock || isOutOfStock ? 'disabled' : ''} aria-label="Increase quantity">&plus;</button>
            </div>

            <button class="btn-pdp-add-bag" id="addToBagBtn" ${isOutOfStock ? 'disabled' : ''}>
              ${isOutOfStock ? 'Sold Out' : 'Add to Bag'}
            </button>

            <button class="btn-pdp-wishlist ${this.isWishlisted ? 'active' : ''}" id="pdpWishlistBtn" data-product-id="${this.product.id}" aria-label="Save to Wishlist">
              <svg viewBox="0 0 24 24">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </button>
          </div>

          <!-- Trust Badges -->
          <div class="pdp-trust-grid">
            <div class="pdp-trust-item">
              <strong>Heritage Craft</strong>
              Authentic Handwoven Weaves
            </div>
            <div class="pdp-trust-item">
              <strong>Pan-India Delivery</strong>
              Complimentary & Insured
            </div>
            <div class="pdp-trust-item">
              <strong>Boutique Support</strong>
              Direct Atelier Assistance
            </div>
          </div>

          <!-- Accordions -->
          <div class="pdp-accordion-group">
            <div class="pdp-accordion-item open">
              <button class="pdp-accordion-header">
                <span>The Creation Story</span>
                <span class="pdp-accordion-icon">&plus;</span>
              </button>
              <div class="pdp-accordion-body">
                <p>${this.product.description || this.product.shortDescription || ''}</p>
              </div>
            </div>

            <div class="pdp-accordion-item">
              <button class="pdp-accordion-header">
                <span>Fabric & Care Instructions</span>
                <span class="pdp-accordion-icon">&plus;</span>
              </button>
              <div class="pdp-accordion-body">
                <p><strong>Fabric:</strong> ${this.product.fabric || 'Pure Artisan Textile'}</p>
                <p><strong>Occasion:</strong> ${this.product.occasion || 'Formal & Festive Celebrations'}</p>
                <p><strong>Care:</strong> ${this.product.careInstructions || 'Dry Clean Recommended.'}</p>
              </div>
            </div>

            <div class="pdp-accordion-item">
              <button class="pdp-accordion-header">
                <span>Shipping, Returns & Delivery</span>
                <span class="pdp-accordion-icon">&plus;</span>
              </button>
              <div class="pdp-accordion-body">
                <p>All Eternal Sundari orders are hand-inspected and dispatched in luxury keepsake gift boxes. Dispatch occurs within 24–48 hours from our Mumbai atelier. Complimentary 7-day exchange on all unworn items.</p>
              </div>
            </div>
          </div>

        </div>

      </div>

      <!-- Related Creations -->
      <section class="pdp-related-section" id="relatedCreationsMount">
        <!-- Rendered asynchronously -->
      </section>
    `;

    this.renderRelatedCreations();
  }

  async renderRelatedCreations() {
    const mount = this.mount.querySelector('#relatedCreationsMount');
    if (!mount) return;

    try {
      const allCategory = await productStore.getProductsByCategory(this.product.category);
      const filtered = allCategory.filter((p) => p.id !== this.product.id);
      const candidates = filtered.length > 0 ? filtered : (await productStore.getFeaturedProducts()).filter((p) => p.id !== this.product.id);

      if (candidates.length === 0) {
        mount.style.display = 'none';
        return;
      }

      mount.innerHTML = `
        <h2 class="pdp-related-title">Complete The Look</h2>
        <div class="dynamic-catalog-grid">
          ${candidates
            .slice(0, 3)
            .map((p) => {
              const formattedPrice = this.formatPrice(p.price);
              const img = this._resolveAsset(p.thumbnail || p.images?.[0]);
              const url = `product.html?slug=${encodeURIComponent(p.slug)}`;
              return `
                <article class="luxury-card">
                  <div class="luxury-card-media">
                    <a href="${url}">
                      <img src="${img}" alt="${p.name}" loading="lazy" />
                    </a>
                  </div>
                  <div class="luxury-card-info">
                    <span class="card-category">${p.category}</span>
                    <h3 class="card-title"><a href="${url}">${p.name}</a></h3>
                    <div class="card-price-row">
                      <span class="card-price">${formattedPrice}</span>
                    </div>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      `;
    } catch (err) {
      console.warn('[ProductDetailPage] Failed to load related creations:', err);
    }
  }

  bindEvents() {
    // 1. Gallery Thumbnail clicks
    this.mount.addEventListener('click', async (e) => {
      const thumb = e.target.closest('.pdp-thumb-item');
      if (thumb) {
        const index = parseInt(thumb.dataset.thumbIndex, 10);
        if (!isNaN(index) && index !== this.activeImageIndex) {
          this.activeImageIndex = index;
          const mainImg = this.mount.querySelector('#pdpMainImage');
          const rawSrc = this.product.images[index];
          const newSrc = this._resolveAsset(rawSrc);
          if (mainImg && newSrc) {
            mainImg.style.opacity = '0.3';
            setTimeout(() => {
              mainImg.src = newSrc;
              mainImg.style.opacity = '1';
            }, 150);
          }
          this.mount.querySelectorAll('.pdp-thumb-item').forEach((t, i) => {
            t.classList.toggle('active', i === index);
          });
        }
        return;
      }

      // 2. Color Swatch Click
      const swatch = e.target.closest('.pdp-color-swatch');
      if (swatch) {
        const code = swatch.dataset.colorCode;
        const colorObj = this.product.colors.find((c) => c.code === code);
        if (colorObj) {
          this.selectedColor = colorObj;
          this.quantity = 1;
          this.mount.querySelectorAll('.pdp-color-swatch').forEach((s) => s.classList.remove('active'));
          swatch.classList.add('active');
          const label = this.mount.querySelector('#selectedColorLabel');
          if (label) label.textContent = colorObj.name;
          this.updateStockUI();
        }
        return;
      }

      // 3. Size Pill Click
      const pill = e.target.closest('.pdp-size-pill');
      if (pill) {
        const size = pill.dataset.size;
        if (size) {
          this.selectedSize = size;
          this.quantity = 1;
          this.mount.querySelectorAll('.pdp-size-pill').forEach((p) => p.classList.remove('active'));
          pill.classList.add('active');
          const label = this.mount.querySelector('#selectedSizeLabel');
          if (label) label.textContent = size;
          this.updateStockUI();
        }
        return;
      }

      // 4. Quantity Stepper
      if (e.target.closest('#qtyMinus')) {
        if (this.quantity > 1) {
          this.quantity--;
          this.updateQtyDisplay();
        }
        return;
      }

      if (e.target.closest('#qtyPlus')) {
        const stock = this.getVariantStock();
        if (this.quantity < stock) {
          this.quantity++;
          this.updateQtyDisplay();
        }
        return;
      }

      // 5. Add to Bag CTA
      if (e.target.closest('#addToBagBtn')) {
        const btn = this.mount.querySelector('#addToBagBtn');
        const cartPayload = {
          product: this.product,
          variant: {
            color: this.selectedColor,
            size: this.selectedSize,
            variantKey: this.getVariantKey()
          },
          quantity: this.quantity
        };

        // Dispatch Custom Event for Phase 2B CartStore
        window.dispatchEvent(
          new CustomEvent('es:cart-add-item', {
            detail: cartPayload
          })
        );

        // Immediate visual confirmation on button
        const originalText = btn.textContent;
        btn.textContent = '✓ Added to Bag';
        btn.style.background = 'var(--color-gold-deep)';
        setTimeout(() => {
          btn.textContent = originalText;
          btn.style.background = '';
        }, 1800);

        return;
      }

      // 6. Wishlist Button
      if (e.target.closest('#pdpWishlistBtn')) {
        const btn = this.mount.querySelector('#pdpWishlistBtn');
        const res = await wishlistStore.toggleItem(this.product);
        this.isWishlisted = res.added;
        btn.classList.toggle('active', res.added);
        return;
      }

      // 7. Accordion Toggle
      const accHeader = e.target.closest('.pdp-accordion-header');
      if (accHeader) {
        const item = accHeader.closest('.pdp-accordion-item');
        if (item) {
          item.classList.toggle('open');
        }
        return;
      }
    });

    // 8. Synchronize wishlist button when wishlist changes globally
    window.addEventListener('es:wishlist-updated', (e) => {
      const items = e.detail?.items || [];
      const isInList = items.some((i) => i.productId === this.product?.id);
      this.isWishlisted = isInList;
      const btn = this.mount.querySelector('#pdpWishlistBtn');
      if (btn) {
        btn.classList.toggle('active', isInList);
      }
    });
  }

  updateStockUI() {
    const stock = this.getVariantStock();
    const isOut = stock <= 0;
    const stockEl = this.mount.querySelector('#stockIndicator');
    const addBagBtn = this.mount.querySelector('#addToBagBtn');

    if (stockEl) {
      stockEl.className = `pdp-stock-status ${
        isOut ? 'pdp-stock-out' : stock <= 5 ? 'pdp-stock-low' : 'pdp-stock-in'
      }`;
      stockEl.innerHTML = isOut
        ? '✕ Sold Out for Selected Variant'
        : stock <= 5
        ? `⚡ Only ${stock} left in atelier — Order soon`
        : '✓ In Stock — Ships within 24 hours';
    }

    if (addBagBtn) {
      addBagBtn.disabled = isOut;
      addBagBtn.textContent = isOut ? 'Sold Out' : 'Add to Bag';
    }

    this.updateQtyDisplay();
  }

  updateQtyDisplay() {
    const stock = this.getVariantStock();
    const qtyDisplay = this.mount.querySelector('#qtyDisplay');
    const qtyMinus = this.mount.querySelector('#qtyMinus');
    const qtyPlus = this.mount.querySelector('#qtyPlus');

    if (qtyDisplay) qtyDisplay.textContent = this.quantity;
    if (qtyMinus) qtyMinus.disabled = this.quantity <= 1 || stock <= 0;
    if (qtyPlus) qtyPlus.disabled = this.quantity >= stock || stock <= 0;
  }

  renderNotFound() {
    this.mount.innerHTML = `
      <div style="text-align: center; padding: 100px 20px;">
        <h2 style="font-family: var(--font-display); font-size: 2rem; color: var(--color-emerald); margin-bottom: 16px;">
          Atelier Creation Not Found
        </h2>
        <p style="color: var(--color-text-muted); margin-bottom: 28px;">
          The bespoke piece you are seeking may have completed its private edition or been archived.
        </p>
        <a href="../collection.html" class="btn btn-primary" style="display:inline-block; padding: 12px 28px; background: var(--color-emerald); color: #fff; border-radius: 6px;">
          Explore Active Collections
        </a>
      </div>
    `;
  }

  renderError() {
    this.mount.innerHTML = `
      <div style="text-align: center; padding: 100px 20px;">
        <h2 style="font-family: var(--font-display); font-size: 2rem; color: #b8332a; margin-bottom: 16px;">
          Unable to Load Atelier Details
        </h2>
        <p style="color: var(--color-text-muted); margin-bottom: 28px;">
          Please check your connection and refresh the page.
        </p>
      </div>
    `;
  }
}

// Auto-instantiate when running on PDP
export function initProductDetail() {
  if (document.getElementById('pdpMount')) {
    return new ProductDetailPage('#pdpMount');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initProductDetail());
} else {
  initProductDetail();
}

