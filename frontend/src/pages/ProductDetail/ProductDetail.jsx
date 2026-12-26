import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getProductBySlug, getRelatedProducts } from '../../services/api';
import { selectVariant } from '../../services/variantIdentity.js';
import useCart from '../../hooks/useCart';
import useWishlist from '../../hooks/useWishlist';
import LuxuryProductCard from '../../components/LuxuryProductCard/LuxuryProductCard';

export default function ProductDetail({ onOpenCart }) {
  const { slug } = useParams();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedColor, setSelectedColor] = useState(null);
  const [selectedSize, setSelectedSize] = useState('Free Size');
  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [openAccordions, setOpenAccordions] = useState({ 0: true, 1: false, 2: false });
  const [addedNotice, setAddedNotice] = useState(false);

  const { addItem } = useCart();
  const { isInWishlist, toggle } = useWishlist();

  useEffect(() => {
    let ignore = false;

    getProductBySlug(slug)
      .then((p) => {
        if (!ignore && p) {
          setProduct(p);
          setSelectedColor(p.colors?.[0] || { name: 'Default', hex: '#000', code: 'DEF' });
          setSelectedSize(p.sizes?.[0] || 'Free Size');
          setQuantity(1);
          setActiveImageIndex(0);
          document.title = p.seoTitle || `${p.name} | Eternal Sundari`;
          setLoading(false);

          getRelatedProducts(p.id, p.category, 3).then((rel) => {
            if (!ignore) setRelated(rel);
          });
        }
      })
      .catch((err) => {
        console.error('Error fetching product detail:', err);
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <main className="container pdp-page" style={{ textAlign: 'center', padding: '140px 20px' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--color-emerald)' }}>
          Summoning Atelier Creation...
        </h2>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="container pdp-page" style={{ textAlign: 'center', padding: '140px 20px' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', color: 'var(--color-emerald)' }}>
          Piece Not Found
        </h2>
        <p style={{ marginTop: '16px', color: 'var(--color-text-muted)' }}>
          The requested creation may have moved or is no longer in this edit.
        </p>
        <Link to="/collections" className="btn btn-primary" style={{ marginTop: '24px' }}>
          Explore Collections
        </Link>
      </main>
    );
  }

  const rawImages =
    product.images && product.images.length > 0
      ? product.images
      : [product.thumbnail || '/assets/luxury-book/casual-wear-01.png'];

  const images = rawImages.map((src) =>
    src.startsWith('http') || src.startsWith('/') ? src : `/${src}`
  );

  const activeImageSrc = images[activeImageIndex] || images[0];

  // Variant availability comes only from the authoritative API response.
  const selectedVariant = selectVariant(product.variants, selectedColor?.code, selectedSize);
  const variantKey = selectedVariant?.id || selectedVariant?.variantKey;
  const isOutOfStock = !selectedVariant?.in_stock;
  const stockLimit = 99;

  const selectedPrice = selectedVariant?.price_override ?? product.price;
  const hasComparePrice = product.comparePrice && Number(product.comparePrice) > Number(selectedPrice);
  const formattedPrice = `₹${(Number(selectedPrice) || 0).toLocaleString('en-IN')}`;
  const formattedComparePrice = hasComparePrice
    ? `₹${Number(product.comparePrice).toLocaleString('en-IN')}`
    : '';

  const isWishlisted = isInWishlist(product.id);

  const toggleAccordion = (index) => {
    setOpenAccordions((prev) => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  const handleAddToBag = () => {
    if (isOutOfStock) return;
    addItem(
      product,
      {
        color: selectedColor,
        size: selectedSize,
        variantKey,
        variantId: selectedVariant.id,
        price: selectedPrice
      },
      quantity
    );
    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 2000);
    if (onOpenCart) onOpenCart();
  };

  return (
    <main className="container pdp-page" id="pdpMount">
      {/* Breadcrumbs */}
      <nav className="pdp-breadcrumbs" aria-label="Breadcrumbs">
        <Link to="/">Atelier</Link>
        <span className="sep">/</span>
        <Link to={`/collections?category=${encodeURIComponent(product.category.toLowerCase())}`}>
          {product.category}
        </Link>
        <span className="sep">/</span>
        <span className="current">{product.name}</span>
      </nav>

      {/* Main Layout */}
      <div className="pdp-layout">
        {/* Left Column: Gallery */}
        <div className="pdp-gallery">
          {images.length > 1 && (
            <div className="pdp-thumbnails">
              {images.map((img, idx) => (
                <div
                  key={idx}
                  className={`pdp-thumb-item ${idx === activeImageIndex ? 'active' : ''}`}
                  onClick={() => setActiveImageIndex(idx)}
                >
                  <img src={img} alt={`${product.name} angle ${idx + 1}`} loading="lazy" />
                </div>
              ))}
            </div>
          )}

          <div className="pdp-main-image-wrap">
            <img className="pdp-main-image" id="pdpMainImage" src={activeImageSrc} alt={product.name} />
          </div>
        </div>

        {/* Right Column: Product Info & Actions */}
        <div className="pdp-info">
          <span className="pdp-category-tag">
            {product.category} {product.subcategory ? `• ${product.subcategory}` : ''}
          </span>
          <h1 className="pdp-title">{product.name}</h1>
          <p className="pdp-sku">SKU: {product.sku}</p>

          {/* Price Row */}
          <div className="pdp-price-row">
            <span className="pdp-price">{formattedPrice}</span>
            {hasComparePrice && (
              <span className="pdp-compare-price">{formattedComparePrice}</span>
            )}
            {product.discountPercentage > 0 && (
              <span className="pdp-discount-badge">Save {product.discountPercentage}%</span>
            )}
          </div>
          <p className="pdp-tax-note">
            Inclusive of all duties & taxes. Complimentary Pan-India white-glove delivery.
          </p>

          {/* Color Swatches */}
          {product.colors && product.colors.length > 0 && (
            <div className="pdp-option-group">
              <div className="pdp-option-header">
                <span className="pdp-option-label">Color:</span>
                <span className="pdp-selected-value" id="selectedColorLabel">
                  {selectedColor?.name || 'Default'}
                </span>
              </div>
              <div className="pdp-swatches">
                {product.colors.map((col) => (
                  <button
                    key={col.code}
                    className={`pdp-color-swatch ${col.code === selectedColor?.code ? 'active' : ''}`}
                    style={{ backgroundColor: col.hex }}
                    onClick={() => setSelectedColor(col)}
                    aria-label={`Select ${col.name}`}
                    title={col.name}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Size Pills */}
          {product.sizes && product.sizes.length > 0 && (
            <div className="pdp-option-group">
              <div className="pdp-option-header">
                <span className="pdp-option-label">Select Size:</span>
                <span className="pdp-selected-value" id="selectedSizeLabel">
                  {selectedSize}
                </span>
              </div>
              <div className="pdp-size-list">
                {product.sizes.map((sz) => (
                  <button
                    key={sz}
                    className={`pdp-size-pill ${sz === selectedSize ? 'active' : ''}`}
                    onClick={() => setSelectedSize(sz)}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Stock Indicator */}
          <div
            className={`pdp-stock-status ${
              isOutOfStock ? 'pdp-stock-out' : 'pdp-stock-in'
            }`}
            id="stockIndicator"
          >
            {isOutOfStock
              ? '✕ Sold Out for Selected Variant'
              : '✓ In Stock — Ships within 24 hours'}
          </div>

          {/* Quantity Stepper & Add to Bag */}
          <div className="pdp-actions-row">
            <div className="pdp-qty-stepper">
              <button
                className="pdp-qty-btn"
                id="qtyMinus"
                disabled={quantity <= 1 || isOutOfStock}
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                &minus;
              </button>
              <span className="pdp-qty-display" id="qtyDisplay">
                {quantity}
              </span>
              <button
                className="pdp-qty-btn"
                id="qtyPlus"
                disabled={quantity >= stockLimit || isOutOfStock}
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(stockLimit, q + 1))}
              >
                +
              </button>
            </div>

            <button
              className="btn-pdp-add-bag"
              id="addToBagBtn"
              disabled={isOutOfStock}
              onClick={handleAddToBag}
            >
              {addedNotice ? 'Added to Bag ✓' : isOutOfStock ? 'Sold Out' : 'Add to Bag'}
            </button>

            <button
              className={`btn-pdp-wishlist ${isWishlisted ? 'active' : ''}`}
              id="pdpWishlistBtn"
              aria-label={isWishlisted ? 'Remove from Wishlist' : 'Save to Wishlist'}
              onClick={() => toggle(product)}
            >
              <svg viewBox="0 0 24 24">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </button>
          </div>

          {/* Trust Badges */}
          <div className="pdp-trust-grid">
            <div className="pdp-trust-item">
              <strong>Heritage Craft</strong>
              Authentic Handwoven Weaves
            </div>
            <div className="pdp-trust-item">
              <strong>Pan-India Delivery</strong>
              Complimentary & Insured
            </div>
            <div className="pdp-trust-item">
              <strong>Boutique Support</strong>
              Direct Atelier Assistance
            </div>
          </div>

          {/* Accordions */}
          <div className="pdp-accordion-group">
            <div className={`pdp-accordion-item ${openAccordions[0] ? 'open' : ''}`}>
              <button className="pdp-accordion-header" onClick={() => toggleAccordion(0)}>
                <span>The Creation Story</span>
                <span className="pdp-accordion-icon">{openAccordions[0] ? '−' : '+'}</span>
              </button>
              {openAccordions[0] && (
                <div className="pdp-accordion-body">
                  <p>{product.description || product.shortDescription || ''}</p>
                </div>
              )}
            </div>

            <div className={`pdp-accordion-item ${openAccordions[1] ? 'open' : ''}`}>
              <button className="pdp-accordion-header" onClick={() => toggleAccordion(1)}>
                <span>Fabric & Care Instructions</span>
                <span className="pdp-accordion-icon">{openAccordions[1] ? '−' : '+'}</span>
              </button>
              {openAccordions[1] && (
                <div className="pdp-accordion-body">
                  <p><strong>Fabric:</strong> {product.fabric || 'Pure Artisan Textile'}</p>
                  <p><strong>Occasion:</strong> {product.occasion || 'Formal & Festive Celebrations'}</p>
                  <p><strong>Care:</strong> {product.careInstructions || 'Dry Clean Recommended.'}</p>
                </div>
              )}
            </div>

            <div className={`pdp-accordion-item ${openAccordions[2] ? 'open' : ''}`}>
              <button className="pdp-accordion-header" onClick={() => toggleAccordion(2)}>
                <span>Complimentary Delivery & Returns</span>
                <span className="pdp-accordion-icon">{openAccordions[2] ? '−' : '+'}</span>
              </button>
              {openAccordions[2] && (
                <div className="pdp-accordion-body">
                  <p>
                    Every order is insured and packed in our bespoke gift box. Dispatches within 24–48
                    hours with tracking updates via SMS & WhatsApp.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="pdp-related-section" style={{ marginTop: '80px', paddingTop: '40px', borderTop: '1px solid rgba(212, 175, 106, 0.2)' }}>
          <div className="section-head">
            <h2 className="section-heading" style={{ fontSize: '2rem' }}>You May Also Admire</h2>
          </div>
          <div className="dynamic-catalog-grid">
            {related.map((p) => (
              <LuxuryProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}