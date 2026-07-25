// ============================================================
// FX PROVIDER — Frankfurter (free, ECB-sourced, no API key)
//
// Wraps https://api.frankfurter.dev/v1 to import daily reference exchange
// rates into the app's ExchangeRate table. Frankfurter's default base currency
// is EUR, which matches the app's convention: `rate` means 1 EUR = X currency.
//
// The API does not publish rates on weekends or ECB holidays; the response
// carries the effective `date` (usually the previous working day). We return
// that effective date so callers store the rate against the day it actually
// applies, not against the requested calendar day.
// ============================================================

const BASE_URL = 'https://api.frankfurter.dev/v1';

export interface FxRateDay {
  /** ISO-4217 currency code. */
  currency: string;
  /** Effective rate date (YYYY-MM-DD) as reported by Frankfurter. */
  date: string;
  /** 1 EUR = rate currency. */
  rate: number;
}

export class FxProviderError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'FxProviderError';
  }
}

interface FrankfurterResponse {
  base: string;
  date: string;
  rates: Record<string, number>;
}

interface FrankfurterTimeSeriesResponse {
  base: string;
  start_date: string;
  end_date: string;
  rates: Record<string, Record<string, number>>;
}

function validateCurrencies(currencies: string[]): void {
  if (currencies.length === 0) {
    throw new FxProviderError('At least one target currency is required.');
  }
  for (const c of currencies) {
    if (!/^[A-Z]{3}$/.test(c)) {
      throw new FxProviderError(`Invalid currency code: ${c}`);
    }
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new FxProviderError(`Network error fetching ${url}`, err);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new FxProviderError(`Frankfurter returned ${response.status}: ${body}`);
  }

  try {
    return (await response.json()) as T;
  } catch (err) {
    throw new FxProviderError(`Failed to parse Frankfurter response from ${url}`, err);
  }
}

/**
 * Fetch reference rates for a single calendar date. If Frankfurter rolls the
 * date to the last published day (weekend/holiday), the returned rows carry
 * that effective date.
 */
export async function fetchRatesForDate(
  date: string,
  currencies: string[],
): Promise<FxRateDay[]> {
  validateCurrencies(currencies);
  const url = `${BASE_URL}/${date}?from=EUR&to=${currencies.join(',')}`;
  const data = await fetchJson<FrankfurterResponse>(url);

  return Object.entries(data.rates).map(([currency, rate]) => ({
    currency,
    date: data.date,
    rate,
  }));
}

/**
 * Fetch a daily time-series of reference rates between two dates (inclusive).
 * Returns one FxRateDay per currency per published day. Missing days in the
 * response (weekends/holidays) are omitted — callers should not interpolate
 * unless they explicitly want to.
 */
export async function fetchTimeSeries(
  start: string,
  end: string,
  currencies: string[],
): Promise<FxRateDay[]> {
  validateCurrencies(currencies);
  const url = `${BASE_URL}/${start}..${end}?from=EUR&to=${currencies.join(',')}`;
  const data = await fetchJson<FrankfurterTimeSeriesResponse>(url);

  const rows: FxRateDay[] = [];
  for (const [date, rates] of Object.entries(data.rates)) {
    for (const [currency, rate] of Object.entries(rates)) {
      rows.push({ currency, date, rate });
    }
  }
  return rows;
}
