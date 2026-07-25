// ============================================================
// VAT MODULE — types (Phase 1, international program, plan_EN.md §5.2)
//
// Cross-border VAT determination for the group's transaction flows. The module
// answers one question: for a supply from entity A to entity B, which VAT
// regime applies and how much VAT does the SELLER charge?
//
// Design rules (plan_EN.md §5): policy as data (rules.ts / RuleSet 'vat'),
// every rule carries provenance (legalBasis + confidence), facts at the
// transaction line, unknowns resolve to 'unmodelled' — never guessed.
// ============================================================

/** Provenance grade of a rule, mirroring the RuleSet contract (src/lib/rules.ts). */
export type VatConfidence = 'verified' | 'assumption' | 'to-verify';

// ------------------------------------------------------------
// Rule rows — the JSON payload of the RuleSet 'vat' domain.
// A single array carries both kinds; `kind` discriminates.
// ------------------------------------------------------------

export interface VatRateRule {
  kind: 'rate';
  countryCode: string;       // ISO-3166 alpha-2
  standardRate: number;      // fraction, e.g. 0.23
  legalBasis: string;
  confidence: VatConfidence;
}

export interface VatFormatRule {
  kind: 'format';
  countryCode: string;
  /** Regex source; anchored by the engine when compiled. */
  pattern: string;
  example: string;
  legalBasis: string;
  confidence: VatConfidence;
}

export type VatRuleSetRow = VatRateRule | VatFormatRule;

// ------------------------------------------------------------
// Transaction facts (driving date is the tax point of the supply;
// this module only needs the country pair + VAT IDs + supply type).
// ------------------------------------------------------------

export interface VatTransaction {
  sellerCountry: string;     // ISO-3166 alpha-2
  buyerCountry: string;
  supplyType: 'goods' | 'services';
  /** Net amount in EUR (full units, pre-VAT). */
  amountNet: number;
  sellerVatNumber?: string;
  buyerVatNumber?: string;   // absent = buyer not VAT-registered (B2C / private)
}

/** VIES lookup result. Real VIES is out of scope (stubbed behind ViesClient). */
export type ViesStatus = 'valid' | 'invalid' | 'unavailable';

export interface ViesClient {
  verify(countryCode: string, vatNumber: string): ViesStatus;
}

export type VatRegime =
  | 'domestic'                 // same country: seller charges its standard rate
  | 'intra-eu-reverse-charge'  // EU→EU B2B: 0% at seller; buyer self-accounts
  | 'intra-eu-taxed'           // EU→EU without buyer VAT ID: seller charges own rate
  | 'export'                   // EU→non-EU: 0% (exemption with credit)
  | 'import'                   // non-EU→EU: outside the seller's VAT scope
  | 'unmodelled';              // unknown pair/rate — never guessed

export interface VatDetermination {
  regime: VatRegime;
  sellerCountry: string;
  buyerCountry: string;
  /** Rate the seller applies to amountNet (fraction). 0 for exempt/out-of-scope. */
  rateApplied: number;
  /** round2(amountNet × rateApplied). 0 for exempt/out-of-scope/unmodelled. */
  vatAmount: number;
  /** Whether the seller's invoice carries VAT. */
  sellerChargesVat: boolean;
  /** Whether the BUYER self-accounts the VAT (reverse charge / intra-EU acquisition). */
  reverseCharge: boolean;
  legalBasis: string[];
  /** Weakest confidence across the rules that drove this determination. */
  confidence: VatConfidence;
  notes: string[];
}
