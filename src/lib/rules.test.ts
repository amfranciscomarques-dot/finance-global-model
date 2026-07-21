import { beforeEach, afterAll, describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { loadRuleSet, saveRuleSet } from '@/lib/rules';

// ============================================================
// Phase 0 — versioned rule-set loader. The contract every Phase 1–4 engine
// relies on: active latest version wins; missing or corrupt rows fall back to
// the caller's in-code defaults instead of failing.
// ============================================================

interface DemoRule {
  key: string;
  value: number;
  legalBasis: string;
  confidence: 'verified' | 'assumption' | 'to-verify';
}

const FALLBACK: DemoRule[] = [
  { key: 'std', value: 23, legalBasis: 'CIVA art. 18.º', confidence: 'verified' },
];

beforeEach(async () => {
  await db.ruleSet.deleteMany();
});

afterAll(async () => {
  await db.$disconnect();
});

describe('loadRuleSet', () => {
  it('returns the in-code fallback when the domain has no rows', async () => {
    const result = await loadRuleSet<DemoRule>(db, 'demo', FALLBACK);

    expect(result.source).toBe('fallback');
    expect(result.version).toBeNull();
    expect(result.rows).toEqual(FALLBACK);
  });

  it('reads the active rule set from the database', async () => {
    await saveRuleSet(db, 'demo', '2026-07-20.v1', [
      { key: 'std', value: 21, legalBasis: 'Ley 37/1992', confidence: 'to-verify' },
    ]);

    const result = await loadRuleSet<DemoRule>(db, 'demo', FALLBACK);

    expect(result.source).toBe('database');
    expect(result.version).toBe('2026-07-20.v1');
    expect(result.rows).toEqual([
      { key: 'std', value: 21, legalBasis: 'Ley 37/1992', confidence: 'to-verify' },
    ]);
  });

  it('picks the latest active version and ignores older or inactive ones', async () => {
    await saveRuleSet(db, 'demo', '2026-07-20.v1', [{ key: 'std', value: 20, legalBasis: 'old', confidence: 'assumption' }]);
    await saveRuleSet(db, 'demo', '2026-07-21.v1', [{ key: 'std', value: 21, legalBasis: 'new', confidence: 'verified' }]);
    await db.ruleSet.create({
      data: { domain: 'demo', version: '2026-07-22.v1', rows: '[]', isActive: false },
    });

    const result = await loadRuleSet<DemoRule>(db, 'demo', FALLBACK);

    expect(result.version).toBe('2026-07-21.v1');
    expect(result.rows[0].value).toBe(21);
  });

  it('scopes rule sets by domain', async () => {
    await saveRuleSet(db, 'other', '2026-07-20.v1', [{ key: 'x', value: 1, legalBasis: 'n/a', confidence: 'assumption' }]);

    const result = await loadRuleSet<DemoRule>(db, 'demo', FALLBACK);
    expect(result.source).toBe('fallback');
  });

  it('falls back when the stored JSON is corrupt', async () => {
    await db.ruleSet.create({
      data: { domain: 'demo', version: '2026-07-20.v1', rows: '{not-json', isActive: true },
    });

    const result = await loadRuleSet<DemoRule>(db, 'demo', FALLBACK);
    expect(result.source).toBe('fallback');
    expect(result.rows).toEqual(FALLBACK);
  });
});
