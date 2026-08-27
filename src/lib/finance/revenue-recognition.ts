// ============================================================
// FINANCE DOMAIN — IFRS 15 revenue recognition (Phase 2)
//
// Pure, append-only revenue recognition engine for the five-step model:
//   1. Identify the contract.
//   2. Identify performance obligations (POBs).
//   3. Determine the transaction price (including constrained variable consideration).
//   4. Allocate the transaction price to POBs (SSP-proportional, round2).
//   5. Recognize revenue when/as each obligation is satisfied.
//
// Money amounts are rounded to cents with the shared half-up round2 rule. All
// rounding residuals are explicit and documented: allocation residual goes to
// the largest SSP obligation; monthly straight-line residual goes to the final
// month so Σ = transaction price to the cent.
//
// RecognitionEvent rows are immutable value objects. Persistence is deliberately
// left to the caller: the canonical path is to write them as AuditEvent details
// (Phase 0 append-only log) so every revenue movement is traceable.
// ============================================================

import { randomUUID } from 'crypto';
import { round2 } from './money';

export type RecognitionPattern = 'over-time' | 'point-in-time';

export interface PerformanceObligation {
  code: string;
  name: string;
  /** Stand-alone selling price used for allocation (currency units). */
  standaloneSellingPrice: number;
  recognitionPattern: RecognitionPattern;
  /** First period (YYYY-MM) for over-time recognition. */
  startPeriod?: string;
  /** Last period (YYYY-MM) for over-time recognition, inclusive. */
  endPeriod?: string;
  /** Period (YYYY-MM) for point-in-time recognition. */
  deliveryPeriod?: string;
}

export interface VariableConsideration {
  /** Management's best estimate (can be negative for rebates/penalties). */
  estimatedAmount: number;
  /** Constraint factor 0..1 applied to the estimate (IFRS 15 constrained estimate). */
  constraintFactor: number;
  /** If known, the actual amount to true-up against the constrained estimate. */
  actualAmount?: number;
}

export interface RevenueContract {
  code: string;
  customerCode?: string;
  transactionPrice: number;
  currency: string;
  performanceObligations: PerformanceObligation[];
  variableConsideration?: VariableConsideration;
}

export interface AllocatedObligation extends PerformanceObligation {
  allocatedPrice: number;
}

export interface RecognitionEvent {
  id: string;
  contractCode: string;
  obligationCode: string;
  period: string; // YYYY-MM
  amount: number;
  currency: string;
  /** 'allocation' | 'variable-consideration' | 'true-up' | other caller tags. */
  source: string;
  recognizedAt: string; // ISO-8601 timestamp
}

export interface VariableConsiderationResult {
  /** The amount included in the transaction price at inception. */
  constrainedEstimate: number;
  /** Additional amount to recognize when actualAmount is known. */
  trueUp: number;
  /** constrainedEstimate + trueUp (equals actualAmount when actualAmount is supplied). */
  recognizedAmount: number;
}

export interface RecognitionSummary {
  transactionPrice: number;
  variableConsideration: number;
  trueUp: number;
  totalRecognized: number;
  eventCount: number;
}

export interface RecognizedContract {
  events: RecognitionEvent[];
  summary: RecognitionSummary;
}

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

function parsePeriod(period: string): { year: number; month: number } {
  const [year, month] = period.split('-').map((p) => parseInt(p, 10));
  if (!year || !month || month < 1 || month > 12) {
    throw new Error(`Invalid period '${period}', expected YYYY-MM`);
  }
  return { year, month };
}

function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function nextPeriod(period: string): string {
  const { year, month } = parsePeriod(period);
  if (month === 12) return periodKey(year + 1, 1);
  return periodKey(year, month + 1);
}

function periodCompare(a: string, b: string): number {
  return a.localeCompare(b);
}

function countMonths(startPeriod: string, endPeriod: string): number {
  let count = 0;
  let current = startPeriod;
  while (periodCompare(current, endPeriod) <= 0) {
    count++;
    current = nextPeriod(current);
  }
  return count;
}

function now(): string {
  return new Date().toISOString();
}

function makeEvent(
  contractCode: string,
  obligationCode: string,
  period: string,
  amount: number,
  currency: string,
  source: string,
): RecognitionEvent {
  return {
    id: randomUUID(),
    contractCode,
    obligationCode,
    period,
    amount: round2(amount),
    currency,
    source,
    recognizedAt: now(),
  };
}

// ------------------------------------------------------------
// Variable consideration
// ------------------------------------------------------------

export function estimateVariableConsideration(
  variableConsideration: VariableConsideration,
): VariableConsiderationResult {
  const constrainedEstimate = round2(variableConsideration.estimatedAmount * variableConsideration.constraintFactor);
  const trueUp =
    variableConsideration.actualAmount !== undefined
      ? round2(variableConsideration.actualAmount - constrainedEstimate)
      : 0;
  return {
    constrainedEstimate,
    trueUp,
    recognizedAmount: round2(constrainedEstimate + trueUp),
  };
}

// ------------------------------------------------------------
// Step 4 — allocate transaction price to performance obligations
// ------------------------------------------------------------

export function allocateTransactionPrice(
  contract: Pick<RevenueContract, 'transactionPrice' | 'performanceObligations'>,
): AllocatedObligation[] {
  const obligations = contract.performanceObligations;
  if (obligations.length === 0) return [];

  const totalSSP = round2(obligations.reduce((sum, ob) => sum + ob.standaloneSellingPrice, 0));

  if (totalSSP === 0) {
    // Degenerate contract: no SSP to allocate against. Spread equally so the
    // caller still gets a closed allocation.
    const equal = round2(contract.transactionPrice / obligations.length);
    const residual = round2(contract.transactionPrice - equal * (obligations.length - 1));
    return obligations.map((ob, i) => ({ ...ob, allocatedPrice: i === obligations.length - 1 ? residual : equal }));
  }

  const allocated = obligations.map((ob) => ({
    ...ob,
    allocatedPrice: round2((ob.standaloneSellingPrice / totalSSP) * contract.transactionPrice),
  }));

  const sumAllocated = round2(allocated.reduce((sum, ob) => sum + ob.allocatedPrice, 0));
  const residual = round2(contract.transactionPrice - sumAllocated);

  if (residual !== 0) {
    // Residual single-cent (or larger) goes to the largest SSP obligation. This
    // preserves Σ = transaction price and is deterministic.
    const largestIndex = allocated
      .map((ob, i) => ({ i, ssp: ob.standaloneSellingPrice }))
      .sort((a, b) => b.ssp - a.ssp || a.i - b.i)[0].i;
    allocated[largestIndex] = {
      ...allocated[largestIndex],
      allocatedPrice: round2(allocated[largestIndex].allocatedPrice + residual),
    };
  }

  return allocated;
}

// ------------------------------------------------------------
// Step 5 — recognize revenue for one allocated obligation
// ------------------------------------------------------------

export interface RecognizeOptions {
  /** If set, only emit events for this period. */
  period?: string;
  /** Tag written into RecognitionEvent.source. */
  source?: string;
}

export function recognizeRevenue(
  allocatedObligation: AllocatedObligation,
  currency: string,
  contractCode: string,
  options: RecognizeOptions = {},
): RecognitionEvent[] {
  const source = options.source ?? 'allocation';
  const ob = allocatedObligation;

  if (ob.recognitionPattern === 'point-in-time') {
    const period = ob.deliveryPeriod;
    if (!period) return [];
    if (options.period && period !== options.period) return [];
    return [makeEvent(contractCode, ob.code, period, ob.allocatedPrice, currency, source)];
  }

  // over-time
  const startPeriod = ob.startPeriod;
  const endPeriod = ob.endPeriod;
  if (!startPeriod || !endPeriod) return [];
  if (options.period) {
    if (periodCompare(options.period, startPeriod) < 0 || periodCompare(options.period, endPeriod) > 0) return [];
    const monthly = round2(ob.allocatedPrice / countMonths(startPeriod, endPeriod));
    // If the requested period is the last period, absorb the straight-line residual.
    const isLast = options.period === endPeriod;
    const amount = isLast ? round2(ob.allocatedPrice - monthly * (countMonths(startPeriod, endPeriod) - 1)) : monthly;
    return [makeEvent(contractCode, ob.code, options.period, amount, currency, source)];
  }

  const months = countMonths(startPeriod, endPeriod);
  if (months <= 0) return [];
  const monthly = round2(ob.allocatedPrice / months);
  const events: RecognitionEvent[] = [];
  let current = startPeriod;
  let i = 0;
  while (periodCompare(current, endPeriod) <= 0) {
    i++;
    const isLast = i === months;
    const amount = isLast ? round2(ob.allocatedPrice - monthly * (months - 1)) : monthly;
    events.push(makeEvent(contractCode, ob.code, current, amount, currency, source));
    current = nextPeriod(current);
  }
  return events;
}

// ------------------------------------------------------------
// Full contract recognition (allocation + variable consideration + true-up)
// ------------------------------------------------------------

export interface RecognizeContractOptions {
  /** Emit only the event for this period (useful for period-close accruals). */
  period?: string;
  /**
   * Period in which to recognize a true-up when actualAmount is known.
   * Defaults to the supplied `period` or 'true-up' if not provided.
   */
  trueUpPeriod?: string;
}

export function recognizeContractRevenue(
  contract: RevenueContract,
  options: RecognizeContractOptions = {},
): RecognizedContract {
  const variable = contract.variableConsideration;
  const variableResult = variable ? estimateVariableConsideration(variable) : { constrainedEstimate: 0, trueUp: 0, recognizedAmount: 0 };

  const adjustedTransactionPrice = round2(contract.transactionPrice + variableResult.constrainedEstimate);
  const allocated = allocateTransactionPrice({
    transactionPrice: adjustedTransactionPrice,
    performanceObligations: contract.performanceObligations,
  });

  const events: RecognitionEvent[] = [];
  for (const ob of allocated) {
    events.push(...recognizeRevenue(ob, contract.currency, contract.code, { period: options.period, source: 'allocation' }));
  }

  // True-up: allocate the correction across obligations in proportion to their
  // allocated price, then recognize each slice in the true-up period.
  if (variableResult.trueUp !== 0) {
    const trueUpPeriod = options.trueUpPeriod ?? options.period ?? 'true-up';
    const totalAllocated = round2(allocated.reduce((sum, ob) => sum + ob.allocatedPrice, 0));
    if (totalAllocated === 0) {
      events.push(makeEvent(contract.code, 'variable-consideration', trueUpPeriod, variableResult.trueUp, contract.currency, 'true-up'));
    } else {
      for (const ob of allocated) {
        const share = round2((ob.allocatedPrice / totalAllocated) * variableResult.trueUp);
        events.push(makeEvent(contract.code, ob.code, trueUpPeriod, share, contract.currency, 'true-up'));
      }
    }
  }

  const totalRecognized = round2(events.reduce((sum, e) => sum + e.amount, 0));
  const summary: RecognitionSummary = {
    transactionPrice: contract.transactionPrice,
    variableConsideration: variableResult.constrainedEstimate,
    trueUp: variableResult.trueUp,
    totalRecognized,
    eventCount: events.length,
  };

  return { events, summary };
}

// ------------------------------------------------------------
// Contract-level roll-forward (Contract Asset / Contract Liability schedule)
// ------------------------------------------------------------

export interface ContractBillingSchedule {
  /** Period (YYYY-MM) in which an invoice is issued. */
  period: string;
  /** Invoiced amount (excluding VAT). */
  amount: number;
}

export interface ContractSchedulePeriod {
  period: string; // YYYY-MM
  openingContractAsset: number;
  openingContractLiability: number;
  billed: number;
  recognized: number;
  closingContractAsset: number;
  closingContractLiability: number;
  netPosition: number; // positive = contract asset (unbilled), negative = contract liability (deferred)
}

export interface ContractRollforwardResult {
  contractCode: string;
  currency: string;
  periods: ContractSchedulePeriod[];
  totalBilled: number;
  totalRecognized: number;
  closingNetPosition: number;
}

/**
 * Roll forward an IFRS 15 contract across periods, tracking cumulative billings vs
 * recognized revenue to determine the period-end Contract Asset (unbilled revenue)
 * or Contract Liability (deferred revenue) position under IFRS 15 §105–109.
 */
export function rollforwardContractRevenue(
  contract: RevenueContract,
  billings: ContractBillingSchedule[] = [],
): ContractRollforwardResult {
  const recognizedContract = recognizeContractRevenue(contract);

  // Collect all periods touched by recognition events or billing schedules
  const periodsSet = new Set<string>();
  for (const e of recognizedContract.events) {
    if (/^\d{4}-\d{2}$/.test(e.period)) periodsSet.add(e.period);
  }
  for (const b of billings) {
    if (/^\d{4}-\d{2}$/.test(b.period)) periodsSet.add(b.period);
  }

  const sortedPeriods = Array.from(periodsSet).sort();

  // Aggregate recognized amounts and billings per period
  const recognizedByPeriod = new Map<string, number>();
  for (const e of recognizedContract.events) {
    recognizedByPeriod.set(e.period, round2((recognizedByPeriod.get(e.period) ?? 0) + e.amount));
  }

  const billedByPeriod = new Map<string, number>();
  for (const b of billings) {
    billedByPeriod.set(b.period, round2((billedByPeriod.get(b.period) ?? 0) + b.amount));
  }

  let cumBilled = 0;
  let cumRecognized = 0;
  const schedule: ContractSchedulePeriod[] = [];

  for (const p of sortedPeriods) {
    const openingNet = round2(cumRecognized - cumBilled);
    const openingAsset = openingNet > 0 ? openingNet : 0;
    const openingLiability = openingNet < 0 ? round2(-openingNet) : 0;

    const billed = billedByPeriod.get(p) ?? 0;
    const recognized = recognizedByPeriod.get(p) ?? 0;

    cumBilled = round2(cumBilled + billed);
    cumRecognized = round2(cumRecognized + recognized);

    const closingNet = round2(cumRecognized - cumBilled);
    const closingAsset = closingNet > 0 ? closingNet : 0;
    const closingLiability = closingNet < 0 ? round2(-closingNet) : 0;

    schedule.push({
      period: p,
      openingContractAsset: openingAsset,
      openingContractLiability: openingLiability,
      billed,
      recognized,
      closingContractAsset: closingAsset,
      closingContractLiability: closingLiability,
      netPosition: closingNet,
    });
  }

  return {
    contractCode: contract.code,
    currency: contract.currency,
    periods: schedule,
    totalBilled: round2(cumBilled),
    totalRecognized: round2(cumRecognized),
    closingNetPosition: round2(cumRecognized - cumBilled),
  };
}

