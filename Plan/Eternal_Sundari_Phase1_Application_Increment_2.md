# Phase 1 application implementation — increment 2

**Base:** development/phase-1-application at 0290b157dea9aed5a091cad1edfef9ec5dcefb36. Owner confirmed Increment 1 local functional tests passed and approved this increment without SQL execution.

**Boundary:** source-only development. No database, Auth provider, payment, notification or deployment operation performed. Existing migrations 006–019 and the database review branch remain unchanged. Additional SQL is a proposed migration 020 **review draft** at `supabase/audit/phase1_increment2_rpc_review.sql`, deliberately outside `supabase/migrations`. Supabase CLI and PostgreSQL parser are not installed here; move/generate a migration only after separate review/approval.

## Implemented source paths and contracts

| Feature | Contract |
|---|---|
| Guest session | POST /api/v1/commerce/guest issues a 256-bit bearer; only SHA-256 hash and 30-day expiry stored in proposed schema. Browser sessionStorage, never URL. |
| Cart + wishlist | GET /api/v1/commerce, PUT /api/v1/commerce/cart and /wishlist use authenticated owner or guest bearer, revision-checked updates, canonical IDs, max 100 lines and 99 units per cart line. No client price or owner fields. |
| Merge | POST /api/v1/commerce/merge requires verified customer bearer + guest secret; proposed single transaction locks customer first then guest, sums cart quantity, deduplicates wishlist, consumes guest once, same-customer retry is idempotent, too-large merge rolls back. |
| Address book | Existing customer address endpoints use proposed single RPC when ready, owner-row locking, first/default address assignment, atomic default changes and reselection after delete. Existing behavior retained with flags off. |
| OTP | POST /api/v1/auth/otp/start and /verify delegate to Supabase Auth. Generic start response, independent verified identity before protected customer profile RPC, email signup or sign-in, linked existing phone login only. No phone-only profile or fabricated email. |
| Google | POST /api/v1/auth/google/challenge and /google; 5-minute hashed one-time nonce, raw nonce returned for Supabase and SHA-256 hex for GSI, atomic consumption before exchange, provider verification and protected customer profile creation. |
| Admin | GET /api/v1/admin/me and reusable permission dependency: verified Auth bearer + verified JWT claims (subject, aal2) + active admin profile and membership, explicit role permissions. No owner provisioned; no admin login/MFA enrollment UI yet. |
| Frontend | Opt-in alternative auth controls (email/linked-phone OTP, Google SDK loaded on explicit request with configured client ID) in existing account; explicit save/load and merge controls in account and cart drawer. Legacy local cart/wishlist preserved until user chooses direction. Revision conflicts do not retry blindly; failed merge preserves guest token; resolving unavailable item fails without wiping local list. |

## Flags — keep all false for current localhost testing

Backend:

```env
PHASE1_SCHEMA_READY=False
PHASE1_COMMERCE_RPC_READY=False
PHASE1_AUTH_PROVIDERS_READY=False
PHASE1_ADMIN_READY=False
```

Frontend:

```env
VITE_PHASE1_COMMERCE_ENABLED=false
VITE_PHASE1_AUTH_ENABLED=false
VITE_GOOGLE_CLIENT_ID=
```

New UI is absent by default; no new Auth requests or commerce writes happen from the ordinary storefront. New routes return 503 until backend readiness is explicitly configured. Do not enable on production or call mutating operations against production from localhost.

## Validation completed in this workspace

- **38 backend tests** (18 previous + 20 new): stock/quote regression, owner separation, strict payloads, guest hash/expiry, single merge RPC, conflict/error behavior, active membership/AAL2 and permissions, OTP verified profile, Google one-time nonce mocked behavior, address owner/operation dispatch, SQL draft structural guard.
- **11 Node tests** (5 previous + 6 new): SKU regression, guest token scope, disabled requests, no price/customer ID sent, merge failure recovery, old cart quantity mapping, conflict/unresolved item preservation.
- Python compilation and Node syntax checks for JavaScript modules passed.
- No database SQL was executed. SQL grammar/PLpgSQL semantics, transactions, privileges and concurrency are not runtime tested; mocks validate the application call contract, not the database implementation. Full FastAPI startup/integration and Vite build not run here because Supabase SDK, email-validator, pytest and frontend node_modules are unavailable. User can re-run local startup with flags false.

```sh
# backend directory
python -m unittest discover -s tests -p "test_phase1*_offline.py"
python -m compileall -q app tests
# frontend directory
node --test tests/phase1*.test.js
```

## Review / staging blockers

- SQL draft requires separate review, PostgreSQL parser and actual disposal/staging tests: owner checks, RLS/column privileges, transaction rollback (including quantities above 99), lock order, stale revision conflict, same-customer repeat merge/other-customer refusal, guest/nonce expiry, owner deletion and concurrent default address selection. Validate 001–019 first; 005 prior live audit indicated missing.
- Public guest and OTP/Google challenge endpoints require abuse protection (provider quotas, rate limiting, CAPTCHA, cleanup/retention for expired challenges and guest data), HTTPS, privacy review, session-token storage hardening and refresh/signout flows before enabling. Configure approved Supabase email OTP template, SMS provider, Google allowed origin/client ID and verify SDK version supports get_claims. Phone-only signups, linking a new phone and COD phone OTP, automatic order linking and admin enrollment/challenge/verify are still pending; don't fabricate email identities.
- UI synchronization is explicit rather than automatic: user can start a guest session, save current lists, merge guest lists after sign-in and load saved lists. It does not silently upload local lists or overwrite another account. Remote inactive variants or variant-specific wishlist entries not supported by current storefront display fail closed rather than disappear. Existing guest or customer items are kept on merge conflict; review limit rather than truncate. Per-list save is independent; guest merge is all-or-nothing under proposed RPC.
- No actual checkout, stock mutation, provider payment, refund, shipment or notification activated. Increment 3 should implement transactional order/stock/idempotency and payment/COD verification draft, followed by controlled staging. Never activate flags without separate approval and real tests.
