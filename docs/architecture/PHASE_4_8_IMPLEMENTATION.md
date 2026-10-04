# Eternal Sundari — Phase 4.8 Implementation

**Status:** Implementation patch prepared
**Date:** 2026-10-04

## Objective

Stabilize catalog authority before authentication, cart sync, checkout, and admin work.

## Locked launch business rule

Eternal Sundari launches with **Sarees only**.

Active Saree subcategories:

1. Regular Sarees
2. Fancy Sarees
3. Pattu Sarees
4. Tissue Sarees
5. Organza Sarees
6. Banarasi Sarees

Future categories remain possible in the database but are inactive until the business is ready to launch them.

## Changes

### 1. Supabase is now the runtime catalog source

`backend/app/services/catalog.py` no longer reads:

- `data/products.json`
- `frontend/public/data/products.json`
- `LOCKED_CATALOG_DATA`
- hardcoded catalog metadata

Catalog data is assembled from:

- `categories`
- `products`
- `product_variants`
- `product_images`

through the server-side Supabase client.

### 2. No silent frontend catalog fallback

`frontend/src/services/api.js` now treats FastAPI as the only runtime catalog API.

If the backend is unavailable, the UI receives an error state instead of silently switching to a stale JSON catalog.

### 3. API contract normalized

FastAPI responses use snake_case consistently.

React compatibility mapping is centralized in one API adapter.

### 4. Inventory protection

Raw variant `stock`, `sku`, and `variant_key` are not exposed by the public variant schema.

The frontend derives the variant key locally from the public product SKU + color code + size and uses the API's `in_stock` boolean for display.

Checkout/order validation must still re-check live stock server-side in its future phase.

### 5. Product lookup is strict

An invalid product identifier now returns HTTP 404. The PDP no longer falls back to the first product.

### 6. Collection state

Collection filters are URL-driven:

- `category`
- `subcategory`
- `sort`

The launch UI is restricted to Sarees and its six active subcategories.

### 7. Saree-only launch catalog

Migration `002_launch_saree_catalog_and_integrity.sql`:

- activates `Cat_Sarees`
- activates six launch subcategories
- deactivates old/non-launch categories
- deactivates non-Saree products
- reclassifies the existing launch Saree product to `Sub_Cat_Saree_Banarasi`
- preserves its immutable existing product business ID
- adds database-level category/subcategory hierarchy validation
- hardens `is_admin()` with an explicit `search_path`

### 8. Navigation hardening

- Added a branded catch-all 404 route.
- Replaced pathname-only scroll reset with route/hash-aware scroll management.
- Custom cursor hover handling now uses event delegation so dynamically rendered product cards work correctly.

### 9. Shipping threshold consistency

The free-shipping threshold now has one frontend source instead of separate values in CartStore and CartDrawer.

## Intentionally deferred

These are not Phase 4.8 responsibilities:

- Authentication
- Customer profiles
- Server-side cart persistence
- Checkout order creation
- Payment/COD
- Admin CRUD
- Razorpay
- Inventory reservation during checkout

## Runtime architecture after Phase 4.8

```text
Supabase PostgreSQL
       │
       ▼
 FastAPI Catalog API
       │
       ▼
 React API Adapter
       │
       ▼
 Home / Collection / PDP
```

There is no runtime JSON catalog fallback in this path.
