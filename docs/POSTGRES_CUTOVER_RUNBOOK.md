# CODEPATH — POSTGRESQL CUTOVER & RECOVERY RUNBOOK

**Status Dokumen:** Siap Audit (Disusun pada Phase 6.4 — Rehearsal & Recovery Validation)  
**Target Driver:** `CODEPATH_DB_DRIVER=postgres` (Neon PostgreSQL 18.7, database `neondb`, schema `public`)  
**Sumber Arsip JSON:** `data/database.json` (Tetap dibekukan sebagai arsip read-only saat cutover)

---

## 1. Tujuan & Ruang Lingkup

Runbook ini mengatur prosedur terstandar untuk mengaktifkan PostgreSQL sebagai operational database utama CodePath, melakukan *smoke test* pasca-cutover, memvalidasi keamanan & integritas, serta mengeksekusi *rollback* maupun *recovery* tanpa ketergantungan pada `data/database.json`.

> **Catatan Keamanan Kredensial:** Jangan pernah menuliskan, menyalin, atau mencatat nilai `DATABASE_URL`, `DATABASE_URL_DIRECT`, token, atau kata sandi ke file runbook, log terminal, maupun laporan insiden.

---

## 2. Pra-Cutover: Backup Sebelum Cutover

Sebelum mengubah variabel lingkungan runtime menjadi `CODEPATH_DB_DRIVER=postgres`:

1. **Managed Infrastructure Snapshot (Neon Console / CLI):**
   - Buat *branch snapshot* atau catat titik waktu PITR (*Point-in-Time Recovery*) di Neon sebelum cutover dimulai.
   - Metode ini bekerja murni pada lapisan penyimpanan PostgreSQL tanpa memerlukan `database.json`.
2. **Logical Snapshot & Verifikasi Pemulihan Portabel:**
   - Jalankan skrip backup PostgreSQL independen:
     ```bash
     npx tsx scripts/pg-backup.ts --mode=backup-and-verify
     ```
   - Skrip membuka transaksi `ISOLATION LEVEL REPEATABLE READ READ ONLY` terhadap ke-27 tabel pada schema `public`, menyimpan snapshot bertanda SHA-256 ke `data/backups/postgres/`, mencatat manifest di `data/backups/postgres/pg-backup-registry.json`, dan menguji pemuatan seluruh baris pada `pg_temp` di PostgreSQL.
3. **Pastikan Arsip JSON & Backup Lama Utuh:**
   - Jangan menghapus `data/database.json` maupun `data/backups/backup-registry.json`.
   - Biarkan `CODEPATH_FREEZE_SOURCE=true` tetap aktif untuk mencegah penulisan ke `database.json`.

---

## 3. Pemeriksaan Koneksi, Record, FK & Constraint

Lakukan pemeriksaan read-only berikut sebelum mengaktifkan cutover:

1. **Konfigurasi Lingkungan & TLS:**
   - Pastikan `DATABASE_URL` terisi pada environment proses (bukan file `.env` yang tidak terlindungi).
   - Pastikan `DATABASE_SSL_ALLOW_UNAUTHORIZED_DEV` **tidak** disetel ke `'true'` di staging/production; `src/db/index.ts` memaksa `ssl: { rejectUnauthorized: true }`.
2. **Validasi Startup & Schema:**
   - Pastikan seluruh 27 tabel, 16 ENUM, dan 30 Foreign Keys tersedia pada schema `public`.
   - Verifikasi tidak ada migrasi tertunda dan seluruh constraint (`uq_users_lower_email`, `uq_user_accessory`, `chk_coin_wallet_balance_non_negative`, `chk_coin_tx_balance_after_non_negative`, `chk_acc_price_non_negative`) aktif.
3. **Verifikasi Jumlah Record Awal:**
   - Sebelum cutover perdana dari JSON, jumlah record baseline PostgreSQL harus tepat **1.392** di 27 tabel (`users=1`, `learning_paths=4`, `modules=40`, `lessons=41`, `lesson_blocks=221`, `challenges=234`, `challenge_options=580`, `challenge_answers=234`, `accessory_catalog=24`, `achievement_badges=11`, `reward_configs=1`, `audit_logs=1`).
   - Pastikan nol Foreign Key rusak (*broken FK = 0*).

---

## 4. Prosedur Aktivasi Driver PostgreSQL (Cutover)

1. Pertahankan `CODEPATH_FREEZE_SOURCE=true` pada konfigurasi lingkungan agar JSON source tetap terkunci (*anti-dual-write*).
   - `enforceSourceFreezeMiddleware` hanya memblokir mutasi ketika driver aktif adalah `'json'`. Saat `CODEPATH_DB_DRIVER=postgres`, seluruh mutasi operasional diarahkan murni ke PostgreSQL dan `PostgresBackupRepository` menolak operasi tulis/restore file JSON.
2. Ubah konfigurasi runtime target menjadi:
   ```bash
   CODEPATH_DB_DRIVER=postgres
   ```
3. Mulai ulang proses server (`npm run start` atau restart service container).
4. Periksa log startup:
   - **Berhasil:** Tercetak `[CodePath] Server is live on http://0.0.0.0:3000 (driver=postgres)` setelah `verifyRuntimeDatabaseStartup()` sukses menjalankan `SELECT 1` pada PostgreSQL.
   - **Gagal-aman:** Jika `DATABASE_URL` kosong atau koneksi PG gagal, proses wajib keluar (`exit code 1`) dengan pesan tersanitasi (`postgresql://[REDACTED]`) dan **tidak pernah melakukan fallback diam-diam ke JSON**.

---

## 5. Smoke Test Pasca-Cutover

Segera setelah server hidup dengan `driver=postgres`:

1. `GET /api/learning-paths` → HTTP `200`, mengembalikan jalur pembelajaran terpublikasi.
2. `GET /api/challenges/<id>` → HTTP `200`, tanpa properti `correctAnswer` atau kunci jawaban.
3. `GET /api/admin/audit-logs` (tanpa sesi SUPER_ADMIN) → HTTP `403`.
4. `POST /api/auth/register` + `GET /api/auth/me` + `GET /api/companion` (menggunakan akun uji sementara yang dibersihkan setelah smoke test) → profil awal bertipe `'Rara'`, response tanpa `passwordHash`/`tokenHash`, cookie sesi `HttpOnly`, `SameSite=Lax`, `Max-Age=7 hari` (`Secure` di production).
5. `PUT /api/companion/profile` dengan enum tidak valid → HTTP `400` (`INVALID_ENUM_VALUE`).
6. Verifikasi log server tidak berisi kredensial, password hash, atau `DATABASE_URL`.

---

## 6. Prosedur Rollback

### Skenario A — Kegagalan Startup / Error Koneksi Awal (Sebelum Traffic Mutasi)
1. Kembalikan environment ke `CODEPATH_DB_DRIVER=json` (dengan `CODEPATH_FREEZE_SOURCE=true` untuk mode read-only maintenance atau sesuai kebijakan pemulihan JSON).
2. Restart proses server (`npm run start`).
3. Verifikasi log `[CodePath] Server is live ... (driver=json)`.

### Skenario B — Anomali Pasca-Cutover dengan Traffic Mutasi di PostgreSQL
1. **Jangan** mengembalikan aplikasi langsung ke `database.json` untuk traffic baru tanpa rekonsiliasi data (mencegah kehilangan mutasi yang sudah masuk ke PostgreSQL).
2. Segera alihkan aplikasi ke mode maintenance (`503`) atau hentikan penulisan.
3. Gunakan prosedur Pemulihan Database PostgreSQL (Bagian 7) untuk memulihkan database PostgreSQL ke snapshot/PITR sehat, atau lakukan rekonsiliasi terkontrol sebelum membuka kembali traffic.

---

## 7. Prosedur Pemulihan Database (Recovery — Independen dari JSON)

Seluruh pemulihan pada operasional PostgreSQL **tidak bergantung pada `data/database.json`**:

1. **Neon Branch Instant Restore / Point-in-Time Recovery (Utama):**
   - Pada Neon Console/CLI, buat branch pemulihan dari titik waktu sebelum insiden (PITR) atau *restore* branch ke snapshot pra-cutover yang dibuat pada Bagian 2.
   - Arahkan `DATABASE_URL` ke endpoint branch yang telah dipulihkan, lalu jalankan pemeriksaan konsistensi read-only (27 tabel, 30 FK).
2. **Pemulihan via Logical Snapshot (`data/backups/postgres/`):**
   - Verifikasi integritas checksum snapshot terlebih dahulu:
     ```bash
     npx tsx scripts/pg-backup.ts --mode=verify --file=data/backups/postgres/<nama-file-snapshot>.json
     ```
   - Gunakan daftar tabel berurutan (`ORDERED_PG_TABLES`, Level 1 s.d. Level 6) dari file snapshot tersebut untuk memulihkan data ke database PostgreSQL kosong yang sudah bermigrasi skema (`drizzle-kit migrate`), kemudian verifikasi total record, CHECK/UNIQUE constraints, dan 30 Foreign Keys.

---

## 8. Kriteria Keberhasilan & Kegagalan (Go / No-Go Gates)

### Kriteria Keberhasilan (Cutover Sukses)
- `verifyRuntimeDatabaseStartup()` lulus (`driver=postgres`, `SELECT 1` OK, TLS `rejectUnauthorized: true`).
- Seluruh 27 tabel, 16 ENUM, dan 30 Foreign Keys valid.
- Seluruh 6 langkah Smoke Test (Bagian 5) lulus 100%.
- `data/database.json` tidak berubah (SHA-256 terjaga, nol *dual-write*).

### Kriteria Kegagalan (Wajib Abort / Rollback Segera)
- Server gagal start atau timeout berulang ke PostgreSQL.
- Terjadi error transaksi, saldo negatif, kebocoran `passwordHash`/`tokenHash`/`challenge_answers`, atau *broken FK*.
- Terdeteksi perubahan tak terduga pada `data/database.json` atau muncul kredensial pada log aplikasi.

---

## 9. SOP Rotasi & Pemulihan Kata Sandi Super Admin (PostgreSQL Mode)

> **Catatan Penting:** Berbeda dari bootstrap JSON (`src/backend/db.ts` yang menyinkronkan `SUPER_ADMIN_PASSWORD` saat startup), pada mode PostgreSQL (`CODEPATH_DB_DRIVER=postgres`), nilai environment `SUPER_ADMIN_PASSWORD` **tidak pernah disinkronkan atau menimpa `users.password_hash` secara otomatis saat server start**. Hal ini mencegah perubahan kredensial tak terduga dan menjaga konsistensi database `codepath-etl-test`.

### A. Rotasi Kata Sandi Rutin (Tanpa Downtime)
1. Pastikan email Super Admin (`admin@codepath.id`) dapat diakses melalui layanan pengiriman email (`RESEND_API_KEY` / SMTP) atau sistem pemulihan resmi.
2. Ajukan permintaan reset kata sandi melalui alur resmi aplikasi:
   - `POST /api/auth/forgot-password` dengan `{ "email": "admin@codepath.id" }`.
   - Buka tautan reset pada email (`/?view=reset-password&token=...`) dan kirim `POST /api/auth/reset-password` dengan kata sandi baru minimal **8 karakter** (kombinasi huruf besar, kecil, angka, dan simbol).
3. Transaksi `PASSWORD_RESET_SINGLE_USE` akan secara atomik:
   - Memperbarui `users.password_hash` dengan `bcryptjs` (salt rounds `10`).
   - Menandai token reset satu-kali-pakai (`used = true`, `used_at = NOW()`).
   - Mencabut seluruh sesi aktif sebelumnya di tabel `sessions` (memaksa re-autentikasi aman).
   - Mencatat peristiwa `PASSWORD_RESET` di `audit_logs`.

### B. Verifikasi Login Aman (Tanpa Membocorkan Kredensial)
1. Uji login ke `POST /api/auth/login` menggunakan kata sandi baru secara interaktif atau melalui sesi privat operator (jangan menulis kata sandi dalam command line history publik maupun log CI).
2. Pastikan respons mengembalikan HTTP `200`, properti `user.role === "SUPER_ADMIN"`, `user.status === "ACTIVE"`, dan cookie sesi `HttpOnly` aktif; pastikan tidak ada `passwordHash` atau `tokenHash` dalam payload maupun log server.

### C. Prosedur Pemulihan Darurat Jika Terjadi Lockout Super Admin
1. **Jangan** mengandalkan skrip JSON-only (`scripts/reset-admin-password.ts`), karena skrip tersebut hanya memodifikasi `data/database.json` dan ditolak saat `CODEPATH_FREEZE_SOURCE=true`.
2. Jika terdapat Super Admin aktif lain, undang atau aktifkan akses melalui Admin Management (dengan proteksi `SUPER_ADMIN_PROTECTION`).
3. Jika seluruh Super Admin terkunci dan email tidak dapat diterima:
   - Siapkan snapshot/PITR Neon terlebih dahulu (Bagian 2).
   - Jalankan prosedur rotasi kata sandi PostgreSQL terkontrol di lingkungan terotorisasi (membuat hash `bcryptjs` salt rounds `10`, memperbarui `users.password_hash` untuk `role = 'SUPER_ADMIN'`, menghapus `sessions` pengguna tersebut, dan mencatat `audit_logs`) tanpa mencetak password maupun hash ke stdout/log.

---

## 10. Partial Unique Index `admin_invitations` (B.6 — Diterapkan & Tersinkronisasi)

### Status Implementasi
- **Status:** `APPLIED & VERIFIED` pada database target `codepath-etl-test` (fingerprint `5f90029e6199`) melalui `DATABASE_URL_DIRECT` dalam mode *autocommit* di luar blok transaksi.
- **Definisi Skema & Migrasi:**
  - `src/db/schema.ts`: `uniqueIndex('uq_admin_invitations_pending_email').on(sql\`LOWER(TRIM(${table.email}))\`).where(sql\`${table.status} = 'PENDING'\`)`.
  - `drizzle/migrations/0001_lean_starbolt.sql`: menggunakan `CREATE UNIQUE INDEX IF NOT EXISTS` (tanpa `CONCURRENTLY` di dalam file migrasi karena `drizzle-kit migrate` berjalan dalam blok transaksi).
- **DDL Produksi / Lingkungan Baru (Urutan Deployment Aman):**
  1. Jalankan pra-pemeriksaan duplikasi `PENDING` pada `LOWER(TRIM(email))` (`SELECT COUNT(*) ... HAVING COUNT(*) > 1` harus `0`).
  2. Pada database aktif dengan traffic penulisan, jalankan DDL berikut **terlebih dahulu** via `DATABASE_URL_DIRECT` dalam mode *autocommit* di luar transaksi:
     ```sql
     CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_admin_invitations_pending_email
     ON admin_invitations (LOWER(TRIM(email)))
     WHERE status = 'PENDING';
     ```
  3. Verifikasi `indisvalid = true`, `indisready = true`, `indisunique = true` pada `pg_index` serta tidak ada index `INVALID`.
  4. Jalankan `npx drizzle-kit migrate` — file `0001_lean_starbolt.sql` memakai `CREATE UNIQUE INDEX IF NOT EXISTS` sehingga aman, idempoten, tidak menggandakan index, dan tidak gagal di dalam blok transaksi Drizzle.
- **Penanganan Error Aplikasi:** Pelanggaran SQLSTATE `23505` pada constraint `uq_admin_invitations_pending_email` dipetakan oleh `classifyDatabaseError` menjadi HTTP `409` (`UNIQUE_VIOLATION`).
- **Rollback DDL:** `DROP INDEX CONCURRENTLY IF EXISTS uq_admin_invitations_pending_email;`

---

## 11. PostgreSQL Shared Rate Limiter (`auth_rate_limits` — Migration Applied & Live Verified di `codepath-etl-test`)

**Status:** `APPLIED & LIVE VERIFIED` pada database target `codepath-etl-test` (fingerprint `5f90029e6199`) melalui migrasi Drizzle `0001_lean_starbolt` & `0002_mushy_iron_patriot`, `AUTH_RATE_LIMIT_HMAC_SECRET` tervalidasi pada runtime Secrets, `OpsReadinessService` diperbarui 27 → 28 tabel, dan live integration test `public.auth_rate_limits` lulus 100% (scheduler cleanup masih pada tahap tinjauan desain; runtime driver tetap `json`, `CODEPATH_FREEZE_SOURCE=false`).

### A. Ringkasan Arsitektur (Multi-Instance Cloud Run Tanpa Redis)
- Seluruh *rate limiter* per-proses pada `AuthService` (`loginAttempts`, `forgotPasswordAttempts`, `resendVerificationTracker`) telah digantikan oleh kontrak `IRateLimitRepository` (`JsonRateLimitRepository` & `PostgresRateLimitRepository`) yang terikat pada `RepositoryBundle.rateLimits`.
- **Kebijakan Ketat 3 Scope (`src/db/schema.ts` + `drizzle/migrations/0002_mushy_iron_patriot.sql`):**
  1. **`login` (15 menit window & 15 menit lockout):**
     - `checkLoginLockout` dijalankan sebelum `bcrypt.compareSync`: jika `blocked_until > NOW()`, request ditolak HTTP `429`.
     - Percobaan gagal ke-1 s.d. ke-5 mengembalikan HTTP `401` dan mencatat kegagalan di `auth_rate_limits`; kegagalan ke-5 menyetel `blocked_until = NOW() + INTERVAL '15 minutes'`, sehingga percobaan ke-6 dan seterusnya selama lockout langsung ditolak HTTP `429`.
     - Login sukses pada akun `ACTIVE` memanggil `resetFailedLogin` untuk menghapus counter. Akun `INACTIVE` dengan kata sandi valid tetap mengembalikan HTTP `403` tanpa mengubah atau mereset counter.
     - *Concurrency Trade-off:* Request paralel yang lolos `checkLoginLockout` secara bersamaan sebelum proses hashing `bcrypt` selesai masih dapat masuk ke verifikasi kata sandi secara konkuren, namun `recordFailedLogin` melakukan increment atomik di PostgreSQL sehingga lockout selalu konsisten terpasang tepat pada kegagalan ke-5.
  2. **`forgot_password` (maksimal 3 dalam 10 menit):**
     - `consumeForgotPasswordAttempt` menaikkan `attempts` secara atomik hingga batas `LEAST(attempts + 1, 4)`, mengembalikan `(attempts <= 3) AS allowed`, dan **tidak pernah memperpanjang `window_reset_at` maupun `expires_at`** pada retry yang ditolak (`429`).
  3. **`resend_verification` (cooldown 2 menit, maksimal 1 request):**
     - `consumeResendVerificationCooldown` menggunakan upsert atomik dengan `(attempts <= 1) AS allowed` dan **tidak menggeser `window_reset_at`** saat ditolak (`429`), menjamin request paralel hanya meloloskan tepat 1 pengiriman dalam satu jendela cooldown.

### B. Derivasi `rate_key` HMAC-SHA256 & Rotasi Dual-Secret
- **Zero-PII Storage:** Tabel `auth_rate_limits` tidak pernah menyimpan email, `user_id`, maupun alamat IP mentah. Primary key `rate_key` berformat `<scope>:<64-hex-hmac-sha256>` (mis. `login:<hex64>`), divalidasi oleh constraint `chk_auth_rate_limits_rate_key_format`.
- **Normalisasi Identifier:**
  - `login` & `forgot_password`: `email.trim().toLowerCase()`
  - `resend_verification`: `userId.trim()`
- **Manajemen Secret (`src/backend/infrastructure/rate-limit-key.ts`):**
  - Mode `postgres` **wajib** memiliki `AUTH_RATE_LIMIT_HMAC_SECRET` (>= 32 karakter, entropi tinggi, bukan pola berulang/berurutan atau *placeholder* seperti `changeme`). Tidak ada fallback hash tanpa key maupun secret literal hardcode; startup adapter akan *fail-fast* jika secret tidak valid.
  - Mode `json` menggunakan `AUTH_RATE_LIMIT_HMAC_SECRET` yang tervalidasi bila disetel, atau fallback kunci CSPRNG *in-memory* ephemeral per proses (`crypto.randomBytes(32)`) untuk preview lokal sebelum Secrets dikonfigurasi.
- **Zero-Downtime Secret Rotation (`AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS`):**
  1. Setel `AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS` ke nilai secret lama dan `AUTH_RATE_LIMIT_HMAC_SECRET` ke nilai secret baru (>= 32 karakter, entropi tinggi, berbeda dari secret lama).
  2. Selama masa rotasi (`15–30 menit`): `checkLoginLockout` memeriksa kedua key (`primaryKey` & `previousKey`); mutasi `recordFailedLogin`, `consumeForgotPasswordAttempt`, dan `consumeResendVerificationCooldown` memindahkan record aktif dari `previousKey` ke `primaryKey` secara atomik via `WITH moved AS (DELETE FROM auth_rate_limits ... RETURNING ...)`; `resetFailedLogin` menghapus keduanya.
  3. Setelah masa lockout maksimum berlalu (>= 20 menit), hapus `AUTH_RATE_LIMIT_HMAC_SECRET_PREVIOUS`.

### C. Strict Fail-Closed (`503 RATE_LIMIT_UNAVAILABLE`)
- Seluruh kegagalan query, tabel tidak tersedia (`42P01`), secret tidak valid saat runtime, atau koneksi terputus pada `PostgresRateLimitRepository` **tidak pernah fallback ke `JsonRateLimitRepository` atau `Map` memori**.
- Adapter mencatat log tersanitasi (tanpa connection string, tanpa email/IP mentah, tanpa secret/digest penuh) dan melempar `rateLimitUnavailableError()` yang dipetakan menjadi HTTP `503` dengan payload `{ error, code: 'RATE_LIMIT_UNAVAILABLE' }`.

### D. Batched Cleanup Aman Konkurensi (`FOR UPDATE SKIP LOCKED`) & Cleanup Scheduler (Stage 4B.14)
- Method `cleanupExpired()` hanya menghapus baris yang melewati *retention grace* default **5 menit** (`expires_at < NOW() - INTERVAL '5 minutes'`), dengan batas maksimal **500 baris/batch**, maksimal **20 batch/siklus**, dan **`statement_timeout` lokal per transaksi (`10.000 ms`, via `SELECT set_config('statement_timeout', '10000', true)`)** sehingga timeout tidak pernah bocor ke koneksi pool.
- Pola query atomik:
  ```sql
  SELECT set_config('statement_timeout', '10000', true);
  WITH expired_batch AS (
    SELECT rate_key
    FROM auth_rate_limits
    WHERE expires_at < NOW() - ('300000 milliseconds')::interval
    ORDER BY expires_at ASC
    LIMIT 500
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM auth_rate_limits t
  USING expired_batch b
  WHERE t.rate_key = b.rate_key
    AND t.expires_at < NOW() - ('300000 milliseconds')::interval
  RETURNING t.rate_key;
  ```
- Re-check `t.expires_at < NOW() - retentionGraceMs` di dalam statement `DELETE` yang sama dengan `FOR UPDATE SKIP LOCKED` memastikan baris yang baru di-extend oleh upsert konkuren tidak pernah terhapus di tengah siklus.
- **Hardened In-Process Cleanup Scheduler (`src/backend/infrastructure/rate-limit-cleanup-scheduler.ts`):**
  - Aktif **hanya** ketika `CODEPATH_DB_DRIVER=postgres` (tidak pernah start atau berjalan pada driver `json` maupun `NODE_ENV=test`).
  - Interval default **15 menit** dengan jitter acak **±20%** + initial delay ber-jitter **60 detik** untuk menghindari *thundering herd* multi-instance Cloud Run.
  - Guard *single-flight* internal mencegah tumpang tindih antar siklus dalam satu instance; `FOR UPDATE SKIP LOCKED` mengamankan eksekusi lintas instance.
  - Timer memakai `.unref()` dan dihentikan eksplisit via `cleanupScheduler.stop()` saat `SIGTERM`/`SIGINT` (sebelum `server.close()` dan `closeDatabasePool()`), sehingga tidak pernah memblokir graceful shutdown.
  - Seluruh kegagalan diisolasi (tidak pernah menjatuhkan Express server) dan dicatat tersanitasi (zero-PII, zero-secret) dengan metrik internal: `cleanup_runs_total`, `cleanup_deleted_rows_total`, `cleanup_duration_ms`, `cleanup_errors_total`, `cleanup_last_success_timestamp`, dan `auth_rate_limits_table_rows`. Tidak ada endpoint diagnostik publik.

### E. Status Eksekusi Stage 4B.13–4B.14 & Deployment Produksi / Lingkungan Baru
1. Pastikan `AUTH_RATE_LIMIT_HMAC_SECRET` acak berentropi tinggi (>= 32 karakter) tersimpan di Google AI Studio Secrets / runtime environment (jangan mencetak nilainya ke log).
2. Migrasi `0001_lean_starbolt.sql` dan `0002_mushy_iron_patriot.sql` telah diterapkan berurutan pada `codepath-etl-test` (`5f90029e6199`) melalui `DATABASE_URL_DIRECT` (`rejectUnauthorized: true`, `current_schema() = public`).
3. `OpsReadinessService` mengharapkan 28 tabel schema PostgreSQL (`27` tabel data baseline `ETL_LOAD_PLAN` + `auth_rate_limits`).
4. **Cleanup Scheduler:** Hardened In-Process Scheduler (Option B) sudah terimplementasi pada `server.ts` (PG-only, tidak aktif selama driver `json`). Upgrade opsional ke **Google Cloud Scheduler (Option A)** memerlukan persetujuan eksplisit terpisah untuk provisioning GCP Cloud Scheduler + IAM OIDC / Secret autentikasi internal.
5. **Rollback DDL (memerlukan persetujuan eksplisit, tidak pernah dijalankan otomatis):** `DROP TABLE IF EXISTS auth_rate_limits;` (dan kembalikan ke driver `json` sesuai Bagian 6 bila driver `postgres` sudah aktif).

---

## 12. Kapasitas Connection Pool, Probe Cloud Run, & Hardening Operasional (Stage 4B.21)

### A. Konfigurasi `PG_POOL_MAX` & Rumus Kapasitas Koneksi
- Variabel lingkungan `PG_POOL_MAX` mengatur batas maksimal koneksi per instance Express (`pg.Pool` `max`), dengan nilai default **10** (produksi dan pengembangan) dan validasi ketat bilangan bulat dalam rentang **2 hingga 20**.
- Nilai tidak valid (desimal, negatif, nol, non-numerik, atau di luar rentang `2..20`) menyebabkan *fail-fast* saat inisialisasi pool tanpa koersi diam-diam dan tanpa mencetak connection string/secret.
- **Rumus Kapasitas Koneksi Aplikasi:**
  ```text
  Total max app connections = Cloud Run max_instances × PG_POOL_MAX
  ```
- Operator **wajib** menyelaraskan konfigurasi Cloud Run `--max-instances` dan `PG_POOL_MAX` agar total koneksi maksimum aplikasi tetap berada di bawah kapasitas Neon pooler yang telah diverifikasi pada branch target (jangan mengasumsikan kapasitas pooler tanpa verifikasi resmi paket/branch Neon target).
- Contoh konservatif: dengan `PG_POOL_MAX=10`, batas `max-instances=5` menghasilkan maksimum `50` koneksi aplikasi paralel ke pooler; sesuaikan kembali berdasarkan hasil verifikasi kapasitas Neon production.

### B. Health & Readiness Endpoints (Cloud Run Probes)
- `GET /healthz` (*Liveness Probe*): tidak melakukan query database, tidak memerlukan autentikasi/CSRF/rate-limit, mengembalikan HTTP `200`, `Cache-Control: no-store`, dan payload minimal `{"status":"ok"}`.
- `GET /readyz` (*Readiness Probe*): pada driver `postgres`, menjalankan pemeriksaan ringan `SELECT 1` dalam transaksi `READ ONLY` dengan batas timeout maksimal **2 detik** dan *coalesced cache* singkat (**2 detik**) untuk mencegah amplifikasi probe burst. Mengembalikan HTTP `200` `{"status":"ready"}` atau HTTP `503` `{"status":"unavailable"}` tanpa membocorkan detail error, host, SQL, atau identitas database.

### C. Graceful Shutdown & Pool Telemetry
- Sinyal `SIGTERM`/`SIGINT` ditangani secara idempoten (`createGracefulShutdownController`): menghentikan `cleanupScheduler` dan `PgPoolTelemetry`, memanggil `server.close()` + `server.closeIdleConnections()`, menggunakan *hard-timeout fallback* **7 detik** (lebih singkat dari jendela 10 detik Cloud Run) dengan `server.closeAllConnections()`, dan menutup PostgreSQL pool tepat satu kali (`closeDatabasePool()`).
- `PgPoolTelemetry` hanya aktif pada driver `postgres` (non-test), memantau `totalCount`, `idleCount`, `waitingCount`, dan `max` secara ringan (`acquire` hook + interval `.unref()` 5 menit) dengan debounce 60 detik dan log JSON terstruktur bebas PII/secret.

### D. Multi-Origin CSRF Allowlist (`CSRF_ALLOWED_ORIGINS`)
- Produksi menggabungkan origin HTTPS valid dari `PUBLIC_APP_URL`, `APP_URL`, dan `CSRF_ALLOWED_ORIGINS` (comma-separated pure origin URL, menolak `http://`, `localhost`, wildcard `*`, kredensial, path non-root, query, dan fragment). Jika tidak ada origin valid di produksi, proteksi CSRF menolak mutasi berbasis cookie secara *fail-closed* (HTTP `403`).

---

## 13. Hardening ETL & PG Backup untuk Target Production Neon (Stage 2.5)

### A. Target Database Eksplisit (Staging vs Production)
- **Staging (dipertahankan penuh untuk pengujian):**
  - Branch: `codepath-etl-test`
  - Endpoint Fingerprint: `5f90029e6199`
- **Production Baru (`codepath-production`):**
  - Branch: `production`, Database: `neondb`, Schema: `public`
  - Endpoint Fingerprint: `9527d982d8df`
  - Skema resmi: **28 tabel** (`27` tabel data ETL + `auth_rate_limits`), **16 ENUM**, **30 Foreign Keys**, **80 Index**, dan **4 migrasi resmi Drizzle** (`0000_volatile_silver_fox`, `0001_lean_starbolt`, `0002_mushy_iron_patriot`, `0003_shared_ip_rate_limits`).
  - Baseline sumber JSON terverifikasi (`data/database.json`): **1.400 record** valid lintas 27 tabel ETL (`1.565/1.565` referensi FK valid, `0` error, `0` warning).

### B. Proteksi ETL (`scripts/migrate-json-to-pg.ts`)
1. **Validasi Fingerprint Ketat:** Memeriksa kecocokan SHA-256 hostname `DATABASE_URL_DIRECT` terhadap target eksplisit (`EXPECTED_TEST_ENDPOINT_FINGERPRINT` atau `EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT`) serta memaksa TLS `rejectUnauthorized: true`.
2. **Coin Reconciliation Guard (`validateCoinReconciliation` / `assertCoinReconciliation`):** Dijalankan baik pada `dry-run` maupun **sebelum transaksi ETL**; memastikan `coin_wallets.balance === SUM(coin_transactions.amount)` untuk setiap pengguna serta menolak transaksi tanpa wallet terkait (`EtlCoinReconciliationError`).
3. **Empty Target Database Guard (`EtlTargetNotEmptyError`):** Aktif otomatis ketika target adalah `EXPECTED_PRODUCTION_ENDPOINT_FINGERPRINT` (atau saat `requireEmptyTarget: true`), memverifikasi seluruh 27 tabel ETL memiliki `0` baris di awal transaksi sebelum insert dilakukan.
4. **Gatekeeper Lock Tetap Aktif:** `allowPhysicalExecution` default `false` dan `CLI --mode=load` tetap diblokir ketat sampai eksekusi resmi disetujui.

### C. Backup & Isolated Restore PostgreSQL (`scripts/pg-backup.ts`)
- Mendukung pemilihan target eksplisit melalui `--target=staging` (default) atau `--target=production` dengan verifikasi fingerprint target yang ketat.
- Validasi migrasi tidak lagi bergantung pada flag lama `migration0003NotIncluded`; kini memverifikasi seluruh entri migrasi (`ddlMigrations` + `drizzle.__drizzle_migrations`) secara dinamis terhadap `drizzle/migrations/meta/_journal.json` (mendukung 4 migrasi penuh termasuk `0003_shared_ip_rate_limits`).
- Contoh perintah backup & verifikasi terisolasi untuk production:
  ```bash
  npx tsx scripts/pg-backup.ts --mode=backup-and-verify --target=production
  ```





