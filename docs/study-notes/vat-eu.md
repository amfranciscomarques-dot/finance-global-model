# Study notes — EU VAT engine (Phase 1)

> Working notes behind `src/lib/tax/vat/`. Status of every citation is tracked in
> the rule rows themselves (`confidence: verified | assumption | to-verify`) and
> summarised in `plan_EN.md` §10. **Nothing here is tax advice** — the engine
> models the demo group's flows; real filings need an adviser and a TEDB/VIES check.

## 1. The legal matrix (hand-derived before coding)

Driving question: for a supply from entity A (seller) to entity B (buyer), which
regime applies and how much VAT does the **seller** charge?

| Flow | Regime | Seller charges | Buyer side | Basis |
| ---- | ------ | -------------- | ---------- | ----- |
| PT→PT (same MS) | `domestic` | local standard rate (PT 23 %) | input VAT deduction | CIVA art. 18.º |
| EU→EU goods, buyer VAT-valid | `intra-eu-reverse-charge` | 0 % | intra-Community acquisition, self-accounted at destination rate | Dir. 2006/112/EC **art. 138**; RITI (DL 290/92) |
| EU→EU services, buyer VAT-valid | `intra-eu-reverse-charge` | 0 % | reverse charge at destination | art. **44** (B2B place of supply = customer) + art. **196** |
| EU→EU, buyer **not** VAT-valid | `intra-eu-taxed` | seller's origin rate | — | exemption condition fails (no valid VAT ID) |
| EU→non-EU goods | `export` | 0 % (exemption **with** input-VAT credit) | import at destination | art. **146**; CIVA art. 14.º |
| non-EU→EU | `import` | nothing (outside seller's scope) | goods: VAT at customs; services: art. 196 reverse charge | — |
| unknown pair / no rate rule | `unmodelled` | — | — | never guessed |

Key correction vs. the pre-audit plan (plan_EN.md §10): **art. 196 covers
services**, not goods — goods cross the EU border via art. 138 + the
intra-Community acquisition at destination (PT: RITI DL 290/92, not "CIVA
art. 27"). Domestic PT reverse charge (art. 2.º, n.º 1, CIVA) is **not**
modelled — it applies to specific domestic sectors (construction, scrap), out
of scope for the demo flows.

## 2. Conditions that flip a regime

The art. 138 exemption is **conditional**: the buyer must hold a VAT ID valid
in VIES at the tax point, and the goods must physically leave the seller's
member state (proof of transport). Engine consequences:

- Missing buyer VAT ID → `intra-eu-taxed` (origin rate). Demo failing case:
  MESP (ES) has no `vatNumber` (seeded deliberately in Phase 0) so the
  `vat-reverse-charge` compliance check reports it.
- Malformed/revoked ID → same flip, tested adversarially by injecting a
  `ViesClient` stub that returns `invalid` mid-stream (scenario 7).
- Format check ≠ existence check. `validateVatFormat` only proves the ID is
  well-formed; real VIES is out of scope behind the `ViesClient` interface.

## 3. Simplifications (documented, tagged)

- **B2C intra-EU goods**: taxed at origin. Real law: distance-selling
  €10,000 EU-wide threshold + OSS (art. 59c ff.) moves taxation to destination
  above it. Not modelled → note on every `intra-eu-taxed` determination.
- **Services triangulation / chain transactions** (art. 141, 36a): not modelled.
- **Reduced/intermediate rates** (PT 6 %/13 %, mainland vs. Azores/Madeira):
  standard rate only.
- **Northern Ireland XI protocol**: `EU_MEMBER_STATES` uses ISO codes only.
- Rates: PT 23 % ✓ and DE 19 % ✓ verified 2026-07-17; **ES 21 % / FR 20 %
  `to-verify`** against the EC TEDB before any real use.

## 4. Journal-entry litmus (the four regimes, €10,000 net)

1. **Domestic PT 23 %** — Dr Clients 12,300 / Cr Sales 10,000, Cr VAT payable 2,300.
2. **Intra-EU B2B (art. 138)** — Seller: Dr Clients 10,000 / Cr Sales 10,000.
   Buyer (ES): Dr Purchases 10,000 / Cr Suppliers 10,000; Dr VAT deductible
   2,100 / Cr VAT reverse-charged 2,100 (self-assessment nets to zero).
3. **Intra-EU B2C (origin 23 %)** — as (1), VAT remitted in PT.
4. **Export PT→US (art. 146)** — as (2) seller side; exemption *with* credit,
   so input VAT on the related costs stays deductible.

## 5. Architecture

- `types.ts` — rule rows (`rate` | `format`), `VatTransaction`, `VatRegime`,
  `VatDetermination`, `ViesClient`.
- `rules.ts` — in-code fallback rows (the RuleSet `'vat'` payload) +
  `EU_MEMBER_STATES`.
- `engine.ts` — `resolveVatRegime` (country pair + VIES status → regime),
  `determineVat` (regime + rate + `round2` amount + provenance),
  `validateVatFormat`, `createFormatOnlyViesClient`.
- API: `GET/POST/PUT /api/tax/vat` (rules via `loadRuleSet(db, 'vat', VAT_RULES)`).
- Compliance: `vat-reverse-charge` check in `/api/compliance` (11th check) —
  every EU entity needs a format-valid VAT ID; MESP fails by design.
