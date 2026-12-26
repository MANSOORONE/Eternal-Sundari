# Phase 1 application implementation — increment 1

**Review branch base:** database review commit `f23cc272844246fd1db197917e8dac3968cc03e3`. Application branch: `development/phase-1-application`.

**Execution boundary:** no migrations, SQL execution, Supabase calls, provider activation, deployments or changes to main. All changes are source files. The 14 reviewed migrations remain byte-for-byte unchanged.

## Implemented

- `PHASE1_SCHEMA_READY=False` by default in backend settings and example environment. Legacy catalogue reads remain available in this mode. No Phase 1 quote DB access before the gate. Switch only in an explicitly approved and validated staging environment — not a production deployment switch.
- In Phase 1 mode, catalogue availability uses inventory_items.on_hand minus reserved. Active/published product and active/nonarchived category visibility are checked. Missing, duplicate or mismatched inventory rows fail closed, without stale legacy stock fallback. Public variants expose the existing stable ID, availability boolean and optional variant price override; no inventory quantities or internal variant SKU/key.
- Frontend selection now uses stable variant UUID, with matching by colour/size. Existing local v1 cart storage is retained. Adding a previously stored variant upgrades/merges matching old lines without losing quantities. Quote client resolves old rows using product UUID and colour/size; does not send prices or overwrite storage on failure. Wishlist already uses product UUID. Server-side cart/wishlist merge on sign-in is not yet implemented.
- Read-only `POST /api/v1/checkout/quote`: strict variant UUID/quantity input and PIN/payment method; server reads catalogue prices, variant price overrides, inventory, active serviceable PIN and enabled shipping settings. Rejects disabled shipping, sold-out/hidden items, unsupported PIN or COD and invalid quantities. Uses decimal amounts, GST-inclusive catalogue prices, free shipping strictly ABOVE configured threshold, and configured COD/PIN-specific fees. Response explicitly marks estimate_only=true and checkout_enabled=false. It creates no order, payment, stock hold or write. Promotion/coupon handling is not implemented; quotes fail closed for products with active promotion records. Existing checkout UI is not wired to the quote client yet.
- Approved INR 1499 display threshold and strict comparison replace the old INR 15000 frontend estimate. Existing styling remains; message now says subject to PIN and checkout confirmation.
- Existing bearer/profile flow respects account_status when Phase 1 enabled; legacy coarse administrator authorization fails closed in Phase 1 pending full membership, permissions and MFA. No new auth provider activated.
- Dedicated default-address endpoint calls migration 008's atomic RPC only with Phase 1 enabled, passing authenticated owner UUID. Default creation/deletion and mixed default-address patch operations are blocked in that mode until full transaction-safe RPCs exist. Legacy behavior is unchanged while flag is off; this is deliberately a staging compatibility increment, not a fully enabled application.

## Offline validation

Run from backend:

```sh
python -m unittest discover -s tests -p test_phase1_offline.py -v
python -m compileall -q app tests
```

Run from frontend:

```sh
node --test tests/phase1-compatibility.test.js
node --check src/services/api.js
node --check src/store/cartStore.js
node --check src/services/variantIdentity.js
```

18 backend mock/unit tests and 5 frontend Node tests passed in the development workspace. No Supabase connection used. The full FastAPI integration suite and Vite production build were not run (Supabase SDK, email-validator, pytest and frontend dependencies are not installed in this execution environment). No claim of end-to-end or deployed functionality.

## Next increment (not complete)

1. Finish atomic address create/edit/delete and authenticated/guest cart and wishlist persistence/merge. Establish server-managed guest tokens and login merge rules; do not trust local storage for price or ownership.
2. Implement verified OTP and Google login, guest checkout/linking, AAL2 + owner/admin RBAC, and privacy lifecycle with appropriate provider configuration. Existing email/password remains; do not invent emails for phone-only identities.
3. Implement authoritative product discount and one eligible coupon, tax-category/HSN and accounting snapshots; quote UI integration with expired/revised quote handling and clear fee/tax disclosure.
4. Prepare transactional reservation/expiry/ledger and checkout (idempotency, COD phone verification, online payment and verified webhooks), then fulfillment, cancellation/return/refund/exchange, notifications, dashboard.
5. Staging provisioning and database testing require separate explicit authorization; validate all 001–019, 18 variants / 64 units, API exposure, security and restore plan before enabling Phase 1. Do not deploy with partial workflows, invalid credentials, real PINs or payment providers before review.
