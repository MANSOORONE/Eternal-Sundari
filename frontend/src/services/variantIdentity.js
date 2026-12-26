// Product UUID + color/size resolves existing v1 cart rows after parent SKU changes.
export function normalizeSize(size) {
  const v = String(size || 'FS').trim().replace(/\s+/g, '').toUpperCase();
  return v === 'FREE' || v === 'FREESIZE' ? 'FS' : v;
}

export function selectVariant(variants, colorCode, size) {
  if (!colorCode || !size) return undefined;
  const matches = (variants || []).filter(v =>
    String(v.color_code).toUpperCase() === String(colorCode).toUpperCase() &&
    normalizeSize(v.size) === normalizeSize(size)
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function matchesCartLine(item, productId, variantId, colorCode, size) {
  if (String(item.productId) !== String(productId)) return false;
  if (item.variantId && variantId) return String(item.variantId) === String(variantId);
  return String(item.color?.code || '').toUpperCase() === String(colorCode || '').toUpperCase() &&
    normalizeSize(item.size) === normalizeSize(size);
}

export const FREE_SHIPPING_THRESHOLD = 1499;

export function shippingEstimate(subtotal) {
  const subtotalPaise = Math.round(Number(subtotal) * 100);
  const boundaryPaise = FREE_SHIPPING_THRESHOLD * 100 + 1;
  return {
    eligibleForFreeShipping: subtotalPaise >= boundaryPaise,
    freeShippingRemaining: Math.max(0, boundaryPaise - subtotalPaise) / 100,
    freeShippingPercent: Math.min(100, Math.floor(subtotalPaise / boundaryPaise * 100))
  };
}
