import { useState, useEffect } from 'react';
import wishlistStore from '../store/wishlistStore';

export function useWishlist() {
  const [items, setItems] = useState(() => wishlistStore.getItems());
  const [count, setCount] = useState(() => wishlistStore.getCount());

  useEffect(() => {
    const unsubscribe = wishlistStore.subscribe((newItems, newCount) => {
      setItems(newItems);
      setCount(newCount);
    });

    return unsubscribe;
  }, []);

  return {
    items,
    count,
    isInWishlist: (productId) => wishlistStore.isInWishlist(productId),
    toggle: (product) => wishlistStore.toggle(product),
    addItem: (product) => wishlistStore.addItem(product),
    removeItem: (productId) => wishlistStore.removeItem(productId),
    clear: () => wishlistStore.clear()
  };
}

export default useWishlist;
