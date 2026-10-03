import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getProducts } from '../../services/api';
import LuxuryProductCard from '../../components/LuxuryProductCard/LuxuryProductCard';

export default function Collection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const selectedCategory = searchParams.get('category') || 'all';
  const [sortOption, setSortOption] = useState('featured');

  useEffect(() => {
    let ignore = false;
    getProducts({
      category: selectedCategory === 'all' ? undefined : selectedCategory,
      sort: sortOption
    })
      .then((data) => {
        if (!ignore) {
          setProducts(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Error fetching collection products:', err);
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [selectedCategory, sortOption]);

  const handleCategoryChange = (cat) => {
    if (cat === 'all') {
      searchParams.delete('category');
      setSearchParams(searchParams);
    } else {
      setSearchParams({ category: cat });
    }
  };

  const categories = [
    { id: 'all', label: 'All Curations' },
    { id: 'sarees', label: 'Sarees' },
    { id: 'kurtis', label: 'Kurtis' },
    { id: 'western wear', label: 'Western Wear' }
  ];

  return (
    <div className="collection-page-wrap">
      {/* COLLECTION HERO BANNER */}
      <section className="collection-hero">
        <div className="container">
          <nav className="collection-hero-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Atelier</Link> &bull; <span>Curated Collections</span>
          </nav>
          <h1 className="collection-hero-heading">Atelier Collections</h1>
          <p className="collection-hero-sub">
            Handcrafted heirlooms, fluid silks, and bespoke couture curated for discerning women.
          </p>
        </div>
      </section>

      {/* DYNAMIC CATALOG GRID SECTION */}
      <main className="container catalog-section" id="collectionCatalogMount">
        {/* Controls Toolbar */}
        <div className="catalog-toolbar">
          {/* Category Tabs */}
          <div className="catalog-tabs" role="tablist" aria-label="Product categories">
            {categories.map((c) => {
              const isActive =
                selectedCategory.toLowerCase() === c.id.toLowerCase() ||
                (c.id === 'western wear' && selectedCategory.toLowerCase() === 'western-wear');
              return (
                <button
                  key={c.id}
                  className={`catalog-tab-btn ${isActive ? 'active' : ''}`}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleCategoryChange(c.id)}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          {/* Sort Selector */}
          <div className="catalog-sort-wrap">
            <label htmlFor="catalogSortSelect" className="catalog-sort-label">
              Sort by:
            </label>
            <select
              id="catalogSortSelect"
              className="catalog-sort-select"
              aria-label="Sort products"
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value)}
            >
              <option value="featured">Featured Curation</option>
              <option value="newest">New Arrivals</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="bestseller">Bestsellers</option>
            </select>
          </div>
        </div>

        {/* Grid Cards */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <p style={{ color: 'var(--color-emerald)', fontStyle: 'italic' }}>
              Curating atelier pieces...
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="catalog-empty-state">
            <h3>No Pieces Found</h3>
            <p>There are currently no pieces matching this curation category.</p>
          </div>
        ) : (
          <div className="dynamic-catalog-grid" id="catalogCardsGrid">
            {products.map((p) => (
              <LuxuryProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
