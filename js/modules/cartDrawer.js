/**
 * Eternal Sundari - Luxury Cart Drawer Controller
 * Slide-in off-canvas cart drawer with live subtotal, free shipping progress,
 * quantity modification, and pre-checkout inventory validation gate.
 */

import { cartStore } from '../stores/CartStore.js';
import { validateCartStock } from './inventory.js';

const FREE_SHIPPING_THRESHOLD = 25000;

export class CartDrawer {
  constructor() {
    if (CartDrawer.instance) {
      return CartDrawer.instance;
    }

    this.isOpen = false;
    this.backdrop = null;
    this.drawer = null;

    CartDrawer.instance = this;
    this.init();
  }

  async init() {
    this._injectDrawerHtml();
    this._bindEvents();

    // Render initial state
    await this.render();
  }

  _injectDrawerHtml() {
    if (document.getElementById('cartDrawer')) {
      this.backdrop = document.getElementById('cartDrawerBackdrop');
      this.drawer = document.getElementById('cartDrawer');
      return;
    }

    const backdrop = document.createElement('div');
    backdrop.id = 'cartDrawerBackdrop';
    backdrop.className = 'cart-drawer-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');

    const drawer = document.createElement('aside');
    drawer.id = 'cartDrawer';
    drawer.className = 'cart-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', 'Atelier Shopping Bag');

    drawer.innerHTML = `
      <!-- Header -->
      <div class="cart-drawer-header">
        <div class="cart-drawer-title-wrap">
          <h2 class="cart-drawer-title">Shopping Bag</h2>
          <span class="cart-drawer-count" id="drawerItemCount">(0 items)</span>
        </div>
        <button class="cart-drawer-close" id="drawerCloseBtn" aria-label="Close Shopping Bag">&times;</button>
      </div>

      <!-- Free Shipping Bar -->
      <div class="cart-shipping-bar" id="drawerShippingBar">
        <p class="cart-shipping-msg" id="drawerShippingMsg">
          Add <strong>₹25,000</strong> for complimentary delivery
        </p>
        <div class="cart-shipping-track">
          <div class="cart-shipping-fill" id="drawerShippingFill" style="width: 0%;"></div>
        </div>
      </div>

      <!-- Inventory Alert Message -->
      <div class="cart-drawer-alert" id="drawerAlertBox"></div>

      <!-- Items List -->
      <div class="cart-drawer-items" id="drawerItemsContainer">
        <!-- Rendered dynamically -->
      </div>

      <!-- Footer -->
      <div class="cart-drawer-footer" id="drawerFooter">
        <div class="cart-savings-banner" id="drawerSavingsBanner" style="display: none;">
          <span>✦</span>
          <span id="drawerSavingsText">You are saving ₹0</span>
        </div>

        <div class="cart-subtotal-row">
          <span class="cart-subtotal-label">Estimated Total</span>
          <span class="cart-subtotal-amount" id="drawerSubtotal">₹0</span>
        </div>
        <p class="cart-tax-notice">Taxes and insured courier shipping calculated at checkout.</p>

        <button class="btn-cart-checkout" id="drawerCheckoutBtn">
          <span>Proceed to Checkout</span>
          <span>&rarr;</span>
        </button>
      </div>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    this.backdrop = backdrop;
    this.drawer = drawer;
  }

  _bindEvents() {
    // 1. Header Cart Toggle
    const cartToggle = document.getElementById('cartToggle');
    if (cartToggle) {
      cartToggle.addEventListener('click', (e) => {
        e.preventDefault();
        this.open();
      });
    }

    // 2. Close Actions (Button & Backdrop)
    const closeBtn = this.drawer.querySelector('#drawerCloseBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => this.close());
    }
    this.backdrop.addEventListener('click', () => this.close());

    // 3. Escape Key Listener
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });

    // 4. Cart Add Event
    window.addEventListener('es:cart-add-item', async (e) => {
      const { product, variant, quantity } = e.detail || {};
      if (product) {
        await cartStore.addItem(product, variant, quantity || 1);
        this.open();
      }
    });

    // 5. Cart Updated Event (re-render)
    window.addEventListener('es:cart-updated', () => {
      this.render();
    });

    // 6. Interactive Stepper & Remove Click Delegation
    const itemsContainer = this.drawer.querySelector('#drawerItemsContainer');
    itemsContainer.addEventListener('click', async (e) => {
      // Stepper Minus
      const minusBtn = e.target.closest('[data-action="qty-minus"]');
      if (minusBtn) {
        const key = minusBtn.dataset.key;
        const currentQty = parseInt(minusBtn.dataset.qty, 10);
        await cartStore.updateQuantity(key, currentQty - 1);
        this.clearAlert();
        return;
      }

      // Stepper Plus
      const plusBtn = e.target.closest('[data-action="qty-plus"]');
      if (plusBtn) {
        const key = plusBtn.dataset.key;
        const currentQty = parseInt(plusBtn.dataset.qty, 10);
        await cartStore.updateQuantity(key, currentQty + 1);
        this.clearAlert();
        return;
      }

      // Remove Item
      const removeBtn = e.target.closest('[data-action="remove-item"]');
      if (removeBtn) {
        const key = removeBtn.dataset.key;
        await cartStore.removeItem(key);
        this.clearAlert();
        return;
      }
    });

    // 7. Checkout Gate Validation
    const checkoutBtn = this.drawer.querySelector('#drawerCheckoutBtn');
    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', async () => {
        await this.handleProceedToCheckout();
      });
    }
  }

  async handleProceedToCheckout() {
    const checkoutBtn = this.drawer.querySelector('#drawerCheckoutBtn');
    const originalText = checkoutBtn.innerHTML;

    try {
      checkoutBtn.disabled = true;
      checkoutBtn.innerHTML = '<span>Verifying Atelier Stock...</span>';

      // RUN INVENTORY & PRICE INTEGRITY VALIDATION GATE
      const validation = await validateCartStock();

      if (!validation.isValid) {
        // If stored price differed from catalog price, synchronize stored price to live catalog
        if (validation.hasPriceMismatch) {
          const items = await cartStore.getItems();
          for (const item of items) {
            const mismatch = validation.issues.find(
              (i) => i.type === 'PRICE_MISMATCH' && i.variantKey === item.variantKey
            );
            if (mismatch) {
              item.price = mismatch.livePrice;
            }
          }
          cartStore._persist();
          await this.render();
        }

        // Validation Failed: Show issues and halt
        const firstIssue = validation.issues[0];
        this.showAlert(firstIssue.message);
        checkoutBtn.disabled = false;
        checkoutBtn.innerHTML = originalText;
        return;
      }

      // Validation Passed: Direct to checkout
      this.clearAlert();
      checkoutBtn.innerHTML = '<span>Entering Secure Checkout &rarr;</span>';
      
      const isSubPage = window.location.pathname.includes('/pages/');
      const checkoutUrl = isSubPage ? 'checkout.html' : 'pages/checkout.html';
      
      setTimeout(() => {
        window.location.href = checkoutUrl;
      }, 300);
    } catch (err) {
      console.error('[CartDrawer] Checkout validation error:', err);
      this.showAlert('An error occurred verifying inventory. Please try again.');
      checkoutBtn.disabled = false;
      checkoutBtn.innerHTML = originalText;
    }
  }

  showAlert(message) {
    const alertBox = this.drawer.querySelector('#drawerAlertBox');
    if (alertBox) {
      alertBox.textContent = message;
      alertBox.classList.add('active');
    }
  }

  clearAlert() {
    const alertBox = this.drawer.querySelector('#drawerAlertBox');
    if (alertBox) {
      alertBox.textContent = '';
      alertBox.classList.remove('active');
    }
  }

  async render() {
    const items = await cartStore.getItems();
    const subtotal = await cartStore.getSubtotal();
    const count = await cartStore.getItemCount();
    const savings = await cartStore.getSavings();

    // 1. Header count
    const countEl = this.drawer.querySelector('#drawerItemCount');
    if (countEl) {
      countEl.textContent = `(${count} ${count === 1 ? 'item' : 'items'})`;
    }

    // 2. Shipping Progress Bar
    const shippingMsg = this.drawer.querySelector('#drawerShippingMsg');
    const shippingFill = this.drawer.querySelector('#drawerShippingFill');
    if (shippingMsg && shippingFill) {
      if (subtotal >= FREE_SHIPPING_THRESHOLD) {
        shippingMsg.innerHTML = '<strong>✓ Unlocked:</strong> Complimentary White-Glove Delivery';
        shippingFill.style.width = '100%';
      } else {
        const remaining = FREE_SHIPPING_THRESHOLD - subtotal;
        const percent = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
        shippingMsg.innerHTML = `Add <strong>₹${remaining.toLocaleString('en-IN')}</strong> for complimentary delivery`;
        shippingFill.style.width = `${percent}%`;
      }
    }

    // 3. Items Viewport
    const container = this.drawer.querySelector('#drawerItemsContainer');
    const footer = this.drawer.querySelector('#drawerFooter');

    if (items.length === 0) {
      container.innerHTML = `
        <div class="cart-empty-state">
          <svg viewBox="0 0 24 24">
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <path d="M16 10a4 4 0 0 1-8 0"></path>
          </svg>
          <h3 class="cart-empty-title">Your Atelier Bag is Empty</h3>
          <p class="cart-empty-sub">Explore our timeless handloom weaves and contemporary silhouettes.</p>
          <a href="${window.location.pathname.includes('/pages/') ? '../collection.html' : 'collection.html'}" class="btn-cart-empty-explore" id="drawerEmptyExploreBtn">
            Discover Collections
          </a>
        </div>
      `;
      if (footer) footer.style.display = 'none';
      return;
    }

    if (footer) footer.style.display = 'block';

    const isSubPage = window.location.pathname.includes('/pages/');
    const productBaseUrl = isSubPage ? 'product.html' : 'pages/product.html';

    const resolveItemImg = (src) => {
      if (!src) return isSubPage ? '../assets/main_logo.png' : 'assets/main_logo.png';
      if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) return src;
      const clean = src.startsWith('/') ? src.slice(1) : src;
      return isSubPage ? `../${clean}` : clean;
    };

    container.innerHTML = items
      .map((item) => {
        const formattedPrice = `₹${(item.price || 0).toLocaleString('en-IN')}`;
        const formattedCompare = item.comparePrice && item.comparePrice > item.price
          ? `₹${item.comparePrice.toLocaleString('en-IN')}`
          : '';

        return `
          <div class="cart-item" data-key="${item.variantKey}">
            <div class="cart-item-img">
              <img src="${resolveItemImg(item.image)}" alt="${item.name}" loading="lazy" />
            </div>

            <div class="cart-item-details">
              <h4 class="cart-item-name">
                <a href="${productBaseUrl}?slug=${encodeURIComponent(item.slug)}">${item.name}</a>
              </h4>
              <span class="cart-item-variant">${item.color?.name || 'Standard'} / ${item.size || 'Free Size'}</span>

              <div class="cart-item-pricing">
                <span class="cart-item-price">${formattedPrice}</span>
                ${formattedCompare ? `<span class="cart-item-compare-price">${formattedCompare}</span>` : ''}
              </div>

              <div class="cart-item-actions">
                <div class="cart-stepper">
                  <button class="cart-stepper-btn" data-action="qty-minus" data-key="${item.variantKey}" data-qty="${item.quantity}" aria-label="Decrease quantity">&minus;</button>
                  <span class="cart-stepper-qty">${item.quantity}</span>
                  <button class="cart-stepper-btn" data-action="qty-plus" data-key="${item.variantKey}" data-qty="${item.quantity}" aria-label="Increase quantity">&plus;</button>
                </div>

                <button class="cart-item-remove" data-action="remove-item" data-key="${item.variantKey}">Remove</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    // 4. Subtotal & Savings
    const subtotalEl = this.drawer.querySelector('#drawerSubtotal');
    if (subtotalEl) {
      subtotalEl.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    }

    const savingsBanner = this.drawer.querySelector('#drawerSavingsBanner');
    const savingsText = this.drawer.querySelector('#drawerSavingsText');
    if (savingsBanner && savingsText) {
      if (savings > 0) {
        savingsText.textContent = `You are saving ₹${savings.toLocaleString('en-IN')} on this order`;
        savingsBanner.style.display = 'flex';
      } else {
        savingsBanner.style.display = 'none';
      }
    }
  }

  open() {
    this.isOpen = true;
    this.backdrop.classList.add('open');
    this.drawer.classList.add('open');
    document.body.style.overflow = 'hidden';
    this.render();
  }

  close() {
    this.isOpen = false;
    this.backdrop.classList.remove('open');
    this.drawer.classList.remove('open');
    document.body.style.overflow = '';
    this.clearAlert();
  }
}

export function initCartDrawer() {
  return new CartDrawer();
}

// Auto-instantiate
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initCartDrawer());
} else {
  initCartDrawer();
}
