import { useState, useEffect } from 'react';
import cartStore from '../store/cartStore';

export function useCart() {
  const [cartState, setCartState] = useState(() => ({
    items: cartStore.getItems(),
    ...cartStore.getSummary()
  }));

  useEffect(() => {
    const unsubscribe = cartStore.subscribe((items, summary) => {
      setCartState({
        items,
        ...summary
      });
    });

    return unsubscribe;
  }, []);

  return {
    items: cartState.items,
    count: cartState.count,
    subtotal: cartState.subtotal,
    savings: cartState.savings,
    freeShippingThreshold: cartState.freeShippingThreshold,
    freeShippingRemaining: cartState.freeShippingRemaining,
    eligibleForFreeShipping: cartState.eligibleForFreeShipping,
    freeShippingPercent: cartState.freeShippingPercent,
    addItem: (product, variant, qty) => cartStore.addItem(product, variant, qty),
    updateQuantity: (variantKey, qty) => cartStore.updateQuantity(variantKey, qty),
    removeItem: (variantKey) => cartStore.removeItem(variantKey),
    clear: () => cartStore.clear(),
    generateVariantKey: (sku, colorCode, size) => cartStore.generateVariantKey(sku, colorCode, size)
  };
}

export default useCart;
