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
import { POST as packsPOST } from './packs/route';
import { GET as ratesGET, POST as ratesPOST } from './exchange-rates/route';
import { POST as trialBalancesPOST } from './trial-balances/route';

const req = (path: string, options?: RequestInit) =>
  new Request(`http://localhost/api${path}`, options) as never;

beforeAll(async () => {
  await seedCompanyPack(db, getCompanyPack('template')!, { reset: true });
});

afterAll(async () => {
  await db.$disconnect();
});

describe('API input validation and 400 rejection tests', () => {
  it('rejects an empty trial-balance period instead of returning every period', async () => {
    expect((await trialBalancesGET(req('/trial-balances?period='))).status).toBe(400);
  });

  it('rejects an invalid group period before resetting the current dataset', async () => {
    const before = await db.entity.count();
    const res = await packsPOST(req('/packs', { method: 'POST', body: JSON.stringify({ newGroup: { name: 'Invalid', period: '2024-13' } }) }));
    expect(res.status).toBe(400);
    expect(await db.entity.count()).toBe(before);
  });

  it.each(['2024-02-30', '2023-02-29', '2024-13-01', 'garbage'])('rejects invalid FX dates %s on writes and filters', async (date) => {
    const before = await db.exchangeRate.count();
    const res = await ratesPOST(req('/exchange-rates', { method: 'POST', body: JSON.stringify({ currency: 'USD', rateDate: date, rate: 1.1 }) }));
    expect(res.status).toBe(400);
    expect(await db.exchangeRate.count()).toBe(before);
    expect((await ratesGET(req(`/exchange-rates?dateFrom=${date}`))).status).toBe(400);
    expect((await ratesGET(req(`/exchange-rates?dateTo=${date}`))).status).toBe(400);
  });

  it('accepts leap day and rejects reversed FX date ranges', async () => {
    const res = await ratesPOST(req('/exchange-rates', { method: 'POST', body: JSON.stringify({ currency: 'USD', rateDate: '2024-02-29', rate: 1.1 }) }));
    expect(res.status).toBe(201);
    expect((await ratesGET(req('/exchange-rates?dateFrom=2024-03-01&dateTo=2024-02-29'))).status).toBe(400);
  });

  it('rejects a zero trial-balance FX rate', async () => {
    const entity = await db.entity.findUniqueOrThrow({ where: { code: 'MUSA' } });
    const res = await trialBalancesPOST(req('/trial-balances', { method: 'POST', body: JSON.stringify({ entityId: entity.id, period: '2024-12', groupCOACode: 'REV-001', amountLocal: 1, amountEUR: 1, currency: 'USD', exchangeRateUsed: 0 }) }));
    expect(res.status).toBe(400);
  });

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
