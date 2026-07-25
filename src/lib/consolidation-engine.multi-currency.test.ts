import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { getCompanyPack, seedCompanyPack } from '@/lib/company-packs';
import { runConsolidation } from '@/lib/consolidation-engine';

// ============================================================
// MULTI-CURRENCY CASH LEDGER — ENGINE INTEGRATION
//
// MMULT (PT/EUR functional) holds three cash balances in EUR, USD and GBP.
// The engine must translate each AST-001 row at its own currency's closing
// rate, sum them into the EUR cash line, and keep the EUR-functional entity
// free of any CTA.
//
//   EUR 100,000
//   USD 108,200 / 1.0820 = 100,000 EUR
//   GBP  85,710 / 0.8571 = 100,000 EUR
//   Expected cash = 300,000 EUR
// ============================================================

const seed = () => seedCompanyPack(db, getCompanyPack('template')!, { reset: true });

describe('runConsolidation with multi-currency cash rows (MMULT)', () => {
  beforeAll(async () => {
    await seed();
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it('translates each cash row at its own currency rate and sums to EUR cash', async () => {
    const result = await runConsolidation({
      period: '2024-12',
      entityCodes: ['MMULT'],
      scenarioType: 'base',
    });

    const mmult = result.entityBreakdown.find((e) => e.entityCode === 'MMULT');
    expect(mmult).toBeDefined();
    expect(mmult!.localCurrency).toBe('EUR');

    // Cash = EUR + USD/1.082 + GBP/0.8571 ≈ 300,000
    expect(mmult!.balanceSheet.cash).toBeCloseTo(300_000, 2);

    // No CTA for an EUR-functional entity translated row-by-row.
    expect(mmult!.balanceSheet.cta).toBe(0);

    // The entity book must still reconcile.
    expect(Math.abs(mmult!.balanceSheet.balanceCheck)).toBeLessThan(0.01);
    expect(result.status).toBe('completed');
  });

  it('does not change the group result when MMULT is not selected', async () => {
    const result = await runConsolidation({
      period: '2024-12',
      entityCodes: ['MERID', 'MSUB', 'MUSA'],
      scenarioType: 'base',
    });

    // Existing golden values for the three original entities must be untouched.
    // MERID cash 500,000 + MSUB cash 750,000 + MUSA cash 1,200,000 / 1.0820
    expect(result.balanceSheet.cash).toBeCloseTo(500_000 + 750_000 + 1_200_000 / 1.082, 2);
    expect(result.balanceSheet.cta).toBeCloseTo(54_095.61, 1);
    expect(result.status).toBe('completed');
  });
});
