// ============================================================
// VAT MODULE — rules as data (Phase 1, plan_EN.md §5.2)
//
// The in-code fallback policy for the RuleSet 'vat' domain: standard rates and
// VAT-ID formats. Engines stay dumb; every row carries legalBasis + confidence
// so an unverified rate is visible in the output instead of silently wrong.
//
// Verification status (plan_EN.md §10): PT 23% and DE 19% verified against
// primary sources on 2026-07-17; ES 21% / FR 20% are to-verify against the EC
// TEDB before any real filing. Format patterns are format-only checks — they
// do NOT prove the ID exists or is active (that is VIES, stubbed).
// ============================================================

import type { VatRuleSetRow } from './types';

/**
 * The 27 EU member states (ISO-3166 alpha-2). Drives the intra-EU vs.
 * extra-EU split. Note: Northern Ireland's XI protocol is not modelled.
 */
export const EU_MEMBER_STATES: ReadonlySet<string> = new Set([
  'AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'EL', 'ES',
  'FI', 'FR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT',
  'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK',
]);

export const VAT_RULES: VatRuleSetRow[] = [
  // --- Standard rates -------------------------------------------------------
  {
    kind: 'rate', countryCode: 'PT', standardRate: 0.23,
    legalBasis: 'CIVA art. 18.º, n.º 1, al. c) — taxa normal 23% (continente)',
    confidence: 'verified',
  },
  {
    kind: 'rate', countryCode: 'ES', standardRate: 0.21,
    legalBasis: 'Ley 37/1992 (LIVA) art. 91 — tipo general 21%',
    confidence: 'to-verify', // confirm against EC TEDB before real filing
  },
  {
    kind: 'rate', countryCode: 'DE', standardRate: 0.19,
    legalBasis: 'UStG § 12 Abs. 1 — Regelsteuersatz 19%',
    confidence: 'verified',
  },
  {
    kind: 'rate', countryCode: 'FR', standardRate: 0.20,
    legalBasis: 'CGI art. 278 — taux normal 20%',
    confidence: 'to-verify', // confirm against EC TEDB before real filing
  },

  // --- VAT-ID formats (format check only; existence/activity = VIES) --------
  {
    kind: 'format', countryCode: 'PT', pattern: 'PT\\d{9}', example: 'PT501234567',
    legalBasis: 'AT — estrutura do NIF pessoa coletiva (9 dígitos, prefixo PT em VIES)',
    confidence: 'verified',
  },
  {
    kind: 'format', countryCode: 'ES', pattern: 'ES[A-Z0-9]\\d{7}[A-Z0-9]', example: 'ESB12345678',
    legalBasis: 'AEAT — estructura del NIF-IVA (ES + 9 caracteres)',
    confidence: 'assumption',
  },
  {
    kind: 'format', countryCode: 'DE', pattern: 'DE\\d{9}', example: 'DE123456789',
    legalBasis: 'BZSt — Aufbau der USt-IdNr (DE + 9 Ziffern)',
    confidence: 'verified',
  },
  {
    kind: 'format', countryCode: 'FR', pattern: 'FR[A-Z0-9]{2}\\d{9}', example: 'FR12345678901',
    legalBasis: 'DGFiP — structure du numéro de TVA intracommunautaire (FR + 2 clés + 9 chiffres)',
    confidence: 'verified',
  },
  // The US has no VAT; MUSA's EIN is a federal tax ID, never VAT-validated.
];
