import { describe, expect, it } from 'vitest';
import {
  createFormatOnlyViesClient,
  determineVat,
  resolveVatRegime,
  validateVatFormat,
} from './engine';
import { VAT_RULES } from './rules';
import type { VatTransaction, ViesClient } from './types';

// ============================================================
// Phase 1 — International VAT engine. The 7 canonical scenarios from
// plan_EN.md §5.2, each hand-derived in docs/study-notes/vat-eu.md.
// Pure engine tests (no DB): the RuleSet loader is covered by Phase 0's
// rules.test.ts; here the in-code fallback rows are passed explicitly.
// ============================================================

const PT = 'PT501234567'; // MERID — format-valid
const ES = 'ESB12345678'; // format-valid ES ID
const DE = 'DE123456789';

describe('determineVat — the 7 canonical scenarios', () => {
  it('1) PT→PT domestic goods: seller charges the PT standard rate (23%)', () => {
    const tx: VatTransaction = { sellerCountry: 'PT', buyerCountry: 'PT', supplyType: 'goods', amountNet: 10_000 };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('domestic');
    expect(d.rateApplied).toBe(0.23);
    expect(d.vatAmount).toBe(2_300);
    expect(d.sellerChargesVat).toBe(true);
    expect(d.reverseCharge).toBe(false);
    expect(d.confidence).toBe('verified');
  });

  it('2) PT→ES goods with a valid buyer VAT ID: 0%, intra-Community acquisition at destination', () => {
    const tx: VatTransaction = {
      sellerCountry: 'PT', buyerCountry: 'ES', supplyType: 'goods',
      amountNet: 10_000, sellerVatNumber: PT, buyerVatNumber: ES,
    };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('intra-eu-reverse-charge');
    expect(d.rateApplied).toBe(0);
    expect(d.vatAmount).toBe(0);
    expect(d.sellerChargesVat).toBe(false);
    expect(d.reverseCharge).toBe(true);
    expect(d.legalBasis.join(' ')).toContain('art. 138');
  });

  it('3) PT→ES goods WITHOUT a buyer VAT ID: taxed at origin at 23%', () => {
    const tx: VatTransaction = { sellerCountry: 'PT', buyerCountry: 'ES', supplyType: 'goods', amountNet: 10_000 };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('intra-eu-taxed');
    expect(d.rateApplied).toBe(0.23);
    expect(d.vatAmount).toBe(2_300);
    expect(d.reverseCharge).toBe(false);
    expect(d.notes.join(' ')).toContain('B2C');
  });

  it('4) PT→US goods: export, 0% (art. 146), no reverse charge', () => {
    const tx: VatTransaction = { sellerCountry: 'PT', buyerCountry: 'US', supplyType: 'goods', amountNet: 10_000 };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('export');
    expect(d.rateApplied).toBe(0);
    expect(d.vatAmount).toBe(0);
    expect(d.sellerChargesVat).toBe(false);
    expect(d.reverseCharge).toBe(false);
    expect(d.legalBasis.join(' ')).toContain('art. 146');
  });

  it('5) ES→DE goods with a valid buyer VAT ID: 0%, reverse charge at destination', () => {
    const tx: VatTransaction = {
      sellerCountry: 'ES', buyerCountry: 'DE', supplyType: 'goods',
      amountNet: 10_000, sellerVatNumber: ES, buyerVatNumber: DE,
    };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('intra-eu-reverse-charge');
    expect(d.vatAmount).toBe(0);
    expect(d.reverseCharge).toBe(true);
  });

  it('6) unknown country pair: unmodelled — no VAT, never guessed', () => {
    const tx: VatTransaction = { sellerCountry: 'JP', buyerCountry: 'BR', supplyType: 'goods', amountNet: 10_000 };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('unmodelled');
    expect(d.rateApplied).toBe(0);
    expect(d.vatAmount).toBe(0);
    expect(d.notes.join(' ')).toContain('not modelled');
  });

  it('7) adversarial: buyer VAT ID revoked mid-stream flips 0% RC → taxed at origin', () => {
    const tx: VatTransaction = {
      sellerCountry: 'PT', buyerCountry: 'ES', supplyType: 'goods',
      amountNet: 10_000, sellerVatNumber: PT, buyerVatNumber: ES,
    };

    // Before revocation: format stub validates → exemption applies.
    expect(determineVat(tx, VAT_RULES).regime).toBe('intra-eu-reverse-charge');

    // VIES reports the ID as no longer valid → the exemption condition fails
    // and the SAME transaction is taxed at origin (23%).
    const revokedVies: ViesClient = { verify: () => 'invalid' };
    const after = determineVat(tx, VAT_RULES, revokedVies);
    expect(after.regime).toBe('intra-eu-taxed');
    expect(after.rateApplied).toBe(0.23);
    expect(after.vatAmount).toBe(2_300);
    expect(after.reverseCharge).toBe(false);
  });
});

describe('determineVat — supporting regimes', () => {
  it('services EU→EU B2B use art. 44/196 (not art. 138) and are tagged to-verify', () => {
    const tx: VatTransaction = {
      sellerCountry: 'PT', buyerCountry: 'ES', supplyType: 'services',
      amountNet: 5_000, buyerVatNumber: ES,
    };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('intra-eu-reverse-charge');
    expect(d.legalBasis.join(' ')).toContain('art. 196');
    expect(d.confidence).toBe('to-verify');
  });

  it('non-EU→EU goods are an import: outside the seller’s scope, VAT at customs', () => {
    const tx: VatTransaction = { sellerCountry: 'US', buyerCountry: 'PT', supplyType: 'goods', amountNet: 10_000 };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('import');
    expect(d.sellerChargesVat).toBe(false);
    expect(d.reverseCharge).toBe(false);
  });

  it('non-EU→EU services reverse-charge the EU customer (art. 196)', () => {
    const tx: VatTransaction = { sellerCountry: 'US', buyerCountry: 'PT', supplyType: 'services', amountNet: 10_000 };
    const d = determineVat(tx, VAT_RULES);

    expect(d.regime).toBe('import');
    expect(d.reverseCharge).toBe(true);
  });

  it('an EU country without a rate rule resolves domestic sales to unmodelled', () => {
    const tx: VatTransaction = { sellerCountry: 'NL', buyerCountry: 'NL', supplyType: 'goods', amountNet: 10_000 };
    expect(resolveVatRegime(tx, VAT_RULES)).toBe('unmodelled');
  });

  it('vatAmount is rounded half-up to the cent', () => {
    const tx: VatTransaction = { sellerCountry: 'PT', buyerCountry: 'PT', supplyType: 'goods', amountNet: 100.005 };
    // 100.005 × 0.23 = 23.00115 → 23.00 (below the half-cent); use a true
    // half-cent case instead: 0.025 × 0.23 = 0.00575 → 0.01.
    expect(determineVat(tx, VAT_RULES).vatAmount).toBe(23.0);
    expect(determineVat({ ...tx, amountNet: 0.025 }, VAT_RULES).vatAmount).toBe(0.01);
  });
});

describe('validateVatFormat', () => {
  it('accepts well-formed IDs (case/space-insensitive)', () => {
    expect(validateVatFormat('PT', 'PT501234567', VAT_RULES)).toEqual({ valid: true, reason: 'ok' });
    expect(validateVatFormat('pt', ' pt 501234567 ', VAT_RULES).valid).toBe(true);
    expect(validateVatFormat('DE', 'DE123456789', VAT_RULES).valid).toBe(true);
    expect(validateVatFormat('FR', 'FR12345678901', VAT_RULES).valid).toBe(true);
    expect(validateVatFormat('ES', 'ESB12345678', VAT_RULES).valid).toBe(true);
  });

  it('rejects malformed IDs with the expected example in the reason', () => {
    const r = validateVatFormat('PT', 'PT12345', VAT_RULES);
    expect(r.valid).toBe(false);
    expect(r.reason).toContain('PT501234567');
  });

  it('reports countries with no format rule instead of guessing', () => {
    expect(validateVatFormat('US', 'US 12-3456789', VAT_RULES).reason).toBe('no-format-rule:US');
  });

  it('the format-only VIES stub maps missing rules to unavailable', () => {
    const vies = createFormatOnlyViesClient(VAT_RULES);
    expect(vies.verify('PT', 'PT501234567')).toBe('valid');
    expect(vies.verify('PT', 'PT0')).toBe('invalid');
    expect(vies.verify('US', 'US 12-3456789')).toBe('unavailable');
  });
});
