# IFRS 15 revenue recognition + transfer pricing (Phase 2)

Study notes for the Phase 2 module (`src/lib/finance/revenue-recognition.ts` and
`src/lib/finance/tp-documentation.ts`).

## IFRS 15 five-step model

1. **Identify the contract** — represented by `RevenueContract`.
2. **Identify performance obligations** — `PerformanceObligation` with a
   stand-alone selling price (`standaloneSellingPrice`).
3. **Determine the transaction price** — fixed price plus a constrained
   `VariableConsideration` estimate.
4. **Allocate the transaction price** — SSP-proportional, rounded to cents with
   `round2`. Any residual single-cent difference is added to the **largest SSP**
   obligation so the allocation sums exactly to the transaction price.
5. **Recognize revenue** —
   - `over-time`: straight-line between `startPeriod` and `endPeriod` inclusive.
     The monthly amount is `round2(allocatedPrice / months)`; the residual cent
     lands in the **last month** so the obligation closes to the cent.
   - `point-in-time`: 100 % in `deliveryPeriod`.

## Variable consideration / rebates

The engine applies the IFRS 15 constraint at inception:

```
constrainedEstimate = round2(estimatedAmount * constraintFactor)
```

When the actual amount is known, a true-up is recognized:

```
trueUp = round2(actualAmount - constrainedEstimate)
```

The true-up is allocated across obligations in proportion to their allocated
price. For a rebate, `estimatedAmount` is negative, reducing the recognized
revenue until the true-up adjusts it to the final amount.

Every allocation preserves the correction to the cent; a rounding residual is
assigned to the largest allocation (first obligation wins ties). A one-cent
correction spread across three equal obligations therefore remains one cent.

Supply `trueUpPeriod: 'YYYY-MM'` to `recognizeContractRevenue` when generating a
full schedule with a nonzero correction. For a period-close request, it defaults
to `period`; if an explicit correction period differs from the requested period,
the correction is excluded from that response. Periods must have valid months,
and over-time end periods cannot precede their start periods.

`rollforwardContractRevenue(contract, billings, { trueUpPeriod: '2024-12' })`
includes that correction in December's recognized revenue and closing contract
asset/liability. Invalid billing periods are rejected, and an undated correction
throws instead of silently disappearing from the roll-forward. The schedule
includes periods touched by recognition or billing, rather than filling gaps.

## Transfer-pricing documentation

The group transfer-pricing policy lives in the company pack
(`template.transferPricingPolicy`). The current Meridian Group policy is:

- Default method: **cost-plus**.
- Default markup: **30 %**.
- Explicit override: **MSUB → MERID at 30 % cost-plus** (illustrative,
  tagged `to-verify`).

The `tp-documentation.ts` module produces:

- **Master file** — group overview, financial placeholders, and the full policy
  table.
- **Local file** — per-entity slice of the relationships, functional analysis,
  and economic analysis.

Both documents carry a `legalBasis` string and a `confidence` tag
(`verified | assumption | to-verify`) so every assertion is auditable before
filing.

## Caveats / to-verify

- The 30 % MSUB→MERID markup is **illustrative** and must be benchmarked before
  any real filing.
- The module does **not** yet integrate with the operational catalog; revenue
  recognition runs independently of the consolidation engine. The two can be
  reconciled by comparing recognized revenue to the `REV-*` trial-balance lines.
- Variable consideration is currently allocated proportionally across all
  obligations; IFRS 15 allows allocation to a specific obligation when the
  criteria in paragraph 84 are met. A future refinement can add an optional
  `obligationCode` to `VariableConsideration`.
