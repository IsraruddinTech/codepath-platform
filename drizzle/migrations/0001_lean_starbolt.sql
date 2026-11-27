-- CodePath Stage 4B.10 (B.6): Idempotent migration sync for partial unique index on admin_invitations.
-- Note: For live/production tables, run `CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS` outside a
-- transaction block via DATABASE_URL_DIRECT BEFORE `drizzle-kit migrate`; `IF NOT EXISTS` keeps
-- `drizzle-kit migrate` safe inside its transaction block without failing or recreating the index.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_admin_invitations_pending_email" ON "admin_invitations" USING btree (LOWER(TRIM("email"))) WHERE "admin_invitations"."status" = 'PENDING';