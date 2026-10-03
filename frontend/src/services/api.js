/**
 * Eternal Sundari - API Service
 * Centralized data fetching abstraction for products and catalog queries.
 * In Phase 1, fetches from /data/products.json with graceful fallback.
 * Configured with VITE_API_BASE_URL for future backend FastAPI integration.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

let cachedProducts = null;
let loadPromise = null;

async function fetchRawProducts() {
  if (cachedProducts) return cachedProducts;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      // If a real backend URL is configured and reachable in future phases:
      if (API_BASE_URL && API_BASE_URL.startsWith('http')) {
        try {
          const res = await fetch(`${API_BASE_URL}/api/v1/products`);
          if (res.ok) {
            const data = await res.json();
            cachedProducts = data;
            return cachedProducts;
          }
        } catch (e) {
          console.warn('[API Service] Backend fetch failed, falling back to local catalog:', e.message);
        }
      }

      // Local catalog fallback
      const candidates = ['/data/products.json', './data/products.json'];
      let res = null;
      for (const path of candidates) {
        try {
          const r = await fetch(path);
          if (r.ok) {
            res = r;
            break;
          }
        } catch {
          // try next
        }
      }

      if (!res || !res.ok) {
        throw new Error('Unable to load product catalog');
      }

      const data = await res.json();
      cachedProducts = Array.isArray(data) ? data : [];
      return cachedProducts;
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}

export async function getProducts(options = {}) {
  const products = await fetchRawProducts();
  let filtered = [...products];

  // Category filter
  if (options.category && options.category.toLowerCase() !== 'all') {
    const cat = options.category.toLowerCase();
    filtered = filtered.filter(
      (p) => p.category && p.category.toLowerCase() === cat
    );
  }

  // Active filter
  filtered = filtered.filter((p) => p.active !== false);

  // Sorting
  if (options.sort) {
    switch (options.sort) {
      case 'price-low':
      case 'price-asc':
        filtered.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
        break;
      case 'price-high':
      case 'price-desc':
        filtered.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
        break;
      case 'newest':
        filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        break;
      case 'featured':
      default:
        filtered.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
        break;
    }
  }

  return filtered;
}

export async function getProductBySlug(slug) {
  const products = await fetchRawProducts();
  return products.find((p) => p.slug === slug) || null;
}

export async function getProductById(id) {
  const products = await fetchRawProducts();
  return products.find((p) => p.id === id) || null;
}

export async function getCategories() {
  const products = await fetchRawProducts();
  const set = new Set();
  products.forEach((p) => {
    if (p.category) set.add(p.category);
  });
  return Array.from(set);
}

export async function getFeaturedProducts() {
  const products = await fetchRawProducts();
  return products.filter((p) => p.featured && p.active !== false);
}

export async function getNewArrivals() {
  const products = await fetchRawProducts();
  return products.filter((p) => p.newArrival && p.active !== false);
}

export async function getRelatedProducts(productId, category, limit = 3) {
  const products = await fetchRawProducts();
  return products
    .filter(
      (p) =>
        p.id !== productId &&
        p.active !== false &&
        (!category || p.category?.toLowerCase() === category.toLowerCase())
    )
    .slice(0, limit);
}

export default {
  getProducts,
  getProductBySlug,
  getProductById,
  getCategories,
  getFeaturedProducts,
  getNewArrivals,
  getRelatedProducts
};
