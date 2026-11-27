# CODEPATH — STAGE H.1: BLOCKER RESOLUTION & BACKUP RECOVERY READINESS REPORT

**Proyek**: CodePath  
**Tahap**: Stage H.1 — Blocker Resolution & Backup Recovery Readiness  
**Mode Pelaksanaan**: **STRICTLY READ-ONLY** (Zero Migration Execution, Zero DDL/DML, Zero Code/Script Edit, Zero Secret/Env Change, Zero Deployment)  
**Tanggal Pemeriksaan**: 2026-11-24 (UTC)  
**Target Migrasi yang Dipersiapkan**: `drizzle/migrations/0003_shared_ip_rate_limits.sql` (SHA-256 tidak berubah: `b3ea69198df8cd7d633d72ad30fe911640c33eb55ec8d21a580a556fde415db8`)  
**Target Staging Terverifikasi**: Neon PostgreSQL — Branch `codepath-etl-test`, Database `neondb`, Schema `public`, Fingerprint `5f90029e6199`  
**Keputusan Akhir Stage H.1**: **`C. NO-GO / BLOCKED`**

---

## 1. Executive Summary

Tahap **Stage H.1** telah dilaksanakan secara ketat dalam mode **read-only** untuk menginvestigasi dan menyiapkan penyelesaian atas ketiga blocker Stage H sebelum Migration `0003_shared_ip_rate_limits.sql` dipertimbangkan kembali pada Stage H re-audit.

Ringkasan hasil verifikasi aktual pada `2026-11-24T15:45Z`:

- **Target Neon Staging Terkonfirmasi Utuh (`PASS`)**: Diagnostik read-only terbaru (`2026-11-24T15:45:29Z`, `REPEATABLE READ READ ONLY`, `writesPerformed: false`) mengonfirmasi target aktual tetap **Neon branch `codepath-etl-test` (`neondb` / `public`, fingerprint `5f90029e6199`)**, dengan **28 tabel**, **30 foreign keys**, **16 enums**, **80 indexes**, **1.392 records**, **3 migrasi (`0000`–`0002`)**, dan Migration `0003` belum diterapkan. Probe live `/healthz` dan `/readyz` keduanya HTTP `200`.
- **BLOCKER-1 — Backup PostgreSQL (`BLOCKED` / `FAIL`)**: Tidak ada biner `pg_dump`, `pg_restore`, `psql`, `postgres`, `initdb`, `neon`/`neonctl`, maupun `docker` di container; variabel lingkungan `DATABASE_URL`, `DATABASE_URL_DIRECT`, dan `NEON_API_KEY` berstatus `UNSET` pada shell (hanya disuntikkan ke proses server runtime); direktori `data/backups/` kosong. Backup palsu atau pengganti berformat JSON **tidak dibuat**. Panduan manual `pg_dump --format=custom` yang siap pakai telah disusun di Bagian 13.
- **BLOCKER-2 — Restore Test & PITR Neon (`BLOCKED` / `NOT VERIFIED`)**:
  - Status restore test: **`RESTORE TEST NOT PERFORMED`** (belum ada arsip backup PostgreSQL dan tidak tersedia instance PostgreSQL lokal disposable maupun akses pembuatan branch sementara Neon).
  - Status PITR Neon: **`PITR STATUS: NOT VERIFIED — MANUAL NEON CONSOLE CHECK REQUIRED`** (tidak ada akses Neon Console/API dari lingkungan saat ini).
- **BLOCKER-3 — Baseline JSON `data/database.json` (`FAIL` — `BASELINE NOT FOUND`)**: Pencarian menyeluruh di seluruh `/app/applet`, `data/backups/`, `/app`, `/tmp`, dan pemeriksaan keberadaan `.git` (tidak ada direktori `.git` di container) memastikan file `data/database.json` beserta salinan backup lamanya **tidak ditemukan**. Tidak ada file pengganti atau checksum baru yang dibuat.
- **Audit `scripts/pg-backup.ts` (`FAIL` sebagai Backup PostgreSQL Penuh)**: Script terkonfirmasi hanya mengekspor data **27 tabel** ke format JSON (`auth_rate_limits` tidak tercakup), tidak mengekspor DDL/schema/enum/PK/FK/unique/index/`drizzle.__drizzle_migrations`, dan tidak dapat digunakan untuk memulihkan database PostgreSQL kosong secara utuh. Script **tidak diubah** tanpa persetujuan pengguna.

Karena ketiga blocker kritis masih belum memiliki artefak bukti operasional yang hanya dapat dibuat/diverifikasi oleh pengguna di luar keterbatasan sandbox container (Neon Console dan lingkungan lokal/admin yang memiliki PostgreSQL client), keputusan akhir Stage H.1 adalah **`C. NO-GO / BLOCKED`**.

---

## 2. Status Tiga Blocker Stage H

| Blocker | Deskripsi | Status Stage H | Status Stage H.1 | Penyebab Utama & Tindakan yang Diperlukan |
|---|---|---|---|---|
| **BLOCKER-1** | Backup PostgreSQL Neon (`pg_dump` custom archive) | **FAIL** | **BLOCKED / FAIL** | `pg_dump` & `neon` CLI tidak terpasang di container; `DATABASE_URL_DIRECT` `UNSET` di shell; `data/backups/` kosong. Memerlukan eksekusi `pg_dump --format=custom` dari mesin admin/lokal pengguna atau Neon snapshot. |
| **BLOCKER-2** | Restore test terisolasi & verifikasi PITR Neon | **FAIL / NOT VERIFIED** | **BLOCKED (`RESTORE TEST NOT PERFORMED` & `NOT VERIFIED`)** | Belum ada arsip backup, tidak ada PostgreSQL lokal disposable, dan tidak ada akses Neon Console/API. Memerlukan uji `pg_restore` manual oleh pengguna pada DB/branch sementara terisolasi serta pemeriksaan PITR di Neon Console. |
| **BLOCKER-3** | File baseline `data/database.json` & checksum `04a6216b...` | **FAIL** | **FAIL (`BASELINE NOT FOUND`)** | File tidak ditemukan di `/app/applet`, `data/backups/`, `/app`, `/tmp`, dan tidak ada `.git` di container. Memerlukan pemeriksaan arsip proyek pengguna di luar container atau keputusan eksplisit atas status baseline JSON. |

---

## 3. Hasil Pencarian Baseline JSON

**Status Task A**: **`FAIL — BASELINE NOT FOUND`**

Pencarian read-only menyeluruh telah dilakukan tanpa membuat, menimpa, atau memodifikasi file apa pun:

| Lokasi yang Diperiksa | Hasil Pencarian | Temuan |
|---|---|---|
| `/app/applet/data/database.json` | **TIDAK DITEMUKAN** | `ENOENT` — tidak ada di direktori `data/`. Direktori `data/` hanya berisi 5 file laporan diagnostik (`ops-readiness-report.json`, `pg-stage4b1/2/3/7-report.json`) dan folder `backups/`. |
| `/app/applet/data/backups/` | **KOSONG** | Total `0` file; tidak ada arsip backup JSON maupun PostgreSQL. |
| Seluruh `/app/applet` (hingga kedalaman 5, pola `*database*.json*`, `*backup*`, `*.bak`, `*.tar*`, `*.zip`, `*.gz`) | **TIDAK DITEMUKAN** | Hanya ditemukan skrip kode (`scripts/create-and-verify-backup.ts`, `scripts/pg-backup.ts`), adapter repositori (`json/backup.repository.ts`, `postgres/backup.repository.ts`), komponen UI (`AdminBackupManager.tsx`), dan 4 file SQL migrasi Drizzle. |
| File JSON berukuran > 50 KB di seluruh `/app/applet` | **TIDAK ADA BASELINE** | Hanya 4 file snapshot Drizzle (`0000`–`0003_snapshot.json`, masing-masing 78–82 KB). |
| Direktori induk `/app` | **TIDAK DITEMUKAN** | Hanya berisi `applet/`, `cloudsql/`, `cloud_sql_proxy`, `control-plane-api/`, `.dev.pid`, `start.sh`. |
| `/tmp` (termasuk direktori sementara test `/tmp/codepath-ops-readiness-*`) | **TIDAK DITEMUKAN** | Nol file `*database*.json` ditemukan di `/tmp`. |
| Riwayat Git lokal (`.git`) | **TIDAK TERSEDIA** | Tidak terdapat direktori `.git` di workspace container (`NO_GIT_DIR`), sehingga penelusuran commit lama tidak dapat dilakukan dari container. |

**Kepatuhan Aturan Keamanan**:
- Tidak ada file `data/database.json` pengganti yang dibuat.
- Tidak ada checksum baru yang diproduksi atau diklaim sebagai checksum historis.
- Status dinyatakan secara transparan sebagai **`BASELINE NOT FOUND`**.

---

## 4. Hasil Verifikasi Checksum

| Parameter Checksum | Nilai / Status |
|---|---|
| Target File | `data/database.json` |
| Checksum Historis yang Diharapkan (SHA-256) | `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54` |
| Checksum Aktual | **TIDAK DAPAT DIHITUNG (`BASELINE NOT FOUND`)** |
| Status Verifikasi Checksum | **FAIL / NOT VERIFIED** |
| Modifikasi File Selama Pemeriksaan | **TIDAK ADA** |

**Penjelasan Transparan**: Karena file `data/database.json` tidak hadir pada snapshot workspace container saat ini dan tidak ada salinan arsip maupun `.git` lokal, baseline JSON lama **belum dapat diverifikasi**. Pemilik proyek perlu memeriksa arsip lokal / repositori Git eksternal di luar container untuk menentukan apakah file baseline asli (`04a6216b...`) masih tersimpan atau apakah gate baseline JSON secara resmi dinyatakan hilang/dipensiunkan.

---

## 5. Ketersediaan PostgreSQL Tools

Pemeriksaan ketersediaan biner CLI, server PostgreSQL lokal, dan keberadaan variabel lingkungan shell (hanya pengecekan boolean `SET`/`UNSET`, tanpa mencetak nilai):

| Tool / Prasyarat | Status | Keterangan |
|---|---|---|
| `pg_dump` | **NOT FOUND (FAIL)** | Tidak terpasang pada `$PATH` maupun `/usr/lib/postgresql`. |
| `pg_restore` | **NOT FOUND (FAIL)** | Tidak terpasang pada `$PATH` maupun `/usr/lib/postgresql`. |
| `psql` | **NOT FOUND (FAIL)** | Tidak terpasang pada `$PATH` maupun `/usr/lib/postgresql`. |
| `postgres` / `initdb` / `createdb` / `dropdb` | **NOT FOUND (FAIL)** | Tidak tersedia server PostgreSQL lokal disposable di container. |
| `neon` / `neonctl` CLI | **NOT FOUND (FAIL)** | Tidak terpasang di container. |
| `docker` | **NOT FOUND (FAIL)** | Tidak tersedia untuk menjalankan container PostgreSQL sementara. |
| Shell env `DATABASE_URL` & `DATABASE_URL_DIRECT` | **UNSET di shell** | Tidak diekspos ke shell terminal (hanya di-inject oleh platform ke proses server runtime `tsx server.ts`). |
| Shell env `NEON_API_KEY` / `NEON_PROJECT_ID` | **UNSET di shell** | Tidak ada integrasi resmi Neon API yang aktif di container. |
| Akses PostgreSQL read-only via proses runtime server | **PASS (LIMITED)** | Proses runtime server memiliki akses read-only terverifikasi (`ops-readiness-report.json` & `pg-stage4b1-report.json` diperbarui pada `2026-11-24T15:45:29Z`; `/readyz` HTTP `200`), namun `PostgresBackupRepository` menonaktifkan backup JSON (`501`) dan tidak ada fasilitas `pg_dump` native di server. |

---

## 6. Verifikasi Target Neon Staging

Verifikasi ulang target aktual dari laporan diagnostik read-only terbaru pada **`2026-11-24T15:45:29Z`** (`data/ops-readiness-report.json` & `data/pg-stage4b1-report.json`):

| Item Verifikasi Target | Status | Bukti Aktual (`2026-11-24T15:45:29Z`) |
|---|---|---|
| Provider & Koneksi | **PASS** | Neon PostgreSQL non-localhost; `DATABASE_URL` (pooled, `looksLikePoolerHost: true`) dan `DATABASE_URL_DIRECT` (direct, `looksLikePoolerHost: false`) berbeda URL & host (`distinctUrls: true`, `distinctHosts: true`). |
| Enkripsi TLS | **PASS** | `rejectUnauthorized: true`, `allowUnauthorizedDevDisabled: true`, `sslQueryParamsStripped: true`, `tlsEnforcedForBoth: true`. |
| Target Database & Schema | **PASS** | `databaseVerified: true`, `databaseMatchesUrlPath: true` (`neondb`), `currentSchema: "public"`, `targetSchemaIsPublic: true`. |
| Fingerprint & Branch Staging | **PASS** | `algorithm: "sha256-hostname-prefix-12"`, `targetFingerprint: "5f90029e6199"`, `matchesExpectedTestBranch: true` (branch staging `codepath-etl-test`, bukan production). |
| Mode Read-Only & Isolasi | **PASS** | `transactionMode: "REPEATABLE READ READ ONLY"`, `writesPerformed: false`, `statementTimeout: "10s"`, `CODEPATH_DB_DRIVER=postgres`, `CODEPATH_FREEZE_SOURCE=true`. |
| Struktur & Data Aktual | **PASS** | **28/28 tabel**, **30 foreign keys**, **16 enums**, **80 indexes**, **1.392 records** (`auth_rate_limits`: 0 baris, 7 kolom, 3 index, 3 CHECK constraints versi Migration `0002`). |
| Riwayat Migrasi `drizzle.__drizzle_migrations` | **PASS** | Tepat **3 migrasi** (`0000`, `0001`, `0002`) dengan SHA-256 100% cocok; Migration `0003` **belum diterapkan**. |
| Health Probe Live | **PASS** | `GET /healthz` -> HTTP `200` (`{"status":"ok"}`); `GET /readyz` -> HTTP `200` (`{"status":"ready"}`). |

---

## 7. Backup PostgreSQL

**Status Task B**: **`BLOCKED / FAIL`**

- Karena `pg_dump`, `pg_restore`, `psql`, dan `neon`/`neonctl` **tidak tersedia** di container serta `DATABASE_URL_DIRECT` tidak tersedia di shell, pembuatan arsip backup PostgreSQL format custom (`pg_dump --format=custom`) **tidak dapat dilakukan dari lingkungan container saat ini**.
- Sesuai aturan keselamatan wajib Stage H.1:
  - **TIDAK** dibuat backup palsu.
  - **TIDAK** menjalankan ekspor JSON (`scripts/pg-backup.ts`) sebagai pengganti backup PostgreSQL.
  - **TIDAK** ada perubahan apa pun pada database Neon staging.
- Panduan manual lengkap bagi pengguna untuk membuat backup `pg_dump --format=custom` (mencakup seluruh schema `public` + `drizzle`, 28 tabel termasuk `auth_rate_limits`, 16 enums, 30 FKs, 80 indexes, constraints, dan `drizzle.__drizzle_migrations`) tersedia pada **Bagian 13**.

---

## 8. Backup Integrity dan SHA-256

**Status Integritas Backup PostgreSQL**: **`FAIL / NOT VERIFIED`**

| Parameter Artefak Backup PostgreSQL | Status Saat Ini |
|---|---|
| File Arsip Backup (`*.dump`) | **BELUM TERSEDIA** |
| Lokasi Penyimpanan | Belum ada (`data/backups/` kosong) |
| Waktu Pembuatan Backup | N/A |
| Ukuran File (Bytes) | N/A |
| Versi PostgreSQL Sumber | N/A (wajib dicatat saat `pg_dump` manual dijalankan) |
| SHA-256 File Backup | **BELUM TERSEDIA** |
| Verifikasi `pg_restore --list` | **BELUM DILAKUKAN** |

---

## 9. Restore Test

**Status Task C**: **`RESTORE TEST NOT PERFORMED`** (`BLOCKED`)

- Tidak terdapat arsip backup PostgreSQL (`*.dump`) untuk diuji restore.
- Tidak tersedia engine PostgreSQL lokal disposable (`postgres`, `initdb`, `pg_restore`, `docker`) di container.
- Sesuai aturan keselamatan Stage H.1:
  - Tidak dilakukan restore ke Neon production, Neon staging aktif, maupun database CodePath mana pun.
  - Tidak dibuat branch atau database Neon baru tanpa persetujuan pengguna.
- Panduan restore test terisolasi manual langkah demi langkah telah disusun pada **Bagian 13.3**.

---

## 10. Verifikasi PITR

**`PITR STATUS: NOT VERIFIED — MANUAL NEON CONSOLE CHECK REQUIRED`**

- Lingkungan container tidak memiliki akses Neon Console maupun kredensial/integrasi Neon REST API (`NEON_API_KEY` `UNSET`, `neon`/`neonctl` `NOT FOUND`).
- Oleh karena itu, informasi berikut belum dapat diverifikasi dari container dan **tidak diasumsikan aktif**:
  - Status PITR (`enabled` / `disabled`): **NOT VERIFIED**
  - Retensi PITR (mis. 6 jam / 24 jam / 7 hari): **NOT VERIFIED**
  - Branch yang dilindungi (`codepath-etl-test` / `5f90029e6199`): **NOT VERIFIED**
  - Snapshot atau restore point terbaru: **NOT VERIFIED**
  - Timestamp restore point terbaru yang tersedia: **NOT VERIFIED**
- Instruksi pemeriksaan PITR dan pembuatan snapshot manual di Neon Console tersedia pada **Bagian 13.1**.

---

## 11. Audit `scripts/pg-backup.ts`

**Status Kelayakan sebagai Backup PostgreSQL Penuh**: **`FAIL` (Hanya Data-Only JSON Snapshot Parsial — BUKAN Backup PostgreSQL yang Dapat Dipulihkan Utuh)**  
*Catatan: File `scripts/pg-backup.ts` hanya diaudit secara read-only dan **tidak dimodifikasi**.*

### 11.1 Temuan Audit per Aspek (10 Kriteria Task E)

| # | Aspek Audit | Status | Temuan Teknis Eksak (`scripts/pg-backup.ts`) |
|---:|---|---|---|
| 1 | **Cakupan seluruh tabel** | **FAIL** | `ORDERED_PG_TABLES` (baris 10–44) hanya memuat **27 tabel** dari 28 tabel `public` dan tidak mencakup `drizzle.__drizzle_migrations`. Namun `metaRes` (baris 94) menghitung `COUNT(*) FROM pg_tables WHERE schemaname = 'public'` (= 28), menimbulkan ketidakkonsistenan antara `metadata.tableCount` (28) dan jumlah tabel aktual di payload `tables` (27). |
| 2 | **Kelengkapan `auth_rate_limits`** | **FAIL** | Tabel ke-28 **`auth_rate_limits` tidak ada** pada `ORDERED_PG_TABLES`, sehingga data tabel yang menjadi target langsung Migration `0003` tidak pernah ikut dicadangkan. |
| 3 | **Struktur schema (DDL & Enums)** | **FAIL** | Hanya menjalankan `SELECT * FROM "public"."<table>"` (baris 102–104) dan menulis ke JSON (`codepath-pg-snapshot-*.json`). Tidak mengekspor definisi `CREATE TYPE` (16 enums), `CREATE TABLE`, tipe kolom, default value, maupun schema `drizzle`. |
| 4 | **Index** | **FAIL** | Seluruh 80 index (termasuk partial unique index B.6 `uq_admin_invitations_pending_email` dan `uq_users_lower_email`) tidak diekspor. Fungsi verifikasi baris 217 bahkan secara eksplisit memakai `EXCLUDING INDEXES`. |
| 5 | **Constraint (`PK`, `UNIQUE`, `CHECK`)** | **FAIL** | Definisi 28 Primary Keys, 7 Unique Constraints, dan 6 CHECK Constraints (`chk_auth_rate_limits_scope`, `chk_auth_rate_limits_rate_key_format`, dll.) tidak tersimpan dalam file backup. |
| 6 | **Foreign Key** | **FAIL** | 30 Foreign Keys (beserta aturan `ON DELETE CASCADE` / `SET NULL`) hanya dicatat sebagai integer `fkCount` di metadata. Pada fungsi verifikasi baris 217, `CREATE TEMP TABLE ... (LIKE ... INCLUDING CONSTRAINTS)` di PostgreSQL **hanya menyalin `NOT NULL` dan `CHECK`**, **TIDAK** menyalin `PRIMARY KEY`, `UNIQUE`, maupun `FOREIGN KEY`. |
| 7 | **Transaksi & konsistensi backup** | **PARTIAL / WARN** | Sudah benar menggunakan `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY` (baris 85) sehingga 27 tabel yang dibaca konsisten pada satu titik waktu. Namun memakai `getDatabasePool()` (`DATABASE_URL` pooled) alih-alih koneksi langsung `DATABASE_URL_DIRECT`; pada PgBouncer transaction pooling, `CREATE TEMP TABLE` di fungsi verifikasi berisiko gagal atau tidak stabil. |
| 8 | **Validasi hasil backup** | **FAIL** | `verifyPostgresSnapshotWithTempRestore` (baris 169–278) hanya membuat `pg_temp` table pada **database target aktif yang sama** (bukan database terisolasi terpisah), hanya menguji 27 tabel, dan tidak menguji rekonstruksi DDL/enum/PK/FK/unique/index/migrations. |
| 9 | **Integritas file** | **PARTIAL / WARN** | Menghitung SHA-256 (`stableChecksum`, baris 71–73) atas `JSON.stringify(tablesData)` di memori, bukan hash byte fisik file utuh di disk; penulisan file (`fs.writeFileSync`, baris 139 & 158) belum atomik (tanpa write-temp + rename). |
| 10 | **Kemampuan restore penuh** | **FAIL** | Tidak memiliki fungsi restore penuh ke database PostgreSQL kosong dan format JSON-nya **tidak dapat** menggantikan backup PostgreSQL (`pg_dump --format=custom` + `pg_restore`). |

### 11.2 Rekomendasi Perbaikan (Menunggu Persetujuan Terpisah)

1. **Jangan gunakan `scripts/pg-backup.ts` sebagai backup pra-migrasi resmi**; gunakan **`pg_dump --format=custom`** (via `DATABASE_URL_DIRECT`) dan **Neon branch snapshot / PITR** sebagai mekanisme backup & pemulihan utama PostgreSQL.
2. Jika `scripts/pg-backup.ts` tetap dipertahankan di masa depan (dengan persetujuan terpisah), disarankan untuk:
   - Mengubahnya menjadi wrapper aman atas `pg_dump --format=custom` dan `pg_restore` (menggunakan `DATABASE_URL_DIRECT`, verifikasi fingerprint, pencatatan SHA-256 file fisik, dan penulisan atomik), **atau**
   - Jika tetap menyimpan mode ekspor JSON sekunder untuk keperluan diagnostik, beri label tegas sebagai `data-only logical export (NOT a full PG backup)`, tambahkan `auth_rate_limits` (dan cek dinamis terhadap `information_schema.tables` agar tidak tertinggal lagi), gunakan `DATABASE_URL_DIRECT`, dan jangan jalankan `CREATE TEMP TABLE` di koneksi pool target aktif.

---

## 12. Risiko yang Masih Tersisa

| ID | Risiko | Severity | Status | Dampak jika Migrasi Dipaksakan Tanpa Penyelesaian |
|---|---|---|---|---|
| `RSK-H1-01` | Tidak ada arsip backup PostgreSQL (`pg_dump` custom) & SHA-256 terverifikasi. | **CRITICAL** | **OPEN (BLOCKER)** | Tidak ada jalur pemulihan offline/portable apabila terjadi insiden migrasi atau kesalahan operasional. |
| `RSK-H1-02` | `RESTORE TEST NOT PERFORMED` pada lingkungan terisolasi. | **CRITICAL** | **OPEN (BLOCKER)** | Integritas backup dan kemampuan pemulihan 28 tabel, 30 FK, 16 enum, 80 index, dan 1.392 records belum terbukti secara empiris. |
| `RSK-H1-03` | `PITR STATUS: NOT VERIFIED` di Neon Console. | **CRITICAL** | **OPEN (BLOCKER)** | Tidak ada kepastian jendela rollback instan berbasis point-in-time di Neon bila migrasi bermasalah. |
| `RSK-H1-04` | `data/database.json` berstatus `BASELINE NOT FOUND`. | **HIGH** | **OPEN (BLOCKER)** | Checksum historis `04a6216b...` tidak dapat diverifikasi ulang; 1 subtest `stage4b22-rate-limit.test.ts` gagal (`ENOENT`) dan `ops-readiness-report.json` mencatat `readyForNextStage: false`. |
| `RSK-H1-05` | `scripts/pg-backup.ts` tidak mencakup `auth_rate_limits`, DDL, index, FK, dan `drizzle.__drizzle_migrations`. | **MEDIUM** | **OPEN** | Berbahaya bila operator keliru mengandalkannya sebagai backup PostgreSQL pra-migrasi. |
| `RSK-H1-06` | Ketidakcocokan runtime saat ini: aplikasi Stage 4B.22+ (8 scope) berjalan di atas Neon staging Migration 0002 (3 scope). | **HIGH** | **CONTAINED (`SOURCE_FREEZE=true`)** | 5 endpoint auth IP akan fail-closed HTTP `503` pada mode PostgreSQL hingga semua blocker selesai dan Migration `0003` disetujui serta diterapkan. |

---

## 13. Instruksi Manual yang Membutuhkan Pengguna

> **Peringatan Keamanan**: Jalankan seluruh perintah di bawah pada terminal lokal/admin pengguna yang aman. **JANGAN** menempelkan `DATABASE_URL_DIRECT`, password, maupun API key Neon ke percakapan ini.

### 13.1 Langkah 1 — Verifikasi PITR & Buat Snapshot di Neon Console (Menyelesaikan BLOCKER-2 Bagian PITR)

1. Masuk ke **Neon Console** dan buka proyek CodePath.
2. Pilih branch staging **`codepath-etl-test`** (pastikan **bukan** branch production).
3. Verifikasi fingerprint hostname direct endpoint (opsional di lokal tanpa mencetak URL):
   ```bash
   node -e 'const u = new URL(process.env.DATABASE_URL_DIRECT); const h = require("crypto").createHash("sha256").update(u.hostname).digest("hex").slice(0,12); console.log("fingerprint:", h, "db:", u.pathname.slice(1));'
   ```
   Pastikan output tepat: `fingerprint: 5f90029e6199 db: neondb`.
4. Buka menu **Branches -> `codepath-etl-test` -> Restore / History (PITR)** di Neon Console, lalu catat:
   - Status PITR (`Enabled` / `Disabled`).
   - Durasi retensi history/PITR (misal: `6 hours`, `24 hours`, atau `7 days`).
   - Timestamp restore point terbaru yang tersedia.
5. Buat **Manual Snapshot / Restore Point** (atau catat timestamp exact UTC + LSN) pada branch `codepath-etl-test` dengan label misalnya `pre-migration-0003-2026-11-24`.

### 13.2 Langkah 2 — Buat Backup PostgreSQL `pg_dump --format=custom` & Hitung SHA-256 (Menyelesaikan BLOCKER-1)

Prasyarat di mesin lokal/admin pengguna: PostgreSQL client (`pg_dump`, `pg_restore`, `psql` versi >= versi server Neon, disarankan PostgreSQL 16/17).

```bash
# 1. Pastikan environment variable DATABASE_URL_DIRECT sudah di-export secara aman di sesi lokal
#    (gunakan koneksi DIRECT non-pooler ke branch codepath-etl-test / fingerprint 5f90029e6199)

mkdir -p ./codepath-pg-backups
TS=$(date -u +"%Y%m%dT%H%M%SZ")
BACKUP_FILE="./codepath-pg-backups/codepath_staging_neondb_pre0003_${TS}.dump"

# 2. Catat versi PostgreSQL sumber & konfirmasi database/schema (read-only)
psql "$DATABASE_URL_DIRECT" -X -v ON_ERROR_STOP=1 -c "SELECT current_database(), current_schema(), version();"

# 3. Buat backup penuh format custom archive (mencakup schema public + drizzle,
#    28 tabel termasuk auth_rate_limits, 16 enums, 30 FKs, 80 indexes, constraints, dan data)
pg_dump \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-privileges \
  --schema=public \
  --schema=drizzle \
  --verbose \
  --file="$BACKUP_FILE" \
  "$DATABASE_URL_DIRECT"

# 4. Catat ukuran file & hitung SHA-256
ls -lh "$BACKUP_FILE"
sha256sum "$BACKUP_FILE" | tee "${BACKUP_FILE}.sha256"

# 5. Verifikasi isi katalog arsip mencakup auth_rate_limits & drizzle.__drizzle_migrations
pg_restore --list "$BACKUP_FILE" | grep -E "auth_rate_limits|__drizzle_migrations|uq_admin_invitations_pending_email"
```

### 13.3 Langkah 3 — Restore Test pada Lingkungan Sementara Terisolasi (Menyelesaikan BLOCKER-2 Bagian Restore)

> **WAJIB TERISOLASI**: Jalankan restore **HANYA** ke database PostgreSQL lokal sementara (mis. Docker PostgreSQL disposable `postgres:16` / `postgres:17` lokal) atau Neon branch sementara khusus uji restore yang **terpisah total** dari `codepath-etl-test` dan production.

Contoh menggunakan Docker PostgreSQL lokal disposable (paling aman dan 100% terisolasi dari Neon):

```bash
# 1. Jalankan PostgreSQL lokal sementara (disposable, port lokal non-standar 55432)
docker run -d --rm --name codepath-restore-test \
  -e POSTGRES_USER=restore_tester \
  -e POSTGRES_PASSWORD=temp_local_only_pwd \
  -e POSTGRES_DB=codepath_restore_verify \
  -p 127.0.0.1:55432:5432 \
  postgres:17

# Tunggu PostgreSQL siap
until docker exec codepath-restore-test pg_isready -U restore_tester -d codepath_restore_verify; do sleep 1; done

# 2. Pulihkan arsip backup dengan --exit-on-error (gagal segera bila ada error)
PGPASSWORD=temp_local_only_pwd pg_restore \
  --host=127.0.0.1 \
  --port=55432 \
  --username=restore_tester \
  --dbname=codepath_restore_verify \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --verbose \
  "$BACKUP_FILE"

# 3. Verifikasi menyeluruh struktur, constraint, index, FK, migrations, dan jumlah 1.392 records
PGPASSWORD=temp_local_only_pwd psql -h 127.0.0.1 -p 55432 -U restore_tester -d codepath_restore_verify -X -v ON_ERROR_STOP=1 <<'SQL'
SELECT 'public_tables' AS metric, COUNT(*)::int AS value FROM pg_tables WHERE schemaname = 'public'
UNION ALL
SELECT 'enums', COUNT(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typtype = 'e' AND n.nspname = 'public'
UNION ALL
SELECT 'foreign_keys', COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'
UNION ALL
SELECT 'indexes', COUNT(*)::int FROM pg_indexes WHERE schemaname = 'public'
UNION ALL
SELECT 'drizzle_migrations', COUNT(*)::int FROM drizzle.__drizzle_migrations
UNION ALL
SELECT 'auth_rate_limits_exists', CASE WHEN to_regclass('public.auth_rate_limits') IS NOT NULL THEN 1 ELSE 0 END;

-- Verifikasi CHECK constraints auth_rate_limits (harus 3 constraint versi 0002)
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.auth_rate_limits'::regclass AND contype = 'c'
ORDER BY conname;

-- Verifikasi total 1.392 records lintas 28 tabel public
SELECT SUM(cnt)::int AS total_rows FROM (
  SELECT (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text::int AS cnt
  FROM pg_tables WHERE schemaname = 'public'
) s;
SQL

# 4. (Opsional sangat direkomendasikan) Uji dry-run SQL Migration 0003 pada container lokal disposable ini
#    (sebelum container dihapus) untuk memverifikasi eksekusi nyata pada engine PostgreSQL:
PGPASSWORD=temp_local_only_pwd psql -h 127.0.0.1 -p 55432 -U restore_tester -d codepath_restore_verify -X -v ON_ERROR_STOP=1 \
  -c "BEGIN;" \
  -f drizzle/migrations/0003_shared_ip_rate_limits.sql \
  -c "SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.auth_rate_limits'::regclass AND contype = 'c' ORDER BY conname;" \
  -c "COMMIT;"

# 5. Hentikan & hapus container sementara setelah verifikasi selesai
docker stop codepath-restore-test
```

**Kriteria Lulus `RESTORE TEST PASSED`**:
- `public_tables = 28`
- `enums = 16`
- `foreign_keys = 30`
- `indexes = 80`
- `drizzle_migrations = 3`
- `auth_rate_limits_exists = 1` (dengan 3 CHECK constraints versi 0002 sebelum dry-run)
- `total_rows = 1392`

### 13.4 Langkah 4 — Klarifikasi Baseline JSON `data/database.json` (Menyelesaikan BLOCKER-3)

Pilih salah satu jalur resmi dan sampaikan buktinya pada tahap re-audit berikutnya:
- **Opsi A (Arsip Baseline Asli Ditemukan di Luar Container)**: Pulihkan salinan asli (read-only) `data/database.json` dari arsip proyek/Git eksternal dan verifikasi SHA-256 cocok persis `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54`.
- **Opsi B (Baseline JSON Resmi Dipensiunkan / Hilang Permanen)**: Tetapkan keputusan tertulis dari pemilik proyek bahwa baseline JSON legacy tidak lagi digunakan sebagai syarat cutover karena Neon PostgreSQL (`5f90029e6199`, 1.392 records) sudah menjadi satu-satunya source of truth yang divalidasi sejak Stage 4B.18, sehingga gate baseline JSON pada Stage H re-audit dicatat sebagai *waived secara eksplisit* (bukan dipalsukan).

---

## 14. Checklist Kesiapan Migration 0003 (Task F)

| # | Prasyarat Kesiapan Migration 0003 | Status | Bukti / Catatan |
|---:|---|---|---|
| 1 | Target Neon staging terverifikasi (`neondb` / `public` / `codepath-etl-test`) | **PASS** | Diverifikasi read-only `2026-11-24T15:45:29Z`, TLS ketat aktif, bukan production. |
| 2 | Fingerprint database terverifikasi (`5f90029e6199`) | **PASS** | `sha256-hostname-prefix-12` = `5f90029e6199` (`matchesExpectedTestBranch: true`). |
| 3 | Backup PostgreSQL berhasil dibuat (`pg_dump --format=custom`) | **BLOCKED / FAIL** | `pg_dump` & `DATABASE_URL_DIRECT` tidak tersedia di shell container; menunggu eksekusi manual Bagian 13.2. |
| 4 | SHA-256 backup PostgreSQL tercatat | **BLOCKED / FAIL** | Belum ada file backup PostgreSQL. |
| 5 | Restore test berhasil pada lingkungan terisolasi | **BLOCKED (`RESTORE TEST NOT PERFORMED`)** | Menunggu uji `pg_restore` manual Bagian 13.3 pada lingkungan terisolasi. |
| 6 | PITR Neon dan retensinya terverifikasi | **NOT VERIFIED** | `PITR STATUS: NOT VERIFIED — MANUAL NEON CONSOLE CHECK REQUIRED` (Bagian 13.1). |
| 7 | Baseline JSON ditemukan & checksum cocok, atau status kehilangan dinyatakan transparan | **FAIL (TRANSPARAN: `BASELINE NOT FOUND`)** | `data/database.json` tidak ada di seluruh workspace/container; tidak dipalsukan; menunggu klarifikasi pemilik proyek (Bagian 13.4). |
| 8 | SQL `0003_shared_ip_rate_limits.sql` tetap sesuai hasil audit Stage H | **PASS** | SHA-256 tidak berubah (`b3ea69198df8cd7d633d72ad30fe911640c33eb55ec8d21a580a556fde415db8`), tidak dimodifikasi, tidak dieksekusi. |
| 9 | Tidak ada perubahan pada database aktif | **PASS** | `writesPerformed: false`, 28 tabel, 1.392 records, 3 migrasi (`0000`–`0002`), nol DDL/DML dijalankan. |

---

## 15. Keputusan Akhir

> **KEPUTUSAN AKHIR STAGE H.1: `C. NO-GO / BLOCKED`**

**Alasan Keputusan**:
Seluruh pemeriksaan yang mungkin dilakukan secara read-only di dalam container telah tuntas (verifikasi ulang target Neon `5f90029e6199`, pencarian menyeluruh baseline JSON, inventarisasi tooling PostgreSQL/Neon, audit menyeluruh `scripts/pg-backup.ts`, verifikasi integritas SQL `0003_shared_ip_rate_limits.sql`, dan penyusunan runbook manual backup/restore/PITR). Namun ketiga blocker kritis belum dapat ditutup dari dalam container karena ketiadaan `pg_dump`/`pg_restore`/`psql`/`neon` CLI, ketiadaan akses Neon Console/API, ketiadaan PostgreSQL lokal disposable, serta ketidakhadiran `data/database.json`.

**Batas Penghentian**:
- Migration `0003_shared_ip_rate_limits.sql` **TIDAK** dijalankan.
- **TIDAK** ada DDL, DML, perubahan script/kode, perubahan Secrets/env, maupun deployment yang dilakukan.
- Eksekusi berhenti di sini menunggu pengguna menyelesaikan instruksi manual pada Bagian 13 dan menyampaikan hasil buktinya (ukuran & SHA-256 backup `pg_dump`, hasil `RESTORE TEST PASSED`, bukti PITR/snapshot Neon Console, serta keputusan atas baseline `data/database.json`) untuk dilakukan **Stage H Re-Audit**.
