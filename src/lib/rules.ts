// ============================================================
// RULE SETS (Phase 0 — international program, UNIFIED-PLAN.md §5.1)
//
// Generic loader for the versioned policy store ("policy as data, not code").
// Each domain (vat, retention, sod, customs, ...) keeps its rules as a JSON
// array in the RuleSet table; engines stay dumb and interpret whatever the
// active, latest-version row holds. Every rule object is expected to carry
// its own provenance: `legalBasis` and `confidence` ('verified' | 'assumption'
// | 'to-verify') — the loader passes rows through unvalidated, because each
// domain validates against its own zod/type contract.
//
// Fallback contract: if no active rule set exists for the domain (fresh demo,
// pre-seed), the caller's in-code defaults are used. This keeps every engine
// runnable with zero seeding while letting real deployments version policy
// without a code change.
// ============================================================

import type { PrismaClient } from '@prisma/client';

export interface RuleSetResult<T> {
  rows: T[];
  source: 'database' | 'fallback';
  version: string | null; // null when the fallback was used
}

export async function loadRuleSet<T>(
  db: PrismaClient,
  domain: string,
  fallback: T[],
): Promise<RuleSetResult<T>> {
  // Version strings are lexicographically sortable ("2026-07-20.v1"), so the
  // latest active version is a plain descending sort.
  const ruleSet = await db.ruleSet.findFirst({
    where: { domain, isActive: true },
    orderBy: { version: 'desc' },
  });

  if (!ruleSet) {
    return { rows: fallback, source: 'fallback', version: null };
  }

  try {
    const rows = JSON.parse(ruleSet.rows);
    if (!Array.isArray(rows)) throw new Error('rows is not an array');
    return { rows: rows as T[], source: 'database', version: ruleSet.version };
  } catch (error) {
    // A corrupt rule set must not take the engine down: log and fall back to
    // the in-code defaults, which are the reviewed last-known-good policy.
    console.error(`RuleSet '${domain}' v${ruleSet.version} is corrupt; using in-code fallback.`, error);
    return { rows: fallback, source: 'fallback', version: null };
  }
}

// Persist a new version of a domain's rule set. Older versions are kept (the
// table is the version history); only the latest isActive row is read.
export async function saveRuleSet<T>(
  db: PrismaClient,
  domain: string,
  version: string,
  rows: T[],
) {
  return db.ruleSet.create({
    data: { domain, version, rows: JSON.stringify(rows) },
  });
}
