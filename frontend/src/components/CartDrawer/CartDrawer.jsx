import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useCart from '../../hooks/useCart';
import { shippingEstimate } from '../../services/variantIdentity.js';
import CommerceSyncPanel from '../../customer/CommerceSyncPanel';
import { readAuthSession } from '../../services/customerProfile';

export default function CartDrawer({ isOpen, onClose }) {
  const { items, subtotal, savings, count, updateQuantity, removeItem } = useCart();
  const [alertMsg, setAlertMsg] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const navigate = useNavigate();

  const handleCheckout = () => {
    setIsVerifying(true);
    setTimeout(() => {
      setIsVerifying(false);
      onClose();
      navigate('/checkout');
    }, 400);
  };

  const { freeShippingRemaining: remainingShipping, freeShippingPercent: shippingPercent, eligibleForFreeShipping } = shippingEstimate(subtotal);

  const resolveItemImg = (src) => {
    if (!src) return '/assets/main_logo.png';
    if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) return src;
    return src.startsWith('/') ? src : `/${src}`;
  };

  return (
    <>
      {/* Backdrop */}
      <div
        id="cartDrawerBackdrop"
        className={`cart-drawer-backdrop ${isOpen ? 'active' : ''}`}
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Aside Drawer */}
      <aside
        id="cartDrawer"
        className={`cart-drawer ${isOpen ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Atelier Shopping Bag"
      >
        {/* Header */}
        <div className="cart-drawer-header">
          <div className="cart-drawer-title-wrap">
            <h2 className="cart-drawer-title">Shopping Bag</h2>
            <span className="cart-drawer-count" id="drawerItemCount">
              ({count} {count === 1 ? 'item' : 'items'})
            </span>
          </div>
          <button
            className="cart-drawer-close"
            id="drawerCloseBtn"
            aria-label="Close Shopping Bag"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        {/* Free Shipping Bar */}
        <div className="cart-shipping-bar" id="drawerShippingBar">
          <p className="cart-shipping-msg" id="drawerShippingMsg">
            {eligibleForFreeShipping ? (
              <><strong>Estimated free delivery</strong> — subject to PIN and checkout confirmation</>
            ) : (
              <>Add <strong>₹{remainingShipping.toLocaleString('en-IN')}</strong> toward estimated free delivery (subject to PIN)</>
            )}
          </p>
          <div className="cart-shipping-track">
            <div
              className="cart-shipping-fill"
              id="drawerShippingFill"
              style={{ width: `${shippingPercent}%` }}
            />
          </div>
        </div>

        {isOpen && <CommerceSyncPanel key={readAuthSession()?.user?.id || "guest"} accessToken={readAuthSession()?.access_token || null} />}

        {/* Inventory Alert Message */}
        {alertMsg && (
          <div className="cart-drawer-alert active" id="drawerAlertBox">
            {alertMsg}
          </div>
        )}

        {/* Items List */}
        <div className="cart-drawer-items" id="drawerItemsContainer">
          {items.length === 0 ? (
            <div className="cart-empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              <h3 className="cart-empty-title">Your Atelier Bag is Empty</h3>
              <p className="cart-empty-sub">Explore our timeless handloom weaves and contemporary silhouettes.</p>
              <Link
                to="/collections"
                className="btn-cart-empty-explore"
                id="drawerEmptyExploreBtn"
                onClick={onClose}
              >
                Discover Collections
              </Link>
            </div>
          ) : (
            items.map((item) => {
              const formattedPrice = `₹${(Number(item.price) || 0).toLocaleString('en-IN')}`;
              const formattedCompare =
                item.comparePrice && Number(item.comparePrice) > Number(item.price)
                  ? `₹${Number(item.comparePrice).toLocaleString('en-IN')}`
                  : null;

              return (
                <div className="cart-item" key={item.variantKey} data-key={item.variantKey}>
                  <div className="cart-item-img">
                    <img src={resolveItemImg(item.image)} alt={item.name} loading="lazy" />
                  </div>

                  <div className="cart-item-details">
                    <h4 className="cart-item-name">
                      <Link to={`/product/${encodeURIComponent(item.slug)}`} onClick={onClose}>
                        {item.name}
                      </Link>
                    </h4>
                    <span className="cart-item-variant">
                      {item.color?.name || 'Standard'} / {item.size || 'Free Size'}
                    </span>

                    <div className="cart-item-pricing">
                      <span className="cart-item-price">{formattedPrice}</span>
                      {formattedCompare && (
                        <span className="cart-item-compare-price">{formattedCompare}</span>
                      )}
                    </div>

                    <div className="cart-item-actions">
                      <div className="cart-stepper">
                        <button
                          className="cart-stepper-btn"
                          aria-label="Decrease quantity"
                          onClick={() => {
                            updateQuantity(item.variantKey, item.quantity - 1);
                            setAlertMsg('');
                          }}
                        >
                          &minus;
                        </button>
                        <span className="cart-stepper-qty">{item.quantity}</span>
                        <button
                          className="cart-stepper-btn"
                          aria-label="Increase quantity"
                          onClick={() => {
                            updateQuantity(item.variantKey, item.quantity + 1);
                            setAlertMsg('');
                          }}
                        >
                          +
                        </button>
                      </div>

                      <button
                        className="cart-item-remove"
                        onClick={() => {
                          removeItem(item.variantKey);
                          setAlertMsg('');
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="cart-drawer-footer" id="drawerFooter">
            {savings > 0 && (
              <div className="cart-savings-banner" id="drawerSavingsBanner">
                <span>✦</span>
                <span id="drawerSavingsText">
                  You are saving ₹{savings.toLocaleString('en-IN')} on this order
                </span>
              </div>
            )}

            <div className="cart-subtotal-row">
              <span className="cart-subtotal-label">Estimated Total</span>
              <span className="cart-subtotal-amount" id="drawerSubtotal">
                ₹{subtotal.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="cart-tax-notice">Taxes and insured courier shipping calculated at checkout.</p>

            <button
              className="btn-cart-checkout"
              id="drawerCheckoutBtn"
              disabled={isVerifying}
              onClick={handleCheckout}
            >
              <span>{isVerifying ? 'Verifying Atelier Stock...' : 'Proceed to Checkout'}</span>
              <span>&rarr;</span>
            </button>
          </div>
        )}
      </aside>
    </>
  );
}