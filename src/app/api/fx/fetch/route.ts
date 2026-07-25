import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auditFromRequest } from '@/lib/audit/log';
import { fetchTimeSeries, type FxRateDay } from '@/lib/fx-provider/frankfurter';
import { z } from 'zod';

// ============================================================
// FX IMPORT — fetch daily ECB reference rates from Frankfurter
// and persist them as closing rates, plus monthly simple averages.
//
// POST /api/fx/fetch?from=YYYY-MM-DD&to=YYYY-MM-DD&currencies=USD,GBP,CHF
// ============================================================

const querySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currencies: z
    .string()
    .min(1)
    .transform((s) => s.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean)),
});

function monthEnd(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
}

function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7); // YYYY-MM
}

/**
 * Compute a simple monthly average per currency from daily closing rates.
 * Returns one row per (currency, month) keyed on the last day of the month.
 */
function computeMonthlyAverages(rows: FxRateDay[]): FxRateDay[] {
  const byMonth = new Map<string, { sum: number; count: number }>();

  for (const r of rows) {
    const key = `${r.currency}|${monthKey(r.date)}`;
    const existing = byMonth.get(key);
    if (existing) {
      existing.sum += r.rate;
      existing.count += 1;
    } else {
      byMonth.set(key, { sum: r.rate, count: 1 });
    }
  }

  const averages: FxRateDay[] = [];
  for (const [key, { sum, count }] of byMonth) {
    const [currency, ym] = key.split('|');
    const [year, month] = ym.split('-').map((n) => parseInt(n, 10));
    averages.push({
      currency,
      date: monthEnd(year, month).toISOString().slice(0, 10),
      rate: sum / count,
    });
  }

  return averages;
}

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.parse({
      from: searchParams.get('from') || '',
      to: searchParams.get('to') || '',
      currencies: searchParams.get('currencies') || '',
    });

    const { from, to, currencies } = parsed;

    const dailyRows = await fetchTimeSeries(from, to, currencies);

    let importedDaily = 0;
    for (const row of dailyRows) {
      await db.exchangeRate.upsert({
        where: {
          currency_rateDate_rateType: {
            currency: row.currency,
            rateDate: new Date(row.date),
            rateType: 'closing',
          },
        },
        update: { rate: row.rate, source: 'Frankfurter' },
        create: {
          currency: row.currency,
          rateDate: new Date(row.date),
          rateType: 'closing',
          rate: row.rate,
          source: 'Frankfurter',
        },
      });
      importedDaily += 1;
    }

    const averageRows = computeMonthlyAverages(dailyRows);
    let importedAverages = 0;
    for (const row of averageRows) {
      await db.exchangeRate.upsert({
        where: {
          currency_rateDate_rateType: {
            currency: row.currency,
            rateDate: new Date(row.date),
            rateType: 'average',
          },
        },
        update: { rate: row.rate, source: 'Frankfurter (monthly avg)' },
        create: {
          currency: row.currency,
          rateDate: new Date(row.date),
          rateType: 'average',
          rate: row.rate,
          source: 'Frankfurter (monthly avg)',
        },
      });
      importedAverages += 1;
    }

    await auditFromRequest(db, request, {
      actionType: 'fx',
      description: `Imported FX rates from Frankfurter: ${importedDaily} daily, ${importedAverages} monthly averages for ${currencies.join(', ')} (${from}..${to})`,
      details: { from, to, currencies, importedDaily, importedAverages, source: 'Frankfurter' },
      entityCodes: [],
    });

    return NextResponse.json({
      from,
      to,
      currencies,
      importedDaily,
      importedAverages,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.issues },
        { status: 400 },
      );
    }

    console.error('FX import failed:', error);
    const message = error instanceof Error ? error.message : 'FX import failed';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
