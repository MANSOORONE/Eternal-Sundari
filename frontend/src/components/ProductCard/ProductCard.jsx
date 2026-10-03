import React from 'react';
import { Link } from 'react-router-dom';

export default function ProductCard({ product }) {
  if (!product) return null;

  const rawImage = product.thumbnail || product.images?.[0] || '/assets/luxury-book/lookbook-1.png';
  const imageSrc = rawImage.startsWith('http') || rawImage.startsWith('/') ? rawImage : `/${rawImage}`;
  const price = Number(product.price) || 0;

  return (
    <article className="product-card">
      <div className="product-media">
        <Link to={`/product/${encodeURIComponent(product.slug)}`}>
          <img src={imageSrc} alt={product.name} loading="lazy" />
        </Link>
        <Link to={`/product/${encodeURIComponent(product.slug)}`} className="quick-view">
          Quick View
        </Link>
      </div>
      <div className="product-info">
        <h3>
          <Link to={`/product/${encodeURIComponent(product.slug)}`}>
            {product.name}
          </Link>
        </h3>
        <p className="price">₹{price.toLocaleString('en-IN')}</p>
      </div>
    </article>
  );
}
