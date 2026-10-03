import React from 'react';
import { Link } from 'react-router-dom';
import useWishlist from '../../hooks/useWishlist';

export default function LuxuryProductCard({ product }) {
  const { isInWishlist, toggle } = useWishlist();

  if (!product) return null;

  const isWishlisted = isInWishlist(product.id);

  const formattedPrice = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: product.currency || 'INR',
    maximumFractionDigits: 0
  }).format(product.price);

  const hasComparePrice = product.comparePrice && Number(product.comparePrice) > Number(product.price);
  const formattedComparePrice = hasComparePrice
    ? new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: product.currency || 'INR',
        maximumFractionDigits: 0
      }).format(product.comparePrice)
    : '';

  const rawImage = product.thumbnail || product.images?.[0] || '/assets/main_logo.png';
  const imageSrc = rawImage.startsWith('http') || rawImage.startsWith('/') ? rawImage : `/${rawImage}`;
  const detailUrl = `/product/${encodeURIComponent(product.slug)}`;

  return (
    <article className="luxury-card" data-id={product.id} data-slug={product.slug}>
      <div className="luxury-card-media">
        <Link to={detailUrl} aria-label={`View ${product.name}`}>
          <img src={imageSrc} alt={product.name} loading="lazy" />
        </Link>

        {/* Badges */}
        <div className="card-badges">
          {product.bestseller && <span className="badge-tag badge-bestseller">Bestseller</span>}
          {product.newArrival && <span className="badge-tag badge-new">New In</span>}
          {product.discountPercentage > 0 && (
            <span className="badge-tag badge-discount">-{product.discountPercentage}%</span>
          )}
        </div>

        {/* Quick Action Bar */}
        <div className="card-quick-actions">
          <Link to={detailUrl} className="btn-card-action">
            View Atelier Piece
          </Link>
          <button
            className={`btn-card-wishlist ${isWishlisted ? 'active' : ''}`}
            aria-label={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
            onClick={() => toggle(product)}
          >
            <svg viewBox="0 0 24 24">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          </button>
        </div>
      </div>

      <div className="luxury-card-info">
        <span className="card-category">
          {product.category} {product.subcategory ? `• ${product.subcategory}` : ''}
        </span>
        <h3 className="card-title">
          <Link to={detailUrl}>{product.name}</Link>
        </h3>
        <p className="card-short-desc">{product.shortDescription || ''}</p>

        <div className="card-price-row">
          <span className="card-price">{formattedPrice}</span>
          {hasComparePrice && (
            <span className="card-compare-price">{formattedComparePrice}</span>
          )}
          {product.discountPercentage > 0 && (
            <span className="card-discount-tag">Save {product.discountPercentage}%</span>
          )}
        </div>
      </div>
    </article>
  );
}
