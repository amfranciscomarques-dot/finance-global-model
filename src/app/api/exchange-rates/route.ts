import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auditFromRequest } from '@/lib/audit/log';
import { z } from 'zod';
import { isCalendarDate } from '@/lib/period';

const exchangeRateCreateSchema = z.object({
  currency: z.string().length(3),
  rateDate: z.string().refine(isCalendarDate, 'rateDate must be a valid YYYY-MM-DD date'),
  rateType: z.enum(['closing', 'average', 'historical']).default('closing'),
  rate: z.number().positive(),
  source: z.string().default('ECB'),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const currency = searchParams.get('currency') || '';
    const rateType = searchParams.get('rateType') || '';
    const dateFrom = searchParams.get('dateFrom');
    const dateTo = searchParams.get('dateTo');
    for (const [name, value] of [['dateFrom', dateFrom], ['dateTo', dateTo]]) {
      if (value !== null && !isCalendarDate(value)) {
        return NextResponse.json({ error: `${name} must be a valid YYYY-MM-DD date` }, { status: 400 });
      }
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      return NextResponse.json({ error: 'dateFrom must be on or before dateTo' }, { status: 400 });
    }
    const parsedLimit = parseInt(searchParams.get('limit') || '100', 10);
    const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 100, 1), 1000);

    const where: Record<string, unknown> = {};

    if (currency) where.currency = currency;
    if (rateType) where.rateType = rateType;

    if (dateFrom || dateTo) {
      const dateFilter: Record<string, Date> = {};
      if (dateFrom) dateFilter.gte = new Date(dateFrom);
      if (dateTo) dateFilter.lte = new Date(dateTo);
      where.rateDate = dateFilter;
    }

    const rates = await db.exchangeRate.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      orderBy: [{ rateDate: 'desc' }, { currency: 'asc' }],
      take: limit,
    });

    return NextResponse.json({ rates });
  } catch (error) {
    console.error('Error fetching exchange rates:', error);
    return NextResponse.json({ error: 'Failed to fetch exchange rates' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validated = exchangeRateCreateSchema.parse(body);

    const rateDate = new Date(validated.rateDate);

    // Upsert: if rate exists for same currency+date+type, update it
    const rate = await db.exchangeRate.upsert({
      where: {
        currency_rateDate_rateType: {
          currency: validated.currency,
          rateDate: rateDate,
          rateType: validated.rateType,
        },
      },
      update: {
        rate: validated.rate,
        source: validated.source,
      },
      create: {
        currency: validated.currency,
        rateDate: rateDate,
        rateType: validated.rateType,
        rate: validated.rate,
        source: validated.source,
      },
    });

    await auditFromRequest(db, request, {
      actionType: 'fx',
      description: `FX rate updated: ${rate.currency} ${rate.rateType} = ${rate.rate} (${rate.source})`,
      details: {
        currency: rate.currency,
        rateType: rate.rateType,
        rate: rate.rate,
        source: rate.source,
        rateDate: rate.rateDate.toISOString().split('T')[0],
      },
    });

    return NextResponse.json({ rate }, { status: 201 });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error creating/updating exchange rate:', error);
    return NextResponse.json({ error: 'Failed to create/update exchange rate' }, { status: 500 });
  }
}
