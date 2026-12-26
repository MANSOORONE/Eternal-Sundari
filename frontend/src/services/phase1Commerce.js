// Explicit, revision-checked customer/guest operations. No automatic writes on load.
// Guest bearer is session-scoped; never attach it to a customer request except merge.
const GUEST_KEY = 'es_phase1_guest_v1';
export const commerceEnabled = import.meta.env?.VITE_PHASE1_COMMERCE_ENABLED === 'true';
const base = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function createCommerceClient({ apiBase = base, enabled = commerceEnabled,
  fetcher = globalThis.fetch, storage = globalThis.sessionStorage } = {}) {
  function ready() {
    if (!enabled || !apiBase) throw new Error('Customer commerce synchronization is not enabled.');
  }
  function guest() {
    return storage?.getItem(GUEST_KEY) || null;
  }
  async function request(path, method, accessToken, guestToken, body) {
    ready();
    const headers = { Accept: 'application/json' };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    if (guestToken) headers['X-Guest-Token'] = guestToken;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetcher(`${apiBase}/api/v1/commerce${path}`, {
      method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(typeof data.detail === 'string' ? data.detail : 'Customer commerce request failed.');
      error.status = response.status;
      // Never retry a conflict by overwriting a remote version or clear a guest on failure.
      throw error;
    }
    return data;
  }
  function identity(accessToken) {
    if (accessToken) return [accessToken, null];
    const token = guest();
    if (!token) throw new Error('Start a guest session first.');
    return [null, token];
  }
  return {
    hasGuest: () => Boolean(guest()),
    async createGuest() {
      ready();
      if (guest()) throw new Error('A guest session already exists.');
      if (!storage) throw new Error('Session storage is unavailable.');
      const data = await request('/guest', 'POST', null, null);
      if (!/^[A-Za-z0-9_-]{43}$/.test(data.guest_token || '')) throw new Error('Invalid guest session response.');
      storage.setItem(GUEST_KEY, data.guest_token);
      return { expires_at: data.expires_at };
    },
    read(accessToken) {
      ready();
      return request('', 'GET', ...identity(accessToken));
    },
    replaceCart(revision, items, accessToken) {
      ready();
      return request('/cart', 'PUT', ...identity(accessToken), { revision,
        items: items.map(({product_id, variant_id, quantity}) => ({product_id, variant_id, quantity})) });
    },
    replaceWishlist(revision, items, accessToken) {
      ready();
      return request('/wishlist', 'PUT', ...identity(accessToken), { revision,
        items: items.map(({product_id, variant_id}) => ({product_id, variant_id: variant_id ?? null})) });
    },
    async merge(accessToken) {
      ready();
      if (!accessToken || !guest()) throw new Error('Sign in and start a guest session before merging.');
      const token = guest();
      const result = await request('/merge', 'POST', accessToken, token);
      // Consume local bearer only after the atomic server response. If the response
      // was lost, retry same guest; backend returns current state without duplicating.
      if (guest() === token) storage?.removeItem(GUEST_KEY);
      return result;
    }
  };
}

// Resolve old carts by stable product/color/size via the canonical catalogue API.
// Callers must present conflicts and decide how to import before replacing remote data.
export async function cartIdentities(items, getProductById, selectVariant) {
  const products = new Map(), lines = new Map();
  for (const item of items) {
    if (!products.has(item.productId)) products.set(item.productId, await getProductById(item.productId));
    const product = products.get(item.productId);
    const variant = item.variantId ? product?.variants?.find(v => v.id === item.variantId)
      : selectVariant(product?.variants, item.color?.code, item.size);
    if (!product?.id || !variant?.id) throw new Error('A saved item could not be resolved. Review your bag.');
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error('Invalid bag quantity.');
    const previous = lines.get(variant.id);
    const total = quantity + (previous?.quantity || 0);
    if (total > 99) throw new Error('Merged quantity exceeds the limit; review your bag.');
    lines.set(variant.id, { product_id: product.id, variant_id: variant.id, quantity: total });
  }
  return [...lines.values()];
}
