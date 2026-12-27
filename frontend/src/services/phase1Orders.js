// No provider SDK, live keys, or automatic writes. Opt-in staging only.
export const orderEnabled = import.meta.env?.VITE_PHASE1_ORDERS_ENABLED === 'true';
const base = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
export function createOrderClient({ enabled = orderEnabled, apiBase = base,
  fetcher = globalThis.fetch, storage = globalThis.sessionStorage } = {}) {
  async function send(path, method, body, accessToken, key, requiresOwner = true) {
    if (!enabled || !apiBase) throw new Error('Transactional checkout is disabled.');
    const headers = { Accept: 'application/json' };
    if (requiresOwner) {
      const guest = accessToken ? null : storage?.getItem('es_phase1_guest_v1');
      if (!accessToken && !guest) throw new Error('Sign in or start a guest session first.');
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      else headers['X-Guest-Token'] = guest;
    }
    if (key) headers['Idempotency-Key'] = key;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetcher(`${apiBase}/api/v1${path}`, {
      method, headers, ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Order service unavailable.');
    return data;
  }
  return {
    quote(items, pin, payment_method) {
      return send('/checkout/quote', 'POST', {
        items: items.map(({ variant_id, quantity }) => ({ variant_id, quantity })), pin, payment_method
      }, null, null, false);
    },
    create(details, key, accessToken) {
      if (!key) throw new Error('A stable checkout request key is required.');
      const { items, pin, payment_method, expected_total, contact_name, contact_phone, contact_email, address_line, coupon } = details;
      return send('/orders', 'POST', { items: items.map(({ variant_id, quantity }) => ({ variant_id, quantity })),
        pin, payment_method, expected_total, contact_name, contact_phone, contact_email, address_line, ...(coupon ? { coupon } : {})
      }, accessToken, key);
    },
    read(id, accessToken) {
      return send(`/orders/${encodeURIComponent(id)}`, 'GET', null, accessToken);
    },
    payment(id, accessToken) {
      return send(`/orders/${encodeURIComponent(id)}/payment`, 'POST', null, accessToken);
    }
  };
}
