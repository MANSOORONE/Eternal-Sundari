# Eternal Sundari — Phase 1 technical review

**Status: reviewed draft, not applied.** Review basis: source snapshot / main `9df758f72afa7794543404efa07f4107f1344d3e`, draft commit `8561b92128916721e7f8d85b1d675883f76a5c04`. Owner authorized file review and fixes only. No SQL statement was sent to any database, no migrations were executed or merged, and no deployment was initiated.

## Findings and draft corrections

| Priority | Finding | Resolution in revised draft |
|---|---|---|
| Critical | 017 restored direct profile INSERT for service_role, contrary to 004. | Preserve RPC-only creation; allow column-scoped profile updates only and verify in 019. |
| Critical | RLS subqueries used unqualified identifiers that can bind to wrong inner columns (e.g. products.product_id is text, outer product_images.product_id is UUID). | Explicitly qualify correlated product/category columns; filter inactive/archived categories; hide internal image path and creator columns. |
| High | 006 could begin before 005 existed, and legacy active=true conflicted with new draft default. | Fail early if baseline tables or counts are missing/mismatched; default new products inactive. 005 itself remains unchanged. |
| High | Contact edits could leave stale verification timestamps. | Clear verification timestamp when its associated value changes; re-verification must be backend-controlled. |
| High | Inventory identity and new legacy stock could drift after 018. | Immutable SKU/product and variant references after backfill; nonzero legacy stock inserts forbidden; guard against adding variants under product-level stock. SKU corrections require separate reviewed changes. |
| High | Reservation could reference inventory from another item. | Validate product/variant identity and per-line quantity; item/inventory references immutable. |
| High | Captured amount could be reduced below allocated refunds. Refund references could be reassigned. | Serialize on payment row and guard backwards capture adjustments; prohibit refund identity reassignment and changing successful refund amount/status/method. |
| High | Return acceptance did not reject a request dated before delivery; independent deadline values could disagree. | Validate recorded exclusive deadline against delivery/policy in 009, use it in 012, check lower/upper window boundaries and same-request history references. |
| High | Cancellation approval had no reciprocal cumulative return/cancellation quantity guard. | Lock parent order item on cancellation and return allocation; reject quantities exceeding the original line. |
| Medium | Many FK lookup columns lacked leading indexes. | Review 93 foreign-key definitions on new tables; add 61 indexes where an existing unconditional leading key did not cover the lookup. Reassess write overhead with representative load in staging. |
| High | Final assertion checked table-level grants only. | Check column-level permissions, legacy private table access, profile privilege regression, internal media fields and private bucket configuration. |

No 001–005 file was changed. No schema rollback was needed because no migrations were applied. The original 18 variant keys and 64 stock units are unchanged.

## Source-level integration blockers (not changed here)

| Source | Finding | Required before staging cutover |
|---|---|---|
| `backend/app/services/catalog.py` | `_public_variant` reads legacy `stock` and returns availability from that value. | Query inventory on_hand minus reserved; expose only public availability and never raw stock. Align archived category rules and new publication state. |
| `frontend/src/services/api.js`, `frontend/src/pages/ProductDetail/ProductDetail.jsx`, `frontend/src/store/cartStore.js` | Variant keys are constructed from product.sku; old localStorage keys will no longer match the changed parent SKU. | Use stable variant UUID/canonical server identity; migrate existing guest cart and wishlist entries without losing quantities or creating duplicates. |
| `frontend/src/store/cartStore.js`, `frontend/src/components/CartDrawer/CartDrawer.jsx` | Static free-shipping threshold is 15000, not the approved 1499 configuration. | Display server-calculated fee/threshold, with agreed subtotal basis and exact boundary; test PIN allowlist, discount, COD fee and threshold. |
| `backend/app/api/v1/customer_addresses.py` | Default-address updates are several independent requests. | Integrate atomic address RPCs and ownership verification for create/update/delete/default; avoid concurrent split state. |
| `backend/app/services/auth.py`, 004 | Existing profile creation requires an Auth email, and current email/password flow does not implement all approved OTP/Google/guest pathways. | Build and test verified Auth identity flows. Do not create fabricated email addresses or trust user metadata for roles. |
| `backend/app/services/catalog.py` and image schemas | Current image response assumes a URL and image gallery; private media paths/video need a deliberate API change. | Render approved media via authorized delivery URLs; do not persist expiring signed URLs or expose private evidence. Existing image URLs stay unchanged. |
| Existing storefront/admin routes | No completed transactional checkout, payment/stock/reverse fulfillment, provider notification, or complete admin authorization workflow. | Implement the previously approved workflows and negative authorization tests; no public activation or owner seeding until separate approval. |

## Residual database/workflow blockers

- No runtime database or PostgreSQL/PLpgSQL parser validation was possible here; an optional offline parser can be used by the validator when installed. Structural checks are not semantic validation, RLS/advisor results, or evidence that the SQL will apply successfully.
- Prior audit indicated 005 missing on the live database. Establish a separate staging project, backup/restore baseline and verify 001–005 history, storage schema, roles, actual grants and PostgreSQL version. Re-run preflight before any future execution; only an explicit new owner approval can authorize staging SQL.
- Service-role RLS bypass requires backend authentication and per-resource authorization. Owner bootstrap and AAL2/MFA, permissions, separate refund approval/processing, and safe auth-session handling remain application work. No new credentials or actual users have been seeded.
- Stock mutation, reservation aggregate and ledger updates, expiry, checkout/order-id generation in IST, cancellation status rules, shipment quantity allocations, refund status transitions, inspection-before-refund/exchange, coupon limits, and immutable financial snapshots must be atomic and idempotent. The selected SQL guards do not implement those workflows.
- Line-level delivery and return deadline are currently per order item. If the same purchased line is shipped in multiple partial quantities on different dates, model delivery allocation per quantity or split eligible lines safely before enabling such returns; test quantity caps, allocation and return eligibility.
- No GST rates or live PINs were guessed; shipping remains disabled. Accountant rates, HSN, tax and invoice design, actual serviceable PINs, provider setup and approval of price/discount rounding are still required.
- The 006 prerequisite and 018 exact mapping are one-time snapshot guards. A separate change in between migrations can still require stopping and refreshing approval. Migration files have individual transactions; 019 failure does not undo earlier committed migrations. Stage in a disposable environment and keep a tested restore/cutover plan.

## Proposed staging acceptance tests — NOT run

| Test area | Expected outcomes |
|---|---|
| Migration order and restore | Baseline 001–005 verified; all 006–019 apply in order on disposable staging; restore rehearsal succeeds. |
| Stock drift | Any missing/extra variant, quantity change, SKU mismatch or visibility change fails the approved backfill. Opening inventory totals 18 variants / 64 units / 0 reserved, and 18 ledger rows. |
| Concurrent transactions | Parallel checkout/stock, cancellations, returns and refunds do not oversell, over-return or over-refund; retries use idempotency keys. |
| RLS/role checks | Anonymous/authenticated clients cannot access private tables, raw inventory or storage evidence, create profiles directly or escalate roles; service API enforces ownership, admin permission and AAL2. |
| SKU compatibility | Old local carts/wishlists resolve to canonical IDs, counts preserved; new variant keys remain stable across page reload/login. |
| Fulfilment and returns | Verified COD, confirmed/processing cancellation, packed review, shipped assistance, no self-cancel out for delivery, correct partial quantities; requests accepted up to the approved IST deadline only. |
| Payment and pricing | GST-inclusive snapshots, one eligible coupon, correct shipping and COD amounts, verified provider events, capture and refund ceilings, actual inspection and refund permissions. |
| Media / notifications / privacy | Public approved media only, private evidence, expiring guest links, consent, verified ownership, notification retry and account data requests. |

## Offline reproducibility

Run `python supabase/audit/validate_phase1_drafts.py`. It checks file structure and order, RLS and grants on the 57 new tables, per-variant exact quantities, targeted regressions and names of the 61 indexes. If a supported local pglast parser is installed, the same script additionally parses statement syntax. No parser or server is downloaded, no connection is opened.

Reference guidance reviewed: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase database functions](https://supabase.com/docs/guides/database/functions), [PostgreSQL 17 constraints](https://www.postgresql.org/docs/17/ddl-constraints.html).

**Recommendation:** Complete the backend compatibility and transactional implementation against the revised contract, then request separate staging setup/migration approval. Do not deploy the reviewed SQL as a standalone change.
