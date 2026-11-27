# STAGE G — PRODUCTION READINESS REPORT

**Proyek:** CodePath  
**Tanggal Audit:** 2026-11-24  
**Keputusan Deployment Production Saat Ini:** **NO-GO (BLOCKED — MENUNGGU 4 BLOCKER INFRASTRUKTUR & PERSETUJUAN EKSPLISIT)**

---

## 1. Evaluasi Kesiapan per Domain (G.1 – G.5)

### G.1 — Konfigurasi Runtime & Secrets
- **Yang Sudah Siap di Kode & Runtime Dev:**
  - `server.ts` memvalidasi fail-closed pada `NODE_ENV=production` untuk `PUBLIC_APP_URL`/`APP_URL` (HTTPS non-localhost), `AUTH_RATE_LIMIT_HMAC_SECRET`, dan strict CSRF allowlist (RISK-04).
  - `trust proxy` telah dikonfigurasi aman untuk Cloud Run reverse proxy.
  - Tidak ada secret di `.env.example`, repositori, maupun log aplikasi.
- **Yang Belum Terverifikasi di Production Cloud Run:**
  - Konfigurasi Google Secret Manager dan environment variables pada Cloud Run service production (`NODE_ENV=production`, `CODEPATH_DB_DRIVER=postgres`, `CODEPATH_FREEZE_SOURCE=true`, `PUBLIC_APP_URL`, `DATABASE_URL`, `DATABASE_URL_DIRECT`, `AUTH_RATE_LIMIT_HMAC_SECRET`, `SUPER_ADMIN_PASSWORD`, `SMTP_*`) → **NOT VERIFIED**.

### G.2 — Google Cloud Run & Connection Pool
- **Readiness & Health Endpoints:** `/healthz` (`200 ok`) dan `/readyz` (`200 ready`) terverifikasi live.
- **Graceful Shutdown & Scheduler:** SIGTERM/SIGINT menutup HTTP server, membersihkan interval cleanup scheduler, dan menguras PostgreSQL pool dengan aman.
- **Perhitungan Pool (Rekomendasi Production):**
  - Default `PG_POOL_MAX=10` per instance Cloud Run (dengan `connectionTimeoutMillis: 10000`, `idleTimeoutMillis: 30000`, strict TLS `rejectUnauthorized: true`).
  - Gunakan `DATABASE_URL` (Neon PgBouncer pooler) untuk runtime aplikasi dan `DATABASE_URL_DIRECT` hanya untuk migrasi DDL.
  - Batasi `max-instances` Cloud Run sesuai kapasitas koneksi Neon Production (misal `max-instances=5` × `PG_POOL_MAX=10` = 50 koneksi maksimal).
- **Status Cloud Run Provisioning:** **NOT VERIFIED / NOT DEPLOYED** (tidak ada deployment Cloud Run yang dijalankan).

### G.3 — Neon PostgreSQL Reliability & Migration Status
- **Branch Uji Terverifikasi:** `codepath-etl-test` (`5f90029e6199`) memiliki 28 tabel, 30 FK, 1.392 baseline rows, dan 3 migrasi (`0000`–`0002`).
- **Branch Neon Production Terpisah:** **NOT VERIFIED** — branch `codepath-etl-test` (`5f90029e6199`) **bukan** database production.
- **Migration `0003`:** Artefak lokal lulus `drizzle-kit check`, namun **PENDING** (belum diterapkan ke Neon `5f90029e6199` maupun Neon Production).
- **Backup & PITR:** Snapshot/PITR Neon Production belum diverifikasi secara langsung; berkas `data/database.json` lokal tidak hadir di snapshot kontainer ini.

### G.4 — Observability & Operational Security
- Structured JSON logging aktif untuk rate limit blocks, CSRF rejections, dan startup/readiness events tanpa membocorkan PII, password, token mentah, atau kredensial database/SMTP.
- Startup diagnostic dumps diblokir secara default di `NODE_ENV=production` (`stage4b5-remediation.test.ts` B.11 PASS).

### G.5 — Daftar Production Blockers & Aturan Rollback

| ID Blocker | Deskripsi | Status | Aksi yang Diperlukan |
|---|---|---|---|
| **BLOCKER-1** | Branch Neon Production terpisah, PITR/snapshot, dan eksekusi Migration `0000`–`0003` pada target production | **NOT VERIFIED / PENDING** | Sediakan & verifikasi branch Neon Production + persetujuan eksplisit penerapan Migration `0003`. |
| **BLOCKER-2** | Konfigurasi Secret Manager & Env Vars Google Cloud Run Production | **NOT VERIFIED** | Provision seluruh env production melalui Google Secret Manager tanpa menempatkan secret di kode/image. |
| **BLOCKER-3** | Konfirmasi pengiriman email verifikasi ke inbox riil (`EMAIL_DELIVERY_CONFIRMED`) | **NOT VERIFIED** | Terapkan Migration `0003` terlebih dahulu, lalu jalankan 1 uji registrasi + verifikasi ke kotak masuk penerima riil. |
| **BLOCKER-4** | Smoke test pasca-deploy pada revision Cloud Run (0% traffic → canary → 100%) | **PENDING** | Jalankan setelah persetujuan deployment Cloud Run. |

**Aturan Rollback Wajib:**
1. Jangan pernah menimpa traffic production 100% sebelum `/healthz`, `/readyz`, dan smoke test auth/learning lulus pada revision baru.
2. Pertahankan revision Cloud Run sebelumnya agar rollback traffic instan (< 1 menit) selalu tersedia.
3. Simpan snapshot Neon sebelum menjalankan DDL Migration `0003`.
