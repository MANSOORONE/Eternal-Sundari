/**
 * Eternal Sundari - Inventory Validation Gate
 * Strict Gatekeeper enforcing the Golden Architectural Invariant:
 * 
 * 1. Inventory is the sole source of truth.
 * 2. Cart is NOT inventory (holds customer's desired quantities only).
 * 3. Wishlist is NOT inventory.
 * 
 * Only inventory validation determines whether an order or checkout can proceed.
 */

import { productStore } from '../stores/ProductStore.js';
import { cartStore } from '../stores/CartStore.js';

/**
 * Derives available stock for a product variant from stockByVariant map
 * @param {Object} product - Product catalog object
 * @param {string} variantKey - e.g. ES-SAR-001-RED-FS
 * @param {Object} [fallbackOpts] - { colorCode, size }
 * @returns {number}
 */
export function resolveVariantStock(product, variantKey, fallbackOpts = {}) {
  if (!product || !product.stockByVariant || typeof product.stockByVariant !== 'object') {
    return 0;
  }

  const stockMap = product.stockByVariant;

  // 1. Direct exact key match
  if (typeof stockMap[variantKey] === 'number') {
    return stockMap[variantKey];
  }

  // 2. Case-insensitive key match
  const normalizedKey = variantKey.toUpperCase();
  for (const [k, v] of Object.entries(stockMap)) {
    if (k.toUpperCase() === normalizedKey) {
      return v;
    }
  }

  // Helper to normalize size tokens
  const normalizeSize = (sz) => {
    if (!sz) return '';
    const clean = sz.trim().toUpperCase().replace(/\s+/g, '');
    if (clean === 'FREESIZE' || clean === 'FREE') return 'FS';
    return clean;
  };

  // 3. Match by color code and size
  const { colorCode, size } = fallbackOpts;
  const targetColor = (colorCode || '').toUpperCase();
  const targetSize = normalizeSize(size);

  for (const [k, v] of Object.entries(stockMap)) {
    const upperK = k.toUpperCase();
    const hasColor = !targetColor || upperK.includes(targetColor);
    const hasSize = !targetSize || upperK.includes(targetSize) || (targetSize === 'FS' && upperK.includes('FS'));
    if (hasColor && hasSize) {
      return v;
    }
  }

  // 4. Fallback if single variant
  const values = Object.values(stockMap);
  if (values.length === 1) {
    return values[0];
  }

  return 0;
}

/**
 * Retrieves the real-time stock for a specific product variant
 * @param {string} productId - Product ID
 * @param {string} variantKey - Formatted variant key
 * @returns {Promise<number>}
 */
export async function getVariantStock(productId, variantKey) {
  if (!productId || !variantKey) return 0;

  const product = await productStore.getProductById(productId);
  if (!product || product.active === false) {
    return 0;
  }

  return resolveVariantStock(product, variantKey);
}

/**
 * Validates the contents of the cart against live catalog inventory.
 * MUST be called before opening payment modal, confirming COD, or completing checkout.
 * 
 * @param {Array<Object>|null} [cartItems=null] - Optional specific items to validate; defaults to cartStore.getItems()
 * @returns {Promise<{ isValid: boolean, issues: Array<Object> }>}
 */
export async function validateCartStock(cartItems = null) {
  const items = cartItems !== null ? cartItems : await cartStore.getItems();
  const issues = [];

  if (!Array.isArray(items) || items.length === 0) {
    return {
      isValid: true,
      issues: []
    };
  }

  // Ensure latest catalog is loaded
  await productStore.loadProducts();

  for (const item of items) {
    const product = await productStore.getProductById(item.productId);

    // 1. Check if product exists and is active
    if (!product || product.active === false) {
      issues.push({
        variantKey: item.variantKey,
        productId: item.productId,
        productName: item.name || 'Item',
        requested: item.quantity,
        available: 0,
        message: `"${item.name || 'Atelier piece'}" is no longer available in our collection.`
      });
      continue;
    }

    // 2. Resolve available stock for variant
    const colorCode = item.color?.code;
    const size = item.size;
    const availableStock = resolveVariantStock(product, item.variantKey, { colorCode, size });

    const variantLabel = `${item.color?.name || 'Selected Color'} - ${item.size || 'Free Size'}`;

    // 3. Out of stock check
    if (availableStock <= 0) {
      issues.push({
        variantKey: item.variantKey,
        productId: item.productId,
        productName: product.name,
        requested: item.quantity,
        available: 0,
        message: `${product.name} (${variantLabel}) is currently sold out.`
      });
      continue;
    }

    // 4. Quantity exceeds available stock check
    if (item.quantity > availableStock) {
      issues.push({
        variantKey: item.variantKey,
        productId: item.productId,
        productName: product.name,
        requested: item.quantity,
        available: availableStock,
        message: `Only ${availableStock} remaining of ${product.name} (${variantLabel}). Please adjust your bag quantity.`
      });
    }
  }

  return {
    isValid: issues.length === 0,
    issues
  };
}

export default {
  validateCartStock,
  getVariantStock,
  resolveVariantStock
};
