# Phase 1 application — increment 3: order and payment foundation

Base: development/phase-1-application, commit 8eac3e23198c8a3090746eebce06f59ea654cc8a. Increment 2 was successfully run locally by the owner. Increment 3 is source-only. No DB migration, payment, SMS, deployment or live provider action is authorized or performed.

## Application contracts

- POST /api/v1/orders: validated canonical variants, delivery address and contact, method, one optional coupon, expected total (consent, not authority). UUID Idempotency-Key, server-calculated request fingerprint, one owner from the verified customer bearer or hashed guest session. No client price, customer ID or payment status accepted. Online test mode only; COD fails closed without per-order OTP.
- GET /api/v1/orders and GET /api/v1/orders/{order_id}: owner-isolated history and summary, pagination, no contact/address in response.
- POST /api/v1/orders/{order_id}/payment: atomic claim before external test-only Razorpay order creation, amount converted from stored grand total to integer paise, order UUID receipt. Concurrent/repeated calls reuse attached provider order; ambiguous response requires manual reconciliation, not a second provider order. No browser payment SDK or charge invocation.
- POST /api/v1/payments/razorpay/webhook: raw-byte HMAC, configured test account ID, event ID, captured INR payment only, provider order/payment and exact amount validation. Other events ignored; no browser callback can mark an order paid. No full provider payload persisted.
- Existing checkout displays honest disabled order placement rather than a placeholder alert. Flagged staging preview checks PIN, canonical variants, method and server estimate. JS client contract includes create/read/payment but is intentionally not wired to a submit/payment button. No cart clearing or automatic network mutation.

## SQL draft 021 — not a migration

File: supabase/audit/phase1_increment3_rpc_review.sql. Assumes separately approved 001–020. No active migration files changed. New SQL is not parsed or run against PostgreSQL. Review functions and service-role privileges before any staging use.

Proposed transaction locks owner, idempotency entry, catalogue products/variants and stock before reserving. Reprices from DB with one highest-priority promo and one coupon, locks coupon row for limits, validates configured shipping and active launch category. Orders, item snapshots, reservation movements, tax lines, coupon allocation and status history are atomic. Fifteen-minute online hold; capture consumes held stock once; expired holds release inventory/coupon; late/mismatched capture requires reconciliation and does not confirm fulfilment. Duplicate event IDs are ignored. Explicit enabled tax/launch policy and tax rates required; no tax rate invented. Tax is included in prices, not added again.

Unapproved implementation details for review: use net merchandise total after discounts for strict > ₹1499 shipping threshold; fixed promo value per unit; priority descending with UUID tiebreak; proportional cumulative-paise rounding of the coupon and tax components; region keys intra/inter; accountant-selected tax category for shipping fee; temporary ES-UUID order number, subject to preferred order numbering convention. Return window uses existing schema default. One launch root category must be configured for sarees. Guest coupons with per-customer limit rejected until verified identity exists. Guest order access lasts only while the commerce session is valid/unmerged; persistent guest order tracking/OTP and account linking remain pending. Treat concurrent pricing admin updates as a staging review blocker (including phantom inserts, category changes and tax schedule changes); no admin pricing workflow enabled.

## Keep flags off

Backend .env:
PHASE1_SCHEMA_READY=False
PHASE1_COMMERCE_RPC_READY=False
PHASE1_ORDER_RPC_READY=False
PHASE1_PAYMENT_TEST_READY=False

Frontend .env:
VITE_PHASE1_ORDERS_ENABLED=false

No provider credentials are needed. Test adapter rejects live key prefix and non-development/staging/test environments. Never set these flags against production or use production webhook credentials. Separate test account, test keys, secret, webhook config and approved staging DB required.

## Verification

Run from backend:
python -m unittest discover -s tests -p "test_phase1*_offline.py"
python -m compileall -q app tests

Run from frontend:
node --test tests/phase1*.test.js

53 backend and 15 Node tests passed, including mocked Razorpay requests (httpx MockTransport), idempotency fingerprints, invalid payloads, gates and raw signature validation. Mock tests do not prove SQL concurrency, row locks or provider integration. Full application startup/Vite build and PostgreSQL grammar/transaction tests unavailable in this workspace. Owner can validate existing localhost flows with flags false.

## Required follow-up before any enablement

1. Review SQL 021 and all preceding migrations, then run disposable PostgreSQL/staging tests only after separate approval: stock oversell, duplicate key, customer vs guest authorization, coupon usage races, rollback, tax configuration and rounding, stock expiry/capture races, duplicate/out-of-order events, unknown provider IDs, missing/ambiguous provider responses and reconciliation.
2. Configure approved serviceability PINs, accountant-reviewed GST/HSN and fee policy, launch category, provider test credentials. Review exact return and order numbering conventions. Implement tax/promotion-aware preview shared with transactional pricing before enabling submit UI; the current read-only estimate rejects active promotions and does not accept a coupon.
3. Finish COD per-order phone challenge with confirmed SMS provider: challenge tied to order/session/phone, expiring keyed hash or verified provider challenge, attempt limits, cooldown/rate limit, single use, atomic verification + stock consumption/confirmation, COD remains unpaid until collection. Do not accept a client-supplied verification timestamp or a static OTP.
4. Add authenticated/guest order-history UI, secure guest order linking/tracking, checkout submit with persistent idempotency and explicit test payment UI, failure recovery, separate provider reconciliation queue/operator tooling, expiry scheduler/monitoring, payment-failure/refund and cancellation flows, operational security tests. No scheduled worker installed. No cash collection, refunds, invoice generation or live payment integration activated.
