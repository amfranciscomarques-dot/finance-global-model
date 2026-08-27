import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { runConsolidation } from '@/lib/consolidation-engine';
import { FxRateUnavailableError } from '@/lib/finance';
import { auditFromRequest } from '@/lib/audit/log';
import { z } from 'zod';

const consolidationRunSchema = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Period must be in YYYY-MM format'),
  entityCodes: z.array(z.string()).min(1, 'At least one entity code is required'),
  scenarioType: z.enum(['base', 'optimistic', 'pessimistic']).default('base'),
});

const DEFAULT_RUN_LIMIT = 20;
const MAX_RUN_LIMIT = 100;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedLimit = parseInt(searchParams.get('limit') || String(DEFAULT_RUN_LIMIT), 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), MAX_RUN_LIMIT)
      : DEFAULT_RUN_LIMIT;
    const scenarioType = searchParams.get('scenarioType') || '';

    const where: Record<string, unknown> = {};
    if (scenarioType) where.scenarioType = scenarioType;

    const runs = await db.consolidationRun.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return NextResponse.json({ runs });
  } catch (error) {
    console.error('Error fetching consolidation runs:', error);
    return NextResponse.json({ error: 'Failed to fetch consolidation runs' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validated = consolidationRunSchema.parse(body);

    const result = await runConsolidation({
      period: validated.period,
      entityCodes: validated.entityCodes,
      scenarioType: validated.scenarioType,
    });

    await auditFromRequest(db, request, {
      actionType: 'consolidation',
      entityCodes: validated.entityCodes,
      description: `Consolidation run for ${validated.period} (${validated.scenarioType} scenario) — ${result.status}`,
      details: {
        period: validated.period,
        scenarioType: validated.scenarioType,
        status: result.status,
        eliminationsApplied: result.eliminationsCount,
        runId: result.runId,
      },
    });

    return NextResponse.json({ result }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation failed', details: error.issues },
        { status: 400 }
      );
    }
    // A missing exchange rate is a fixable data gap, not a server fault: return
    // 422 with the descriptive message (which names the currency/period) instead
    // of a generic 500, so the caller knows exactly which rate to import.
    if (error instanceof FxRateUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    console.error('Error running consolidation:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to run consolidation' },
      { status: 500 }
    );
  }
}
