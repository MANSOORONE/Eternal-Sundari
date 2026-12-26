# Eternal Sundari — Phase 1 migration review

**Status: DRAFT ONLY — NOT APPROVED FOR EXECUTION.** These files have not been applied to any database. Do not run migrations, deploy, merge, or enable checkout on the basis of this review. Existing migrations 001–005 are unchanged.

The follow-up technical review and corrected-draft findings are recorded in [PHASE1_TECHNICAL_REVIEW.md](PHASE1_TECHNICAL_REVIEW.md). The revised draft adds early prerequisites, narrower profile grants, regression guards and indexes. No database execution was performed.

## Order and scope

| Migration | Scope |
|---|---|
| 006 | Catalogue lifecycle, product/variant/media extensions |
| 007 | Inventory balances and append-only movement ledger |
| 008 | Customer commerce, default address RPC, guest cart and wishlist |
| 009 | Orders, snapshots, partial cancellations, checkout idempotency, reservations |
| 010 | Payments, webhook event records, refunds and refund ceiling |
| 011 | Manual shipping, PIN allowlist, disabled shipping settings |
| 012 | Returns, evidence, inspections, exchanges and deadline/quantity checks |
| 013 | Promotions, coupon redemptions, GST configuration and invoices |
| 014 | Admin roles, permissions and audit |
| 015 | Support, reviews and CMS |
| 016 | Notifications, consent, privacy, restock and guest access |
| 017 | Legacy grants, public catalogue restriction, private storage |
| 018 | Guarded SKU conversion and opening stock ledger |
| 019 | Immediate post-backfill integrity assertions |

## Approved stock mapping

| Original parent SKU | New parent SKU | Variants | Stock | Product visibility |
|---|---|---:|---:|---|
| ES-SAR-001 | ES-SAR-0001 | 2 | 10 | Published |
| ES-KRT-002 | ES-KRT-0002 | 10 | 37 | Draft |
| ES-WST-003 | ES-WST-0003 | 6 | 17 | Draft |
| **Total** | | **18** | **64** | |

018 contains the exact per-variant mapping and stock, preserves all UUIDs, business IDs, original variant keys and legacy SKU values, and aborts if catalogue, visibility or stock drift is detected. New stock starts with zero reservations. The legacy stock field is retained for reads but existing-row updates are blocked following backfill. New write paths must use the inventory service, not the legacy field.

## Review decisions and implementation boundaries

- GST-inclusive money: order subtotal is inclusive; tax is a component, not added twice. No tax rates are guessed; accountant-approved rate/HSN, invoice and place-of-supply rules are required.
- Shipping is initialized disabled: INR 80 standard, free above INR 1499, INR 50 COD. No real PIN allowlist or provider configuration is seeded; restrict serviceability to Telangana and Andhra Pradesh. Define the exact checkout threshold subtotal basis in tests.
- COD confirmation requires verified phone; collection is distinct from dispatch. Online inventory hold defaults to 15 minutes.
- Return deadline is the exclusive midnight after day seven in Asia/Kolkata; line-level delivery and purchase policy snapshots must be authoritative. A change-of-mind deduction of INR 100 is supported; defective/wrong/damaged items must not incur it. Refund initiation target is 5–7 business days after passed inspection.
- New private application tables use default-deny RLS and explicit backend grants. Product media uses private storage with backend-issued access; return evidence and invoices are private. This deliberately avoids public bucket exposure. No owner membership, credentials, provider keys, payment activation, or live notification jobs are seeded.
- The migrations are schema foundations with selected constraints and triggers, **not** a completed implementation of transaction workflows. Before staging application, review the SQL grammar, privileges, statuses, foreign-key indexes, existing policies and all backend compatibility changes. Do not treat the service role as equivalent to customer/admin authorization.

## Blocking work before rollout

1. Confirm exact migration history and schema in a separately authorized staging environment. 005 exists in the repo but the prior live audit indicated it was absent; verify its status and apply it only under separate authorization. Confirm PostgreSQL version compatibility, storage schema and backup/restore plan. Re-run the read-only preflight.
2. Review SQL in a PostgreSQL parser and test on a disposable staging database (never production first). Test expected drift abort, rollback/restore, RLS and cross-account authorization, permission grants, SKU compatibility, private media access, guest linking, and 18/64 reconciliation.
3. Implement transactional backend operations for stock/reservation/ledger and expiry, atomic checkout and order number, COD verification, guest cart/wishlist merge, all address mutations, cancellation eligibility and cumulative quantities, shipment quantity caps, coupon limits, status transitions, immutable financial snapshots, verified payment/refund orchestration and refund approval separation, inspection-before-refund/exchange, delivery deadline population, notification retries and consent, privacy deletion/export, and owner-only RBAC with mandatory AAL2. Review concurrency, locking, retries and idempotency across these operations. Existing SQL constraints are not substitutes for these operations.
4. Coordinate backend storefront and admin compatibility, especially legacy SKU/stock reads, catalogue publication, profile authentication, and service-only access to variants. Do not deploy 017–018 before this compatibility review.
5. Supply owner identity using a controlled bootstrap, approved PIN list, GST information, and notification/payment configuration. Supplier/purchase workflows are deferred. No production changes without separate explicit approval.

## Offline validation

Run `python supabase/audit/validate_phase1_drafts.py` from the repository root. It only reads files, checks numbering, transaction wrappers, delimiter/parenthesis balance, known foreign-key table order, RLS/grant coverage for newly created tables, and exact opening mapping counts/quantities. It is **not** SQL parsing, migration execution, integration testing, a security audit, or an approval to deploy.
