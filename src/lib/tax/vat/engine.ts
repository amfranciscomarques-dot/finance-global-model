// ============================================================
// VAT MODULE — engine (Phase 1, plan_EN.md §5.2)
//
// Dumb interpreter over the 'vat' rule rows (rules.ts / RuleSet). The legal
// matrix it encodes, hand-derived before coding (docs/study-notes/vat-eu.md):
//
//   goods, PT→PT        domestic 23%        CIVA art. 18.º
//   goods, PT→ES (B2B)  0% + acq. at dest.  Dir. 2006/112/EC art. 138; RITI
//   goods, PT→ES (B2C)  PT 23% at origin    simplification — no OSS/thresholds
//   services, EU→EU B2B 0% + RC at dest.    art. 44 + art. 196
//   goods, PT→US        0% export           art. 146; CIVA art. 14.º
//   non-EU→EU           import — outside the seller's scope
//   unknown pair        unmodelled — never guessed
//
// Real VIES is out of scope: verification sits behind the ViesClient
// interface; the default stub validates FORMAT only (a well-formed ID is not
// proof of registration — that is why the adversarial revoked-ID scenario can
// flip a regime mid-stream).
// ============================================================

import { round2 } from '@/lib/finance/money';
import { EU_MEMBER_STATES, VAT_RULES } from './rules';
import type {
  VatDetermination,
  VatFormatRule,
  VatRateRule,
  VatRegime,
  VatRuleSetRow,
  VatTransaction,
  ViesClient,
  ViesStatus,
} from './types';

// ------------------------------------------------------------
// Rule accessors
// ------------------------------------------------------------

export function vatRateRule(rules: VatRuleSetRow[], countryCode: string): VatRateRule | undefined {
  return rules.find(
    (r): r is VatRateRule => r.kind === 'rate' && r.countryCode === countryCode.toUpperCase(),
  );
}

export function vatFormatRule(rules: VatRuleSetRow[], countryCode: string): VatFormatRule | undefined {
  return rules.find(
    (r): r is VatFormatRule => r.kind === 'format' && r.countryCode === countryCode.toUpperCase(),
  );
}

/**
 * Format-level VAT-ID validation. Returns valid=false with an explicit reason
 * for a malformed ID, and valid=false + 'no-format-rule' for a country whose
 * format is not modelled (the caller decides how conservative to be).
 */
export function validateVatFormat(
  countryCode: string,
  vatNumber: string,
  rules: VatRuleSetRow[] = VAT_RULES,
): { valid: boolean; reason: string } {
  const cc = countryCode.toUpperCase();
  const rule = vatFormatRule(rules, cc);
  if (!rule) return { valid: false, reason: `no-format-rule:${cc}` };
  const normalized = vatNumber.trim().toUpperCase().replace(/\s+/g, '');
  const re = new RegExp(`^${rule.pattern}$`);
  return re.test(normalized)
    ? { valid: true, reason: 'ok' }
    : { valid: false, reason: `malformed:${cc} (expected e.g. ${rule.example})` };
}

/** Default VIES stub: format-only. 'unavailable' when no format rule exists. */
export function createFormatOnlyViesClient(rules: VatRuleSetRow[] = VAT_RULES): ViesClient {
  return {
    verify(countryCode: string, vatNumber: string): ViesStatus {
      const rule = vatFormatRule(rules, countryCode.toUpperCase());
      if (!rule) return 'unavailable';
      return validateVatFormat(countryCode, vatNumber, rules).valid ? 'valid' : 'invalid';
    },
  };
}

// ------------------------------------------------------------
// Engine
// ------------------------------------------------------------

const INTRA_EU_GOODS_BASIS =
  'Directive 2006/112/EC art. 138 (exempt intra-Community supply of goods); RITI (DL 290/92) — acquisition self-accounted at destination';
const INTRA_EU_SERVICES_BASIS =
  'Directive 2006/112/EC art. 44 (B2B place of supply = customer) + art. 196 (reverse charge)';
const EXPORT_GOODS_BASIS =
  'Directive 2006/112/EC art. 146 (export exemption with credit); CIVA art. 14.º';

/**
 * Resolve the regime for a transaction. Pure function of the country pair, the
 * buyer's verification status and EU membership — no rates involved.
 */
export function resolveVatRegime(
  tx: VatTransaction,
  rules: VatRuleSetRow[] = VAT_RULES,
  vies: ViesClient = createFormatOnlyViesClient(rules),
): VatRegime {
  const seller = tx.sellerCountry.toUpperCase();
  const buyer = tx.buyerCountry.toUpperCase();
  const sellerEU = EU_MEMBER_STATES.has(seller);
  const buyerEU = EU_MEMBER_STATES.has(buyer);

  if (seller === buyer) return vatRateRule(rules, seller) ? 'domestic' : 'unmodelled';
  if (!sellerEU && !buyerEU) return 'unmodelled';
  if (!sellerEU) return 'import';
  if (!buyerEU) return 'export';

  // EU → EU, different member states.
  if (tx.buyerVatNumber && vies.verify(buyer, tx.buyerVatNumber) === 'valid') {
    return 'intra-eu-reverse-charge';
  }
  return 'intra-eu-taxed';
}

/**
 * Full determination: regime + rate + amount + provenance. The buyer
 * qualifies for the intra-EU reverse charge ONLY with a VIES-valid VAT ID —
 * a missing, malformed or revoked ID flips the supply back to taxed-at-origin.
 */
export function determineVat(
  tx: VatTransaction,
  rules: VatRuleSetRow[] = VAT_RULES,
  vies: ViesClient = createFormatOnlyViesClient(rules),
): VatDetermination {
  const seller = tx.sellerCountry.toUpperCase();
  const buyer = tx.buyerCountry.toUpperCase();
  const regime = resolveVatRegime(tx, rules, vies);
  const sellerRate = vatRateRule(rules, seller);

  const base: Omit<VatDetermination, 'regime' | 'rateApplied' | 'vatAmount' | 'sellerChargesVat' | 'reverseCharge'> = {
    sellerCountry: seller,
    buyerCountry: buyer,
    legalBasis: [],
    confidence: 'verified',
    notes: [],
  };

  const zero = (reg: VatRegime, reverseCharge: boolean, extra: Partial<typeof base> = {}): VatDetermination => ({
    ...base,
    ...extra,
    regime: reg,
    rateApplied: 0,
    vatAmount: 0,
    sellerChargesVat: false,
    reverseCharge,
  });

  const taxed = (reg: VatRegime, rate: VatRateRule, extraNotes: string[] = []): VatDetermination => ({
    ...base,
    regime: reg,
    rateApplied: rate.standardRate,
    vatAmount: round2(tx.amountNet * rate.standardRate),
    sellerChargesVat: true,
    reverseCharge: false,
    legalBasis: [rate.legalBasis],
    confidence: rate.confidence,
    notes: extraNotes,
  });

  switch (regime) {
    case 'domestic':
      return taxed('domestic', sellerRate!);

    case 'intra-eu-reverse-charge':
      return zero('intra-eu-reverse-charge', true, {
        legalBasis: [tx.supplyType === 'goods' ? INTRA_EU_GOODS_BASIS : INTRA_EU_SERVICES_BASIS],
        confidence: tx.supplyType === 'goods' ? 'verified' : 'to-verify',
        notes: [
          tx.supplyType === 'goods'
            ? 'Seller invoices 0% (art. 138); buyer self-accounts the intra-Community acquisition at its own rate.'
            : 'Seller invoices 0% (art. 44); buyer reverse-charges at its own rate (art. 196).',
        ],
      });

    case 'intra-eu-taxed': {
      if (!sellerRate) return zero('unmodelled', false, { notes: [`No standard-rate rule for ${seller}.`] });
      const why = !tx.buyerVatNumber
        ? 'buyer not VAT-registered (B2C)'
        : 'buyer VAT ID failed verification (malformed, revoked, or VIES unavailable)';
      return taxed('intra-eu-taxed', sellerRate, [
        `Intra-EU supply taxed at origin: ${why}.`,
        'Simplification: distance-selling thresholds / OSS not modelled.',
      ]);
    }

    case 'export':
      return zero('export', false, {
        legalBasis: [EXPORT_GOODS_BASIS],
        notes: [
          tx.supplyType === 'goods'
            ? 'Export outside the EU: 0% with input-VAT credit, proof of exit required.'
            : 'Services to a non-EU customer: outside the scope of EU VAT at the seller.',
        ],
      });

    case 'import':
      return zero('import', tx.supplyType === 'services', {
        legalBasis: [
          tx.supplyType === 'goods'
            ? 'Import of goods: VAT due at customs at destination — outside the seller’s invoicing scope.'
            : 'Directive 2006/112/EC art. 44 + art. 196 — services reverse-charged by the EU customer.',
        ],
        confidence: tx.supplyType === 'goods' ? 'verified' : 'to-verify',
      });

    case 'unmodelled':
    default:
      return zero('unmodelled', false, {
        notes: [`Country pair ${seller}→${buyer} not modelled — no VAT computed (never guessed).`],
      });
  }
}
