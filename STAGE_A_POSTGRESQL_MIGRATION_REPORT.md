# STAGE A — POSTGRESQL MIGRATION 0003 REPORT

**Proyek:** CodePath  
**Tanggal Audit:** 2026-11-24  
**Mode Eksekusi:** READ-ONLY AUDIT & CHECKPOINT PERSETUJUAN (DDL TIDAK DIEKSEKUSI)  

---

## 1. Status Flag Resmi Stage A

| Flag | Status | Keterangan Faktual |
|---|---|---|
| `TARGET_IDENTIFIED` | **TRUE** | Terverifikasi via runtime diagnostics (`data/pg-stage4b1-report.json`, `2026-11-24T14:38:35.617Z`): Neon branch `codepath-etl-test`, fingerprint `5f90029e6199` (`matchesExpectedTestBranch: true`), schema `public`, strict TLS (`rejectUnauthorized: true`). **Catatan:** Neon Production branch terpisah belum teridentifikasi/terverifikasi. |
| `BACKUP_VERIFIED` | **NOT VERIFIED (LOKAL)** | Pada snapshot workspace saat ini, file `data/database.json` dan direktori `data/backups/` tidak hadir secara fisik di kontainer (`data/pg-stage4b2-report.json`: `"Berkas sumber data/database.json tidak ditemukan"`). Snapshot/PITR Neon sebelum DDL juga harus diverifikasi langsung pada Neon Console sebelum eksekusi Migration `0003`. |
| `MIGRATION_AUDITED` | **TRUE** | File lokal `drizzle/migrations/0003_shared_ip_rate_limits.sql` dan `drizzle/migrations/meta/_journal.json` telah diaudit penuh dan lulus `drizzle-kit check` (`Everything's fine`). |
| `MIGRATION_APPROVED` | **PENDING** | Belum ada persetujuan eksplisit dari pemilik proyek untuk mengeksekusi DDL Migration `0003` ke Neon `5f90029e6199` maupun Neon Production. |
| `MIGRATION_APPLIED` | **PENDING** | **BELUM DITERAPKAN.** Tabel `drizzle.__drizzle_migrations` pada Neon `5f90029e6199` masih berisi **3 migrasi** (`0000`, `0001`, `0002`). |
| `SCHEMA_VERIFIED` | **TRUE (PRE-0003) / PENDING (POST-0003)** | Skema pra-0003 terverifikasi: 28 tabel, 30 FK, 16 enum, 80 index, `uq_admin_invitations_pending_email` aktif (`VALID/READY/LIVE`). Skema pasca-0003 (`auth_rate_limits` dengan 8 scope) **PENDING** menunggu eksekusi DDL. |
| `DATA_INTEGRITY_VERIFIED` | **TRUE (PG BASELINE)** | Baseline Neon `5f90029e6199` tetap utuh **1.392 records** (`users: 1`, `learning_paths: 4`, `modules: 40`, `lessons: 41`, `lesson_blocks: 221`, `challenges: 234`, `challenge_options: 580`, `challenge_answers: 234`, `achievement_badges: 11`, `accessory_catalog: 24`, `reward_configs: 1`, `audit_logs: 1`). Zero write dilakukan selama audit ini. |

---

## 2. Identifikasi Target & Baseline Database (Read-Only)

Sumber bukti: `data/ops-readiness-report.json`, `data/pg-stage4b1-report.json`, `data/pg-stage4b7-report.json` (dibangkitkan server runtime pada `2026-11-24T14:38:35Z` dalam transaksi `REPEATABLE READ READ ONLY`, `writesPerformed: false`):

- **Active Driver:** `postgres` (`CODEPATH_FREEZE_SOURCE=true`)
- **Target Fingerprint:** `5f90029e6199` (`codepath-etl-test`, bukan database production terpisah)
- **Konektivitas:**
  - `DATABASE_URL` (pooled): `SELECT 1` OK, 28 tabel public, strict TLS (`rejectUnauthorized: true`).
  - `DATABASE_URL_DIRECT` (direct): `SELECT 1` OK, 28 tabel public, strict TLS (`rejectUnauthorized: true`).
- **Riwayat Migrasi Aktif di Neon (`drizzle.__drizzle_migrations`):**
  1. `id=1` — hash `eec447938053...` (`0000_baseline_schema`)
  2. `id=2` — hash `6b8ed30b131b...` (`0001_auth_rate_limits`)
  3. `id=3` — hash `49597bf3615b...` (`0002_admin_invitations_pending_unique`)
- **Status `auth_rate_limits` Saat Ini di Neon `5f90029e6199`:**
  - Jumlah baris: `0`
  - Constraint aktif saat ini hanya menerima **3 scope**: `login`, `forgot_password`, `resend_verification`.
  - **Implikasi Operasional Penting:** Karena kode aplikasi Stage 4B.22 telah mengaktifkan 5 scope IP baru (`login_ip`, `register_ip`, `forgot_password_ip`, `reset_password_ip`, `resend_verification_ip`), selama Migration `0003` belum diterapkan ke Neon, endpoint autentikasi berbasis IP pada mode PostgreSQL akan bekerja secara **fail-closed (`503 RATE_LIMIT_UNAVAILABLE`)** saat mencoba menulis scope baru ke `auth_rate_limits`. Perilaku fail-closed ini telah tervalidasi pada test suite Stage 4B.24.

---

## 3. Audit Migration `0003_shared_ip_rate_limits.sql`

- **Lokasi Artefak:** `drizzle/migrations/0003_shared_ip_rate_limits.sql`
- **Validasi Drizzle Offline:** `DATABASE_URL_DIRECT="postgresql://offline-local:invalid@127.0.0.1:1/offline" npx drizzle-kit check` → **PASS (`Everything's fine`)**.
- **Perubahan DDL:**
  1. Memperbarui `chk_auth_rate_limits_scope` dari 3 scope menjadi 8 scope (`login`, `forgot_password`, `resend_verification`, `login_ip`, `register_ip`, `forgot_password_ip`, `reset_password_ip`, `resend_verification_ip`).
  2. Memperbarui `chk_auth_rate_limits_rate_key_format` agar menerima prefix 8 scope + `:[0-9a-f]{64}` (zero-PII HMAC SHA-256).
- **Analisis Risiko:**
  - **Destruktif:** TIDAK. Tidak ada `DROP TABLE`, `DROP COLUMN`, atau `TRUNCATE`.
  - **Dampak Data:** `auth_rate_limits` saat ini memiliki 0 baris; semua 3 scope lama tetap valid (superset).
  - **Idempotensi & Rollback:** Aman diterapkan dalam transaksi; rollback cukup menghapus baris scope IP baru (jika ada) dan mengembalikan 2 CHECK constraint ke 3 scope awal.

---

## 4. Checkpoint Persetujuan yang Diperlukan

Sebelum Migration `0003` dijalankan pada Neon, diperlukan **persetujuan eksplisit** dari pemilik proyek untuk:
1. Konfirmasi target database (`codepath-etl-test` fingerprint `5f90029e6199` untuk validasi, atau branch Neon Production terpisah).
2. Konfirmasi ketersediaan snapshot / Neon PITR sebelum eksekusi DDL.
3. Izin eksekusi `drizzle-kit migrate` (atau penerapan SQL Migration `0003` melalui `DATABASE_URL_DIRECT`) dan verifikasi pasca-migrasi (`drizzle.__drizzle_migrations` = 4 entri, 8 scope constraint aktif).
