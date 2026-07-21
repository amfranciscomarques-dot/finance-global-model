import { beforeEach, afterAll, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { appendAuditEvent, auditFromRequest, getSessionActor } from '@/lib/audit/log';
import { SESSION_COOKIE, signSession } from '@/lib/auth/session';

// ============================================================
// Phase 0 — append-only audit log. Runs against the isolated test DB
// (src/test/setup-db.ts); the AuditEvent table is wiped per test so counts
// are deterministic even if other suites (or the app) wrote events first.
// ============================================================

beforeEach(async () => {
  await db.auditEvent.deleteMany();
});

afterAll(async () => {
  await db.$disconnect();
});

describe('appendAuditEvent', () => {
  it('persists a minimal event with append-only defaults', async () => {
    const event = await appendAuditEvent(db, {
      actionType: 'entity',
      description: 'Entity MERID created',
    });

    expect(event.actor).toBe('system');
    expect(event.entityCodes).toBe('[]');
    expect(event.details).toBe('{}');
    expect(event.createdAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('round-trips actor, entity codes and details exactly', async () => {
    await appendAuditEvent(db, {
      actor: 'preparer@demo.local',
      actionType: 'consolidation',
      entityCodes: ['MERID', 'MSUB'],
      description: 'Consolidation run for 2024-12 (base scenario) — completed',
      details: { period: '2024-12', scenarioType: 'base', eliminationsApplied: 2 },
    });

    const rows = await db.auditEvent.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].actor).toBe('preparer@demo.local');
    expect(JSON.parse(rows[0].entityCodes)).toEqual(['MERID', 'MSUB']);
    expect(JSON.parse(rows[0].details)).toEqual({
      period: '2024-12',
      scenarioType: 'base',
      eliminationsApplied: 2,
    });
  });

  it('appends — repeated calls insert new rows, never mutate', async () => {
    const first = await appendAuditEvent(db, { actionType: 'fx', description: 'rate 1' });
    const second = await appendAuditEvent(db, { actionType: 'fx', description: 'rate 2' });

    expect(second.id).not.toBe(first.id);
    expect(await db.auditEvent.count()).toBe(2);
    const unchanged = await db.auditEvent.findUniqueOrThrow({ where: { id: first.id } });
    expect(unchanged.description).toBe('rate 1');
  });
});

describe('getSessionActor / auditFromRequest', () => {
  it('returns null without a session cookie, and auditFromRequest falls back to system', async () => {
    const request = new NextRequest('http://localhost/api/entities', { method: 'POST' });

    expect(await getSessionActor(request)).toBeNull();

    const event = await auditFromRequest(db, request, {
      actionType: 'entity',
      description: 'no-session write',
    });
    expect(event.actor).toBe('system');
  });

  it('binds the session user email as the actor', async () => {
    const token = await signSession({
      sub: 'u1',
      email: 'approver@demo.local',
      name: 'Demo Approver',
      role: 'approver',
    });
    const request = new NextRequest('http://localhost/api/entities', {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });

    expect(await getSessionActor(request)).toBe('approver@demo.local');

    const event = await auditFromRequest(db, request, {
      actionType: 'entity',
      entityCodes: ['MERID'],
      description: 'Entity MERID updated',
    });
    expect(event.actor).toBe('approver@demo.local');
  });

  it('rejects a tampered token and falls back to system', async () => {
    const token = await signSession({
      sub: 'u1',
      email: 'preparer@demo.local',
      name: 'Demo Preparer',
      role: 'preparer',
    });
    const request = new NextRequest('http://localhost/api/entities', {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE}=${token.slice(0, -2)}xx` },
    });

    expect(await getSessionActor(request)).toBeNull();
  });
});
