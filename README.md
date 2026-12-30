# CakeFlow — Portfolio demo

**KVN Sandeepa · Real Problems. Smart Solutions.**

A mobile-first custom-cake management demo for Sri Lankan home bakers. React, Vite, TypeScript, localStorage, and PWA app-shell caching. No backend, real authentication, payment gateway, actual customer data, or external transaction integration.

## Run locally

- `npm ci`
- `npm run dev`
- `npm test` (Node with TypeScript strip-types support)
- `npm run build`

## Demo walkthrough

1. Explore demo; open Costing Studio and the sample Lemon floral celebration inquiry.
2. Prepare the Rs. 8,500 quotation (estimated cost Rs. 6,750, expected profit Rs. 1,750). Issue it and record approval.
3. Record an Rs. 4,250 sample advance. Review Planner and Ingredients. Confirmation reserves capacity and recipe ingredients.
4. Mark In production; ingredients are issued once. If shortages exist, record a synthetic stock receipt first.
5. Record the remaining Rs. 4,250. Mark Ready, save the handover checklist, record dispatch and complete delivery.
6. In Reports, record actual order costs (e.g. Rs. 6,900); actual profit becomes Rs. 1,600. Estimated and actual profits remain distinct.
7. On a separate approved order, record a cancellation and explicitly choose retention, full refund or partial refund. Check the ledger, availability and reports.

A confirmed booking is retained when a revised quotation requires a larger advance, but production remains blocked until the top-up is recorded. All payments are simulated manual records, not actual funds movement.

## Demo-only boundaries

- Session deadline is fixed at 24 hours after first sign-in. Reload, reset and logout/login do not extend it. If the browser is closed when it expires, data is cleared on the next active check. A browser-local expiry is not a security boundary.
- The demo login is illustrative rather than authentication. Keep the Sites audience owner-only until explicitly approved otherwise.
- PWA installation depends on browser/hosting support. Only static app files are cached; records live in localStorage. Do not enter real contact, payment or business information.
- Complete form actions are autosaved; incomplete transient forms can be discarded. No payment, supplier, carrier, backend or external messaging integration.
- This is not a production-ready accounting, tax, inventory or booking application. Customer grouping uses fictional customer names; scheduling is a simplified single-worker/oven workflow.

## Phase 07 validation

52 automated tests passed. TypeScript and Vite production build succeeded. Local production preview verified the sample quote, approval, advance, production, stock deduction, settlement, delivery checklist, dispatch, completion, actual costs, separate profit figures, scheduled tasks, and partial refund/capacity release. Phase 06 cached reload after preview server stop was verified; physical Android/iOS installation and hosted offline behavior remain unverified.
