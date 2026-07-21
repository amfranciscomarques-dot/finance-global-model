-- Phase 0 (international extensions program, UNIFIED-PLAN.md §5.1) — additive only:
-- nullable tax/customs attributes + the append-only AuditEvent log + the
-- versioned RuleSet policy store. No existing column or table is touched, so
-- seeded data and golden values hold.

-- AlterTable
ALTER TABLE "Entity" ADD COLUMN "defaultIncoterm" TEXT;
ALTER TABLE "Entity" ADD COLUMN "vatNumber" TEXT;

-- AlterTable
ALTER TABLE "IntercompanyTransaction" ADD COLUMN "incoterm" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "countryOfOrigin" TEXT;
ALTER TABLE "Product" ADD COLUMN "hsCode" TEXT;

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actor" TEXT NOT NULL DEFAULT 'system',
    "actionType" TEXT NOT NULL,
    "entityCodes" TEXT NOT NULL DEFAULT '[]',
    "description" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "RuleSet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "domain" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "rows" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_actionType_idx" ON "AuditEvent"("actionType");

-- CreateIndex
CREATE INDEX "RuleSet_domain_isActive_idx" ON "RuleSet"("domain", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RuleSet_domain_version_key" ON "RuleSet"("domain", "version");
