/**
 * Eternal Sundari - Header Badge Reactivity Controller
 * Automatically synchronizes Cart & Wishlist counters with header icon buttons.
 * Pure Vanilla JS, reactive event listener pattern, micro-animations on update.
 */

import { cartStore } from '../stores/CartStore.js';
import { wishlistStore } from '../stores/WishlistStore.js';

export class HeaderBadges {
  constructor() {
    if (HeaderBadges.instance) {
      return HeaderBadges.instance;
    }

    this.cartBtn = document.getElementById('cartToggle');
    this.wishlistBtn = document.getElementById('wishlistToggle');

    this.cartBadge = null;
    this.wishlistBadge = null;

    HeaderBadges.instance = this;
    this.init();
  }

  async init() {
    if (!this.cartBtn && !this.wishlistBtn) {
      return;
    }

    this._ensureBadgeElements();
    this._bindEvents();

    // Initial load sync
    try {
      const cartCount = await cartStore.getItemCount();
      const wishlistCount = await wishlistStore.getItemCount();
      this.updateCartBadge(cartCount, false);
      this.updateWishlistBadge(wishlistCount, false);
    } catch (err) {
      console.warn('[HeaderBadges] Error loading initial counts:', err);
    }
  }

  _ensureBadgeElements() {
    if (this.cartBtn) {
      this.cartBadge = this.cartBtn.querySelector('.header-badge');
      if (!this.cartBadge) {
        this.cartBadge = document.createElement('span');
        this.cartBadge.className = 'header-badge';
        this.cartBadge.style.display = 'none';
        this.cartBtn.appendChild(this.cartBadge);
      }
    }

    if (this.wishlistBtn) {
      this.wishlistBadge = this.wishlistBtn.querySelector('.header-badge');
      if (!this.wishlistBadge) {
        this.wishlistBadge = document.createElement('span');
        this.wishlistBadge.className = 'header-badge';
        this.wishlistBadge.style.display = 'none';
        this.wishlistBtn.appendChild(this.wishlistBadge);
      }
    }
  }

  _bindEvents() {
    // Cart updates
    window.addEventListener('es:cart-updated', (e) => {
      const count = e.detail?.count ?? 0;
      this.updateCartBadge(count, true);
    });

    // Wishlist updates
    window.addEventListener('es:wishlist-updated', (e) => {
      const count = e.detail?.count ?? 0;
      this.updateWishlistBadge(count, true);
    });
  }

  updateCartBadge(count, animate = true) {
    if (!this.cartBadge) return;

    if (count > 0) {
      this.cartBadge.textContent = count > 99 ? '99+' : count;
      this.cartBadge.style.display = 'flex';
      this.cartBtn.setAttribute('aria-label', `View cart (${count} items)`);

      if (animate) {
        this._triggerPulse(this.cartBadge);
      }
    } else {
      this.cartBadge.style.display = 'none';
      this.cartBtn.setAttribute('aria-label', 'View cart (empty)');
    }
  }

  updateWishlistBadge(count, animate = true) {
    if (!this.wishlistBadge) return;

    if (count > 0) {
      this.wishlistBadge.textContent = count > 99 ? '99+' : count;
      this.wishlistBadge.style.display = 'flex';
      this.wishlistBtn.setAttribute('aria-label', `View wishlist (${count} items)`);

      if (animate) {
        this._triggerPulse(this.wishlistBadge);
      }
    } else {
      this.wishlistBadge.style.display = 'none';
      this.wishlistBtn.setAttribute('aria-label', 'View wishlist (empty)');
    }
  }

  _triggerPulse(badgeEl) {
    badgeEl.classList.remove('badge-pop');
    // Force reflow
    void badgeEl.offsetWidth;
    badgeEl.classList.add('badge-pop');
    badgeEl.addEventListener('animationend', () => badgeEl.classList.remove('badge-pop'), { once: true });
  }
}

export function initHeaderBadges() {
  return new HeaderBadges();
}

// Auto-run if DOM ready or on DOMContentLoaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initHeaderBadges());
} else {
  initHeaderBadges();
}
