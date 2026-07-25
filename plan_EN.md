# Unified Plan — finance-global-model / English Version

> Portuguese version: [plan_PT.md](./plan_PT.md)
> 
> **Merged sources:** `PLAN.md` (post-audit deferred backlog, 2026-07-20) + international
> extensions plan (`plano-finance-global-model-international.md` /
> `plano-finance-global-model-internacional.md`, 2026-07-18). File split from
> `UNIFIED-PLAN.md` on 2026-07-21.
> 
> **Rev. 2026-07-20:** added model allocation strategy (K3 / K2.6) — see §3, §5.x and §7.
> 
> **Rev. 2026-07-21:** **Phase 0 delivered** ✅ (288 tests green; detail in `CHANGELOG.md`).
> Delivered phases marked with ✅; their sections kept as planning record.
> 
> **Rev. 2026-07-21 (2):** **Phase 1 delivered** ✅ (309 tests green; detail in
> `CHANGELOG.md`). Compliance dashboard now has 11 checks (`vat-reverse-charge`).
> 
> **Rev. 2026-07-21 (3):** **TD-04 delivered** ✅ — Frankfurter FX feed + multi-
> currency cash ledger.
>
> **Rev. 2026-07-21 (4):** **Phase 2 delivered** ✅ — IFRS 15 revenue-recognition
> engine + transfer-pricing documentation. 336 tests green (309 + 27 new).
> 
> Work done → [`CHANGELOG.md`](./CHANGELOG.md) · tech debt carried →
> [`TECH_DEBT.md`](./TECH_DEBT.md) · features and design → [`README.md`](./README.md).

---

## 1. Current state

**Already shipped (do not re-plan):** IFRS 10 consolidation with IC eliminations, IAS 21 FX
translation, IAS 12 deferred tax, CIT for PT/ES/US via provider registry, transfer pricing,
bottom-up operational catalog, compliance dashboard (11 checks), international VAT engine
(Phase 1 ✅). The full P1→P3 audit
backlog (2026-06-22) is closed — see `CHANGELOG.md`.

**Real gaps (❌ = missing, 🔶 = partial):**

| Domain                             | Status | Where today                                                          |
| ---------------------------------- | ------ | -------------------------------------------------------------------- |
| International VAT                  | ✅      | `src/lib/tax/vat/` engine + `vat-reverse-charge` check (Phase 1 ✅)   |
| IFRS 15 revenue recognition        | ✅      | `src/lib/finance/revenue-recognition.ts` (Phase 2)                   |
| GDPR retention / erasure           | ❌      | no retention code anywhere                                           |
| Customs / Incoterms / HS / exports | ❌      | `hsCode`/`incoterm` fields seeded (Phase 0 ✅), no logic yet          |
| Audit trail                        | ✅      | append-only `AuditEvent` log with actor wired to mutations (Phase 0) |
| Segregation of duties              | 🔶     | 3 roles × middleware gate; no conflict matrix                        |

**Demo vehicle:** the fictional Meridian Group pack
(`src/lib/company-packs/template.ts`) — MERID (PT parent), MSUB (PT), MESP (ES), MUSA (US/USD).

## 2. Hard constraints (do not break)

- 309 vitest golden-value tests reconcile the demo pack to the cent — always green.
- `npm test` + `npx eslint .` + `npm run build` green after every phase/stage.
- Schema changes **additive** (defaults/nullable) — seeded data and golden values hold.
- After each phase: update `plan_EN.md` / `CHANGELOG.md` / `TECH_DEBT.md` (repo convention).

## 3. Unified priority view

Two stages: **A — maintenance backlog** (short-term, small independent items) and
**B — international extensions program** (Phases 0–4, the main body of work). Within B,
phase order is the priority. Items with no dependency come first.
The **Model** column shows the recommended K3/K2.6 split (detail in §7).

| Priority | Item                                                                           | Stage | Effort   | Model (K3:K2.6) | Trigger / dependency                                   | Detail                        |
| -------- | ------------------------------------------------------------------------------ | ----- | -------- | --------------- | ------------------------------------------------------ | ----------------------------- |
| ✅ Done   | LOW.4 — route input validation                                                 | A     | Easy     | 0:100           | None — delivered 2026-07-21                            | [TD-01](./TECH_DEBT.md#td-01) |
| ✅ Done   | LOW.3 — interest rounding drift                                                | A     | Trivial  | 0:100           | Delivered 2026-07-21 (trigger not yet active)          | [TD-03](./TECH_DEBT.md#td-03) |
| ✅ Done   | Phase 0 — Foundations (AuditEvent, RuleSet, fields) — **delivered 2026-07-21** | B     | 2–3 days | 10:90           | See `CHANGELOG.md`                                     | §5.1                          |
| ✅ Done   | BACKLOG-COGS-MARGIN — forecast anchor without IC elimination                   | A     | Medium   | 0:100           | Delivered 2026-07-21 (multi-entity forecast milestone) | [TD-02](./TECH_DEBT.md#td-02) |
| ✅ Done   | Phase 1 — International VAT engine — **delivered 2026-07-21**                  | B     | ~1 week  | 40:60           | Phase 0                                                | §5.2                          |
| ✅ Done   | Phase 2 — IFRS 15 + TP documentation — **delivered 2026-07-21**                | B     | ~1 week  | 30:70           | Phase 0                                                | §5.3                          |
| **P3**   | Phase 3 — GDPR retention + SoD matrix                                          | B     | ~1 week  | 25:75           | Phase 0 (actor wired)                                  | §5.4                          |
| **P3**   | Phase 4 — Customs, Incoterms, exports                                          | B     | ~1 week  | 10:90           | Phases 0 + 1                                           | §5.5                          |
| ✅ Done   | FX polish                                                                      | A     | Medium   | 0:100           | Frankfurter feed + multi-currency cash ledger          | [TD-04](./TECH_DEBT.md#td-04) |
| Deferred | Multi-tenancy                                                                  | A     | Large    | 0:100           | App serves more than one group                         | [TD-05](./TECH_DEBT.md#td-05) |

**Recommended sequence:** P0 (LOW.4) → ~~Phase 0~~ ✅ → ~~Phase 1~~ ✅ → ~~Phase 2~~ ✅ → Phase 3 → Phase 4,
with the remaining Stage-A items picked up as their triggers fire. Max 2 active workstreams.

## 4. Stage A — Maintenance backlog

Nothing here blocks the current demo (single-tenant, single-snapshot, all-EUR). Full detail
in `TECH_DEBT.md`. **All of Stage A is K2.6 work** — localized fixes with clear patterns,
no legal reasoning or rounding proofs.

1. **LOW.4 — route input validation (TD-01).** ✅ Delivered 2026-07-21. Defensive
   validation pass over the API routes.
2. **BACKLOG-COGS-MARGIN (TD-02).** ✅ Delivered 2026-07-21. The forecast now anchors
   on `computeConsolidation`, so the opening revenue base is IC-eliminated and
   FX-translated before the catalog margin drives projected COGS.
3. **LOW.3 — interest rounding drift (TD-03).** ✅ Delivered 2026-07-21. Trivial;
   only matters if the projection horizon extends past 5 years.
4. **FX polish (TD-04).** ✅ Delivered 2026-07-21. Frankfurter FX feed,
   multi-currency cash ledger rows, and `MMULT` demo entity. CTA recycling on
   disposal remains deferred until disposals are modelled.
5. **Multi-tenancy (TD-05).** Deferred until the app serves more than one group.
6. **VAT engine simplifications (TD-06).** Real VIES, OSS/distance-selling, ES/FR TEDB
   verification, seeded `'vat'` RuleSet — deferred until the first real pack or filing.

## 5. Stage B — International extensions program

### Design principles (apply to every phase)

1. **Policy as data, not code** — rates, periods, HS codes, SoD conflicts live in versioned
   rule tables (`RuleSet`) interpreted by a dumb engine.
2. **Every rule carries provenance + confidence** (`verified | assumption | to-verify`).
3. **Facts at the lowest granularity**; tax/customs attributes on the transaction line.
4. **Deliberate time axis** — each module declares which date drives it.
5. **State = append-only event log** — append, never mutate.
6. **Small phases, everything behind flags, max 2 active workstreams.**
7. **Adversarial review** of all tax/IFRS logic ("assume it's wrong, find out why").
8. **Decompose every headline number** by entity/jurisdiction.
9. **Single source-of-truth docs** — update PLAN/CHANGELOG/TECH_DEBT after each phase.
10. **Each phase ships a citable, validated artifact** (engine + tests + one E2E scenario).

### Architecture conventions

- Pure domain module under `src/lib/<domain>/`, mirroring `src/lib/tax/`
  (provider/registry + "unmodelled" fallback).
- Money: `round2` half-up (`src/lib/finance/money.ts`).
- Compliance checks follow the shape in `src/app/api/compliance/route.ts`
  (score = % passing; `≥95 pass / ≥80 warning / <80 fail`).
- Seed: extend `PackEntity`/`PackICTransaction` in `types.ts` → `template.ts` → `seed.ts`.
- Tests: colocated `*.test.ts` (vitest, `db/test.db`), exact-number assertions.

### 5.1 Phase 0 — Foundations (≈2–3 days) · P1 · K3:K2.6 = 10:90 — ✅ DELIVERED 2026-07-21

Shared infrastructure the four modules depend on. Ships alone, all gates green.

> **As-built record:** delivered as planned, with two notes — the migration was applied
> manually (`prisma db execute` + `migrate resolve`) because the dev DB had `db push`
> drift (3 legacy migrations baselined, no destructive reset); the EU entity deliberately
> left without a `vatNumber` is **MESP (ES)**. 288 tests green (277 + 11 new).
> Full detail in `CHANGELOG.md`. The dev DB needs a re-seed
> (`POST /api/packs {"packId":"template","reset":true}`) to populate the new fields.

- **Schema (one additive migration):** `Entity + vatNumber?, defaultIncoterm?`;
  `IntercompanyTransaction + incoterm?`; `Product + hsCode?, countryOfOrigin?`;
  new `AuditEvent` (append-only: actor, actionType, entityCodes, details);
  new `RuleSet` (domain, version, rows JSON, isActive — generic versioned policy store).
- **Code:** `src/lib/audit/log.ts` (`appendAuditEvent` + refactor `api/audit/route.ts` to
  read real events with synthesized fallback); wire `actor` from the session into mutation
  routes; `src/lib/rules.ts` (`loadRuleSet` with in-code fallback); extend the seed.
- **Template pack:** `vatNumber` on all 4 entities (deliberately leave one EU entity
  **without** one, so the compliance check has a real failing case); `hsCode` + PT origin on
  the 7 catalog products.
- **Tests/gates:** `audit/log.test.ts`; clean migration; existing 288 tests untouched, green. ✅
- **Model allocation:** K2.6 executes ~90% (schema, AuditEvent, RuleSet, seed, basic tests —
  low-logical-risk plumbing). K3 only reviews the generic `RuleSet` JSON structure design,
  which every later phase depends on.

### 5.2 Phase 1 — International VAT engine (≈1 week) · P2 · K3:K2.6 = 40:60 — ✅ DELIVERED 2026-07-21

> **As-built record:** delivered as planned, with two notes — the API shipped as a
> dedicated sub-route `GET/POST/PUT /api/tax/vat` (cleaner than overloading the CIT
> `POST /api/tax` contract), and no `'vat'` RuleSet is seeded yet: the engine runs on
> the reviewed in-code fallback rows via `loadRuleSet`. The `vat-reverse-charge`
> check (11th) fails by design on MESP (67 → fail). 309 tests green (293 + 16 new).
> Full detail in `CHANGELOG.md`; legal matrix in `docs/study-notes/vat-eu.md`.

- **Study:** EU VAT Directive 2006/112/EC (Art. 138 intra-EU exemption; Art. 146 export
  exemption; Art. 196 reverse charge for **services** — goods move via Art. 138 +
  intra-Community acquisition at destination); CIVA arts. 6/14; domestic reverse charge
  art. 2(1) and RITI (DL 290/92) — exact articles `to-verify`. Litmus: hand-derive the
  journal entries for all four regimes unaided.
- **Implementation:** `src/lib/tax/vat/{types,rules,engine}.ts` — `resolveVatRegime`,
  `determineVat`, `validateVatFormat` (real VIES out of scope, stub behind an interface).
  Rates as data: PT 23 % ✓, DE 19 % ✓; ES 21 % / FR 20 % `to-verify` against EC TEDB.
  API: extend `src/app/api/tax/route.ts`. Compliance check `vat-reverse-charge`.
- **Tests:** 7 scenarios (PT→PT 23 %; PT→ES with VAT ID 0 % RC; PT→ES without 23 %;
  PT→US export 0 %; ES→DE RC; unknown pair → `unmodelled`; adversarial: revoked VAT ID
  mid-stream flips the regime).
- **Deliverables:** engine + tests · route · check · notes `docs/study-notes/vat-eu.md`.
- **Model allocation:** **K3** writes the engine kernel (`resolveVatRegime`,
  `determineVat`) — cross-statute legal reasoning Directive/CIVA/RITI, where a wrong
  article costs more than the tokens saved — and runs the adversarial review of the 7
  scenarios. **K2.6** expands: API route, per-country VAT format validation, and multiplies
  the tests from K3's canonical scenarios.

### 5.3 Phase 2 — IFRS 15 + TP documentation (≈1 week) · P2 · K3:K2.6 = 30:70 — ✅ DELIVERED 2026-07-21

> **As-built record:** delivered as planned. The revenue-recognition engine is
> a pure function set (`allocateTransactionPrice`, `recognizeRevenue`,
> `recognizeContractRevenue`) with exact-cent closure verified by 13 tests.
> Variable consideration is constrained at inception and trued-up when actual
> amounts are supplied. SSP allocation puts the residual cent on the largest
> obligation; straight-line recognition puts the monthly residual in the last
> month. The Meridian template pack now carries a `transferPricingPolicy`
> (`MSUB>MERID` 30 % cost-plus, tagged `to-verify`), persisted to the `Setting`
> table on seed. TP documentation builders produce master-file and local-file
> JSON. 336 tests green (309 + 27 new). Full detail in `CHANGELOG.md`;
> design notes in `docs/study-notes/ifrs15-tp.md`.

- **Study:** IFRS 15 five-step model (12-month supply contracts, FOB point-in-time, rebates
  as variable consideration + constraint); OECD TP Guidelines ch. V; CIRC art. 63.
  Litmus: allocate a 3-obligation contract by SSP and sketch the schedule on paper.
- **Implementation:** `src/lib/finance/revenue-recognition.ts` (pure) — `PerformanceObligation`,
  `RevenueContract`, `RecognitionEvent` (immutable, persisted via the Phase 0 `AuditEvent`);
  `allocateTransactionPrice` (SSP-proportional, `round2`), `recognizeRevenue`,
  `applyVariableConsideration` (true-ups). `src/lib/finance/tp-documentation.ts` —
  master/local file JSON; TP policy in the template pack (MSUB→MERID 30 % cost-plus,
  illustrative, `to-verify`).
- **Tests:** 12 months → exactly 1/12 and Σ = price to the cent; FOB → 100 % in delivery
  month; rebate → constrained estimate + true-up; SSP rounding → residual cent to the
  largest obligation (documented rule).
- **Deliverables:** 2 modules + tests · TP policy in the pack · notes
  `docs/study-notes/ifrs15-tp.md`.
- **Model allocation:** **K3** on the kernel — SSP allocation + variable-consideration
  constraint, with proof that half-up rounding closes to the cent (edge cases included).
  **K2.6** on `tp-documentation.ts` (master/local file JSON), the pack policy, and
  multiplying the monthly tests from the canonical ones.

### 5.4 Phase 3 — GDPR retention + SoD matrix (≈1 week) · P3 · K3:K2.6 = 25:75

- **Study:** GDPR arts. 5(1)(e), 17, 30, 44–49; SAP ILM and GRC SoD. Litmus: state, for
  each data category, its retention clock start and legal basis.
- **Implementation:** `src/lib/compliance/data-retention.ts` (RuleSet `domain: 'retention'`)
  — default policies: PT docs 10 y ✓ (CIRC art. 123(4); transport docs 2 y); ES 6 y ✓
  (Cód. Comercio art. 30); DE books 10 y ✓ but **invoices 8 y since 01.01.2025 (BEG IV)**;
  PII PT 4 / ES 5 / DE 3 y — *guidance only*, tagged `assumption`.
  `checkRetentionCompliance`, `anonymizeRecord` (manual in v1).
  `src/lib/compliance/sod-matrix.ts` (RuleSet `domain: 'sod'`) — matrix seeded as data
  (HIGH: manage supplier × approve payment; import TB × approve consolidation.
  MEDIUM: edit entity × run consolidation; manage FX × run consolidation).
  `detectSoDConflicts` uses the Phase 0 actor binding. `FUNCTION_ROLE` map in
  `src/lib/auth/policy.ts`.
- **Checks:** `data-retention`, `sod-conflicts` (100 − 25/HIGH − 10/MEDIUM, floor 0).
- **Deliverables:** 2 modules + tests · 2 checks · FUNCTION_ROLE map · notes
  `docs/study-notes/gdpr-sod.md`.
- **Model allocation:** **K3** models the SoD conflict matrix and `detectSoDConflicts` —
  a constraint-satisfaction problem ("same person prepared and approved"). **K2.6** seeds
  the retention policies into the RuleSet, writes the checks and `anonymizeRecord`.

### 5.5 Phase 4 — Customs, Incoterms & export documentation (≈1 week) · P3 · K3:K2.6 = 10:90

- **Study:** Incoterms® 2020 (EXW/FCA/CIF/DDP); SAD key fields; EUR.1 vs Form A; VIES,
  ECS/ICS2; UCC (Reg. 952/2013); TARIC. Litmus: fill a SAD skeleton for one PT→US shipment.
- **Implementation:** `src/lib/operations/customs.ts` — `buildExportDeclaration`
  (intra-EU → no SAD, VIES flag; extra-EU → SAD with HS from `Product.hsCode`, Incoterm =
  entity default else FCA (EU) / CIF (extra-EU)); **blocked-party screening** via RuleSet
  `domain: 'customs'` — a hit blocks the declaration and writes an `AuditEvent`. Pass-through
  `incoterm?` on `ICSaleFlow` — **zero change to elimination math**.
  HS defaults (6-digit ✓ verified; confirm 8-digit CN/TARIC before real filing):
  stoneware 6912.00, porcelain 6911.10, cutlery 8211/8215, glassware 7013.
- **Check:** `customs-documentation` (% of products with hsCode + defaultIncoterm at
  entities with extra-EU sales).
- **Tests:** PT→US → SAD, 6912.00, CIF, no preferential origin; PT→ES → no SAD;
  PT→PT → domestic; blocked party → refused + audit event; unknown HS →
  `unclassified`, never guessed.
- **Deliverables:** module + tests · HS/Incoterm data in the pack · check · notes
  `docs/study-notes/customs-incoterms.md`.
- **Model allocation:** **K2.6 ~95%** — direct HS→SAD mapping, Incoterm defaults, document
  structures (if-then rules over lookup data). **K3** only reviews the blocked-party
  screening logic (security/compliance sensitive).

## 6. Sequencing & gates

```
Stage A (P0: LOW.4 → LOW.3) ──► Phase 0 ✅ ──► Phase 1 (VAT) ✅ ──► Phase 3 (GDPR/SoD) ─┐
                                              ──► Phase 2 (IFRS 15) ─► Phase 4 (customs) ◄┘
COGS-MARGIN with the multi-entity milestone · FX polish & multi-tenancy by trigger only
```

- After **every** phase: `npm test` (288 + new) green · `npx eslint .` 0 errors ·
  `npm run build` clean · golden values unchanged · repo docs updated.

## 7. Model allocation strategy (K3 / K2.6)

**Goal:** maximize quality and minimize token cost by using each model where it shines.

### Golden rules

- **K3 (deep reasoning, high cost):** only when **absolute logical precision** or
  **multi-level legal reasoning** is critical, and the error costs more in rework than the
  tokens spent. Fiscal kernels, rounding proofs, adversarial review.
- **K2.6 (speed, low cost, long context):** everything that is **architectural pattern,
  repetitive, or low logical risk** — foundations, API routes, seeds, pattern-based tests,
  documentation, direct mappings.

### Quick decision heuristics

| Situation                                      | Model | Why                                                                           |
| ---------------------------------------------- | ----- | ----------------------------------------------------------------------------- |
| "If this is wrong, the 288 tests break"        | K3    | Cost of error > cost of tokens                                                |
| "Requires citing statutes and cross-inference" | K3    | K2.6 may hallucinate articles (the plan already fixed a wrong "CIVA art. 27") |
| "It's an if-then over lookup data"             | K2.6  | Direct mapping rule                                                           |
| "I need a mathematical rounding proof"         | K3    | K2.6 may miss half-up edge cases                                              |
| "Write N tests following the same pattern"     | K2.6  | Repetitive, clear pattern                                                     |
| "Review logical conflicts across phases"       | K3    | Long context + deep reasoning                                                 |
| "Document what was done"                       | K2.6  | Code → text synthesis                                                         |

### Interaction pattern (maximum economy)

1. **K3 generates the "kernel"** (rule engine, core function) → ~10–15K tokens
2. **K2.6 expands** (tests, API, docs, seed) from the kernel → ~5–8K tokens
3. **K3 validates** (short adversarial review) → ~3–5K tokens
4. **K2.6 applies fixes** → ~2–3K tokens

**Canonical-tests pattern:** K3 writes 3 "canonical" tests + explains the pattern; K2.6
multiplies. Do **not** ask K3 to write dozens of repetitive tests.

### Estimated cost summary

| Model | Estimated tokens | Usage                                                            |
| ----- | ---------------- | ---------------------------------------------------------------- |
| K3    | ~25–35K          | Fiscal kernels, adversarial review (~5–8K/phase), rounding logic |
| K2.6  | ~60–80K          | Foundations, tests, docs, API, customs, maintenance (Stage A)    |

**K3:K2.6 ratio:** ~1:2.5 in tokens, but ~1:1 in delivered value — K3 prevents legal
rework. **False-economy risk:** using K2.6 on the VAT engine may produce wrong articles or
crossed regimes; the cost of debugging + fixing + re-running the 288 tests far exceeds the
tokens "saved".

## 8. Risk register (top)

| #   | Trigger                     | Predicted failure                                   | Counter                                                           |
| --- | --------------------------- | --------------------------------------------------- | ----------------------------------------------------------------- |
| ★★★ | New fiscal module starts    | Over-architecting the "ideal" engine for weeks      | 30-minute rule: runnable artifact for ONE jurisdiction first      |
| ★★★ | Encoding rates/rules        | Rules as embedded ifs; wrong rate from a blog       | RuleSet with `legalBasis` + `confidence`; adversarial review pass |
| ★★☆ | Multiple date fields appear | One timestamp serves VAT, recognition and retention | Each module declares its driving date                             |
| ★★☆ | Stateful recognition        | Mutated balances, lost history                      | Append-only events; state derived by replay                       |
| ★☆☆ | Demo compliance dashboard   | All checks always pass → demo looks fake            | One deliberate failing case seeded in Phase 0                     |

## 9. Deliverables summary

| Phase | New files                                                       | Compliance checks                 | Tests                         | Schema                                                                        |
| ----- | --------------------------------------------------------------- | --------------------------------- | ----------------------------- | ----------------------------------------------------------------------------- |
| 0 ✅   | `audit/log.ts`, `rules.ts`                                      | —                                 | `log.test.ts`                 | `vatNumber`, `incoterm`, `hsCode`, `countryOfOrigin`, `AuditEvent`, `RuleSet` |
| 1 ✅   | `tax/vat/{types,rules,engine}.ts`, `api/tax/vat/route.ts`       | `vat-reverse-charge`              | `engine.test.ts` (16)         | —                                                                             |
| 2 ✅   | `finance/revenue-recognition.ts`, `finance/tp-documentation.ts` | —                                 | `revenue-recognition.test.ts`, `tp-documentation.test.ts` | `transferPricingPolicy` in `CompanyPack` |
| 3     | `compliance/data-retention.ts`, `compliance/sod-matrix.ts`      | `data-retention`, `sod-conflicts` | 2 test files                  | —                                                                             |
| 4     | `operations/customs.ts`                                         | `customs-documentation`           | `customs.test.ts`             | —                                                                             |

## 10. Legal verification status (summary of §13 of the original plan)

Checked against primary/official sources on 2026-07-17. **Key corrections:** the citation
"CIVA art. 27 = reverse charge" was wrong (correct: CIVA art. 2(1) + RITI DL 290/92);
Directive Art. 196 covers **services**, not goods; DE invoice retention became **8 years
from 01.01.2025**. **To verify at implementation time:** ES/FR rates (confirm EC TEDB),
exact RITI articles, Arts. 262–271 range (recapitulative statement), 8-digit CN/TARIC
subheadings, PII retention periods (guidance only). The RuleSet `confidence` column exists
exactly for this.
