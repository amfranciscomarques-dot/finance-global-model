// ============================================================
// AUDIT LOG (Phase 0 — international program, UNIFIED-PLAN.md §5.1)
//
// Thin append-only writer over the AuditEvent table. Rows are INSERTed and
// never updated or deleted — state changes are reconstructed by replaying the
// log, so "edit" actions record before/after payloads in `details` instead of
// mutating history.
//
// `getSessionActor` binds the HMAC session cookie (src/lib/auth/session.ts)
// to the event's `actor`, so every mutation route can answer "who did this".
// Routes that fail to resolve a session still log — as 'system' — because a
// missing audit row is worse than a generic actor.
// ============================================================

import type { NextRequest } from 'next/server';
import type { PrismaClient } from '@prisma/client';
import { SESSION_COOKIE, verifySession } from '@/lib/auth/session';

export interface AuditEventInput {
  actor?: string;                      // session user email; defaults to 'system'
  actionType: string;                  // consolidation, entity, import, fx, pack, ...
  entityCodes?: string[];              // affected entities (empty = not entity-scoped)
  description: string;                 // human-readable one-liner
  details?: Record<string, unknown>;   // action-specific payload (JSON)
}

export async function appendAuditEvent(db: PrismaClient, event: AuditEventInput) {
  return db.auditEvent.create({
    data: {
      actor: event.actor ?? 'system',
      actionType: event.actionType,
      entityCodes: JSON.stringify(event.entityCodes ?? []),
      description: event.description,
      details: JSON.stringify(event.details ?? {}),
    },
  });
}

// Resolve the session user from the request cookie. Accepts any Request (not
// just NextRequest) so route tests can call handlers with plain `Request`
// objects. Returns null when there is no valid session
// (expired/malformed/absent) — the caller decides the fallback ('system' for
// audit logging, 401 for authorization, which the middleware already enforces
// upstream).
export async function getSessionActor(request: NextRequest | Request): Promise<string | null> {
  const cookieHeader = request.headers.get('cookie') ?? '';
  const token = cookieHeader
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  const session = await verifySession(token);
  return session?.email ?? null;
}

// Convenience for mutation routes: resolve the actor and append in one call.
export async function auditFromRequest(
  db: PrismaClient,
  request: NextRequest | Request,
  event: Omit<AuditEventInput, 'actor'>,
) {
  const actor = await getSessionActor(request);
  return appendAuditEvent(db, { ...event, actor: actor ?? 'system' });
}
