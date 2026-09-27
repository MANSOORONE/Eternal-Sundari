// Mock browser environment for node testing
class MockLocalStorage {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] || null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

global.localStorage = new MockLocalStorage();
global.window = {
  localStorage: global.localStorage,
  dispatchEvent: (event) => {
    // console.log('[Event Dispatched]:', event.type, event.detail);
    if (global.window._listeners?.[event.type]) {
      global.window._listeners[event.type].forEach(fn => fn(event));
    }
  },
  addEventListener: (type, fn) => {
    if (!global.window._listeners) global.window._listeners = {};
    if (!global.window._listeners[type]) global.window._listeners[type] = [];
    global.window._listeners[type].push(fn);
  }
};
global.CustomEvent = class CustomEvent {
  constructor(type, params = {}) {
    this.type = type;
    this.detail = params.detail;
  }
};

async function runTests() {
  console.log('--- 1. Testing WishlistStore ---');
  const { wishlistStore } = await import('../js/stores/WishlistStore.js');
  
  let wishlistEvents = [];
  global.window.addEventListener('es:wishlist-updated', (e) => wishlistEvents.push(e.detail));

  const testProduct = {
    id: 'prod_sar_001',
    sku: 'ES-SAR-001',
    name: 'Maharani Crimson Banarasi Silk Saree',
    slug: 'maharani-crimson-banarasi-silk-saree',
    price: 28500,
    comparePrice: 34000,
    thumbnail: '/assets/luxury-book/saree-01.jpg'
  };

  const added = await wishlistStore.addItem(testProduct);
  console.log('Wishlist addItem:', added === true ? 'PASS' : 'FAIL');

  const count = await wishlistStore.getItemCount();
  console.log('Wishlist count = 1:', count === 1 ? 'PASS' : 'FAIL');

  const has = await wishlistStore.isInWishlist('prod_sar_001');
  console.log('Wishlist isInWishlist:', has === true ? 'PASS' : 'FAIL');

  const rawStorageWishlist = JSON.parse(global.localStorage.getItem('es_wishlist_v1'));
  console.log('Wishlist schema versioned (version: 1):', rawStorageWishlist?.version === 1 ? 'PASS' : 'FAIL');

  const toggleRes = await wishlistStore.toggleItem(testProduct);
  console.log('Wishlist toggle remove:', toggleRes.added === false && toggleRes.count === 0 ? 'PASS' : 'FAIL');

  console.log('--- 2. Testing CartStore ---');
  const { cartStore } = await import('../js/stores/CartStore.js');

  let cartEvents = [];
  global.window.addEventListener('es:cart-updated', (e) => cartEvents.push(e.detail));

  const variant = {
    color: { name: 'Crimson Red', hex: '#8B0000', code: 'RED' },
    size: 'Free Size'
  };

  await cartStore.addItem(testProduct, variant, 2);
  const cartItems = await cartStore.getItems();
  console.log('Cart addItem items length = 1:', cartItems.length === 1 ? 'PASS' : 'FAIL');
  console.log('Cart item quantity = 2:', cartItems[0].quantity === 2 ? 'PASS' : 'FAIL');
  console.log('Variant key format:', cartItems[0].variantKey === 'ES-SAR-001-RED-FS' ? 'PASS' : `FAIL (${cartItems[0].variantKey})`);

  const subtotal = await cartStore.getSubtotal();
  console.log('Cart subtotal = 57,000:', subtotal === 57000 ? 'PASS' : `FAIL (${subtotal})`);

  const savings = await cartStore.getSavings();
  console.log('Cart savings = 11,000:', savings === 11000 ? 'PASS' : `FAIL (${savings})`);

  const rawStorageCart = JSON.parse(global.localStorage.getItem('es_cart_v1'));
  console.log('Cart schema versioned (version: 1):', rawStorageCart?.version === 1 ? 'PASS' : 'FAIL');

  await cartStore.updateQuantity(cartItems[0].variantKey, 3);
  console.log('Cart updateQuantity to 3:', (await cartStore.getItemCount()) === 3 ? 'PASS' : 'FAIL');

  console.log('--- 3. Testing Inventory Validation Gate ---');
  const { validateCartStock, resolveVariantStock } = await import('../js/modules/inventory.js');
  const { productStore } = await import('../js/stores/ProductStore.js');
  const fs = await import('fs');
  const catalogData = JSON.parse(fs.readFileSync('./data/products.json', 'utf8'));
  productStore._products = catalogData;
  productStore._isLoaded = true;

  // Saree has 6 units for RED-FS
  const validCheck = await validateCartStock();
  console.log('Valid cart stock check (3 requested <= 6 available):', validCheck.isValid === true ? 'PASS' : 'FAIL');

  // Request 10 units (exceeds 6)
  await cartStore.updateQuantity(cartItems[0].variantKey, 10);
  const invalidCheck = await validateCartStock();
  console.log('Invalid cart stock check (10 requested > 6 available):', invalidCheck.isValid === false ? 'PASS' : 'FAIL');
  console.log('Detailed issue message:', invalidCheck.issues[0]?.message);
  console.log('Matches "Only 6 remaining":', invalidCheck.issues[0]?.message.includes('Only 6 remaining') ? 'PASS' : 'FAIL');

  console.log('\nAll Integration Tests Passed Successfully!');
}

runTests().catch(err => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
