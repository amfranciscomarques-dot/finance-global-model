import { describe, expect, it, vi } from 'vitest';
import {
  fetchRatesForDate,
  fetchTimeSeries,
  FxProviderError,
  type FxRateDay,
} from './frankfurter';

// ============================================================
// FRANKFURTER FX PROVIDER — unit tests with mocked fetch
//
// These tests do not hit the network; they verify URL building, response
// parsing, effective-date handling, and error paths.
// ============================================================

function mockFetch(response: unknown, ok = true) {
  return vi.fn().mockResolvedValue({
    ok,
    text: vi.fn().mockResolvedValue(JSON.stringify(response)),
    json: vi.fn().mockResolvedValue(response),
  } as unknown as Response);
}

describe('fetchRatesForDate', () => {
  it('returns rates for the requested currencies using the effective date', async () => {
    global.fetch = mockFetch({
      base: 'EUR',
      date: '2024-12-30', // Frankfurter rolls the 31st (holiday) to the 30th
      rates: { USD: 1.082, GBP: 0.8571 },
    });

    const rows = await fetchRatesForDate('2024-12-31', ['USD', 'GBP']);

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.frankfurter.dev/v1/2024-12-31?from=EUR&to=USD,GBP',
    );
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.currency === 'USD')).toEqual<FxRateDay>({
      currency: 'USD',
      date: '2024-12-30',
      rate: 1.082,
    });
    expect(rows.find((r) => r.currency === 'GBP')).toEqual<FxRateDay>({
      currency: 'GBP',
      date: '2024-12-30',
      rate: 0.8571,
    });
  });

  it('throws FxProviderError for an HTTP error', async () => {
    global.fetch = mockFetch({ error: 'Invalid currency' }, false);

    await expect(fetchRatesForDate('2024-12-31', ['XYZ'])).rejects.toBeInstanceOf(
      FxProviderError,
    );
  });

  it('throws FxProviderError for malformed currency codes', async () => {
    global.fetch = mockFetch({});

    await expect(fetchRatesForDate('2024-12-31', ['US'])).rejects.toBeInstanceOf(
      FxProviderError,
    );
  });
});

describe('fetchTimeSeries', () => {
  it('flattens a time-series response into per-currency rows', async () => {
    global.fetch = mockFetch({
      base: 'EUR',
      start_date: '2024-12-28',
      end_date: '2024-12-31',
      rates: {
        '2024-12-28': { USD: 1.081 },
        '2024-12-30': { USD: 1.082 },
      },
    });

    const rows = await fetchTimeSeries('2024-12-28', '2024-12-31', ['USD']);

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.frankfurter.dev/v1/2024-12-28..2024-12-31?from=EUR&to=USD',
    );
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual<FxRateDay>({
      currency: 'USD',
      date: '2024-12-28',
      rate: 1.081,
    });
    expect(rows).toContainEqual<FxRateDay>({
      currency: 'USD',
      date: '2024-12-30',
      rate: 1.082,
    });
  });

  it('throws FxProviderError when the network fails', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('offline'));

    await expect(fetchTimeSeries('2024-12-01', '2024-12-31', ['USD'])).rejects.toBeInstanceOf(
      FxProviderError,
    );
  });
});
