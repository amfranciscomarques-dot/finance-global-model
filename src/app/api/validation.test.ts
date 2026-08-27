import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { getCompanyPack, seedCompanyPack } from '@/lib/company-packs';

import { GET as complianceGET } from './compliance/route';
import { GET as workflowGET } from './workflow/route';
import { GET as budgetVarianceGET } from './budget/variance/route';
import { GET as kpisGET } from './kpis/route';
import { GET as trendsGET } from './trends/route';
import { GET as trialBalancesGET } from './trial-balances/route';
import { GET as journalEntriesGET } from './journal-entries/route';
import { GET as icTransactionsGET } from './ic-transactions/route';
import { GET as excelGET } from './export/excel/route';
import { GET as pdfGET } from './export/pdf/route';
import { POST as budgetPOST } from './budget/route';
import { POST as reportsPOST } from './reports/route';

const req = (path: string, options?: RequestInit) =>
  new Request(`http://localhost/api${path}`, options) as never;

beforeAll(async () => {
  await seedCompanyPack(db, getCompanyPack('template')!, { reset: true });
});

afterAll(async () => {
  await db.$disconnect();
});

describe('API input validation and 400 rejection tests', () => {
  it('GET /api/compliance rejects invalid period with 400', async () => {
    const res = await complianceGET(req('/compliance?period=invalid-period'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it('GET /api/workflow rejects out-of-bounds period with 400', async () => {
    const res = await workflowGET(req('/workflow?period=2024-13'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it('GET /api/budget/variance rejects malformed period with 400', async () => {
    const res = await budgetVarianceGET(req('/budget/variance?period=bad-period'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it('GET /api/kpis rejects invalid scenarioType with 400', async () => {
    const res = await kpisGET(req('/kpis?period=2024-12&scenarioType=unsupported'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Invalid scenarioType');
  });

  it('GET /api/trends rejects malformed periods parameter with 400', async () => {
    const res = await trendsGET(req('/trends?periods=2024-01,2024-99'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Invalid period');
  });

  it('GET /api/trial-balances rejects malformed period with 400', async () => {
    const res = await trialBalancesGET(req('/trial-balances?period=not-a-period'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it('GET /api/journal-entries rejects malformed period with 400', async () => {
    const res = await journalEntriesGET(req('/journal-entries?period=2024-00'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it('GET /api/ic-transactions rejects malformed period with 400', async () => {
    const res = await icTransactionsGET(req('/ic-transactions?period=2024-13'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBeDefined();
  });

  it('GET /api/export/excel rejects invalid period with 400', async () => {
    const res = await excelGET(req('/export/excel?reportType=income_statement&period=invalid-period'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation failed');
  });

  it('GET /api/export/pdf rejects invalid period with 400', async () => {
    const res = await pdfGET(req('/export/pdf?reportType=income_statement&period=2024-13'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation failed');
  });

  it('POST /api/budget rejects malformed period with 400', async () => {
    const res = await budgetPOST(
      req('/budget', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityCode: 'MERID',
          period: 'invalid-period',
          entries: [{ groupCOACode: 'REV-001', budgetAmount: 1000 }],
        }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it('POST /api/reports rejects malformed period with 400', async () => {
    const res = await reportsPOST(
      req('/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportType: 'balance-sheet',
          period: '2024-99',
        }),
      }),
    );
    expect(res.status).toBe(400);
  });
});
