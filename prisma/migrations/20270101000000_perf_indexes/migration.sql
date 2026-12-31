-- DropIndex
-- Redundant with the unique indexes on the same leading columns.
DROP INDEX "weight_entry_userId_date_idx";

-- DropIndex
-- Redundant with the unique index on (userId, date, type).
DROP INDEX "measurement_userId_date_idx";

-- CreateIndex
-- PostgreSQL does not index foreign key columns automatically; Photo lookups by
-- weightEntryId (and ON DELETE SET NULL) need this index.
CREATE INDEX "photo_weightEntryId_idx" ON "photo"("weightEntryId");

-- CreateIndex
-- Support expiring-session and expiring-verification cleanup queries.
CREATE INDEX "session_expiresAt_idx" ON "session"("expiresAt");

-- CreateIndex
CREATE INDEX "verification_expiresAt_idx" ON "verification"("expiresAt");
