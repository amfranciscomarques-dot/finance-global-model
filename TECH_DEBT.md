# Technical Debt — finance-global-model

Register of **known issues we have consciously deferred**, plus audit coverage
gaps and the load-bearing invariants that keep the deferred items safe. None of
these blocks the current single-tenant, single-snapshot, all-EUR demo; each is
recorded here so the decision (and its trigger) is explicit rather than lost.

Scheduling lives in [`PLAN.md`](PLAN.md); shipped fixes live in
[`CHANGELOG.md`](CHANGELOG.md). Most entries below originate from the 4-agent
high-effort code audit completed 2026-06-22 (orchestrator: claude-sonnet-4-6;
coverage: `src/lib/finance/`, `consolidation-engine.ts`, `src/lib/tax/`, 35 route
handlers, `prisma/schema.prisma`).

---

## Deferred issues

### TD-01 — Route input validation (LOW.4)

**Where:** multiple route handlers. **Effort:** Easy. **Risk:** Low.

Three request-parsing patterns are unguarded:

- (S2-11) `POST /api/forecast` silently ignores non-numeric body fields.
- (S2-12) `GET /api/forecast?period=` with a non-date string falls back to the
  current year instead of rejecting.
- (S2-13) `GET /api/consolidation?limit=` has no upper bound, allowing unbounded
  DB reads.

**Fix:** a shared `parsePeriodParam` helper across the affected routes plus a
`Math.min` clamp on `limit`. BUG-09 already hardened the KPI/variance/budget
`period` inputs (`z.string().regex(/^\d{4}-\d{2}$/)` + 400); this is the rest of
that surface.

**Trigger:** route-hardening sprint, or the first non-demo/external caller.

---

### TD-03 — Interest rounding drift over long horizons (LOW.3)

**Where:** `src/lib/finance/project.ts:199`, simple-interest branch.
**Effort:** Trivial. **Risk:** Low (latent).

`interestMag = a.interestRate * openingDebt` is never passed through `round2`.
Over ~120 monthly periods the unrounded accumulation can breach
`DEFAULT_BALANCE_TOLERANCE_EUR = 1.0`. Harmless at the current ≤5-year horizon.

**Fix:** wrap the simple-interest accrual in `round2`, matching the sweep path.

**Trigger:** extending the projection horizon past 5 years, or enabling the
balance-check assertion on projected sheets. (BUG-11 + S2-02.)

---

### TD-04 — FX deferred polish (from MEDIUM.1) ✅ 2026-07-21

**Where:** `src/lib/finance/translation.ts`, FX rate model and consolidation
engine. **Effort:** Medium. **Risk:** Low.

Delivered:

- Free FX data import from [Frankfurter](https://www.frankfurter.app) via
  `src/lib/fx-provider/frankfurter.ts` and `POST /api/fx/fetch`.
- Daily closing rates + simple monthly averages persisted to `ExchangeRate`.
- Multi-currency cash ledger rows for EUR-functional entities
  (`src/lib/consolidation-engine.ts` row-level FX resolution).
- Demo entity `MMULT` exercising EUR/USD/GBP cash in the template pack.

Still deferred until disposals are modelled:

- CTA recycling to P&L on disposal (IAS 21 §48).
- True transaction-date weighted average rates (needs transaction-level FX data).

**Trigger:** disposals get modelled, or transaction-level FX data lands.

---

### TD-05 — Multi-tenancy (follow-up to LOW.5)

**Where:** schema-wide. **Effort:** Large. **Risk:** n/a until needed.

A `tenantId` on every table plus query-scoping throughout. Deliberately out of
scope for the single-tenant model (`INV-SINGLE-TENANT`), but the natural next step
if the app ever serves multiple groups.

**Trigger:** the app needs to serve more than one group.

---

### TD-06 — VAT engine simplifications (from Phase 1)

**Where:** `src/lib/tax/vat/` (engine + rules); see `docs/study-notes/vat-eu.md` §3.
**Effort:** Medium. **Risk:** Low for the demo; blocking for any real filing.

Four conscious scope cuts in the Phase 1 VAT engine:

- **Real VIES** is stubbed behind `ViesClient` (format-only). A well-formed VAT
  ID is not proof of registration; regime flips depend on verification.
- **B2C intra-EU goods** are taxed at origin — the €10,000 distance-selling
  threshold and OSS (art. 59c ff.) are not modelled.
- **ES 21 % / FR 20 % rates** carry `confidence: to-verify` pending an EC TEDB
  check (PT 23 % / DE 19 % are verified).
- **No `'vat'` RuleSet is seeded** — the engine runs on the in-code fallback
  rows, so rates are not yet versioned in the database.

**Trigger:** the first real (non-demo) company pack, or any real VAT filing.

---

## Resolved issues

### TD-01 — Route input validation (LOW.4) ✅ 2026-07-21

Fixed in `src/app/api/forecast/route.ts` and `src/app/api/consolidation/route.ts`.
`GET /api/forecast` and `POST /api/forecast` now reject malformed periods and
non-numeric assumption fields with `400`; `GET /api/consolidation?limit=` is
clamped to `1..100`. See `CHANGELOG.md` (2026-07-21).

### TD-02 — Forecast anchor without IC elimination (BACKLOG-COGS-MARGIN) ✅ 2026-07-21

Fixed in `src/app/api/forecast/route.ts`: the forecast now anchors on the
IC-eliminated, FX-translated group statements from `computeConsolidation`
instead of a raw trial-balance sum. This removes intercompany volume from the
opening revenue base before the catalog margin is applied, correcting
systematically overstated projected COGS. See `CHANGELOG.md` (2026-07-21).

### TD-03 — Interest rounding drift over long horizons (LOW.3) ✅ 2026-07-21

Fixed in `src/lib/finance/project.ts`: the simple-interest branch now rounds the
accrual with `round2` before use. See `CHANGELOG.md` (2026-07-21).

### TD-04 — FX deferred polish (MEDIUM.1) ✅ 2026-07-21

Free FX feed from Frankfurter + multi-currency cash ledger rows. See
`CHANGELOG.md` (2026-07-21) and the resolved notes in the Deferred section above.

### TD-07 — IFRS 15 revenue recognition + transfer-pricing documentation (Phase 2) ✅ 2026-07-21

Delivered in `src/lib/finance/revenue-recognition.ts` and
`src/lib/finance/tp-documentation.ts`. Pure IFRS 15 engine with exact-cent
closure; master/local TP file JSON builders; policy stored in the template pack
and persisted on seed. See `CHANGELOG.md` (2026-07-21) and
`docs/study-notes/ifrs15-tp.md`.

**Residual gap:** the revenue-recognition engine is not yet wired into the
consolidation roll-forward (it runs as a standalone contract-level module).

---

## Audit coverage gaps (2026-06-22)

Areas the code audit did **not** cover — not known-bad, just unverified:

- **Compliance view** (`compliance-view.tsx`, `/api/compliance`) — not audited;
  treated as read-only in-flight scope.
- **Component layer** — only `consolidation-view.tsx` was swept for unsafe casts;
  other view components were not checked.
- **S2-01 concurrent race** — fixed (serialized in `db.$transaction`) but cannot
  be reproduced under Vitest; a true regression test needs a parallel-curl run
  against multi-worker `next start`.
- **Monte-Carlo output format** — validated only for NaN propagation (BUG-08), not
  for full output-shape correctness.

---

## Invariants that keep the deferred items safe (confirmed intact 2026-06-22)

| Invariant                                                                | Status                                                                                |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| INV-IRC-ACTUALS — Stored IRC authoritative for actuals                   | Intact. The former BUG-05 gap was forecast-only (`computeTaxForProjections`).         |
| INV-CTA-OCI — CTA in OCI, not P&L                                        | Intact. Stress-confirmed (S2-10).                                                     |
| INV-SUBTOTALS-RECOMPUTED — double-derive safe; costs stored negative     | Intact. BUG-03/06 were bugs *against* the convention; the convention itself is sound. |
| INV-SINGLE-TENANT — no login; `ADMIN_TOKEN` gates destructive routes     | Intact. Underpins TD-05 being deferred.                                               |
| INV-ALL-EUR-DEMO — demo all-EUR; CTA/FX exercised in tests + README only | Intact. Golden tests pass. Underpins TD-04 being deferred.                            |
