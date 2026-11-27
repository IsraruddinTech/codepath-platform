# STAGE H — CONTROLLED POSTGRESQL MIGRATION 0003 PREFLIGHT & SAFETY VALIDATION REPORT

**Proyek**: CodePath  
**Tahap**: Stage H — Controlled PostgreSQL Migration 0003 Preflight & Safety Validation  
**Mode Pelaksanaan**: **STRICTLY READ-ONLY** (Zero DDL, Zero DML, Zero Migration Execution, Zero Code/SQL Edit, Zero Secret/Env Change, Zero Deployment)  
**Tanggal Audit**: 2026-11-24 (UTC)  
**Target Migrasi yang Diaudit**: `drizzle/migrations/0003_shared_ip_rate_limits.sql`  
**Target Staging yang Direncanakan**: Database `neondb` / Schema `public` / Neon Branch `codepath-etl-test` (Fingerprint `5f90029e6199`)  
**Keputusan Akhir Stage H**: **`NO-GO / BLOCKED`**

---

## 1. Executive Summary

Audit preflight dan validasi keselamatan secara menyeluruh (**strictly read-only**) telah diselesaikan sebelum penerapan `drizzle/migrations/0003_shared_ip_rate_limits.sql` ke database Neon staging (`neondb`, schema `public`, branch `codepath-etl-test`, fingerprint `5f90029e6199`).

Seluruh aspek **teknis target staging, integritas skema, riwayat migrasi `0000`–`0002`, audit SQL Migration 0003, kompatibilitas Drizzle, kesiapan aplikasi Stage 4B.22–4B.24, dan rencana rollback** berstatus **PASS**:
- Target Neon staging teridentifikasi pasti sebagai branch non-production `codepath-etl-test` (`5f90029e6199`) melalui koneksi terenkripsi TLS ketat (`rejectUnauthorized: true`) pada kedua URL (`DATABASE_URL` pooled dan `DATABASE_URL_DIRECT` direct yang berbeda host).
- Skema aktual PostgreSQL utuh dan konsisten dengan baseline: **28 tabel**, **30 foreign keys**, **16 enums**, **80 indexes** (termasuk partial unique index B.6 `uq_admin_invitations_pending_email` yang valid & ready), dan **1.392 records** (`auth_rate_limits` memiliki **0 baris**).
- Riwayat migrasi `drizzle.__drizzle_migrations` memuat tepat **3 migrasi** (`0000`, `0001`, `0002`) dengan SHA-256 **100% cocok byte-for-byte** terhadap file SQL lokal. Migration `0003_shared_ip_rate_limits.sql` terkonfirmasi **belum diterapkan**.
- File `0003_shared_ip_rate_limits.sql` bersifat aman, non-destruktif, hanya memperbarui 2 `CHECK` constraints pada `auth_rate_limits` dari 3 scope menjadi tepat 8 scope (menambahkan 5 IP scope autentikasi, tanpa menyentuh `playground_eval_ip`, 27 tabel lain, kolom, maupun index).
- `drizzle-kit check` lulus (`Everything's fine`, exit code `0`), rantai snapshot `0002 -> 0003` valid (`chainMatch: true`), dan simulator kompatibilitas offline (`stage4b22`, `stage4b23`, `stage4b24`) membuktikan seluruh 8 scope, fail-closed HTTP `503`, HTTP `429` + `Retry-After`, rotasi HMAC dual-secret, serta cleanup scheduler berjalan sesuai spesifikasi.

Namun, berdasarkan aturan keselamatan mutlak Stage H.4, H.8, dan H.9, keputusan akhir Stage H adalah **`NO-GO / BLOCKED`** karena **3 blocker operasional dan integritas baseline yang belum terpenuhi**:

1. **BLOCKER-1 — Backup PostgreSQL Belum Tersedia (`FAIL`)**: Direktori `data/backups/` kosong (0 file backup), tidak ada dump PostgreSQL (`pg_dump`/Neon snapshot) di workspace, biner `pg_dump`/`pg_restore`/`psql`/`neon` tidak terpasang di container, serta shell tidak memegang kredensial `DATABASE_URL_DIRECT` maupun Neon API. Selain itu, skrip lokal `scripts/pg-backup.ts` hanya mencantumkan 27 tabel (belum mencakup tabel ke-28 `auth_rate_limits`) dan hanya membuat snapshot data JSON (bukan dump DDL/schema/migrations penuh).
2. **BLOCKER-2 — Restore Test Terisolasi & PITR Neon Belum Terverifikasi (`FAIL` / `NOT VERIFIED`)**: Tidak ada bukti uji restore PostgreSQL pada database/branch sementara terisolasi (`FAIL`), dan status PITR / retensi snapshot Neon tidak dapat diverifikasi tanpa akses resmi Neon Console/API (`NOT VERIFIED`). Sesuai Stage H.9: *"Jika backup PostgreSQL tidak dapat dipulihkan atau target Neon tidak dapat dipastikan, keputusan harus NO-GO."*
3. **BLOCKER-3 — Baseline JSON `data/database.json` Tidak Ditemukan (`FAIL`)**: Berkas `data/database.json` tidak ada pada snapshot container saat ini (`ENOENT`), sehingga checksum SHA-256 historis `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54` tidak dapat dihitung ulang dan diverifikasi. Kondisi ini juga menyebabkan 1 subtest baseline-immutability pada `stage4b22-rate-limit.test.ts` gagal (`ENOENT`) dan laporan diagnostik `pg-stage4b2-report.json` / `pg-stage4b3-report.json` / `ops-readiness-report.json` (`etlDryRun`) melaporkan `ERROR`/`FAIL`.

Tidak ada DDL, DML, migrasi, perubahan kode, perubahan SQL, ETL, maupun deployment yang dijalankan selama Stage H.

---

## 2. Target Neon Staging

Verifikasi target dilakukan menggunakan diagnostik startup read-only terbaru yang dihasilkan oleh runtime server pada `2026-11-24T15:26:53Z` (`data/ops-readiness-report.json`, `data/pg-stage4b1-report.json`, `data/pg-stage4b7-report.json`) serta probe read-only `GET /healthz` dan `GET /readyz`.

| Flag Validasi Stage H.1 | Status | Bukti Runtime Terverifikasi (Tanpa Kebocoran Secret/Host) |
|---|---|---|
| `TARGET_DATABASE_IDENTIFIED` | **TRUE (PASS)** | `databaseVerified: true`, `databaseMatchesUrlPath: true`, target database `neondb`, `currentSchema: "public"`, `targetSchemaIsPublic: true`. |
| `TARGET_BRANCH_IDENTIFIED` | **TRUE (PASS)** | Terverifikasi sebagai branch staging `codepath-etl-test` melalui pencocokan fingerprint deterministik `EXPECTED_TEST_ENDPOINT_FINGERPRINT` (`5f90029e6199`). |
| `TARGET_FINGERPRINT_MATCHED` | **TRUE (PASS)** | `algorithm: "sha256-hostname-prefix-12"`, `targetFingerprint: "5f90029e6199"`, `matchesExpectedTestBranch: true`. |
| `TARGET_IS_STAGING` | **TRUE (PASS)** | Fingerprint `5f90029e6199` sesuai dengan branch pengujian/staging `codepath-etl-test`. |
| `TARGET_IS_NOT_PRODUCTION` | **TRUE (PASS)** | Branch staging `codepath-etl-test` terpisah dari database production; tidak ada koneksi ke endpoint production. |
| `CONNECTION_TLS_VERIFIED` | **TRUE (PASS)** | `rejectUnauthorized: true`, `allowUnauthorizedDevDisabled: true`, `isLocalhost: false`, `sslQueryParamsStripped: true`, `tlsEnforcedForBoth: true` (pooled & direct). |
| `READ_ONLY_MODE_VERIFIED` | **TRUE (PASS)** | `transactionMode: "REPEATABLE READ READ ONLY"`, `writesPerformed: false`, `ddlExecuted: false`, `statementTimeout: "10s"`, `CODEPATH_FREEZE_SOURCE=true`. |

**Status Konektivitas & Health Runtime**:
- `CODEPATH_DB_DRIVER`: `postgres`
- `CODEPATH_FREEZE_SOURCE`: `true`
- `DATABASE_URL` (pooled): `configured: true`, `validUrl: true`, `looksLikePoolerHost: true`, `connected: true`, `select1Ok: true`, `existingPublicTableCount: 28`
- `DATABASE_URL_DIRECT` (direct): `configured: true`, `validUrl: true`, `looksLikePoolerHost: false`, `connected: true`, `select1Ok: true`, `existingPublicTableCount: 28`
- `distinctUrls: true`, `distinctHosts: true`, `overallOk: true`
- Probe live read-only: `GET /healthz` -> HTTP `200` (`{"status":"ok"}`), `GET /readyz` -> HTTP `200` (`{"status":"ready"}`)

> **Catatan Kerahasiaan**: Tidak ada `DATABASE_URL`, `DATABASE_URL_DIRECT`, hostname penuh, password, kredensial SMTP, `AUTH_RATE_LIMIT_HMAC_SECRET`, maupun token yang ditampilkan dalam laporan ini.

---

## 3. Fingerprint dan Branch Verification

- **Algoritma Fingerprint**: `sha256-hostname-prefix-12` (12 karakter hex pertama dari SHA-256 hostname endpoint direct).
- **Fingerprint Historis yang Diharapkan**: `5f90029e6199` (branch `codepath-etl-test`).
- **Fingerprint Aktual Terverifikasi**:
  - `data/pg-stage4b1-report.json` (`2026-11-24T15:26:53.365Z`): `5f90029e6199` (`matchesExpectedTestBranch: true`)
  - `data/pg-stage4b2-report.json` (`2026-11-24T15:26:53.370Z`): `5f90029e6199` (`matchesExpectedTestBranch: true`)
  - `data/pg-stage4b3-report.json` (`2026-11-24T15:26:53.372Z`): `5f90029e6199` (`matchesExpectedTestBranch: true`)
  - `data/pg-stage4b7-report.json` (`2026-11-24T15:26:53.468Z`): `5f90029e6199` (`matchesExpectedTestBranch: true`)
- **Pemisahan Koneksi Migrasi vs Runtime**: `drizzle.config.ts` mewajibkan `DATABASE_URL_DIRECT` (melempar error bila kosong), dan audit runtime mengonfirmasi `DATABASE_URL_DIRECT` mengarah ke host non-pooler yang berbeda dari `DATABASE_URL` (`distinctHosts: true`, `looksLikePoolerHost: false`).
- **Kesimpulan Verifikasi Target**: Target dipastikan 100% adalah Neon staging `codepath-etl-test` (`5f90029e6199`), bukan production dan bukan database lokal.

---

## 4. Database Schema Inspection

Sumber bukti: `data/pg-stage4b1-report.json` (`2026-11-24T15:26:53.365Z`, `REPEATABLE READ READ ONLY`, `writesPerformed: false`) dan `data/pg-stage4b7-report.json` (`2026-11-24T15:26:53.468Z`).

### 4.1 Ringkasan Objek Skema `public`

| Objek Database | Baseline Historis | Aktual Neon Staging (`5f90029e6199`) | Status |
|---|---:|---:|---|
| Tabel `public` | 28 | **28** (`missingTables: []`, `unexpectedPublicTables: []`) | **PASS** |
| Total Records | 1.392 | **1.392** | **PASS** |
| Foreign Keys | 30 | **30** | **PASS** |
| PostgreSQL Enums | 16 | **16** | **PASS** |
| Primary Keys | 28 | **28** | **PASS** |
| Unique Constraints | 7 | **7** | **PASS** |
| Check Constraints | 6 | **6** (3 di `auth_rate_limits`, 3 di tabel ekonomi/katalog) | **PASS** |
| Total Indexes | 80 | **80** (termasuk B.6 `uq_admin_invitations_pending_email` valid & ready) | **PASS** |

### 4.2 Distribusi 1.392 Records Aktual di PostgreSQL

| Tabel | Jumlah Baris Aktual |
|---|---:|
| `challenge_options` | 580 |
| `challenges` | 234 |
| `challenge_answers` | 234 |
| `lesson_blocks` | 221 |
| `lessons` | 41 |
| `modules` | 40 |
| `accessory_catalog` | 24 |
| `achievement_badges` | 11 |
| `learning_paths` | 4 |
| `users` (`usr-admin-1`: `SUPER_ADMIN`, `ACTIVE`, `emailVerified: true`) | 1 |
| `reward_configs` | 1 |
| `audit_logs` | 1 |
| 16 tabel operasional lain (`sessions`, `email_verification_tokens`, `password_reset_tokens`, `admin_invitations`, `capybara_profiles`, `coin_wallets`, `coin_transactions`, `user_accessories`, `equipped_accessories`, `user_badges`, `playground_drafts`, `lesson_progress`, `submissions`, `quiz_attempts`, `playground_progress`, `auth_rate_limits`) | 0 |
| **Total** | **1.392** |

### 4.3 Inspeksi Khusus Tabel `auth_rate_limits`

- **Keberadaan & Baris**: `tableExists: true`, `rowCount: 0`, `columnsCount: 7`, `expected7ColumnsPresent: true`, `hasPrimaryKey: true`.
- **Kolom (7)**: `rate_key` (`varchar(128)`, PK), `scope` (`varchar(32)`, NOT NULL), `attempts` (`integer`, DEFAULT 1, NOT NULL), `window_reset_at` (`timestamptz`, NOT NULL), `blocked_until` (`timestamptz`, NULL), `expires_at` (`timestamptz`, NOT NULL), `updated_at` (`timestamptz`, DEFAULT `now()`, NOT NULL).
- **Index (3 — seluruhnya valid & ready)**:
  1. `auth_rate_limits_pkey` — `UNIQUE btree (rate_key)`
  2. `idx_auth_rate_limits_expires_at` — `btree (expires_at)`
  3. `idx_auth_rate_limits_scope_expires_at` — `btree (scope, expires_at)`
- **CHECK Constraints Aktual (3 — status Migration 0002)**:
  1. `chk_auth_rate_limits_attempts_positive`: `CHECK ((attempts >= 1))`
  2. `chk_auth_rate_limits_scope`: hanya mengizinkan **3 scope** (`login`, `forgot_password`, `resend_verification`).
  3. `chk_auth_rate_limits_rate_key_format`: hanya mengizinkan pola 3 scope `^(login|forgot_password|resend_verification):[0-9a-f]{64}$`.
  - *Catatan diagnostik*: Pada output JSON `data/pg-stage4b1-report.json` baris 908 dan 914, substring `resend` tersanitasi oleh redaktor log menjadi `[REDACTED]_verification`. Berdasarkan verifikasi langsung file migrasi terpasang `0002_mushy_iron_patriot.sql` (SHA-256 cocok 100% dengan `drizzle.__drizzle_migrations` id=3), nilai aktual di PostgreSQL adalah `resend_verification`.
- **Status 5 IP Scope Baru**: `login_ip`, `register_ip`, `reset_password_ip`, `token_validate_ip`, `accept_invitation_ip` **BELUM** diterima oleh constraint database saat ini.
- **Konfirmasi Playground Limiter**: `playground_eval_ip` tidak ada pada skema PostgreSQL dan tetap diisolasi in-process (Option C Hybrid, 40 req/menit) pada `src/backend/api.ts:285-290`.

---

## 5. Migration History (`drizzle.__drizzle_migrations`)

Sumber bukti: `data/pg-stage4b1-report.json` (`drizzleMigrations`) dibandingkan dengan SHA-256 file lokal di `drizzle/migrations/`.

| ID DB | File Migrasi Lokal | Ukuran (Bytes) | SHA-256 File Lokal | SHA-256 di Neon `drizzle.__drizzle_migrations` | Status |
|---:|---|---:|---|---|---|
| 1 | `0000_volatile_silver_fox.sql` | 23.911 | `eec447938053c7f492c98b7f6cd139b919845ab9b402d1a7e7aeb5ed873ae5c3` | `eec447938053c7f492c98b7f6cd139b919845ab9b402d1a7e7aeb5ed873ae5c3` | **APPLIED & EXACT MATCH** |
| 2 | `0001_lean_starbolt.sql` | 577 | `6b8ed30b131bf61d2a50be50a6417c110d2af86e9f303f40676b2d3977edf507` | `6b8ed30b131bf61d2a50be50a6417c110d2af86e9f303f40676b2d3977edf507` | **APPLIED & EXACT MATCH** |
| 3 | `0002_mushy_iron_patriot.sql` | 1.200 | `49597bf3615b1e5308e551ed0870ddccce488da55e07de7fcbecd536ef0c384f` | `49597bf3615b1e5308e551ed0870ddccce488da55e07de7fcbecd536ef0c384f` | **APPLIED & EXACT MATCH** |
| *(pending)* | `0003_shared_ip_rate_limits.sql` | 779 | `b3ea69198df8cd7d633d72ad30fe911640c33eb55ec8d21a580a556fde415db8` | *(belum ada di tabel)* | **PENDING (BELUM DITERAPKAN)** |

**Hasil Audit Riwayat Migrasi**:
- Tidak ditemukan drift migrasi atau perubahan file historis `0000`–`0002`.
- Jumlah migrasi terpasang di Neon staging tepat **3** (`migrationCount: 3`), dan Migration `0003` terkonfirmasi bersih sebagai satu-satunya migrasi pending.

---

## 6. SQL Migration Audit (`0003_shared_ip_rate_limits.sql`)

**File**: `drizzle/migrations/0003_shared_ip_rate_limits.sql` (779 bytes, 4 statement SQL dengan Drizzle `--> statement-breakpoint`, SHA-256 `b3ea69198df8cd7d633d72ad30fe911640c33eb55ec8d21a580a556fde415db8`).  
*File tidak dimodifikasi selama Stage H.*

### Pernyataan SQL Eksak yang Diaudit
1. `ALTER TABLE "auth_rate_limits" DROP CONSTRAINT IF EXISTS "chk_auth_rate_limits_scope";`
2. `ALTER TABLE "auth_rate_limits" DROP CONSTRAINT IF EXISTS "chk_auth_rate_limits_rate_key_format";`
3. `ALTER TABLE "auth_rate_limits" ADD CONSTRAINT "chk_auth_rate_limits_scope" CHECK ("auth_rate_limits"."scope" IN ('login', 'forgot_password', 'resend_verification', 'login_ip', 'register_ip', 'reset_password_ip', 'token_validate_ip', 'accept_invitation_ip'));`
4. `ALTER TABLE "auth_rate_limits" ADD CONSTRAINT "chk_auth_rate_limits_rate_key_format" CHECK ("auth_rate_limits"."rate_key" ~ '^(login|forgot_password|resend_verification|login_ip|register_ip|reset_password_ip|token_validate_ip|accept_invitation_ip):[0-9a-f]{64}$');`

### Hasil Audit 14 Kriteria Stage H.3

| # | Kriteria Audit SQL | Status | Analisis Teknis |
|---:|---|---|---|
| 1 | Pernyataan SQL eksak | **PASS** | Tepat 4 statement `ALTER TABLE "auth_rate_limits"` terpisah `--> statement-breakpoint`. |
| 2 | Tidak ada `DROP TABLE` / `TRUNCATE` / `DELETE` | **PASS** | Nol perintah destruktif data maupun struktur tabel. |
| 3 | Tidak mengubah 27 tabel lain | **PASS** | Hanya menyentuh tabel `auth_rate_limits`. |
| 4 | Tidak menghapus index & constraint lain | **PASS** | `auth_rate_limits_pkey`, `idx_auth_rate_limits_expires_at`, `idx_auth_rate_limits_scope_expires_at`, dan `chk_auth_rate_limits_attempts_positive` tetap utuh. |
| 5 | Hanya mengganti 2 CHECK constraints target | **PASS** | Hanya `chk_auth_rate_limits_scope` dan `chk_auth_rate_limits_rate_key_format`. |
| 6 | Tepat 8 scope, tanpa `playground_eval_ip` | **PASS** | 3 account scopes (`login`, `forgot_password`, `resend_verification`) + 5 IP scopes (`login_ip`, `register_ip`, `reset_password_ip`, `token_validate_ip`, `accept_invitation_ip`). |
| 7 | Validitas regex `rate_key` di PostgreSQL | **PASS** | Menggunakan operator POSIX `~` yang sah di PostgreSQL, memaksa prefix 8 scope + `:` + tepat 64 karakter hex lowercase (HMAC-SHA256 zero-PII). |
| 8 | Kesesuaian panjang kolom (`varchar`) | **PASS** | `scope` terpanjang `accept_invitation_ip` = 20 char (<= `varchar(32)`); `rate_key` terpanjang `20 + 1 + 64 = 85` char (<= `varchar(128)`). |
| 9 | Kompatibilitas data existing | **PASS** | Saat ini 0 baris di `auth_rate_limits`; himpunan 8 scope juga merupakan superset ketat dari 3 scope lama sehingga tidak mungkin menolak baris valid eksisting. |
| 10 | Transactional behavior | **PASS (WITH NOTE)** | `drizzle-kit migrate` menjalankan file migrasi di dalam satu transaksi PostgreSQL (`BEGIN ... COMMIT`). File SQL sendiri tidak memuat `BEGIN`/`COMMIT` eksplisit — jika pernah dijalankan manual via `psql`, WAJIB dibungkus `BEGIN; ... COMMIT;` agar tidak terjadi penghapusan constraint parsial. |
| 11 | Idempotensi & re-run safety | **PASS** | `DROP CONSTRAINT IF EXISTS` diikuti `ADD CONSTRAINT` dalam 1 transaksi aman terhadap re-run SQL; `drizzle-kit migrate` juga melewatkan file yang sudah tercatat di `drizzle.__drizzle_migrations`. |
| 12 | Lock impact | **PASS** | `ALTER TABLE ... DROP/ADD CONSTRAINT` mengambil `ACCESS EXCLUSIVE` lock singkat pada `auth_rate_limits`. Dengan 0 baris saat ini, eksekusi selesai dalam hitungan milidetik. Tetap rekomendasikan `lock_timeout = '5s'` & `statement_timeout = '30s'`. |
| 13 | Dampak performa | **PASS** | Tidak ada table rewrite, tidak ada rebuild index, tidak ada degradasi query plan pada 27 tabel lainnya. |
| 14 | Immutability selama audit | **PASS** | File `0003_shared_ip_rate_limits.sql` tidak disentuh maupun diubah selama Stage H. |

---

## 7. Drizzle Schema Compatibility

| Artefak Drizzle | Hasil Verifikasi | Status |
|---|---|---|
| `src/db/schema.ts` (baris 650–682, `authRateLimits`) | Definisi 7 kolom, 2 index tambahan, dan 3 CHECK constraints (`chk_auth_rate_limits_scope`, `chk_auth_rate_limits_attempts_positive`, `chk_auth_rate_limits_rate_key_format`) identik 100% dengan `0003_shared_ip_rate_limits.sql`. | **PASS** |
| `drizzle/migrations/meta/_journal.json` | 4 entri (`idx: 0..3`), `tag: "0003_shared_ip_rate_limits"`, `breakpoints: true`, `dialect: "postgresql"`. | **PASS** |
| `drizzle/migrations/meta/0002_snapshot.json` vs `0003_snapshot.json` | `s2.id === s3.prevId` (`b7239b29-a514-4700-8c7c-faef51a2626d`, `chainMatch: true`); `tablesChanged: ["public.auth_rate_limits"]`; `enumsEqual: true`; `columnsEqual: true`; `indexesEqual: true`; `pkEqual: true`; hanya 2 CHECK constraints berubah. | **PASS** |
| `drizzle.config.ts` | Memaksa `DATABASE_URL_DIRECT`, `dialect: "postgresql"`, `strict: true`, `schema: "./src/db/schema.ts"`, `out: "./drizzle/migrations"`. | **PASS** |
| `npx drizzle-kit check` (offline dummy URL) | Exit code `0`, output: `Everything's fine 🐶🔥`. | **PASS** |

---

## 8. PostgreSQL Backup Verification

**Status Keseluruhan Bagian 8**: **`FAIL / NOT AVAILABLE` (BLOCKER-1)**

| Kriteria Backup PostgreSQL (Stage H.4) | Status | Temuan Aktual |
|---|---|---|
| Backup PostgreSQL aktual tersedia (`pg_dump` / Neon snapshot) | **FAIL** | Direktori `data/backups/` kosong (0 file); `ops-readiness-report.json` mencatat `existingBackupFilesCount: 0`, `registryExists: false`, `status: "NONE_YET"`. |
| Cakupan 28 tabel + schema + constraints + indexes + `drizzle.__drizzle_migrations` | **FAIL** | Tidak ada berkas `.sql`/`.dump`/`.bak` PostgreSQL di workspace. |
| Verifikasi ukuran & checksum SHA-256 backup PostgreSQL | **FAIL** | Tidak ada artefak backup PostgreSQL untuk dihitung checksum-nya. |
| Ketersediaan tooling backup di environment container | **NOT AVAILABLE** | Biner `pg_dump`, `pg_restore`, `psql`, dan `neon` CLI tidak terpasang di container; shell tidak memiliki akses `DATABASE_URL_DIRECT` maupun Neon API key. |
| Audit skrip lokal `scripts/pg-backup.ts` | **GAP DITEMUKAN** | (1) `ORDERED_PG_TABLES` hanya mencantumkan **27 tabel** — belum menyertakan tabel ke-28 `auth_rate_limits`; (2) output berupa JSON data snapshot, bukan logical dump penuh (`pg_dump --format=custom`) yang menyimpan DDL, enum, CHECK constraints, indexes, dan `drizzle.__drizzle_migrations`. |
| Pemisahan backup JSON vs PostgreSQL | **PASS (RULE ENFORCED)** | Backup JSON tidak diperlakukan sebagai backup PostgreSQL. |

---

## 9. Restore Test Result

**Status Keseluruhan Bagian 9**: **`FAIL / NOT VERIFIED` (BLOCKER-2)**

- Tidak ada backup PostgreSQL yang tersedia untuk diuji restore, dan tidak terdapat engine PostgreSQL lokal (`postgres`/`initdb`/`pg_restore`) maupun kredensial akses Neon API di dalam container untuk membuat database/branch restore sementara yang terisolasi.
- Pengujian restore terhadap `neondb` staging aktif **dilarang keras** dan tidak dilakukan.
- **Syarat wajib sebelum GO**: Setelah backup PostgreSQL dibuat (via `pg_dump --format=custom` atau Neon branch snapshot pada `codepath-etl-test` / `5f90029e6199`), lakukan restore ke database atau Neon branch sementara terisolasi dan verifikasi utuh:
  - 28 tabel `public`
  - 30 foreign keys
  - 16 enums
  - 80 indexes
  - 1.392 records
  - 3 entri `drizzle.__drizzle_migrations` (`0000`, `0001`, `0002`).

---

## 10. PITR Verification

**Status Keseluruhan Bagian 10**: **`NOT VERIFIED` (BLOCKER-2)**

- Environment container tidak memiliki akses ke Neon Console maupun Neon REST API untuk memverifikasi secara resmi:
  - apakah Point-in-Time Recovery (PITR) aktif pada proyek/branch `codepath-etl-test` (`5f90029e6199`),
  - berapa jendela retensi PITR aktif (misalnya 6 jam / 24 jam / 7 hari sesuai tier Neon),
  - apakah snapshot branch sebelum migrasi telah dibuat.
- Sesuai aturan kejujuran operasional Stage H.4, PITR **tidak diasumsikan aktif** dan ditandai tegas sebagai **`NOT VERIFIED`** sampai pemilik proyek mengonfirmasinya langsung melalui Neon Console/API.

---

## 11. Offline Dry-Run Results

### 11.1 Keterbatasan Environment & Cakupan Dry-Run Offline
Biner PostgreSQL lokal (`postgres`, `initdb`, `psql`) tidak terpasang di container, sehingga eksekusi SQL mentah terhadap instance PostgreSQL lokal terpisah tidak dapat dijalankan dari dalam container. Validasi offline dilakukan melalui kombinasi **Drizzle schema/snapshot diff** dan **offline PostgreSQL CHECK-constraint simulator** pada suite pengujian Stage 4B.22–4B.24 tanpa koneksi ke Neon:

| Pengujian Offline | Hasil | Rincian |
|---|---|---|
| `npx drizzle-kit check` (dummy URL offline `127.0.0.1:1`) | **PASS** | Exit code `0`, `Everything's fine 🐶🔥`. |
| Diff programatik `0002_snapshot.json` -> `0003_snapshot.json` | **PASS** | Hanya `public.auth_rate_limits` berubah; hanya 2 CHECK constraints diperbarui; 0 perubahan tabel/kolom/enum/index/PK/FK. |
| `src/backend/stage4b24-auth-readiness.test.ts` | **PASS (4/4)** | Subtest 3 memverifikasi simulator PostgreSQL `auth_rate_limits` pada skema Migration 0002 vs 0003: 5 IP scope fail-closed HTTP `503` pada 0002, dan diterima penuh pada 0003; public resend (`public_ip:` & `public_email:`) kompatibel di 0002 & 0003. |
| `src/backend/stage4b23-auth-email.test.ts` | **PASS (7/7)** | End-to-end auth, SMTP, verifikasi email, single-use token, CSRF, dan integrasi shared IP rate limiter. |
| `src/backend/rate-limit.test.ts` & `rate-limit-cleanup.test.ts` | **PASS** | Seluruh unit test rate-limit & cleanup scheduler lulus (1 skipped by design). |
| `src/backend/stage4b22-rate-limit.test.ts` | **12/13 PASS, 1 FAIL (`ENOENT`)** | Seluruh 12 subtest fungsional/keamanan/multi-instance/HMAC-rotation/fail-closed-503/Option-C-Hybrid/cleanup/flood/redaction/DI **PASS**. 1 subtest gagal (`[11]`) murni karena `ENOENT: open '/app/applet/data/database.json'` (BLOCKER-3). |

### 11.2 Perbandingan Pre-Migration (0002) vs Post-Migration (0003)

| Aspek Skema `neondb.public` | Pre-Migration (Status Aktual 0002) | Post-Migration (Target 0003) | Perubahan |
|---|---|---|---|
| Jumlah Tabel `public` | 28 | 28 | Tidak berubah |
| Jumlah Records | 1.392 | 1.392 | Tidak berubah (0 baris dihapus) |
| Jumlah Foreign Keys | 30 | 30 | Tidak berubah |
| Jumlah Enums | 16 | 16 | Tidak berubah |
| Jumlah Indexes | 80 (3 di `auth_rate_limits`) | 80 (3 di `auth_rate_limits`) | Tidak berubah |
| `chk_auth_rate_limits_attempts_positive` | `attempts >= 1` | `attempts >= 1` | Tidak berubah |
| `chk_auth_rate_limits_scope` | 3 scope (`login`, `forgot_password`, `resend_verification`) | 8 scope (+ `login_ip`, `register_ip`, `reset_password_ip`, `token_validate_ip`, `accept_invitation_ip`) | Diperluas (superset aman) |
| `chk_auth_rate_limits_rate_key_format` | Regex 3 scope + `:[0-9a-f]{64}` | Regex 8 scope + `:[0-9a-f]{64}` | Diperluas (superset aman) |
| Baris `drizzle.__drizzle_migrations` | 3 (`0000`, `0001`, `0002`) | 4 (`0000`, `0001`, `0002`, `0003`) | +1 entri `0003` |

---

## 12. Application Compatibility

Verifikasi menyeluruh terhadap 13 kriteria kompatibilitas aplikasi Stage H.7 pada kode aktual (`src/backend/api.ts`, `src/backend/infrastructure/rate-limit-key.ts`, `src/backend/infrastructure/endpoint-rate-limiter.ts`, `src/backend/repositories/postgres/rate-limit.repository.ts`, `src/backend/services/auth.service.ts`, `src/backend/infrastructure/rate-limit-cleanup-scheduler.ts`):

| # | Area Kompatibilitas Aplikasi | Status | Bukti Kode Aktual |
|---:|---|---|---|
| 1 | `login_ip` | **PASS** | `api.ts:206-212, 318-320` -> `POST /api/auth/login` (30 req / 15 menit, shared PG). |
| 2 | `register_ip` | **PASS** | `api.ts:213-219, 298-300` -> `POST /api/auth/register` (15 req / 15 menit, shared PG). |
| 3 | `reset_password_ip` | **PASS** | `api.ts:220-226, 422-424` -> `POST /api/auth/reset-password` (10 req / 15 menit, shared PG). |
| 4 | `token_validate_ip` | **PASS** | `api.ts:227-233, 336-338, 402-404, 436-438` -> `GET /api/auth/invitation`, `GET /api/auth/reset-password/validate`, `POST /api/auth/verify-email` (25 req / 15 menit, shared PG). |
| 5 | `accept_invitation_ip` | **PASS** | `api.ts:234-240, 346-348` -> `POST /api/auth/accept-invitation` (10 req / 15 menit, shared PG). |
| 6 | `resend_verification` (authenticated & public) | **PASS** | Authenticated resend memakai `user.id`; `POST /api/auth/resend-verification-public` memakai `public_ip:<ip>` (5 req / 15 menit, `api.ts:241-248`) & `public_email:<email>` (1 req / 2 menit, `auth.service.ts:682-689`) pada scope `resend_verification` — 100% kompatibel dengan constraint 0002 & 0003. |
| 7 | `login` & `forgot_password` account scopes | **PASS** | Tetap aktif melalui `PostgresRateLimitRepository` (`consumeFixedWindow` generik + `login` lockout) dan lulus regresi. |
| 8 | `playground_eval_ip` in-process (Option C Hybrid) | **PASS** | `api.ts:285-290` menggunakan `createEndpointRateLimiter` in-process (40 req / 1 menit); ditolak bila dikirim ke `PostgresRateLimitRepository`. |
| 9 | HMAC-SHA256 zero-PII key derivation | **PASS** | `rate-limit-key.ts:53-54, 212-271` memakai `RATE_LIMIT_KEY_REGEX` yang identik dengan CHECK constraint 0003, normalisasi IPv4-mapped IPv6 (`::ffff:`), validasi panjang >= 32 & entropi tinggi; tidak pernah menyimpan IP/email mentah. |
| 10 | Dual-secret HMAC rotation | **PASS** | `AUTH_RATE_LIMIT_HMAC_SECRET` + `AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS` didukung atomik di `rate-limit-key.ts:172-210` dan `postgres/rate-limit.repository.ts`. |
| 11 | Fail-closed HTTP `503` | **PASS** | `endpoint-rate-limiter.ts:169-181` mengembalikan HTTP `503` (`code: "RATE_LIMIT_UNAVAILABLE"`) bila DB/constraint/secret gagal, tanpa fallback in-memory dan dengan redaksi error (`sanitizeRateLimitErrorLog`). |
| 12 | HTTP `429` dengan header `Retry-After` | **PASS** | `endpoint-rate-limiter.ts:157-166` menyetel header `Retry-After` dan body `code: "RATE_LIMIT_EXCEEDED"` + `retryAfterSeconds`. |
| 13 | Cleanup scheduler untuk 8 scope | **PASS** | `rate-limit-cleanup-scheduler.ts` membersihkan berdasarkan `expires_at` (`FOR UPDATE SKIP LOCKED`, batch 500, maks 20 batch, `statement_timeout`, jitter +/- 20%) lintas seluruh 8 scope secara otomatis. |

> **Catatan Urutan Deployment Krusial**: Build aplikasi Stage 4B.22+ mengharapkan 8 scope di `auth_rate_limits`. Selama Neon staging masih berada di Migration 0002 (3 scope), setiap request PostgreSQL ke 5 endpoint auth IP akan ditolak oleh `chk_auth_rate_limits_scope` dan ditangani fail-closed HTTP `503 RATE_LIMIT_UNAVAILABLE`. Sebaliknya, skema pasca-Migration 0003 merupakan superset yang tetap kompatibel 100% dengan kode sebelum Stage 4B.22. Oleh karena itu, **Migration 0003 WAJIB diterapkan sebelum traffic autentikasi aktif pada build Stage 4B.22+** (setelah seluruh blocker Stage H diselesaikan).

---

## 13. Rollback Plan

Rencana pemulihan bila terjadi kegagalan saat eksekusi Migration 0003 (pada tahap terpisah setelah status menjadi GO):

1. **Deteksi Kegagalan**:
   - Exit code != 0 dari `npx drizzle-kit migrate` atau `psql`.
   - Error PostgreSQL pada `ALTER TABLE`, `lock_timeout`, `statement_timeout`, atau `CHECK` constraint violation.
   - Verifikasi pasca-migrasi gagal (jumlah migrasi != 4, jumlah tabel != 28, constraint baru tidak muncul, atau `GET /readyz` != HTTP `200`).
2. **Penghentian Aman (Safe Halt)**:
   - Hentikan eksekusi dan batalkan rollout/aktivasi traffic segera.
   - Jangan jalankan `drizzle-kit push` atau modifikasi ad-hoc tanpa persetujuan.
3. **Perilaku Transaksional**:
   - Jika dijalankan melalui `npx drizzle-kit migrate`, seluruh 4 statement pada `0003_shared_ip_rate_limits.sql` berjalan di dalam satu transaksi PostgreSQL atomik — kegagalan pada statement mana pun otomatis melakukan `ROLLBACK`, mengembalikan kedua constraint 0002 secara utuh.
   - Jika dijalankan manual melalui `psql`, **WAJIB** menggunakan `BEGIN; SET LOCAL lock_timeout = '5s'; SET LOCAL statement_timeout = '30s'; ... COMMIT;` agar tidak terjadi kondisi parsial (constraint lama terhapus tanpa constraint baru).
4. **Prosedur Restore / Rollback Pasca-Commit**:
   - **Jalur Utama (Paling Aman)**: Restore branch `codepath-etl-test` ke Neon snapshot/PITR sebelum migrasi atau pulihkan dari arsip `pg_dump --format=custom` yang sudah lolos restore test.
   - **Jalur Alternatif (SQL Down-Migration Terkontrol — Memerlukan Persetujuan Eksplisit)**: Hanya bila tidak ada data lain yang berubah pasca-0003: hapus baris sementara 5 IP scope dari `auth_rate_limits` (`WHERE scope IN ('login_ip','register_ip','reset_password_ip','token_validate_ip','accept_invitation_ip')`), kembalikan 2 CHECK constraints ke definisi 3-scope Migration 0002 dalam satu transaksi, dan selaraskan catatan `drizzle.__drizzle_migrations` sesuai prosedur operasional.
5. **Verifikasi Pasca-Rollback**:
   - Pastikan 28 tabel, 30 FK, 16 enum, 80 index, 1.392 records, 3 entri `drizzle.__drizzle_migrations`, `SELECT 1`, dan `GET /readyz` HTTP `200` pulih 100%.
6. **Dampak Request Aktif**:
   - Lock `ACCESS EXCLUSIVE` pada `auth_rate_limits` berlangsung hanya beberapa milidetik (0 baris), tetapi eksekusi tetap harus dilakukan pada maintenance window singkat (`CODEPATH_FREEZE_SOURCE=true` / lalu lintas rendah).

---

## 14. Baseline Integrity

| Aset Baseline | Nilai yang Diharapkan | Status Aktual | Keterangan |
|---|---|---|---|
| Neon Staging Database (`5f90029e6199`) | 28 tabel, 30 FK, 16 enum, 80 index, 1.392 records, 3 migrasi (`0000`–`0002`) | **VERIFIED — UNCHANGED (PASS)** | Diverifikasi read-only `2026-11-24T15:26:53Z`; `writesPerformed: false`, `ddlExecuted: false`. |
| JSON Baseline (`data/database.json`) | SHA-256 `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54` | **FAIL — FILE NOT FOUND (`ENOENT`)** | Berkas `data/database.json` tidak ada di `/app/applet/data/` pada snapshot container saat ini sehingga SHA-256 tidak dapat dihitung ulang. |
| ETL / Mutasi Data | Tidak dijalankan | **VERIFIED — ZERO ETL / ZERO WRITE (PASS)** | Nol mutasi ke Neon maupun berkas lokal. |

> Sesuai Stage H.8 (*"Jika baseline berbeda, hentikan rekomendasi GO dan investigasi penyebabnya"*), ketidakhadiran `data/database.json` pada workspace snapshot dicatat sebagai **BLOCKER-3** untuk diinvestigasi pemilik proyek sebelum menyetujui GO.

---

## 15. Risk Register

| ID | Kategori | Deskripsi Risiko | Severity | Status | Mitigasi / Resolusi |
|---|---|---|---|---|---|
| `RSK-H1` | Backup & Recovery | Belum ada backup PostgreSQL aktual (`pg_dump`/Neon snapshot) yang terverifikasi. | **CRITICAL** | **OPEN (BLOCKER)** | Buat Neon branch snapshot & `pg_dump --format=custom` dari `codepath-etl-test` (`5f90029e6199`), catat ukuran & SHA-256. |
| `RSK-H2` | Backup & Recovery | Restore test terisolasi belum dilakukan & PITR Neon berstatus `NOT VERIFIED`. | **CRITICAL** | **OPEN (BLOCKER)** | Jalankan restore ke DB/branch sementara terisolasi (verifikasi 28 tabel, 30 FK, 1.392 baris, 3 migrasi) dan konfirmasi retensi PITR via Neon Console/API. |
| `RSK-H3` | Baseline Integrity | `data/database.json` tidak ditemukan (`ENOENT`), sehingga SHA-256 `04a6216b...` tidak dapat diverifikasi ulang dan 1 subtest `stage4b22` gagal. | **HIGH** | **OPEN (BLOCKER)** | Investigasi pemilik proyek: pulihkan arsip resmi `data/database.json` (untuk verifikasi checksum) atau tetapkan keputusan tertulis bila baseline JSON telah resmi dipensiunkan. |
| `RSK-H4` | Runtime Compatibility | Kode Stage 4B.22+ pada mode `postgres` akan fail-closed HTTP `503` pada 5 endpoint auth IP selama Neon staging masih di Migration 0002. | **HIGH** | **KNOWN / EXPECTED** | Pertahankan `CODEPATH_FREEZE_SOURCE=true` hingga seluruh blocker selesai dan Migration 0003 diterapkan dengan persetujuan terpisah. |
| `RSK-H5` | Tooling Gap | `scripts/pg-backup.ts` hanya mem-backup 27 tabel (`auth_rate_limits` tidak ada di `ORDERED_PG_TABLES`) dan tidak menyertakan DDL/schema/`drizzle.__drizzle_migrations`. | **MEDIUM** | **OPEN** | Gunakan `pg_dump --format=custom` / Neon snapshot sebagai backup resmi PostgreSQL; jadwalkan pembaruan `scripts/pg-backup.ts` pada tahap implementasi terpisah jika masih digunakan. |
| `RSK-H6` | Migration Execution | `0003_shared_ip_rate_limits.sql` tidak memuat `BEGIN`/`COMMIT` eksplisit (standar Drizzle). | **MEDIUM** | **MITIGATED BY RUNBOOK** | Jalankan melalui `npx drizzle-kit migrate` (otomatis transaksional via `DATABASE_URL_DIRECT`) atau bungkus `BEGIN; ... COMMIT;` bila dieksekusi via `psql`. |
| `RSK-H7` | Test Environment | Biner PostgreSQL lokal (`psql`/`postgres`) tidak tersedia di container untuk dry-run SQL engine langsung. | **LOW** | **MITIGATED** | Telah divalidasi via `drizzle-kit check`, diff snapshot `0002 -> 0003`, dan simulator PG constraint; jalankan dry-run SQL nyata di Neon ephemeral branch sebelum menerapkan ke staging target. |
| `RSK-H8` | Observability | Redaktor diagnostik di `pg-stage4b1-report.json` menyamarkan substring `resend` menjadi `[REDACTED]_verification`. | **LOW** | **INFORMATIONAL** | Hanya artefak tampilan laporan JSON; definisi aktual di PostgreSQL terkonfirmasi valid lewat kecocokan SHA-256 Migration `0002`. |

---

## 16. GO / NO-GO Decision

### Tabel Keputusan 17 Kriteria (Stage H.9)

| Kriteria | Status | Bukti / Catatan Singkat |
|---|---|---|
| Target Neon staging terverifikasi | **PASS** | `neondb` / `public`, `TARGET_IS_STAGING=TRUE`, `TARGET_IS_NOT_PRODUCTION=TRUE`, TLS ketat aktif. |
| Fingerprint cocok (`5f90029e6199`) | **PASS** | `sha256-hostname-prefix-12` = `5f90029e6199` (`matchesExpectedTestBranch: true`). |
| 28 tabel valid | **PASS** | 28/28 tabel `public` hadir, `missingTables: []`, `unexpectedPublicTables: []`. |
| 30 foreign key valid | **PASS** | 30/30 foreign keys terverifikasi pada `pg-stage4b1-report.json`. |
| 1.392 records konsisten | **PASS** | `totalPgRows: 1392` identik dengan baseline historis (`auth_rate_limits: 0`). |
| Migration 0000–0002 tercatat | **PASS** | 3 entri di `drizzle.__drizzle_migrations` dengan SHA-256 cocok 100% terhadap file lokal. |
| Migration 0003 belum diterapkan | **PASS** | Hash `b3ea6919...` belum ada di `drizzle.__drizzle_migrations`; DB masih memakai constraint 3-scope. |
| SQL migration 0003 aman | **PASS** | Hanya 4 statement `ALTER TABLE "auth_rate_limits"` non-destruktif; tepat 8 scope; regex POSIX valid. |
| Drizzle schema & journal sinkron | **PASS** | `schema.ts`, `_journal.json`, `0002->0003` snapshot chain valid, `drizzle-kit check` exit `0`. |
| Backup PostgreSQL tersedia | **FAIL** | **BLOCKER-1**: `data/backups/` kosong (0 file); tidak ada `pg_dump`/Neon snapshot; `pg_dump` tidak tersedia di container. |
| Restore test berhasil | **FAIL** | **BLOCKER-2**: Tidak ada artefak backup PG maupun DB/branch sementara terisolasi untuk uji restore. |
| PITR status diketahui | **NOT VERIFIED** | **BLOCKER-2**: Tidak ada akses Neon Console/API untuk verifikasi resmi PITR & retensi snapshot. |
| Offline dry-run berhasil | **PASS (WITH ENV NOTE)** | `drizzle-kit check` PASS, snapshot diff PASS, simulator PG 0002 vs 0003 (`stage4b24`) 4/4 PASS, `stage4b22` 12/13 fungsional PASS (1 fail `ENOENT` baseline JSON); *catatan: tanpa biner PG lokal di container*. |
| Aplikasi kompatibel 8 scope | **PASS** | Seluruh 13 cek Stage H.7 PASS (5 IP scopes, 3 account scopes, public resend, Playground Option C, HMAC rotation, fail-closed 503, 429 Retry-After, cleanup). |
| Rollback plan siap | **PASS** | Prosedur deteksi, safe halt, transaksi atomik, restore snapshot/dump, dan verifikasi pasca-rollback terdokumentasi lengkap. |
| Baseline JSON tidak berubah | **FAIL** | **BLOCKER-3**: `data/database.json` tidak ditemukan (`ENOENT`) di workspace snapshot sehingga SHA-256 `04a6216b...` tidak dapat diverifikasi ulang. |
| Tidak ada perubahan saat Stage H | **PASS** | Zero DDL, zero DML, zero code/SQL edits, zero ETL, zero env/secret changes, zero deployment. |

### Keputusan Akhir

> **KEPUTUSAN FINAL STAGE H: `NO-GO / BLOCKED`**
>
> Secara skema, SQL, Drizzle, target staging `5f90029e6199`, dan kesiapan kode aplikasi, Migration `0003_shared_ip_rate_limits.sql` sudah **matang dan aman secara teknis**. Namun eksekusi **TIDAK BOLEH DILAKUKAN** saat ini karena 3 gerbang keselamatan wajib belum terpenuhi: (1) backup PostgreSQL aktual belum dibuat, (2) restore test terisolasi & verifikasi PITR Neon belum tersedia, dan (3) file baseline `data/database.json` tidak ditemukan untuk verifikasi SHA-256.

---

## 17. Langkah Selanjutnya yang Membutuhkan Persetujuan

Eksekusi berhenti di akhir Stage H. Untuk memindahkan status dari **`NO-GO / BLOCKED`** menjadi **`GO FOR MIGRATION APPROVAL`** dan kemudian menjalankan Migration 0003 pada tahap terpisah, diperlukan tindakan dan persetujuan pemilik proyek sebagai berikut:

1. **Selesaikan BLOCKER-1 & BLOCKER-2 (Di Neon Console / Lingkungan Admin dengan `pg_dump` & `DATABASE_URL_DIRECT`)**:
   - Buat **Neon branch snapshot** pada branch `codepath-etl-test` (`5f90029e6199`) dan konfirmasi status + jendela retensi **PITR** secara resmi dari Neon Console/API.
   - Buat backup penuh PostgreSQL (`pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL_DIRECT" -f codepath-staging-pre0003.dump`), catat ukuran file dan checksum SHA-256.
   - Jalankan **restore test** pada database atau Neon branch sementara yang terisolasi (bukan `neondb` staging aktif), lalu verifikasi 28 tabel, 30 FK, 16 enum, 80 index, 1.392 records, dan 3 entri `drizzle.__drizzle_migrations`.
   - *(Opsional direkomendasikan)* Jalankan dry-run SQL `0003_shared_ip_rate_limits.sql` langsung pada Neon branch sementara hasil restore tersebut untuk verifikasi engine PostgreSQL nyata.
2. **Selesaikan BLOCKER-3 (Baseline JSON `data/database.json`)**:
   - Klarifikasi apakah `data/database.json` (SHA-256 `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54`) perlu dipulihkan ke workspace untuk re-verifikasi checksum, atau apakah pemilik proyek secara resmi menonaktifkan gate JSON baseline karena sistem telah berada pada driver PostgreSQL penuh.
3. **Persetujuan Eksplisit Terpisah untuk Eksekusi Stage I (Controlled Execution Migration 0003)**:
   - Setelah bukti penyelesaian BLOCKER-1, BLOCKER-2, dan BLOCKER-3 dikonfirmasi, berikan persetujuan eksplisit terpisah untuk menerapkan `drizzle/migrations/0003_shared_ip_rate_limits.sql` melalui `DATABASE_URL_DIRECT` ke Neon staging `codepath-etl-test` (`5f90029e6199`) dengan validasi pasca-migrasi lengkap.

**Status Akhir**: Menunggu arahan, bukti penyelesaian blocker, dan persetujuan eksplisit dari pemilik proyek.
