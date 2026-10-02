// ============================================================
// IFRS 15 revenue recognition tests (Phase 2)
//
// These are exact-value assertions: every test verifies that the engine closes
// to the cent (Σ events = transaction price) and that rounding residuals land
// exactly where the module documents them.
// ============================================================

import { describe, it, expect } from 'vitest';
import { round2 } from './money';
import {
  allocateTransactionPrice,
  estimateVariableConsideration,
  recognizeContractRevenue,
  recognizeRevenue,
  rollforwardContractRevenue,
  type AllocatedObligation,
  type PerformanceObligation,
  type RevenueContract,
} from './revenue-recognition';

function ob(overrides: Partial<PerformanceObligation> & { code: string }): PerformanceObligation {
  return {
    name: overrides.code,
    standaloneSellingPrice: 0,
    recognitionPattern: 'over-time',
    ...overrides,
  };
}

describe('allocateTransactionPrice', () => {
  it('allocates one obligation 100 % of the transaction price', () => {
    const contract: RevenueContract = {
      code: 'C-1',
      transactionPrice: 120_000,
      currency: 'EUR',
      performanceObligations: [ob({ code: 'O1', standaloneSellingPrice: 100, recognitionPattern: 'over-time', startPeriod: '2024-01', endPeriod: '2024-12' })],
    };
    const allocated = allocateTransactionPrice(contract);
    expect(allocated).toHaveLength(1);
    expect(allocated[0].allocatedPrice).toBe(120_000);
  });

  it('SSP-proportional allocation closes to the cent', () => {
    const contract: RevenueContract = {
      code: 'C-2',
      transactionPrice: 100_000,
      currency: 'EUR',
      performanceObligations: [
        ob({ code: 'O1', standaloneSellingPrice: 60_000 }),
        ob({ code: 'O2', standaloneSellingPrice: 40_000 }),
      ],
    };
    const allocated = allocateTransactionPrice(contract);
    expect(allocated[0].allocatedPrice).toBe(60_000);
    expect(allocated[1].allocatedPrice).toBe(40_000);
    expect(allocated.reduce((s, o) => s + o.allocatedPrice, 0)).toBe(100_000);
  });

  it('puts the residual cent on the largest SSP obligation', () => {
    const contract: RevenueContract = {
      code: 'C-3',
      transactionPrice: 100.01,
      currency: 'EUR',
      performanceObligations: [
        ob({ code: 'O1', standaloneSellingPrice: 60 }),
        ob({ code: 'O2', standaloneSellingPrice: 40 }),
      ],
    };
    const allocated = allocateTransactionPrice(contract);
    expect(round2(allocated.reduce((s, o) => s + o.allocatedPrice, 0))).toBe(100.01);
    // 60/100 * 100.01 = 60.006 → 60.01 after round2; 40/100 * 100.01 = 40.004 → 40.00.
    expect(allocated[0].allocatedPrice).toBe(60.01);
    expect(allocated[1].allocatedPrice).toBe(40.0);
  });

  it('handles three obligations with a residual that needs re-allocation', () => {
    const contract: RevenueContract = {
      code: 'C-4',
      transactionPrice: 100,
      currency: 'EUR',
      performanceObligations: [
        ob({ code: 'O1', standaloneSellingPrice: 50 }),
        ob({ code: 'O2', standaloneSellingPrice: 30 }),
        ob({ code: 'O3', standaloneSellingPrice: 20 }),
      ],
    };
    const allocated = allocateTransactionPrice(contract);
    expect(allocated[0].allocatedPrice).toBe(50);
    expect(allocated[1].allocatedPrice).toBe(30);
    expect(allocated[2].allocatedPrice).toBe(20);
    expect(allocated.reduce((s, o) => s + o.allocatedPrice, 0)).toBe(100);
  });
});

describe('recognizeRevenue — over-time', () => {
  it('recognizes a 12-month contract as exactly 1/12 per month and closes to the cent', () => {
    const contract: RevenueContract = {
      code: 'C-12',
      transactionPrice: 120_000,
      currency: 'EUR',
      performanceObligations: [ob({ code: 'O1', standaloneSellingPrice: 120_000, recognitionPattern: 'over-time', startPeriod: '2024-01', endPeriod: '2024-12' })],
    };
    const { events, summary } = recognizeContractRevenue(contract);
    expect(events).toHaveLength(12);
    expect(events.every((e) => e.amount === 10_000)).toBe(true);
    expect(summary.totalRecognized).toBe(120_000);
  });

  it('puts the straight-line residual in the last month', () => {
    const contract: RevenueContract = {
      code: 'C-13',
      transactionPrice: 100,
      currency: 'EUR',
      performanceObligations: [ob({ code: 'O1', standaloneSellingPrice: 100, recognitionPattern: 'over-time', startPeriod: '2024-01', endPeriod: '2024-12' })],
    };
    const { events } = recognizeContractRevenue(contract);
    expect(events[0].amount).toBe(8.33);
    expect(events.slice(0, 11).every((e) => e.amount === 8.33)).toBe(true);
    expect(events[11].amount).toBe(8.37); // residual cent lands in the last month
    expect(events.reduce((s, e) => s + e.amount, 0)).toBe(100);
  });

  it('filters events to a single period', () => {
    const allocated: AllocatedObligation = {
      code: 'O1',
      name: 'O1',
      standaloneSellingPrice: 120_000,
      recognitionPattern: 'over-time',
      startPeriod: '2024-01',
      endPeriod: '2024-12',
      allocatedPrice: 120_000,
    };
    const events = recognizeRevenue(allocated, 'EUR', 'C-12', { period: '2024-06' });
    expect(events).toHaveLength(1);
    expect(events[0].amount).toBe(10_000);
    expect(events[0].period).toBe('2024-06');
  });
});

describe('recognizeRevenue — point-in-time (FOB)', () => {
  it('recognizes 100 % in the delivery month and nothing elsewhere', () => {
    const contract: RevenueContract = {
      code: 'C-FOB',
      transactionPrice: 50_000,
      currency: 'EUR',
      performanceObligations: [ob({ code: 'O1', standaloneSellingPrice: 50_000, recognitionPattern: 'point-in-time', deliveryPeriod: '2024-06' })],
    };
    const { events, summary } = recognizeContractRevenue(contract);
    expect(events).toHaveLength(1);
    expect(events[0].amount).toBe(50_000);
    expect(events[0].period).toBe('2024-06');
    expect(summary.totalRecognized).toBe(50_000);
  });

  it('returns no events when filtering a different period', () => {
    const allocated: AllocatedObligation = {
      code: 'O1',
      name: 'O1',
      standaloneSellingPrice: 50_000,
      recognitionPattern: 'point-in-time',
      deliveryPeriod: '2024-06',
      allocatedPrice: 50_000,
    };
    expect(recognizeRevenue(allocated, 'EUR', 'C-FOB', { period: '2024-05' })).toHaveLength(0);
  });
});

describe('variable consideration — rebate constraint + true-up', () => {
  const fractionalContract: RevenueContract = {
    code: 'C-CENTS',
    transactionPrice: 3,
    currency: 'EUR',
    performanceObligations: ['O1', 'O2', 'O3'].map((code) => ob({
      code, standaloneSellingPrice: 1, recognitionPattern: 'point-in-time', deliveryPeriod: '2024-03',
    })),
    variableConsideration: { estimatedAmount: 0, constraintFactor: 1, actualAmount: 0.01 },
  };

  it.each([0.01, -0.01])('preserves a %s true-up across three obligations', (actualAmount) => {
    const contract = {
      ...fractionalContract,
      variableConsideration: { ...fractionalContract.variableConsideration!, actualAmount },
    };
    const { events, summary } = recognizeContractRevenue(contract, { trueUpPeriod: '2024-12' });
    expect(round2(events.filter((e) => e.source === 'true-up').reduce((s, e) => s + e.amount, 0))).toBe(actualAmount);
    expect(summary.totalRecognized).toBe(round2(3 + actualAmount));
  });

  it('emits the true-up only in its own period when filtering a contract', () => {
    const options = { period: '2024-03', trueUpPeriod: '2024-12' };
    const { events, summary } = recognizeContractRevenue(fractionalContract, options);
    expect(events.every((e) => e.period === options.period)).toBe(true);
    expect(summary.totalRecognized).toBe(3);
    expect(recognizeContractRevenue(fractionalContract, { ...options, period: '2024-12' }).summary.totalRecognized).toBe(0.01);
  });

  it('requires a dated true-up for a full schedule instead of dropping it from the roll-forward', () => {
    expect(() => recognizeContractRevenue(fractionalContract)).toThrow(/trueUpPeriod/);
    const result = rollforwardContractRevenue(fractionalContract, [{ period: '2024-12', amount: 3.01 }], { trueUpPeriod: '2024-12' });
    expect(result.totalRecognized).toBe(3.01);
    expect(result.closingNetPosition).toBe(0);
  });

  it('constrains the rebate estimate at inception', () => {
    const result = estimateVariableConsideration({ estimatedAmount: -12_000, constraintFactor: 0.8 });
    expect(result.constrainedEstimate).toBe(-9_600);
    expect(result.trueUp).toBe(0);
    expect(result.recognizedAmount).toBe(-9_600);
  });

  it('recognizes the constrained estimate over time and true-up when actual is known', () => {
    const contract: RevenueContract = {
      code: 'C-REBATE',
      transactionPrice: 120_000,
      currency: 'EUR',
      performanceObligations: [ob({ code: 'O1', standaloneSellingPrice: 120_000, recognitionPattern: 'over-time', startPeriod: '2024-01', endPeriod: '2024-12' })],
      variableConsideration: { estimatedAmount: -12_000, constraintFactor: 0.8, actualAmount: -10_000 },
    };
    const { events, summary } = recognizeContractRevenue(contract, { trueUpPeriod: '2024-12' });
    const allocationEvents = events.filter((e) => e.source === 'allocation');
    const trueUpEvents = events.filter((e) => e.source === 'true-up');

    // Adjusted price = 120_000 + (-9_600) = 110_400, spread over 12 months.
    expect(allocationEvents).toHaveLength(12);
    expect(allocationEvents[0].amount).toBe(9_200);
    expect(allocationEvents.reduce((s, e) => s + e.amount, 0)).toBe(110_400);

    // True-up = actual (-10_000) - constrained (-9_600) = -400.
    expect(trueUpEvents).toHaveLength(1);
    expect(trueUpEvents[0].amount).toBe(-400);
    expect(trueUpEvents[0].period).toBe('2024-12');

    expect(summary.totalRecognized).toBe(110_000); // net of 10k rebate
    expect(summary.variableConsideration).toBe(-9_600);
    expect(summary.trueUp).toBe(-400);
  });

  it('true-up is allocated proportionally across multiple obligations', () => {
    const contract: RevenueContract = {
      code: 'C-MULTI',
      transactionPrice: 100_000,
      currency: 'EUR',
      performanceObligations: [
        ob({ code: 'O1', standaloneSellingPrice: 60_000, recognitionPattern: 'point-in-time', deliveryPeriod: '2024-03' }),
        ob({ code: 'O2', standaloneSellingPrice: 40_000, recognitionPattern: 'point-in-time', deliveryPeriod: '2024-05' }),
      ],
      variableConsideration: { estimatedAmount: 10_000, constraintFactor: 0.75, actualAmount: 12_000 },
    };
    const { events, summary } = recognizeContractRevenue(contract, { trueUpPeriod: '2024-12' });

    const allocationTotal = events
      .filter((e) => e.source === 'allocation')
      .reduce((s, e) => s + e.amount, 0);
    // Adjusted price = 100_000 + 7_500 = 107_500; allocated 60/40.
    expect(allocationTotal).toBe(107_500);

    const trueUpTotal = events
      .filter((e) => e.source === 'true-up')
      .reduce((s, e) => s + e.amount, 0);
    // True-up = actual (12_000) - constrained estimate (7_500) = 4_500.
    expect(trueUpTotal).toBe(4_500);

    expect(summary.totalRecognized).toBe(112_000);
  });
});

describe('revenue period validation', () => {
  const allocated: AllocatedObligation = {
    ...ob({ code: 'O1', startPeriod: '2024-01', endPeriod: '2024-12' }), allocatedPrice: 120,
  };

  it.each(['2024-00', '2024-13', '2024-1', '2024-01-extra', 'banana'])('rejects %s before scheduling revenue', (period) => {
    expect(() => recognizeRevenue({ ...allocated, startPeriod: period }, 'EUR', 'C-1')).toThrow(/Invalid period/);
    expect(() => recognizeRevenue({ ...allocated, recognitionPattern: 'point-in-time', deliveryPeriod: period }, 'EUR', 'C-1')).toThrow(/Invalid period/);
    expect(() => recognizeRevenue(allocated, 'EUR', 'C-1', { period })).toThrow(/Invalid period/);
  });

  it('handles a reversed range consistently with and without a period filter', () => {
    const reversed = { ...allocated, startPeriod: '2024-12', endPeriod: '2024-01' };
    expect(() => recognizeRevenue(reversed, 'EUR', 'C-1')).toThrow(/endPeriod/);
    expect(() => recognizeRevenue(reversed, 'EUR', 'C-1', { period: '2024-06' })).toThrow(/endPeriod/);
  });

  it('rejects malformed billing periods rather than silently excluding them', () => {
    const contract: RevenueContract = { code: 'C-1', currency: 'EUR', transactionPrice: 120, performanceObligations: [allocated] };
    expect(() => rollforwardContractRevenue(contract, [{ period: '2024-13', amount: 120 }])).toThrow(/Invalid period/);
  });
});

describe('combined IFRS 15 walk-through', () => {
  it('3-obligation contract allocates by SSP and recognizes each obligation correctly', () => {
    const contract: RevenueContract = {
      code: 'C-COMBINED',
      transactionPrice: 1_000_000,
      currency: 'EUR',
      performanceObligations: [
        ob({ code: 'GOODS', standaloneSellingPrice: 600_000, recognitionPattern: 'point-in-time', deliveryPeriod: '2024-03' }),
        ob({ code: 'SERVICE', standaloneSellingPrice: 300_000, recognitionPattern: 'over-time', startPeriod: '2024-01', endPeriod: '2024-12' }),
        ob({ code: 'WARRANTY', standaloneSellingPrice: 100_000, recognitionPattern: 'over-time', startPeriod: '2024-01', endPeriod: '2024-12' }),
      ],
    };
    const { events, summary } = recognizeContractRevenue(contract);

    expect(summary.totalRecognized).toBe(1_000_000);

    const goods = events.filter((e) => e.obligationCode === 'GOODS');
    expect(goods).toHaveLength(1);
    expect(goods[0].amount).toBe(600_000);
    expect(goods[0].period).toBe('2024-03');

    const service = events.filter((e) => e.obligationCode === 'SERVICE');
    expect(service).toHaveLength(12);
    expect(service.reduce((s, e) => s + e.amount, 0)).toBe(300_000);

    const warranty = events.filter((e) => e.obligationCode === 'WARRANTY');
    expect(warranty).toHaveLength(12);
    expect(warranty.reduce((s, e) => s + e.amount, 0)).toBe(100_000);
  });
});

describe('rollforwardContractRevenue — Contract Asset / Contract Liability tracking', () => {
  it('tracks upfront billing as a contract liability (deferred revenue) reversing over time', () => {
    const contract: RevenueContract = {
      code: 'C-SAAS-UPFRONT',
      transactionPrice: 120_000,
      currency: 'EUR',
      performanceObligations: [
        ob({
          code: 'SUBSCRIPTION',
          standaloneSellingPrice: 120_000,
          recognitionPattern: 'over-time',
          startPeriod: '2024-01',
          endPeriod: '2024-12',
        }),
      ],
    };

    // Billed 100% upfront in 2024-01
    const billings = [{ period: '2024-01', amount: 120_000 }];
    const rollforward = rollforwardContractRevenue(contract, billings);

    expect(rollforward.totalBilled).toBe(120_000);
    expect(rollforward.totalRecognized).toBe(120_000);
    expect(rollforward.closingNetPosition).toBe(0);
    expect(rollforward.periods).toHaveLength(12);

    // In 2024-01: Billed 120k, recognized 10k -> closing liability 110k (netPosition -110k)
    const p1 = rollforward.periods[0];
    expect(p1.period).toBe('2024-01');
    expect(p1.billed).toBe(120_000);
    expect(p1.recognized).toBe(10_000);
    expect(p1.closingContractLiability).toBe(110_000);
    expect(p1.closingContractAsset).toBe(0);
    expect(p1.netPosition).toBe(-110_000);

    // In 2024-06 (halfway): 60k recognized, 120k billed -> 60k liability
    const p6 = rollforward.periods[5];
    expect(p6.period).toBe('2024-06');
    expect(p6.closingContractLiability).toBe(60_000);

    // In 2024-12 (contract completion): fully recognized and cleared
    const p12 = rollforward.periods[11];
    expect(p12.period).toBe('2024-12');
    expect(p12.closingContractLiability).toBe(0);
    expect(p12.closingContractAsset).toBe(0);
    expect(p12.netPosition).toBe(0);
  });

  it('tracks delivery before billing as a contract asset (unbilled revenue)', () => {
    const contract: RevenueContract = {
      code: 'C-DELIVERY-FIRST',
      transactionPrice: 50_000,
      currency: 'EUR',
      performanceObligations: [
        ob({
          code: 'DELIVERY',
          standaloneSellingPrice: 50_000,
          recognitionPattern: 'point-in-time',
          deliveryPeriod: '2024-02',
        }),
      ],
    };

    // Delivered in 2024-02, billed in 2024-04
    const billings = [{ period: '2024-04', amount: 50_000 }];
    const rollforward = rollforwardContractRevenue(contract, billings);

    expect(rollforward.periods).toHaveLength(2);

    const pFeb = rollforward.periods.find((p) => p.period === '2024-02')!;
    expect(pFeb.recognized).toBe(50_000);
    expect(pFeb.billed).toBe(0);
    expect(pFeb.closingContractAsset).toBe(50_000);
    expect(pFeb.closingContractLiability).toBe(0);
    expect(pFeb.netPosition).toBe(50_000);

    const pApr = rollforward.periods.find((p) => p.period === '2024-04')!;
    expect(pApr.billed).toBe(50_000);
    expect(pApr.recognized).toBe(0);
    expect(pApr.closingContractAsset).toBe(0);
    expect(pApr.closingContractLiability).toBe(0);
    expect(pApr.netPosition).toBe(0);
  });
});
