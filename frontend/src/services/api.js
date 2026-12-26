/**
 * Eternal Sundari — API Service
 *
 * Phase 4.8:
 * - FastAPI is the only runtime catalog source.
 * - No local JSON fallback.
 * - Backend owns filtering, sorting, availability and catalog truth.
 * - This adapter performs only one compatibility normalization step for React.
 */

import { selectVariant } from "./variantIdentity.js";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const API_PREFIX = `${API_BASE_URL}/api/v1`;

function assertApiConfigured() {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_BASE_URL is not configured. The storefront requires the FastAPI catalog API.');
  }
}

async function request(path, options = {}) {
  assertApiConfigured();

  const response = await fetch(`${API_PREFIX}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    let message = `API request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.detail) message = body.detail;
    } catch {
      // Keep the HTTP status message.
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

function normalizeProduct(product) {
  if (!product) return null;
  return {
    ...product,
    comparePrice: product.compare_price,
    discountPercentage: product.discount_percentage ?? 0,
    shortDescription: product.short_description,
    careInstructions: product.care_instructions,
    newArrival: product.new_arrival ?? false,
    seoTitle: product.seo_title,
    seoDescription: product.seo_description,
    createdAt: product.created_at,
    updatedAt: product.updated_at,
    variants: Array.isArray(product.variants)
      ? product.variants.map((variant) => ({
          ...variant,
          variantKey: variant.id || generateVariantKey(product.sku, variant.color_code, variant.size)
        }))
      : []
  };
}

export function generateVariantKey(sku, colorCode, size) {
  const normalizedSku = (sku || 'SKU').trim().toUpperCase();
  const normalizedColor = (colorCode || 'DEF').trim().toUpperCase();
  let normalizedSize = (size || 'FS').trim().replace(/\s+/g, '').toUpperCase();
  if (normalizedSize === 'FREESIZE' || normalizedSize === 'FREE') normalizedSize = 'FS';
  return `${normalizedSku}-${normalizedColor}-${normalizedSize}`;
}

export async function getProducts(options = {}) {
  const params = new URLSearchParams();
  if (options.category) params.set('category', options.category);
  if (options.subcategory) params.set('subcategory', options.subcategory);
  if (options.sort) params.set('sort', options.sort);
  if (options.featured !== undefined) params.set('featured', String(options.featured));
  if (options.bestseller !== undefined) params.set('bestseller', String(options.bestseller));
  if (options.new_arrival !== undefined) params.set('new_arrival', String(options.new_arrival));

  const suffix = params.toString() ? `?${params.toString()}` : '';
  const data = await request(`/products${suffix}`);
  return Array.isArray(data) ? data.map(normalizeProduct) : [];
}

export async function getProductBySlug(slug) {
  try {
    return normalizeProduct(await request(`/products/${encodeURIComponent(slug)}`));
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export async function getProductById(id) {
  try {
    return normalizeProduct(await request(`/products/${encodeURIComponent(id)}`));
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

export async function getCategories() {
  return request('/categories');
}

export async function getFeaturedProducts() {
  return getProducts({ featured: true, sort: 'featured' });
}

export async function getNewArrivals() {
  return getProducts({ new_arrival: true, sort: 'newest' });
}

export async function getRelatedProducts(productId, category, limit = 3) {
  const products = await getProducts({ category, sort: 'featured' });
  return products.filter((product) => product.id !== productId).slice(0, limit);
}

// Resolve v1 cart lines against fresh authoritative product data, without changing
// persisted cart contents on failure. Send no client price or product SKU.
export async function getCheckoutQuote(items, pin, paymentMethod) {
  const products = new Map();
  const quantities = new Map();
  for (const item of items) {
    if (!products.has(item.productId)) {
      const product = await getProductById(item.productId);
      if (!product) throw new Error('An item is no longer available.');
      products.set(item.productId, product);
    }
    const product = products.get(item.productId);
    const variant = item.variantId
      ? product.variants.find(v => v.id === item.variantId)
      : selectVariant(product.variants, item.color?.code, item.size);
    if (!variant?.id || !variant.in_stock) throw new Error('An item is no longer available.');
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error('Invalid cart quantity.');
    const combined = (quantities.get(variant.id) || 0) + quantity;
    if (combined > 99) throw new Error('Quantity exceeds the per-item limit.');
    quantities.set(variant.id, combined);
  }
  return request('/checkout/quote', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [...quantities].map(([variant_id, quantity]) => ({ variant_id, quantity })),
      pin, payment_method: paymentMethod
    })
  });
}

export default {
  getProducts,
  getProductBySlug,
  getProductById,
  getCategories,
  getFeaturedProducts,
  getNewArrivals,
  getRelatedProducts,
  generateVariantKey,
  getCheckoutQuote
};
