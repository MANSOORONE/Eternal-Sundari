import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getCategories, getProducts } from '../../services/api';
import LuxuryProductCard from '../../components/LuxuryProductCard/LuxuryProductCard';

const LAUNCH_CATEGORY = 'sarees';
const DEFAULT_SORT = 'featured';

export default function Collection() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [error, setError] = useState('');

  const categoryParam = searchParams.get('category') || LAUNCH_CATEGORY;
  const subcategoryParam = searchParams.get('subcategory') || '';
  const sortOption = searchParams.get('sort') || DEFAULT_SORT;

  const launchCategory = useMemo(
    () => categories.find((category) => category.slug === LAUNCH_CATEGORY),
    [categories]
  );

  const subcategories = launchCategory?.subcategories || [];

  useEffect(() => {
    if (categoryParam !== LAUNCH_CATEGORY) {
      const next = new URLSearchParams(searchParams);
      next.set('category', LAUNCH_CATEGORY);
      setSearchParams(next, { replace: true });
    }
  }, [categoryParam, searchParams, setSearchParams]);

  useEffect(() => {
    let ignore = false;
    setCategoryLoading(true);

    getCategories()
      .then((data) => {
        if (!ignore) setCategories(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        console.error('Error fetching catalog categories:', err);
        if (!ignore) setError(err.message || 'Unable to load the collection.');
      })
      .finally(() => {
        if (!ignore) setCategoryLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError('');

    // Launch storefront intentionally exposes only the Sarees category.
    const category = categoryParam === LAUNCH_CATEGORY ? LAUNCH_CATEGORY : LAUNCH_CATEGORY;

    getProducts({
      category,
      subcategory: subcategoryParam || undefined,
      sort: sortOption
    })
      .then((data) => {
        if (!ignore) setProducts(data);
      })
      .catch((err) => {
        console.error('Error fetching collection products:', err);
        if (!ignore) {
          setProducts([]);
          setError(err.message || 'Unable to load the collection.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [categoryParam, subcategoryParam, sortOption]);

  const updateParams = (updates = {}) => {
    const next = new URLSearchParams(searchParams);

    Object.entries(updates).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });

    setSearchParams(next);
  };

  const handleSubcategoryChange = (slug) => {
    updateParams({
      category: LAUNCH_CATEGORY,
      subcategory: subcategoryParam === slug ? null : slug
    });
  };

  const handleSortChange = (value) => {
    updateParams({
      category: LAUNCH_CATEGORY,
      sort: value === DEFAULT_SORT ? null : value
    });
  };

  const activeSubcategory = subcategories.find((item) => item.slug === subcategoryParam);
  const collectionTitle = activeSubcategory?.name || launchCategory?.name || 'Sarees';

  return (
    <div className="collection-page-wrap">
      <section className="collection-hero">
        <div className="container">
          <nav className="collection-hero-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Atelier</Link> &bull; <span>Sarees</span>
          </nav>
          <h1 className="collection-hero-heading">{collectionTitle}</h1>
          <p className="collection-hero-sub">
            Timeless sarees curated for the Eternal Sundari woman — from everyday elegance to heirloom celebration.
          </p>
        </div>
      </section>

      <main className="container catalog-section" id="collectionCatalogMount">
        <div className="catalog-controls">
          <div className="catalog-tabs" role="tablist" aria-label="Saree categories">
            <button
              type="button"
              className={`catalog-tab ${!subcategoryParam ? 'active' : ''}`}
              role="tab"
              aria-selected={!subcategoryParam}
              onClick={() => updateParams({ category: LAUNCH_CATEGORY, subcategory: null })}
            >
              All Sarees
            </button>

            {categoryLoading
              ? null
              : subcategories.map((subcategory) => {
                  const isActive = subcategory.slug === subcategoryParam;
                  return (
                    <button
                      type="button"
                      key={subcategory.id}
                      className={`catalog-tab ${isActive ? 'active' : ''}`}
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSubcategoryChange(subcategory.slug)}
                    >
                      {subcategory.name}
                    </button>
                  );
                })}
          </div>

          <div className="catalog-sort-wrap">
            <label htmlFor="catalogSortSelect" className="catalog-sort-label">
              Sort by:
            </label>
            <select
              id="catalogSortSelect"
              className="catalog-sort-select"
              aria-label="Sort products"
              value={sortOption}
              onChange={(event) => handleSortChange(event.target.value)}
            >
              <option value="featured">Featured Curation</option>
              <option value="newest">New Arrivals</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="bestseller">Bestsellers</option>
            </select>
          </div>
        </div>

        {error ? (
          <div className="catalog-empty-state">
            <h3>Collection Unavailable</h3>
            <p>{error}</p>
            <button className="btn btn-primary" type="button" onClick={() => window.location.reload()}>
              Try Again
            </button>
          </div>
        ) : loading ? (
          <div className="dynamic-catalog-grid" id="catalogCardsGrid">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="luxury-card skeleton"
                style={{
                  minHeight: '420px',
                  background: 'rgba(0,0,0,0.03)',
                  borderRadius: 'var(--radius-sm)'
                }}
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="catalog-empty-state">
            <h3>No Sarees Found</h3>
            <p>There are currently no pieces in this curation.</p>
          </div>
        ) : (
          <div className="dynamic-catalog-grid" id="catalogCardsGrid">
            {products.map((product) => (
              <LuxuryProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
