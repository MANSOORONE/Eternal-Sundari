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

  // Helper to normalize size tokens
  const normalizeSize = (sz) => {
    if (!sz) return '';
    const clean = sz.trim().toUpperCase().replace(/\s+/g, '');
    if (clean === 'FREESIZE' || clean === 'FREE') return 'FS';
    return clean;
  };

  // 1. Direct exact key match
  if (typeof stockMap[variantKey] === 'number') {
    return stockMap[variantKey];
  }

  // 2. Normalized key match (e.g., handles FREESIZE -> FS in key)
  const normalizedKey = (variantKey || '')
    .toUpperCase()
    .replace(/-FREESIZE$/i, '-FS')
    .replace(/-FREE$/i, '-FS');

  for (const [k, v] of Object.entries(stockMap)) {
    const normK = k.toUpperCase().replace(/-FREESIZE$/i, '-FS').replace(/-FREE$/i, '-FS');
    if (normK === normalizedKey) {
      return v;
    }
  }

  // 3. Match by color code and size
  const { colorCode, size } = fallbackOpts;
  const targetColor = (colorCode || '').toUpperCase();
  const targetSize = normalizeSize(size);

  if (targetColor || targetSize) {
    for (const [k, v] of Object.entries(stockMap)) {
      const upperK = k.toUpperCase();
      const hasColor = !targetColor || upperK.includes(targetColor);
      const hasSize = !targetSize || upperK.includes(targetSize) || (targetSize === 'FS' && upperK.includes('FS'));
      if (hasColor && hasSize) {
        return v;
      }
    }
    // If target color or size was explicitly specified but didn't match any variant
    return 0;
  }

  // 4. Fallback if single variant product with no specific options requested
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
 * Validates the contents of the cart against live catalog inventory and live catalog prices.
 * MUST be called before opening payment modal, confirming COD, or completing checkout.
 * 
 * Architectural Security Invariant:
 * The cart/localStorage price is NEVER authoritative for checkout.
 * Subtotal is recomputed strictly from live catalog prices.
 * Any price tampering is detected and halted.
 * 
 * Note for Phase 3:
 * Client-side validation is a pre-flight check for user feedback.
 * Server-side order/payment validation remains mandatory when the backend is added in Phase 3.
 * 
 * @param {Array<Object>|null} [cartItems=null] - Optional specific items to validate; defaults to cartStore.getItems()
 * @returns {Promise<{ isValid: boolean, issues: Array<Object>, authoritativeSubtotal: number, hasPriceMismatch: boolean }>}
 */
export async function validateCartStock(cartItems = null) {
  const items = cartItems !== null ? cartItems : await cartStore.getItems();
  const issues = [];
  let authoritativeSubtotal = 0;
  let hasPriceMismatch = false;

  if (!Array.isArray(items) || items.length === 0) {
    return {
      isValid: true,
      issues: [],
      authoritativeSubtotal: 0,
      hasPriceMismatch: false
    };
  }

  // Ensure latest catalog is loaded from ProductStore
  await productStore.loadProducts();

  for (const item of items) {
    const product = await productStore.getProductById(item.productId);

    // 1. Check if product exists and is active
    if (!product || product.active === false) {
      issues.push({
        type: 'PRODUCT_UNAVAILABLE',
        variantKey: item.variantKey,
        productId: item.productId,
        productName: item.name || 'Item',
        requested: item.quantity,
        available: 0,
        message: `"${item.name || 'Atelier piece'}" is no longer available in our collection.`
      });
      continue;
    }

    // 2. Resolve authoritative catalog price
    const livePrice = typeof product.price === 'number' ? product.price : 0;
    const storedPrice = typeof item.price === 'number' ? item.price : 0;
    const itemQuantity = Math.max(1, parseInt(item.quantity, 10) || 1);

    // Price Integrity Check
    if (storedPrice !== livePrice) {
      hasPriceMismatch = true;
      issues.push({
        type: 'PRICE_MISMATCH',
        variantKey: item.variantKey,
        productId: item.productId,
        productName: product.name,
        storedPrice,
        livePrice,
        message: `Price validation mismatch for "${product.name}". Stored bag price (₹${storedPrice.toLocaleString('en-IN')}) differs from current atelier catalog price (₹${livePrice.toLocaleString('en-IN')}). Bag price has been corrected.`
      });
    }

    // Calculate subtotal strictly using authoritative catalog price
    authoritativeSubtotal += livePrice * itemQuantity;

    // 3. Resolve variant stock
    const colorCode = item.color?.code;
    const size = item.size;
    const availableStock = resolveVariantStock(product, item.variantKey, { colorCode, size });
    const variantLabel = `${item.color?.name || 'Selected Color'} - ${item.size || 'Free Size'}`;

    // 4. Validate variant existence
    const stockMap = product.stockByVariant || {};
    const stockKeys = Object.keys(stockMap);
    const hasMatchingVariant = stockKeys.some((k) => {
      const upperK = k.toUpperCase();
      const normSize = (size || '').trim().toUpperCase().replace(/\s+/g, '');
      const fsSize = normSize === 'FREESIZE' || normSize === 'FREE' ? 'FS' : normSize;
      const colorMatch = !colorCode || upperK.includes(colorCode.toUpperCase());
      const sizeMatch = !fsSize || upperK.includes(fsSize);
      return colorMatch && sizeMatch;
    });

    if (!hasMatchingVariant && stockKeys.length > 0) {
      issues.push({
        type: 'INVALID_VARIANT',
        variantKey: item.variantKey,
        productId: item.productId,
        productName: product.name,
        requested: item.quantity,
        available: 0,
        message: `The selected variant (${variantLabel}) of ${product.name} is invalid or no longer offered.`
      });
      continue;
    }

    // 5. Out of stock check
    if (availableStock <= 0) {
      issues.push({
        type: 'OUT_OF_STOCK',
        variantKey: item.variantKey,
        productId: item.productId,
        productName: product.name,
        requested: item.quantity,
        available: 0,
        message: `${product.name} (${variantLabel}) is currently sold out.`
      });
      continue;
    }

    // 6. Quantity exceeds available stock check
    if (item.quantity > availableStock) {
      issues.push({
        type: 'INSUFFICIENT_STOCK',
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
    issues,
    authoritativeSubtotal,
    hasPriceMismatch
  };
}

export default {
  validateCartStock,
  getVariantStock,
  resolveVariantStock
};
