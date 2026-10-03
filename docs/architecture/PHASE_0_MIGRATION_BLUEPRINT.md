# Eternal Sundari
# React + Vite + FastAPI + Supabase
# Phase 0 — Migration Blueprint

---

## 1. Executive Summary

Eternal Sundari is a luxury Indian fashion e-commerce MVP currently implemented as a **multi-page static site** using vanilla HTML, CSS, and modular ES6+ JavaScript with a local JSON product catalog. The application is functional, visually polished, and has undergone a Phase 2 stabilization pass.

This blueprint documents the full inspection of the existing codebase and defines a safe, phased migration path to:

- **Frontend**: React + Vite (SPA)
- **Backend**: Python FastAPI
- **Database**: Supabase PostgreSQL
- **Auth**: Supabase Auth (Email/Password + Google OAuth)
- **Storage**: Supabase Storage
- **Payments**: Razorpay (future)

**Key architectural principle**: The existing UI is the **visual source of truth**. No redesign. The migration preserves every pixel, animation, and interaction.

---

## 2. Current Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Browser (Client)                    │
│                                                      │
│  HTML Pages ──── CSS Stylesheets ──── ES6 Modules    │
│       │                                    │         │
│       │         ┌──────────────────────┐   │         │
│       └────────▶│   Static File Serve  │◀──┘         │
│                 └──────────────────────┘             │
│                          │                           │
│                 ┌────────▼────────┐                  │
│                 │ data/products.  │                  │
│                 │    json         │                  │
│                 └─────────────────┘                  │
│                                                      │
│   localStorage: es_cart_v1, es_wishlist_v1           │
└─────────────────────────────────────────────────────┘
```

| Layer | Technology |
|---|---|
| Markup | Static HTML (3 pages) |
| Styling | Vanilla CSS (4 files, ~61K total) |
| Logic | Vanilla ES6+ modules (10 files) |
| Data | Static JSON file (`data/products.json`) |
| Persistence | Browser localStorage |
| Animations | GSAP 3.12.5 + ScrollTrigger |
| Smooth Scroll | Lenis 1.1.13 |
| Carousel | Swiper 11 |
| Fonts | Google Fonts CDN |
| Build | None (no bundler, no transpiler) |
| Backend | None |
| Database | None |
| Auth | None |

---

## 3. Current Project Structure

```
d:\Eternal Sundari\
│
├── index.html                  (21,136 bytes)  — Homepage
├── collection.html             ( 6,532 bytes)  — Collection/catalog page
├── script.js                   (15,251 bytes)  — Homepage animations + interactions
├── style.css                   (33,947 bytes)  — Global styles (1,614 lines)
│
├── pages/
│   └── product.html            ( 5,105 bytes)  — Product detail page
│
├── css/
│   ├── cart-drawer.css          ( 8,327 bytes)  — Cart drawer styles (444 lines)
│   ├── catalog-grid.css         ( 8,247 bytes)  — Catalog grid styles (418 lines)
│   └── product-detail.css       (10,323 bytes)  — PDP styles (569 lines)
│
├── js/
│   ├── modules/
│   │   ├── cartDrawer.js        (13,935 bytes)  — Cart drawer UI controller
│   │   ├── catalogGrid.js       (10,376 bytes)  — Catalog grid w/ filter + sort
│   │   ├── headerBadges.js      ( 3,890 bytes)  — Cart/wishlist badge reactivity
│   │   ├── inventory.js         ( 8,250 bytes)  — Inventory validation gate
│   │   └── productDetail.js     (21,818 bytes)  — Product detail page controller
│   │
│   ├── stores/
│   │   ├── ProductStore.js      (11,368 bytes)  — Product catalog singleton
│   │   ├── CartStore.js         ( 8,194 bytes)  — Cart localStorage singleton
│   │   └── WishlistStore.js     ( 5,987 bytes)  — Wishlist localStorage singleton
│   │
│   └── utils/
│       ├── errorHandler.js      ( 2,677 bytes)  — Centralized error handling
│       └── productValidator.js  ( 5,585 bytes)  — Catalog data validator
│
├── data/
│   └── products.json            ( 6,587 bytes)  — 3 products
│
├── assets/
│   ├── main_logo.png            — Brand logo
│   ├── hero-bg.png              — Hero poster (desktop)
│   ├── hero-bg-mobile.png       — Hero poster (mobile)
│   ├── hero-bg-tablet.png       — Hero poster (tablet)
│   ├── story-founder.png        — Founder image
│   ├── casual.jpg               — Collection card
│   ├── premium.jpg              — Collection card
│   ├── traditional.jpg          — Collection card
│   ├── nav-icons/               — 5 PNG navigation icons
│   ├── luxury-book/             — 9 product/lookbook images
│   ├── products/                — Empty (unused)
│   ├── icons/                   — Empty (unused)
│   └── images/                  — Empty (unused)
│
├── admin/                       — Empty directory
├── scratch/                     — Workspace scratch directory
│
├── PHASE_2_STABILIZATION_FIX_REPORT.md
└── .git/
```

---

## 4. Current Pages

| Page | File | URL Pattern | Purpose |
|---|---|---|---|
| Homepage | `index.html` | `/` or `/index.html` | Hero, Collections, Story, Lookbook, Arrivals, Testimonials, Instagram, Newsletter, Footer |
| Collection | `collection.html` | `/collection.html?category=<cat>` | Dynamic catalog grid with category tabs, sort selector, wishlist toggle |
| Product Detail | `pages/product.html` | `/pages/product.html?slug=<slug>` or `?id=<id>` | Full PDP with gallery, variant selection, stock, add-to-bag, wishlist, related products |

**No existing pages for**: Checkout, Account, Login, Signup, Admin, Cart (full page), Order Confirmation, Wishlist (full page).

---

## 5. Current JavaScript Modules

### Stores (Singletons)

| Module | File | Responsibility | localStorage Key |
|---|---|---|---|
| ProductStore | `js/stores/ProductStore.js` | Fetches & caches `products.json`, provides query API (by ID, slug, category, filters, search, sort) | None |
| CartStore | `js/stores/CartStore.js` | Cart CRUD, variant-key based, quantity management, subtotal/savings calculation | `es_cart_v1` |
| WishlistStore | `js/stores/WishlistStore.js` | Wishlist toggle, add/remove by product ID | `es_wishlist_v1` |

### Modules

| Module | File | Responsibility |
|---|---|---|
| cartDrawer | `js/modules/cartDrawer.js` | Slide-out cart drawer UI: renders items, quantity stepper, free shipping bar, pre-checkout inventory validation gate |
| catalogGrid | `js/modules/catalogGrid.js` | Dynamic catalog grid: renders product cards, category filter tabs, sort selector, wishlist sync |
| productDetail | `js/modules/productDetail.js` | Full PDP: gallery thumbnails, color/size selectors, live stock indicator, qty stepper, add-to-bag, wishlist, accordions, related products |
| headerBadges | `js/modules/headerBadges.js` | Reactive cart/wishlist count badges on header icons with pulse animation |
| inventory | `js/modules/inventory.js` | Inventory validation gate: `resolveVariantStock()`, `getVariantStock()`, `validateCartStock()` — price integrity + stock checks |

### Utilities

| Module | File | Responsibility |
|---|---|---|
| errorHandler | `js/utils/errorHandler.js` | `AppError` class + centralized `ErrorHandler` singleton with subscriber pattern |
| productValidator | `js/utils/productValidator.js` | Validates product schema fields, uniqueness (ID, SKU, slug), price ranges, stock format |

---

## 6. Current Stores

| Store | Pattern | Data Model | Persistence | Events Dispatched |
|---|---|---|---|---|
| ProductStore | Singleton, async Promise-based, memoized fetch | Array of product objects from JSON | In-memory cache (refetch on reload) | None |
| CartStore | Singleton, versioned localStorage | `{ version: 1, items: [{ variantKey, productId, sku, name, slug, color, size, price, comparePrice, image, quantity, addedAt }] }` | `es_cart_v1` in localStorage | `es:cart-updated` |
| WishlistStore | Singleton, versioned localStorage | `{ version: 1, items: [{ productId, sku, name, slug, price, comparePrice, image, addedAt }] }` | `es_wishlist_v1` in localStorage | `es:wishlist-updated` |

---

## 7. Current Data Sources

### `data/products.json` — Product Catalog

**3 products** with comprehensive schema:

| Field | Type | Example |
|---|---|---|
| `id` | string | `"prod_sar_001"` |
| `sku` | string | `"ES-SAR-001"` |
| `name` | string | `"Maharani Crimson Banarasi Silk Saree"` |
| `slug` | string | `"maharani-crimson-banarasi-silk-saree"` |
| `category` | string | `"Sarees"` |
| `subcategory` | string | `"Banarasi Silk"` |
| `brand` | string | `"Eternal Sundari"` |
| `description` | string | Long-form description |
| `shortDescription` | string | Compact description |
| `price` | number | `28500` |
| `comparePrice` | number | `34000` |
| `discountPercentage` | number | `16` |
| `currency` | string | `"INR"` |
| `images` | string[] | Array of relative asset paths |
| `thumbnail` | string | Single image path |
| `colors` | object[] | `[{ name, hex, code }]` |
| `sizes` | string[] | `["Free Size"]` or `["XS","S","M","L","XL"]` |
| `stockByVariant` | object | `{ "ES-SAR-001-RED-FS": 6 }` |
| `tags` | string[] | `["bridal", "heritage"]` |
| `fabric` | string | `"100% Pure Katan Mulberry Silk"` |
| `occasion` | string | `"Bridal & Wedding Reception"` |
| `careInstructions` | string | Care text |
| `featured` | boolean | |
| `bestseller` | boolean | |
| `newArrival` | boolean | |
| `active` | boolean | |
| `seoTitle` | string | SEO title |
| `seoDescription` | string | SEO meta description |
| `createdAt` | ISO date | |
| `updatedAt` | ISO date | |

**Categories present**: Sarees (1), Kurtis (1), Western Wear (1)

### External data

- Hero video: `https://cdn.coverr.co/videos/` (external CDN)
- Instagram images: Unsplash (external CDN)
- OG image: Unsplash (external CDN)

---

## 8. Current UI Inventory

| # | Section | Current File | React Destination | Dependencies | Animations | Responsive |
|---|---|---|---|---|---|---|
| 1 | Custom Cursor | `index.html` + `script.js` | `components/CustomCursor/` | GSAP | Continuous follow + hover glow | Desktop only (hidden ≤900px) |
| 2 | Preloader | `index.html` + `script.js` | `components/Preloader/` | GSAP | Fade out → hero intro | Universal |
| 3 | Header / Navbar | All 3 HTML files | `components/Header/` | GSAP ScrollTrigger | Scrolled shadow, active indicator | 3-col grid → flex ≤900px, steps at 560/480/400/340px |
| 4 | Mobile Menu | `index.html` | `components/MobileMenu/` | None | Slide-down transform | ≤900px only |
| 5 | Hero | `index.html` + `script.js` | `pages/Home/Hero.jsx` | GSAP | Video scale, heading reveal, staggered fade | Full vh, clamp fonts |
| 6 | Announcement Bar | `index.html` + `script.js` | `components/AnnouncementBar/` | None | Rotating messages with CSS fade | Smaller ≤560px |
| 7 | Featured Collections | `index.html` | `pages/Home/FeaturedCollections.jsx` | GSAP, Tilt | Card fade-up, tilt hover, image scale | 3→2→1 col |
| 8 | Brand Story | `index.html` + `script.js` | `pages/Home/Story.jsx` | GSAP | Parallax image, slide-in copy | 2→1 col ≤900px |
| 9 | Lookbook | `index.html` + `script.js` | `pages/Home/Lookbook.jsx` | GSAP | Scale-in stagger, hover zoom | 4→2→1 col |
| 10 | Lightbox | `index.html` + `script.js` | `components/Lightbox/` | None | Fade + scale | Universal |
| 11 | New Arrivals | `index.html` + `script.js` | `pages/Home/NewArrivals.jsx` | GSAP | Card fade-up stagger | 4→2→1 col |
| 12 | Product Card | `index.html` | `components/ProductCard/` | None | Hover: translate, shadow, scale, quick-view | Grid child |
| 13 | Testimonials | `index.html` + `script.js` | `pages/Home/Testimonials.jsx` | Swiper | Autoplay loop carousel | 1→2 slides |
| 14 | Instagram | `index.html` + `script.js` | `pages/Home/Instagram.jsx` | GSAP | Scale-in, hover zoom + saturate | 6→3 col |
| 15 | Newsletter | `index.html` + `script.js` | `pages/Home/Newsletter.jsx` | GSAP | Float-in, glow-pulse border | Stacks ≤560px |
| 16 | Footer | All 3 HTML files | `components/Footer/` | GSAP | Staggered fade-up | Adjustments ≤560px |
| 17 | Cart Drawer | All 3 HTML files + `cartDrawer.js` | `components/CartDrawer/` | CartStore, Inventory | Slide-in right, backdrop blur | Full width mobile |
| 18 | Header Badges | All 3 HTML files + `headerBadges.js` | `components/Header/` (integrated) | CartStore, WishlistStore | Pulse pop animation | Universal |
| 19 | Catalog Grid | `collection.html` + `catalogGrid.js` | `pages/Collection/` | ProductStore, WishlistStore | None (JS-rendered) | 3→2→1 col |
| 20 | Luxury Product Card | `catalogGrid.js` | `components/LuxuryProductCard/` | None | Hover: scale, shadow, overlay | Grid child |
| 21 | PDP Gallery | `productDetail.js` | `pages/ProductDetail/Gallery.jsx` | None | Thumbnail opacity crossfade | Side-by-side → stacked |
| 22 | PDP Info Panel | `productDetail.js` | `pages/ProductDetail/ProductInfo.jsx` | ProductStore, WishlistStore, Inventory | None | Stacks on mobile |
| 23 | PDP Accordions | `productDetail.js` | `components/Accordion/` | None | Toggle open/close | Universal |
| 24 | PDP Related Products | `productDetail.js` | `pages/ProductDetail/RelatedProducts.jsx` | ProductStore | None | Uses catalog grid |
| 25 | Magnetic Buttons | `script.js` | `hooks/useMagnetic.js` | GSAP | Follow cursor + elastic return | Desktop only |

---

## 9. Current Animations

| Animation | Trigger | Library | Behavior |
|---|---|---|---|
| Preloader fade-out | `window.load` | GSAP | Opacity → 0, then display: none |
| Hero video scale | After preloader | GSAP | Scale 1 → 1.08 over 2.4s |
| Hero heading line reveal | After preloader | GSAP | yPercent 110 → 0, staggered |
| Hero subtitle/actions fade | After preloader | GSAP | Opacity 0 → 1 |
| Section headings reveal | Scroll (82%) | GSAP ScrollTrigger | y: 36 → 0, opacity 0 → 1 |
| Collection cards | Scroll (80%) | GSAP ScrollTrigger | y: 50 → 0, staggered |
| Story media | Scroll (78%) | GSAP ScrollTrigger | x: -40 → 0 |
| Story copy | Scroll (78%) | GSAP ScrollTrigger | y: 26 → 0, staggered |
| Story image parallax | Scroll (scrub) | GSAP ScrollTrigger | yPercent: -12 |
| Lookbook items | Scroll (78%) | GSAP ScrollTrigger | scale: 0.88 → 1, staggered grid |
| Product cards | Scroll (80%) | GSAP ScrollTrigger | y: 40 → 0, staggered |
| Instagram items | Scroll (85%) | GSAP ScrollTrigger | opacity/scale 0.9 → 1 |
| Newsletter card | Scroll (85%) | GSAP ScrollTrigger | y: 40 → 0 |
| Footer elements | Scroll (90%) | GSAP ScrollTrigger | y: 24 → 0, staggered |
| Magnetic buttons | Mousemove | GSAP | Follow + elastic return |
| Tilt cards | Mousemove | GSAP | 3D rotateX/Y with perspective |
| Custom cursor | Mousemove | GSAP ticker | Dot follows, ring lerps |
| Header scrolled state | ScrollTrigger (>80px) | GSAP ScrollTrigger | Class toggle for shadow |
| Nav scroll-spy | Scroll | Vanilla JS | Active class + three-dot indicator |
| Announcement rotation | setInterval 5s | Vanilla JS + CSS | Text swap with fade |
| Cart drawer | Button click | CSS transition | translateX slide-in |
| Lightbox | Click | CSS transition | Opacity + scale |
| Badge pop | Cart/wishlist update | CSS animation | Scale bounce keyframes |
| Lenis smooth scroll | Always active | Lenis | Custom easing, anchor scrolling |

---

## 10. Current Dependencies

| Library | Version | CDN | Purpose | Keep/Replace |
|---|---|---|---|---|
| GSAP | 3.12.5 | cdnjs | Animations, ScrollTrigger | **Keep** — npm install |
| ScrollTrigger | 3.12.5 | cdnjs | Scroll-based triggers | **Keep** — Part of GSAP |
| Lenis | 1.1.13 | unpkg | Smooth scroll | **Keep** — npm install |
| Swiper | 11 | jsdelivr | Testimonial carousel | **Keep** — npm install |
| Google Fonts | - | CDN | Cinzel Decorative, Cinzel, Playfair Display, Inter | **Keep** — Same CDN link |

**No npm, no package.json, no bundler in current project.**

---

## 11. Current Authentication State

**No authentication exists.**

- No login/signup pages
- No auth tokens or user sessions
- No protected routes or user profiles
- The `#accountToggle` button has no handler
- Cart and wishlist are anonymous localStorage only

---

## 12. Current Admin Portal State

**No admin portal exists.**

- The `admin/` directory is **empty**
- No admin pages, components, APIs, or database structures
- The admin portal is entirely a **future requirement**

---

## 13. Frontend Migration Map

### Page Migration

| Current Page | React Route | React Component | Important Dependencies |
|---|---|---|---|
| `index.html` | `/` | `pages/Home/Home.jsx` | GSAP, ScrollTrigger, Lenis, Swiper |
| `collection.html` | `/collections` | `pages/Collection/Collection.jsx` | API service |
| `pages/product.html` | `/product/:slug` | `pages/ProductDetail/ProductDetail.jsx` | API service, Inventory |
| Cart Drawer (overlay) | All routes | `components/CartDrawer/CartDrawer.jsx` | Cart store |
| — (NEW) | `/checkout` | `customer/Checkout.jsx` | Cart, Inventory API |
| — (NEW) | `/login` | `pages/Auth/Login.jsx` | Auth service |
| — (NEW) | `/signup` | `pages/Auth/Signup.jsx` | Auth service |
| — (NEW) | `/account` | `customer/Account.jsx` | Auth service |
| — (NEW) | `/admin/*` | `admin/` pages | Auth + admin role |

### JavaScript Module Migration

| Current Module | React Destination | Strategy |
|---|---|---|
| `ProductStore.js` | `services/api.js` + React state | Replace JSON fetch with FastAPI calls |
| `CartStore.js` | `store/cartStore.js` | Preserve localStorage for guest; add API sync for auth users |
| `WishlistStore.js` | `store/wishlistStore.js` | Same as cart strategy |
| `inventory.js` | **Backend** (`app/services/inventory_service.py`) + thin frontend helper | Core validation moves server-side |
| `cartDrawer.js` | `components/CartDrawer/CartDrawer.jsx` | Convert DOM manipulation to React |
| `catalogGrid.js` | `pages/Collection/Collection.jsx` + `components/LuxuryProductCard/` | Convert innerHTML to JSX |
| `productDetail.js` | `pages/ProductDetail/ProductDetail.jsx` + sub-components | Convert to React with useState/useEffect |
| `headerBadges.js` | `components/Header/Header.jsx` (integrated) | Store subscriptions, no separate module |
| `errorHandler.js` | `services/errorHandler.js` | Keep as utility + React error boundaries |
| `productValidator.js` | **Backend** (`app/schemas/product.py` via Pydantic) | Validation moves server-side |
| `script.js` | Multiple hooks + components | Split into `useGSAP`, `useLenis`, `useMagnetic`, `useCustomCursor` |

---

## 14. Backend Responsibility Map

| Functionality | Frontend | Backend | Supabase |
|---|---|---|---|
| Display product listing | ✅ Render | ✅ GET /api/v1/products | ✅ `products` table |
| Display product detail | ✅ Render | ✅ GET /api/v1/products/:slug | ✅ `products` + joins |
| Product price authority | Display only | **Authoritative** | Source of truth |
| Inventory stock authority | Display indicator only | **Authoritative** | Source of truth |
| Cart UI (guest) | ✅ localStorage | — | — |
| Cart persistence (auth) | ✅ API calls | ✅ Cart CRUD | ✅ `carts` table |
| Wishlist UI (guest) | ✅ localStorage | — | — |
| Wishlist persistence (auth) | ✅ API calls | ✅ CRUD | ✅ `wishlists` table |
| Checkout form | ✅ Form UI | ✅ Validate + create order | ✅ `orders` table |
| Price integrity check | Pre-flight only | **Mandatory** | Live prices |
| Inventory validation | Pre-flight only | **Mandatory** | Live stock |
| Order creation | — | ✅ POST /api/v1/orders | ✅ `orders` + `order_items` |
| Payment (Razorpay) | — | ✅ Create + verify | ✅ `payments` table |
| Payment (COD) | — | ✅ Mark as COD | ✅ `payments` type=COD |
| User signup/login | ✅ Form UI | ✅ Proxy to Supabase Auth | ✅ Auth `users` |
| Google OAuth | ✅ Redirect | ✅ Callback | ✅ Auth |
| Admin access | ✅ Admin pages | ✅ Role-based auth | ✅ `profiles.role` |
| Newsletter | ✅ Form UI | ✅ Store | ✅ `newsletter_subscribers` |

---

## 15. Supabase Database Blueprint

### Proposed Tables

#### `profiles`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | References `auth.users.id` |
| `email` | text | From Supabase Auth |
| `full_name` | text | |
| `phone` | text | Nullable |
| `role` | text | `'customer'` or `'admin'`, default `'customer'` |
| `avatar_url` | text | Nullable |
| `created_at` | timestamptz | Default now() |
| `updated_at` | timestamptz | |

#### `categories`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `name` | text | Unique |
| `slug` | text | Unique |
| `description` | text | Nullable |
| `image_url` | text | Category card image |
| `sort_order` | int | Display ordering |
| `active` | boolean | Default true |
| `created_at` | timestamptz | |

#### `products`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `sku` | text | Unique |
| `name` | text | |
| `slug` | text | Unique |
| `category_id` | uuid (FK → categories) | |
| `subcategory` | text | |
| `brand` | text | Default `'Eternal Sundari'` |
| `description` | text | |
| `short_description` | text | |
| `price` | numeric(10,2) | **Authoritative** |
| `compare_price` | numeric(10,2) | Nullable |
| `discount_percentage` | int | |
| `currency` | text | Default `'INR'` |
| `fabric` | text | |
| `occasion` | text | |
| `care_instructions` | text | |
| `featured` | boolean | Default false |
| `bestseller` | boolean | Default false |
| `new_arrival` | boolean | Default false |
| `active` | boolean | Default true |
| `seo_title` | text | |
| `seo_description` | text | |
| `tags` | text[] | PostgreSQL array |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

**Indexes**: `slug` (unique), `category_id`, `active`, `featured`, `sku` (unique).

#### `product_variants`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `product_id` | uuid (FK → products) | |
| `variant_key` | text | Unique — e.g. `'ES-SAR-001-RED-FS'` |
| `color_name` | text | |
| `color_hex` | text | |
| `color_code` | text | |
| `size` | text | |
| `stock` | int | **Authoritative inventory** |
| `active` | boolean | Default true |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

#### `product_images`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `product_id` | uuid (FK → products) | |
| `url` | text | Supabase Storage URL |
| `alt_text` | text | |
| `is_thumbnail` | boolean | Default false |
| `sort_order` | int | |

#### `addresses`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `user_id` | uuid (FK → profiles) | |
| `full_name` | text | |
| `phone` | text | |
| `line_1` | text | |
| `line_2` | text | Nullable |
| `city` | text | |
| `state` | text | |
| `pincode` | text | |
| `is_default` | boolean | Default false |
| `created_at` | timestamptz | |

#### `wishlists`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `user_id` | uuid (FK → profiles) | |
| `product_id` | uuid (FK → products) | |
| `created_at` | timestamptz | |

**Unique constraint**: `(user_id, product_id)`.

#### `orders`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `order_number` | text | Unique, human-readable |
| `user_id` | uuid (FK) | Nullable for guest checkout |
| `email` | text | |
| `phone` | text | |
| `shipping_address` | jsonb | Snapshot of address |
| `subtotal` | numeric(10,2) | From backend |
| `shipping_cost` | numeric(10,2) | |
| `tax` | numeric(10,2) | |
| `total` | numeric(10,2) | |
| `status` | text | pending / confirmed / processing / shipped / delivered / cancelled |
| `notes` | text | Nullable |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

#### `order_items`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `order_id` | uuid (FK → orders) | |
| `product_id` | uuid (FK) | |
| `variant_key` | text | Snapshot |
| `product_name` | text | Snapshot |
| `color` | text | Snapshot |
| `size` | text | Snapshot |
| `quantity` | int | |
| `unit_price` | numeric(10,2) | Snapshot |
| `total_price` | numeric(10,2) | |

#### `payments`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `order_id` | uuid (FK → orders) | |
| `method` | text | `'razorpay'` or `'cod'` |
| `razorpay_order_id` | text | Nullable |
| `razorpay_payment_id` | text | Nullable |
| `razorpay_signature` | text | Nullable |
| `amount` | numeric(10,2) | |
| `currency` | text | |
| `status` | text | pending / captured / failed / refunded |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

#### `newsletter_subscribers`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `email` | text | Unique |
| `subscribed_at` | timestamptz | |
| `active` | boolean | Default true |

---

## 16. Authentication Architecture

### Flow (Planned — NOT implemented in Phase 0)

```
React Frontend → FastAPI Backend → Supabase Auth

1. Signup: React form → POST /api/v1/auth/signup → Supabase creates user → Profile trigger
2. Login:  React form → POST /api/v1/auth/login  → Supabase validates → JWT returned
3. Google: React → Supabase Auth redirect → Callback → JWT
4. Protected: React sends JWT → FastAPI validates → proceed/deny
5. Logout: React → POST /api/v1/auth/logout → Supabase revokes session
```

### Roles

| Role | Access |
|---|---|
| `customer` | Browse, cart/wishlist, place orders, view own orders |
| `admin` | All customer + product CRUD, inventory, orders, customers |

---

## 17. Admin Architecture

### Current State: **No admin portal exists**

### Planned Routes

| Route | Feature | Phase |
|---|---|---|
| `/admin` | Dashboard | Phase 8 |
| `/admin/products` | Product list + CRUD | Phase 8 |
| `/admin/products/new` | Create product | Phase 8 |
| `/admin/products/:id/edit` | Edit product | Phase 8 |
| `/admin/categories` | Category management | Phase 8 |
| `/admin/inventory` | Stock management | Phase 8 |
| `/admin/orders` | Order list | Phase 8 |
| `/admin/orders/:id` | Order detail | Phase 8 |
| `/admin/customers` | Customer list | Phase 8 |

---

## 18. API Architecture

### Base: `/api/v1/`

#### Auth
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/signup` | Email+password registration |
| POST | `/auth/login` | Email+password login |
| POST | `/auth/google` | Google OAuth |
| GET | `/auth/callback` | OAuth callback |
| POST | `/auth/logout` | Logout |
| GET | `/auth/me` | Current user |

#### Products
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/products` | List (category, search, sort, pagination) |
| GET | `/products/:slug` | Detail by slug |
| GET | `/products/:id/stock` | Variant stock levels |

#### Categories
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/categories` | List all active |

#### Wishlist (Authenticated)
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/wishlist` | User's wishlist |
| POST | `/wishlist/:productId` | Add |
| DELETE | `/wishlist/:productId` | Remove |

#### Cart (Authenticated)
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/cart` | User's cart |
| POST | `/cart` | Add item |
| PATCH | `/cart/:variantKey` | Update qty |
| DELETE | `/cart/:variantKey` | Remove |

#### Checkout / Orders
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/checkout/validate` | Pre-flight validation |
| POST | `/orders` | Create order |
| GET | `/orders` | User's orders |
| GET | `/orders/:id` | Order detail |

#### Payments
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/payments/razorpay/create` | Create Razorpay order |
| POST | `/payments/razorpay/verify` | Verify payment |
| POST | `/payments/cod/confirm` | Confirm COD |

#### Admin (Admin Role)
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/admin/dashboard` | Stats |
| POST | `/admin/products` | Create product |
| PUT | `/admin/products/:id` | Update product |
| DELETE | `/admin/products/:id` | Soft-delete |
| PATCH | `/admin/inventory/:variantKey` | Update stock |
| GET | `/admin/orders` | All orders |
| PATCH | `/admin/orders/:id/status` | Update status |
| GET | `/admin/customers` | Customer list |

#### Newsletter
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/newsletter/subscribe` | Subscribe email |

---

## 19. Final Folder Structure

```
eternal-sundari/
│
├── frontend/
│   ├── public/
│   │   └── assets/              ← Existing assets copied here
│   ├── src/
│   │   ├── components/          ← Shared UI components
│   │   │   ├── Header/
│   │   │   ├── Footer/
│   │   │   ├── MobileMenu/
│   │   │   ├── CartDrawer/
│   │   │   ├── ProductCard/
│   │   │   ├── LuxuryProductCard/
│   │   │   ├── Lightbox/
│   │   │   ├── AnnouncementBar/
│   │   │   ├── Preloader/
│   │   │   ├── CustomCursor/
│   │   │   └── Accordion/
│   │   ├── pages/               ← Route-level pages
│   │   │   ├── Home/
│   │   │   ├── Collection/
│   │   │   └── ProductDetail/
│   │   ├── customer/            ← Authenticated customer pages
│   │   ├── admin/               ← Admin portal pages
│   │   ├── services/            ← API client
│   │   ├── hooks/               ← GSAP, Lenis, Magnetic, Cursor hooks
│   │   ├── store/               ← Cart, Wishlist state
│   │   ├── styles/              ← CSS files (globals + per-section)
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── app/
│   │   ├── api/v1/              ← Route handlers
│   │   ├── services/            ← Business logic
│   │   ├── schemas/             ← Pydantic models
│   │   ├── core/                ← Config, security
│   │   ├── db/                  ← Supabase client
│   │   └── main.py
│   ├── .env.example
│   ├── requirements.txt
│   └── Dockerfile
│
├── supabase/
│   ├── migrations/
│   ├── seed/
│   └── config.toml
│
├── docs/
│   └── architecture/
│
├── .gitignore
└── README.md
```

---

## 20. Environment Variable Strategy

### Frontend (`frontend/.env.example`)

```
VITE_API_BASE_URL=http://localhost:8000
```

**MUST NOT contain**: Supabase keys, Razorpay secrets, JWT secrets, database URLs.

### Backend (`backend/.env.example`)

```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-supabase-service-role-key
RAZORPAY_KEY_ID=your-razorpay-key-id
RAZORPAY_KEY_SECRET=your-razorpay-key-secret
JWT_SECRET=your-jwt-secret-key
CORS_ORIGINS=http://localhost:5173,https://eternalsundari.com
HOST=0.0.0.0
PORT=8000
```

---

## 21. Migration Phases

| Phase | Name | Depends On | Risk |
|---|---|---|---|
| **0** | Inspection + Blueprint (this document) | — | None |
| **1** | React + Vite UI Migration | Phase 0 | **High** — visual regression |
| **2** | FastAPI Foundation | Phase 0 | Low |
| **3** | Supabase Database + Migrations | Phase 2 | Medium |
| **4** | Product APIs | Phase 2+3 | Low |
| **5** | Authentication | Phase 2+3 | Medium |
| **6** | Cart + Wishlist APIs | Phase 4+5 | Low |
| **7** | Checkout + Orders | Phase 4+5+6 | **High** — transactions |
| **8** | Admin Portal | Phase 5+7 | Medium |
| **9** | COD | Phase 7 | Low |
| **10** | Razorpay | Phase 7 | **High** — payments |
| **11** | Security + E2E Testing | All | Medium |

---

## 22. Visual Preservation Strategy

### Typography
- Exact same Google Fonts: Cinzel Decorative, Cinzel, Playfair Display, Inter
- All CSS custom properties preserved: `--font-display`, `--font-brand`, `--font-brand-decorative`, `--font-body`

### Colors
- All custom properties preserved in `globals.css`: `--color-emerald: #005F5B`, `--color-gold: #D4AF6A`, etc.
- Gradients: `--grad-gold`, `--grad-emerald`
- Shadows: `--shadow-soft`, `--shadow-luxury`, `--shadow-lift`

### Layout
- `--container-w: 1280px`, `--gutter: clamp(24px, 5vw, 80px)`
- All radius tokens: `--radius-lg: 28px`, `--radius-md: 18px`, `--radius-sm: 10px`

### Responsive Breakpoints (All Preserved)
| Breakpoint | Usage |
|---|---|
| 1200px | Swiper slides |
| 1100px | Arrivals 4→2, Collections 3→2 |
| 992px | PDP layout |
| 900px | Nav→mobile, Story 2→1, Lookbook 4→2, Instagram 6→3 |
| 800px | Swiper breakpoint |
| 600px | Collections 2→1 |
| 560px | Lookbook 2→1, Arrivals 2→1, Newsletter stacks, Footer, Announcement |
| 480px | Account icon hidden |
| 400px | Header compact |
| 340px | Header extreme compact |

### Animation Preservation
- GSAP → `useGSAP()` hook with `useEffect` + `useRef`
- ScrollTrigger → Registered in layout, triggered per component
- Lenis → `useLenis()` hook in `App.jsx`, synced with ScrollTrigger
- Swiper → `swiper/react` with identical config
- CSS transitions/hovers → preserved in component CSS files

### Asset Preservation
- All images copied to `frontend/public/assets/`
- Directory structure maintained
- External CDN URLs preserved

---

## 23. Testing Strategy

### Test Matrix

| Area | Verification |
|---|---|
| Homepage Desktop | All 9 sections render identically, all animations fire |
| Homepage Mobile (375px) | Layout stacks, mobile menu works |
| Homepage Tablet (768px) | Grid layouts transition correctly |
| Collection Page | Category tabs, sort, product cards |
| Product Detail Page | Gallery, color/size selectors, stock, add-to-bag |
| Cart Drawer | Open/close, items, qty stepper, subtotal, shipping |
| Wishlist | Toggle from catalog + PDP, badge updates |
| GSAP Animations | All ScrollTrigger at correct positions |
| Lenis | Smooth scroll, anchor navigation |
| Swiper | Autoplay, pagination, responsive |
| Custom Cursor | Desktop only, hover states |
| Responsive | Every breakpoint 340px to 1400px+ |
| Preloader | Shows, fades, triggers hero intro |
| Navigation | All links, active indicators, mobile menu |
| SEO | Title, meta, OG tags on every page |

---

## 24. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Visual regression (Phase 1) | High | Port CSS verbatim. Side-by-side comparison. No redesign. |
| GSAP/ScrollTrigger in React | Medium | Use `@gsap/react` or `useGSAP()` hook pattern. |
| Lenis + React Router | Medium | Re-initialize on route change. ScrollTrigger.refresh(). |
| Asset path breakage | Medium | Systematic path audit. Use Vite's `public/` directory. |
| Price integrity across layers | High | Backend always authoritative. Double validation. |
| Auth security | High | Never expose service-role key. JWT in middleware. HTTPS only. |
| Razorpay secret exposure | High | All Razorpay ops server-side. Secret NEVER in frontend. |
| Existing codebase damage | Critical | Phase 0 is read-only. New `frontend/` directory. Existing preserved. |

---

## 25. Recommended Next Step

### Phase 1: React + Vite UI Migration

1. Create `frontend/` directory
2. Scaffold Vite + React: `npx -y create-vite@latest ./frontend -- --template react`
3. Install: `gsap`, `@gsap/react`, `lenis`, `swiper`, `react-router-dom`
4. Port `globals.css` with all CSS variables, reset, typography
5. Build `Header` component first (most shared, most complex responsive)
6. Proceed section-by-section through homepage
7. Continuously compare against existing site

> **Do NOT proceed until this blueprint is reviewed and approved.**

---

*Document generated: 2026-10-03*
*Git status: Branch `main`, 1 staged deletion (`pages/collection.html`), 6 modified files, 1 untracked file*
*Commit history: `e32c735 Initial Commit of the Phase 3`*
