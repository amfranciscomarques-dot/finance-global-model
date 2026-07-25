import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { loadRuleSet } from '@/lib/rules';
import { determineVat, validateVatFormat, VAT_RULES } from '@/lib/tax';
import type { VatRuleSetRow } from '@/lib/tax';

// ============================================================
// VAT — cross-border VAT determination (Phase 1, plan_EN.md §5.2)
//   GET  /api/tax/vat            rules in force (rates + formats) and their source
//   POST /api/tax/vat  { sellerCountry, buyerCountry, supplyType, amountNet, ... }
//                      determine the regime, rate and VAT amount for a supply
//
// Rules come from the active RuleSet 'vat' version when seeded, otherwise the
// reviewed in-code fallback (src/lib/tax/vat/rules.ts) — the engine is a dumb
// interpreter either way.
// ============================================================

export async function GET() {
  const { rows, source, version } = await loadRuleSet<VatRuleSetRow>(db, 'vat', VAT_RULES);
  return NextResponse.json({
    source,
    version,
    rates: rows.filter((r) => r.kind === 'rate'),
    formats: rows.filter((r) => r.kind === 'format'),
  });
}

const schema = z.object({
  sellerCountry: z.string().length(2),
  buyerCountry: z.string().length(2),
  supplyType: z.enum(['goods', 'services']),
  amountNet: z.number().nonnegative(),
  sellerVatNumber: z.string().optional(),
  buyerVatNumber: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const input = schema.parse(body);
    const { rows, source, version } = await loadRuleSet<VatRuleSetRow>(db, 'vat', VAT_RULES);
    const result = determineVat(input, rows);
    return NextResponse.json({ rulesSource: source, rulesVersion: version, result });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation failed', details: error.issues }, { status: 400 });
    }
    console.error('Error determining VAT:', error);
    return NextResponse.json({ error: 'Failed to determine VAT' }, { status: 500 });
  }
}

// Format-only VAT-ID validation, exposed for the compliance UI / demos.
const validateSchema = z.object({
  countryCode: z.string().length(2),
  vatNumber: z.string().min(1),
});

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const input = validateSchema.parse(body);
    const { rows } = await loadRuleSet<VatRuleSetRow>(db, 'vat', VAT_RULES);
    return NextResponse.json({ result: validateVatFormat(input.countryCode, input.vatNumber, rows) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation failed', details: error.issues }, { status: 400 });
    }
    console.error('Error validating VAT ID:', error);
    return NextResponse.json({ error: 'Failed to validate VAT ID' }, { status: 500 });
  }
}
