import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { db } from '@/lib/db';
import { getCompanyPack, seedCompanyPack } from '@/lib/company-packs';
import { buildReportData, LINES, lineValue, type StatementKind } from '@/lib/report-model';
import { round2 } from '@/lib/finance/money';
import { GET } from './route';

beforeAll(async () => {
  await seedCompanyPack(db, getCompanyPack('template')!, { reset: true });
});

afterAll(async () => {
  await db.$disconnect();
});

const request = (reportType: string, period = '2024-12') =>
  new Request(`http://localhost/api/export/excel?reportType=${reportType}&period=${period}`) as never;

describe('Excel export', () => {
  it('exports every statement with numeric entity, elimination and consolidated values', async () => {
    const response = await GET(request('consolidated_all'));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('spreadsheetml.sheet');
    expect(response.headers.get('content-disposition')).toContain('ConsolidacaoFX_All_202412_base.xlsx');

    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(Number(response.headers.get('content-length'))).toBe(bytes.length);
    const archive = unzipSync(bytes);
    const workbook = strFromU8(archive['xl/workbook.xml']);
    for (const name of ['Report Info', 'Income Statement', 'Balance Sheet', 'Cash Flow', 'KPI Summary']) {
      expect(workbook).toContain(`name="${name}"`);
    }

    const model = await buildReportData('2024-12', 'base');
    const kinds: StatementKind[] = ['is', 'bs', 'cf'];
    for (const [index, kind] of kinds.entries()) {
      const sheet = strFromU8(archive[`xl/worksheets/sheet${index + 2}.xml`]);
      const rows = [...sheet.matchAll(/<row\b[^>]*>(.*?)<\/row>/g)].map((match) => match[1]);
      // Headers occupy three rows; section headings contain no numeric cells.
      const values = rows.flatMap((row) => {
        const numbers = [...row.matchAll(/<c\b([^>]*)>(.*?)<\/c>/g)]
          .filter((cell) => !/\bt="s"/.test(cell[1]))
          .map((cell) => cell[2].match(/^<v>([^<]+)<\/v>$/))
          .filter((value) => value !== null)
          .map((value) => Number(value![1]));
        return numbers.length ? [numbers] : [];
      });
      expect(values).toEqual(LINES[kind].map((line) => [
        ...model.entities.map((entity) => round2(lineValue(line, entity[kind])) || 0),
        round2(lineValue(line, model.eliminations[kind])) || 0,
        round2(lineValue(line, model.consolidated[kind])) || 0,
      ]));
      expect(sheet).toContain('width="40"');
    }
    expect(strFromU8(archive['xl/styles.xml'])).toContain('[Red]-#,##0.00');
  });

  it.each([
    ['income_statement', 'Income Statement'],
    ['balance_sheet', 'Balance Sheet'],
    ['cash_flow', 'Cash Flow'],
  ])('exports only the requested %s statement and report metadata', async (reportType, name) => {
    const response = await GET(request(reportType));
    expect(response.status).toBe(200);
    const archive = unzipSync(new Uint8Array(await response.arrayBuffer()));
    const workbook = strFromU8(archive['xl/workbook.xml']);
    expect(workbook.match(/<sheet\b/g)).toHaveLength(2);
    expect(workbook).toContain(`name="${name}"`);
  });

});
