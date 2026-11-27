import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../src/db/schema';
import {
  createPoolConfig,
  resolveSslConfig,
  sanitizeConnectionStringSslParams,
  sanitizePostgresErrorMessage,
} from '../src/db';
import { AppError, classifyDatabaseError } from '../src/backend/infrastructure/error-classifier';
import { createPostgresRepositoryBundle } from '../src/backend/repositories/postgres';
import { AdminService } from '../src/backend/services/admin.service';
import { EXPECTED_TEST_ENDPOINT_FINGERPRINT } from './migrate-json-to-pg';

export interface Stage4B10VerificationReport {
  checkedAt: string;
  stage: '4B.10_B6_PARTIAL_UNIQUE_INDEX';
  targetDatabase: string;
  targetFingerprint: string;
  matchesExpectedTestBranch: boolean;
  tlsRejectUnauthorized: boolean;
  autocommitVerifiedOutsideTransaction: boolean;
  ddlExecuted: string;
  verification: {
    indexName: string;
    existsInPgClass: boolean;
    existsInPgIndexes: boolean;
    isUnique: boolean;
    isValid: boolean;
    isReady: boolean;
    isLive: boolean;
    definitionMatchesExpected: boolean;
    indexDef: string | null;
    invalidOrUnreadyIndexCount: number;
  };
  liveTests: {
    case1DuplicatePendingRejected: boolean;
    case2DifferentEmailsAllowed: boolean;
    case3AcceptedAllowsNewPending: boolean;
    case4UppercaseWhitespaceBlockedByPgIndex: boolean;
    case5ParallelRequestsMaxOnePending: boolean;
    case6ErrorClassifierMaps23505To409: boolean;
    allPassed: boolean;
  };
  postCleanupState: {
    adminInvitationsRowCount: number;
    totalPgRowsAcross27Tables: number;
    cleanupVerified: boolean;
  };
  error?: string;
}

const TARGET_DDL = `CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_admin_invitations_pending_email ON admin_invitations (LOWER(TRIM(email))) WHERE status = 'PENDING';`;

function computeHostnameFingerprint(connectionString: string): {
  fingerprint: string;
  isLocalhost: boolean;
} {
  const parsed = new URL(connectionString);
  const hostname = parsed.hostname.toLowerCase();
  const isLocalhost =
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
  const fingerprint = crypto.createHash('sha256').update(hostname).digest('hex').slice(0, 12);
  return { fingerprint, isLocalhost };
}

export async function runStage4B10PartialUniqueIndexImplementation(options?: {
  directUrl?: string;
  pooledUrl?: string;
  persistReport?: boolean;
  reportPath?: string;
}): Promise<Stage4B10VerificationReport> {
  const directRaw = (options?.directUrl ?? process.env.DATABASE_URL_DIRECT ?? '').trim();
  const pooledRaw = (options?.pooledUrl ?? process.env.DATABASE_URL ?? directRaw).trim();
  const reportFilePath =
    options?.reportPath ?? path.resolve(process.cwd(), 'data', 'pg-stage4b10-report.json');

  if (!directRaw) {
    throw new Error('DATABASE_URL_DIRECT belum tersedia di runtime process.');
  }

  const { fingerprint, isLocalhost } = computeHostnameFingerprint(directRaw);
  const tls = resolveSslConfig(directRaw, false);
  const rejectUnauthorized = typeof tls === 'object' ? Boolean(tls.rejectUnauthorized) : false;

  if (!isLocalhost && !rejectUnauthorized) {
    throw new Error('Konfigurasi TLS wajib rejectUnauthorized: true sebelum menjalankan DDL.');
  }

  if (fingerprint !== EXPECTED_TEST_ENDPOINT_FINGERPRINT) {
    throw new Error(
      `ABORTED: Endpoint fingerprint (${fingerprint}) tidak cocok dengan target codepath-etl-test (${EXPECTED_TEST_ENDPOINT_FINGERPRINT}).`
    );
  }

  const directClient = new pg.Client({
    connectionString: sanitizeConnectionStringSslParams(directRaw),
    connectionTimeoutMillis: 10000,
    ssl: tls,
  });

  await directClient.connect();

  let autocommitVerified = false;
  let verificationResult: Stage4B10VerificationReport['verification'] = {
    indexName: 'uq_admin_invitations_pending_email',
    existsInPgClass: false,
    existsInPgIndexes: false,
    isUnique: false,
    isValid: false,
    isReady: false,
    isLive: false,
    definitionMatchesExpected: false,
    indexDef: null,
    invalidOrUnreadyIndexCount: 0,
  };

  try {
    // Tahap A Pre-check: Confirm clean state & zero transaction block (autocommit mode)
    const xactRes = await directClient.query(
      'SELECT pg_current_xact_id_if_assigned()::text AS current_xid'
    );
    autocommitVerified = xactRes.rows[0]?.current_xid === null;
    if (!autocommitVerified) {
      throw new Error('ABORTED: Koneksi DATABASE_URL_DIRECT berada di dalam transaction block.');
    }

    const dupRes = await directClient.query(`
      SELECT COUNT(*)::int AS dup_groups
      FROM (
        SELECT LOWER(TRIM(email))
        FROM public.admin_invitations
        WHERE status = 'PENDING'
        GROUP BY LOWER(TRIM(email))
        HAVING COUNT(*) > 1
      ) d
    `);
    const dupGroups = Number(dupRes.rows[0]?.dup_groups ?? 0);
    if (dupGroups > 0) {
      throw new Error(`ABORTED: Ditemukan ${dupGroups} grup duplikasi PENDING sebelum DDL.`);
    }

    // Tahap A — Execute ONLY the approved DDL in autocommit mode outside any transaction block
    await directClient.query(TARGET_DDL);

    // Tahap B — Verify index validity & definition via pg_class, pg_index, pg_indexes
    const idxPgRes = await directClient.query(`
      SELECT
        idx_cls.relname AS index_name,
        pi.indisunique AS is_unique,
        pi.indisvalid AS is_valid,
        pi.indisready AS is_ready,
        pi.indislive AS is_live,
        pg_get_indexdef(idx_cls.oid) AS index_def
      FROM pg_index pi
      JOIN pg_class tbl_cls ON tbl_cls.oid = pi.indrelid
      JOIN pg_namespace tbl_ns ON tbl_ns.oid = tbl_cls.relnamespace
      JOIN pg_class idx_cls ON idx_cls.oid = pi.indexrelid
      WHERE tbl_ns.nspname = 'public'
        AND tbl_cls.relname = 'admin_invitations'
      ORDER BY idx_cls.relname ASC
    `);

    const pgIndexesRes = await directClient.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'admin_invitations'
        AND indexname = 'uq_admin_invitations_pending_email'
    `);

    const targetRow = idxPgRes.rows.find(
      (r) => r.index_name === 'uq_admin_invitations_pending_email'
    );
    const pgIndexesRow = pgIndexesRes.rows[0];
    const invalidIndexes = idxPgRes.rows.filter((r) => !r.is_valid || !r.is_ready);
    const actualDef = targetRow ? String(targetRow.index_def) : null;
    const normDef = actualDef ? actualDef.toLowerCase().replace(/\s+/g, ' ') : '';
    const definitionMatchesExpected = Boolean(
      normDef.includes('create unique index uq_admin_invitations_pending_email') &&
        normDef.includes('on public.admin_invitations') &&
        normDef.includes('lower(') &&
        (normDef.includes('btrim(') || normDef.includes('trim(both from')) &&
        normDef.includes("where (status = 'pending'::invitation_status)")
    );

    verificationResult = {
      indexName: 'uq_admin_invitations_pending_email',
      existsInPgClass: Boolean(targetRow),
      existsInPgIndexes: Boolean(pgIndexesRow),
      isUnique: Boolean(targetRow?.is_unique),
      isValid: Boolean(targetRow?.is_valid),
      isReady: Boolean(targetRow?.is_ready),
      isLive: Boolean(targetRow?.is_live),
      definitionMatchesExpected,
      indexDef: actualDef,
      invalidOrUnreadyIndexCount: invalidIndexes.length,
    };

    if (
      !verificationResult.existsInPgClass ||
      !verificationResult.existsInPgIndexes ||
      !verificationResult.isUnique ||
      !verificationResult.isValid ||
      !verificationResult.isReady ||
      !verificationResult.definitionMatchesExpected ||
      verificationResult.invalidOrUnreadyIndexCount > 0
    ) {
      throw new Error(
        `Index uq_admin_invitations_pending_email gagal verifikasi Tahap B: ${JSON.stringify(verificationResult)}`
      );
    }

    // Tahap D — Live PG Tests against codepath-etl-test with deterministic 100% cleanup
    const runTag = `stage4b10-b6-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const testPool = new pg.Pool(createPoolConfig(pooledRaw, false));
    const db = drizzle(testPool, { schema });
    const getPgRepos = () => createPostgresRepositoryBundle(db);
    const repos = getPgRepos();
    const adminSvc = new AdminService(getPgRepos);

    const liveTests = {
      case1DuplicatePendingRejected: false,
      case2DifferentEmailsAllowed: false,
      case3AcceptedAllowsNewPending: false,
      case4UppercaseWhitespaceBlockedByPgIndex: false,
      case5ParallelRequestsMaxOnePending: false,
      case6ErrorClassifierMaps23505To409: false,
      allPassed: false,
    };

    try {
      // Case 1 & 6: Two sequential PENDING invitations for same email rejected by PG + mapped to 409
      const email1 = `${runTag}-case1@example.invalid`;
      const hash1a = crypto.randomBytes(32).toString('hex');
      const hash1b = crypto.randomBytes(32).toString('hex');
      await repos.tokens.createAdminInvitation({
        email: email1,
        name: 'Stage 4B10 Test 1A',
        role: 'ADMIN',
        tokenHash: hash1a,
        invitedByUserId: 'system',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });

      let dupErr: unknown = null;
      try {
        await repos.tokens.createAdminInvitation({
          email: email1,
          name: 'Stage 4B10 Test 1B',
          role: 'ADMIN',
          tokenHash: hash1b,
          invitedByUserId: 'system',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        });
      } catch (err) {
        dupErr = err;
      }

      if (
        dupErr instanceof AppError &&
        dupErr.statusCode === 409 &&
        dupErr.appCode === 'UNIQUE_VIOLATION' &&
        dupErr.sqlState === '23505' &&
        dupErr.constraint === 'uq_admin_invitations_pending_email' &&
        dupErr.message.includes('PENDING')
      ) {
        liveTests.case1DuplicatePendingRejected = true;
        liveTests.case6ErrorClassifierMaps23505To409 = true;
      }

      // Case 2: Different emails can create PENDING invitations
      const email2a = `${runTag}-case2a@example.invalid`;
      const email2b = `${runTag}-case2b@example.invalid`;
      const inv2a = await repos.tokens.createAdminInvitation({
        email: email2a,
        name: 'Stage 4B10 Test 2A',
        role: 'ADMIN',
        tokenHash: crypto.randomBytes(32).toString('hex'),
        invitedByUserId: 'system',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      const inv2b = await repos.tokens.createAdminInvitation({
        email: email2b,
        name: 'Stage 4B10 Test 2B',
        role: 'ADMIN',
        tokenHash: crypto.randomBytes(32).toString('hex'),
        invitedByUserId: 'system',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      if (inv2a.status === 'PENDING' && inv2b.status === 'PENDING') {
        liveTests.case2DifferentEmailsAllowed = true;
      }

      // Case 3: ACCEPTED status does NOT block new PENDING invitation for same email
      const email3 = `${runTag}-case3@example.invalid`;
      const inv3a = await repos.tokens.createAdminInvitation({
        email: email3,
        name: 'Stage 4B10 Test 3A',
        role: 'ADMIN',
        tokenHash: crypto.randomBytes(32).toString('hex'),
        invitedByUserId: 'system',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      const acceptedOk = await repos.tokens.acceptAdminInvitation(inv3a.id);
      const inv3b = await repos.tokens.createAdminInvitation({
        email: email3,
        name: 'Stage 4B10 Test 3B',
        role: 'ADMIN',
        tokenHash: crypto.randomBytes(32).toString('hex'),
        invitedByUserId: 'system',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      });
      if (acceptedOk && inv3b.status === 'PENDING') {
        liveTests.case3AcceptedAllowsNewPending = true;
      }

      // Case 4: Raw SQL insert with uppercase & whitespace blocked at PostgreSQL index level
      const email4Lower = `${runTag}-case4@example.invalid`;
      const email4Dirty = `  ${runTag.toUpperCase()}-CASE4@Example.INVALID  `;
      const expiresAt = new Date(Date.now() + 3600_000);
      await directClient.query(
        `INSERT INTO public.admin_invitations (id, email, name, role, token_hash, status, expires_at)
         VALUES ($1, $2, $3, 'ADMIN', $4, 'PENDING', $5)`,
        [`inv-${runTag}-4a`, email4Lower, 'Case 4 Lower', crypto.randomBytes(32).toString('hex'), expiresAt]
      );
      let rawNormErr: unknown = null;
      try {
        await directClient.query(
          `INSERT INTO public.admin_invitations (id, email, name, role, token_hash, status, expires_at)
           VALUES ($1, $2, $3, 'ADMIN', $4, 'PENDING', $5)`,
          [`inv-${runTag}-4b`, email4Dirty, 'Case 4 Dirty', crypto.randomBytes(32).toString('hex'), expiresAt]
        );
      } catch (err) {
        rawNormErr = err;
      }
      const classifiedRaw = classifyDatabaseError(rawNormErr);
      if (
        classifiedRaw &&
        classifiedRaw.statusCode === 409 &&
        classifiedRaw.sqlState === '23505' &&
        classifiedRaw.constraint === 'uq_admin_invitations_pending_email'
      ) {
        liveTests.case4UppercaseWhitespaceBlockedByPgIndex = true;
      }

      // Case 5: Two parallel requests for the same email produce strictly <= 1 PENDING row
      const email5Raw = `${runTag}-case5-raw@example.invalid`;
      const [p1, p2] = await Promise.allSettled([
        repos.tokens.createAdminInvitation({
          email: email5Raw,
          name: 'Parallel Raw A',
          role: 'ADMIN',
          tokenHash: crypto.randomBytes(32).toString('hex'),
          invitedByUserId: 'system',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        }),
        repos.tokens.createAdminInvitation({
          email: `  ${email5Raw.toUpperCase()}  `,
          name: 'Parallel Raw B',
          role: 'ADMIN',
          tokenHash: crypto.randomBytes(32).toString('hex'),
          invitedByUserId: 'system',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        }),
      ]);
      const rawSuccesses = [p1, p2].filter((r) => r.status === 'fulfilled').length;
      const rawRejected = [p1, p2].find((r) => r.status === 'rejected') as
        | PromiseRejectedResult
        | undefined;
      const countRawRes = await directClient.query(
        `SELECT COUNT(*)::int AS cnt FROM public.admin_invitations WHERE LOWER(TRIM(email)) = $1 AND status = 'PENDING'`,
        [email5Raw]
      );

      // Also test two parallel AdminService.createAdminInvitation calls for same email
      const email5Svc = `${runTag}-case5-svc@example.invalid`;
      await Promise.allSettled([
        adminSvc.createAdminInvitation({ email: email5Svc, name: 'Parallel Svc A', role: 'ADMIN' }),
        adminSvc.createAdminInvitation({
          email: ` ${email5Svc.toUpperCase()} `,
          name: 'Parallel Svc B',
          role: 'ADMIN',
        }),
      ]);
      const countSvcRes = await directClient.query(
        `SELECT COUNT(*)::int AS cnt FROM public.admin_invitations WHERE LOWER(TRIM(email)) = $1 AND status = 'PENDING'`,
        [email5Svc]
      );

      if (
        rawSuccesses === 1 &&
        rawRejected?.reason instanceof AppError &&
        rawRejected.reason.statusCode === 409 &&
        Number(countRawRes.rows[0]?.cnt) === 1 &&
        Number(countSvcRes.rows[0]?.cnt) <= 1 &&
        Number(countSvcRes.rows[0]?.cnt) >= 1
      ) {
        liveTests.case5ParallelRequestsMaxOnePending = true;
      }

      liveTests.allPassed =
        liveTests.case1DuplicatePendingRejected &&
        liveTests.case2DifferentEmailsAllowed &&
        liveTests.case3AcceptedAllowsNewPending &&
        liveTests.case4UppercaseWhitespaceBlockedByPgIndex &&
        liveTests.case5ParallelRequestsMaxOnePending &&
        liveTests.case6ErrorClassifierMaps23505To409;
    } finally {
      // Deterministic cleanup of all synthetic rows created during Stage 4B.10 verification
      await directClient.query(`DELETE FROM public.admin_invitations WHERE LOWER(TRIM(email)) LIKE $1`, [
        `${runTag}%`,
      ]);
      await directClient.query(`DELETE FROM public.audit_logs WHERE LOWER(TRIM(target_email)) LIKE $1`, [
        `${runTag}%`,
      ]);
      await testPool.end().catch(() => undefined);
    }

    const invCountRes = await directClient.query(
      'SELECT COUNT(*)::int AS cnt FROM public.admin_invitations'
    );
    const adminInvitationsRowCount = Number(invCountRes.rows[0]?.cnt ?? -1);

    const tablesRes = await directClient.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
    );
    let totalPgRowsAcross27Tables = 0;
    for (const row of tablesRes.rows as Array<{ tablename: string }>) {
      const cRes = await directClient.query(`SELECT COUNT(*)::int AS c FROM "public"."${row.tablename}"`);
      totalPgRowsAcross27Tables += Number(cRes.rows[0]?.c ?? 0);
    }

    const report: Stage4B10VerificationReport = {
      checkedAt: new Date().toISOString(),
      stage: '4B.10_B6_PARTIAL_UNIQUE_INDEX',
      targetDatabase: 'codepath-etl-test',
      targetFingerprint: fingerprint,
      matchesExpectedTestBranch: fingerprint === EXPECTED_TEST_ENDPOINT_FINGERPRINT,
      tlsRejectUnauthorized: rejectUnauthorized || isLocalhost,
      autocommitVerifiedOutsideTransaction: autocommitVerified,
      ddlExecuted: TARGET_DDL,
      verification: verificationResult,
      liveTests,
      postCleanupState: {
        adminInvitationsRowCount,
        totalPgRowsAcross27Tables,
        cleanupVerified: adminInvitationsRowCount === 0 && totalPgRowsAcross27Tables === 1392,
      },
    };

    if (options?.persistReport !== false) {
      const dir = path.dirname(reportFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmp = `${reportFilePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(report, null, 2), 'utf-8');
      fs.renameSync(tmp, reportFilePath);
    }

    return report;
  } catch (err) {
    throw new Error(sanitizePostgresErrorMessage(err));
  } finally {
    await directClient.end().catch(() => undefined);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runStage4B10PartialUniqueIndexImplementation()
    .then((report) => {
      console.info(JSON.stringify(report, null, 2));
      if (!report.liveTests.allPassed || !report.postCleanupState.cleanupVerified) {
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error('[Stage 4B.10] Gagal:', sanitizePostgresErrorMessage(err));
      process.exit(1);
    });
}
