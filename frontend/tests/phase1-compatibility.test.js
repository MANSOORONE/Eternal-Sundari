import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesCartLine, selectVariant, shippingEstimate } from '../src/services/variantIdentity.js';

test('legacy SKU key still matches canonical variant by product, color, size', () => {
  const old = { productId: 'same-product', variantKey: 'ES-SAR-001-RED-FS', size: 'Free Size', color: { code: 'RED' } };
  assert.equal(matchesCartLine(old, 'same-product', 'stable-id', 'red', 'FS'), true);
  assert.equal(matchesCartLine(old, 'another-product', 'stable-id', 'red', 'FS'), false);
  assert.equal(matchesCartLine(old, 'same-product', 'stable-id', 'GRN', 'FS'), false);
});
test('canonical identity wins over text match', () => {
  assert.equal(matchesCartLine({ productId: 'p', variantId: 'old', color: { code: 'RED' }, size: 'S' }, 'p', 'new', 'RED', 'S'), false);
});
test('select variant by color/size regardless of SKU', () => {
  const variant = { id: 'stable-id', color_code: 'RED', size: 'Free Size' };
  assert.equal(selectVariant([variant], 'red', 'FS'), variant);
  assert.equal(selectVariant([variant, {...variant, id: 'different'}], 'red', 'FS'), undefined);
});
test('strict free-shipping boundary', () => {
  assert.equal(shippingEstimate(1499).eligibleForFreeShipping, false);
  assert.equal(shippingEstimate(1499).freeShippingRemaining, 0.01);
  assert.equal(shippingEstimate(1499.01).eligibleForFreeShipping, true);
});
test('adding canonical item merges old cart without losing quantity', async () => {
  const saved = { version: 1, items: [{ variantKey: 'ES-SAR-001-RED-FS', productId: 'p', sku: 'ES-SAR-001', quantity: 2, color: { code: 'RED' }, size: 'FS', price: 100 }] };
  const storage = new Map([['es_cart_v1', JSON.stringify(saved)]]);
  globalThis.window = { localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }, dispatchEvent() {} };
  globalThis.CustomEvent = class {};
  try {
    const { cartStore } = await import('../src/store/cartStore.js');
    cartStore.addItem({ id: 'p', sku: 'ES-SAR-0001', price: 125 }, { variantId: 'uuid', variantKey: 'uuid', color: { code: 'RED' }, size: 'Free Size' }, 3);
    const [item] = cartStore.getItems();
    assert.equal(cartStore.getItems().length, 1);
    assert.equal(item.quantity, 5);
    assert.equal(item.variantId, 'uuid');
    assert.equal(item.variantKey, 'uuid');
    assert.equal(item.price, 125);
    assert.equal(JSON.parse(storage.get('es_cart_v1')).items[0].quantity, 5);
  } finally { delete globalThis.window; delete globalThis.CustomEvent; }
});
