# STAGE 4B.24 — AUTHENTICATION API READINESS & VERIFICATION FLOW COMPLETION REPORT

**Proyek:** CodePath  
**Tahap:** Stage 4B.24 — Authentication API Readiness & Verification Flow Completion  
**Baseline JSON SHA-256:** `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54` (TERJAGA IDENTIK)  
**Target Database Neon:** Tidak disentuh (ZERO DDL / ZERO DML / ZERO Migration Execution)

---

## 1. Executive Summary

### Verdict Akhir Stage 4B.24: **`READY WITH CONDITIONS`**

Pemisahan tegas tiga dimensi kesiapan:

| Dimensi Kesiapan | Status | Verdict Detail |
| --- | --- | --- |
| **1. Kesiapan Kode & Kontrak API Backend** | **PASS / READY** | Seluruh 10 endpoint autentikasi (termasuk `POST /api/auth/resend-verification-public`), validasi ketat, blokir login akun belum terverifikasi (`403 EMAIL_NOT_VERIFIED`), single-use token, session cookie aman, fail-closed rate limiter, dan mock SMTP lulus 100% pengujian otomatis (`201/201` unit/regresi + `25/25` ops/remediation, `0` TS error, build sukses). |
| **2. Kesiapan Database PostgreSQL (Migration 0003)** | **CONDITIONAL (PENDING EXECUTION)** | Skema Neon saat ini masih pada Migration `0002` (hanya mengizinkan 3 scope di `auth_rate_limits`). **Migration `0003_shared_ip_rate_limits.sql` WAJIB diterapkan ke Neon sebelum kode Stage 4B.22–4B.24 dijalankan pada driver `postgres`**, jika tidak 7 endpoint autentikasi berbasis IP akan fail-closed `503 RATE_LIMIT_UNAVAILABLE`. Tidak diperlukan Migration `0004` untuk Stage 4B.24. |
| **3. Kesiapan Pengiriman Email Nyata (Real SMTP)** | **NOT VERIFIED (BLOCKED)** | Lingkungan runtime saat ini beroperasi dalam mode **`SMTP_SIMULATED`** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `PUBLIC_APP_URL`, `CSRF_ALLOWED_ORIGINS` belum dikonfigurasi). Status `SMTP_CONNECTION_VERIFIED` dan `EMAIL_DELIVERY_CONFIRMED` **BELUM TERVERIFIKASI** hingga kredensial SMTP nyata dikonfigurasi dan dibuktikan penerimaannya di inbox eksternal. |

---

## 2. Daftar Perubahan File

| No | File | Jenis Perubahan | Ringkasan |
| --- | --- | --- | --- |
| 1 | `src/backend/services/auth.service.ts` | Modifikasi | Menambahkan field aditif `requiresEmailVerification: boolean` pada `registerStudent()` serta mengimplementasikan `resendVerificationPublic()` dengan anti-enumerasi, normalisasi email, per-email cooldown 2 menit, shared user cooldown, penggantian token atomik, dan sanitasi kegagalan SMTP. |
| 2 | `src/backend/api.ts` | Modifikasi | Menambahkan `resendVerificationPublicIpLimiter` (5 req / 15 menit per IP, fail-closed `503`, scope `resend_verification`) dan mendaftarkan route `POST /api/auth/resend-verification-public`. |
| 3 | `src/backend/infrastructure/endpoint-rate-limiter.ts` | Modifikasi | Menyelaraskan tipe `SharedEndpointRateLimitOptions.scope` menjadi `FixedWindowRateLimitScope` agar selaras penuh dengan `IRateLimitRepository.consumeFixedWindow()`. |
| 4 | `src/backend/email-service.ts` | Modifikasi | Melengkapi tipe `SmtpReadinessState` menjadi 4 status penuh (`SMTP_SIMULATED`, `SMTP_CONFIGURED`, `SMTP_CONNECTION_VERIFIED`, `EMAIL_DELIVERY_CONFIRMED`) dan memperluas `getSmtpStatus()` dengan flag boolean non-rahasia untuk seluruh 7 variabel lingkungan (`emailDeliveryConfirmed` selalu `false` dari inspeksi statis). |
| 5 | `src/backend/stage4b24-auth-readiness.test.ts` | Baru | Suite pengujian E2E 18 skenario, anti-enumerasi resend publik, validasi kompatibilitas offline Migration `0002` vs `0003`, fail-closed `503`, serta validasi 4 status SMTP. |
| 6 | `package.json` | Modifikasi | Mendaftarkan `src/backend/stage4b24-auth-readiness.test.ts` ke skrip `npm test`. |
| 7 | `STAGE_4B_24_AUTH_API_READINESS_REPORT.md` | Baru | Laporan audit resmi Stage 4B.24. |

---

## 3. Perbaikan Resend Verification & Evaluasi Auto-Session Registrasi

### 3.1 Endpoint Publik Baru: `POST /api/auth/resend-verification-public`
Menyelesaikan celah UX saat pengguna sudah logout atau membuka peramban baru sebelum memverifikasi email:
- **Normalisasi & Validasi Input:** Memvalidasi format email setelah `.trim()`, mengubah ke `.toLowerCase()`, dan menolak panjang `> 255` karakter dengan HTTP `400`.
- **Anti-Enumerasi Akun Penuh:** Mengembalikan HTTP `200` dengan pesan generik identik baik untuk email terdaftar belum terverifikasi, email sudah terverifikasi, akun `INACTIVE`, maupun email tidak terdaftar.
- **Rate Limit Berlapis & Fail-Closed:**
  1. **Per-IP Shared Rate Limiter:** Maksimal **5 permintaan / 15 menit** per IP menggunakan kunci HMAC zero-PII (`scope: 'resend_verification'`, identifier `public_ip:<normalizedIp>`). Menolak burst dengan HTTP `429` + header `Retry-After` dan fail-closed HTTP `503` (`RATE_LIMIT_UNAVAILABLE`) saat store gagal.
  2. **Per-Email Cooldown (Sebelum Lookup User):** Maksimal **1 permintaan / 2 menit** per email (`scope: 'resend_verification'`, identifier `public_email:<cleanEmail>`). Karena dijalankan sebelum query user, perilaku `429` + `Retry-After` identik untuk email ada maupun tidak ada (zero rate-limit oracle).
  3. **Shared User Cooldown:** Memeriksa `consumeResendVerificationCooldown(user.id)` agar pengguna yang baru saja menekan resend terautentikasi tidak dapat melangkahi jeda 2 menit lewat endpoint publik (ditangani diam-diam dengan respons generik `200`).
- **Penggantian Token Atomik:** Memanggil `repos.tokens.createEmailVerificationToken(user)` yang membatalkan seluruh token verifikasi lama milik user dan membuat token 24 jam baru yang hanya disimpan sebagai hash SHA-256.
- **Penanganan Kegagalan SMTP Aman:** Jika pengiriman SMTP gagal pada endpoint publik, server mencatat log error yang telah disanitasi (`sanitizeEmailErrorMessage` — tanpa email penerima, token, password, atau kredensial) dan tetap mengembalikan respons generik `200` agar bounce SMTP (seperti `550 Mailbox rejected`) tidak dapat dimanfaatkan sebagai oracle enumerasi email.

### 3.2 Evaluasi Auto-Session Setelah Registrasi (`POST /api/auth/register`)
- **Kondisi Saat Ini:** `POST /api/auth/register` menerbitkan sesi awal (`token` + cookie `codepath_session`), sementara `POST /api/auth/login` secara ketat menolak akun belum terverifikasi dengan HTTP `403` (`EMAIL_NOT_VERIFIED`).
- **Hasil Evaluasi Teknis:**
  - Secara keamanan jangka panjang, **menghilangkan auto-session pada `POST /api/auth/register` direkomendasikan** agar tidak ada pengguna belum terverifikasi yang memegang sesi aktif sebelum klik tautan verifikasi email (terlebih karena `POST /api/auth/resend-verification-public` kini sudah tersedia tanpa sesi).
  - Namun, **pada Stage 4B.24 kebijakan auto-session sengaja PERTAHANKAN (belum dicabut)** karena:
    1. Frontend saat ini (`src/lib/api-client.ts` & `src/context/AuthContext.tsx`) masih mengasumsikan `register()` mengembalikan `{ user, token, message }` dan langsung mengatur state login; mengubahnya sekarang tanpa perubahan frontend terkoordinasi (yang dilarang di Stage 4B.24) akan memutus alur registrasi UI dan menghasilkan `401` massal di dashboard.
    2. Seluruh 17 kategori `security-audit.test.ts` serta suite regresi `phase6-3-pg.test.ts` / `rate-limit.test.ts` mengandalkan kontrak `register` saat ini.
- **Langkah Transisi Aman:** Field aditif `requiresEmailVerification: true` telah ditambahkan ke respons `POST /api/auth/register`. Pencabutan auto-session direncanakan secara terkoordinasi pada tahap integrasi frontend (frontend menampilkan layar *"Periksa Email Anda"* + tombol kirim ulang ke `POST /api/auth/resend-verification-public`, lalu backend menonaktifkan penerbitan sesi pada `/auth/register` beserta pembaruan terverifikasi seluruh suite regresi).

---

## 4. Kontrak API Seluruh Endpoint Autentikasi (10 Endpoint)

Semua endpoint berada di bawah prefix `/api` dan dilindungi middleware header keamanan (`X-Content-Type-Options`, `Referrer-Policy`, `CSP`, `HSTS` pada HTTPS) serta `SourceFreezeMiddleware` (mengembalikan HTTP `503 SOURCE_FROZEN_MAINTENANCE` pada mutasi saat driver `json` dan `CODEPATH_FREEZE_SOURCE=true`).

| # | Method & URL | Request Body / Query | Response Sukses | Status & Error Code | Auth | CSRF | Rate Limit | Kegagalan SMTP / DB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `POST /api/auth/register` | `{ name, email, password, confirmPassword? }` | `201`: `{ user, token, requiresEmailVerification: true, message }` + `Set-Cookie: codepath_session` | `400` validasi, `409` email duplikat/reserved, `429` (`RATE_LIMIT_EXCEEDED`), `503` (`RATE_LIMIT_UNAVAILABLE` / `SOURCE_FROZEN_MAINTENANCE`) | Publik | Cek `Origin`/`Referer`/`Sec-Fetch-Site` jika header browser dikirim | `register_ip`: **15 req / 15m** per IP (`Retry-After`) | **SMTP:** non-blocking, error disanitasi ke log, registrasi tetap berhasil & user bisa resend. **DB/RateLimit:** fail-closed `503`. |
| 2 | `POST /api/auth/login` | `{ email, password }` | `200`: `{ user, token, message }` + `Set-Cookie: codepath_session` (`HttpOnly; SameSite=Lax; Secure` pada HTTPS/prod) | `400` input kosong/panjang, `401` email/sandi salah, `403` akun `INACTIVE`, `403` (`EMAIL_NOT_VERIFIED`), `429` (`TOO_MANY_REQUESTS` / `RATE_LIMIT_EXCEEDED`), `503` (`RATE_LIMIT_UNAVAILABLE`) | Publik | Cek `Origin`/`Referer`/`Sec-Fetch-Site` jika header browser dikirim | `login_ip`: **30 req / 15m** per IP; `login`: **5 gagal / 15m** → kunci **15m** (`Retry-After`) | **SMTP:** tidak digunakan. **DB/RateLimit:** fail-closed `503`; kegagalan update `lastLoginAt` non-blocking. |
| 3 | `GET /api/auth/me` | — (cookie `codepath_session` atau header `Authorization: Bearer`) | `200`: `{ user: PublicUser \| null }` | `200` dengan `user: null` bila belum login/sesi dicabut/kedaluwarsa; `500`/`503` bila DB error | Opsional | Bebas CSRF (safe method `GET`) | Tidak ada | **SMTP:** tidak digunakan. **DB:** gagal baca sesi/user diteruskan ke error middleware (`500`/`503`). |
| 4 | `POST /api/auth/logout` | — (cookie `codepath_session` atau `Bearer`) | `200`: `{ message: 'Logout berhasil.' }` + `Clear-Cookie: codepath_session` | `403` (`CSRF_ORIGIN_REJECTED`) bila mutasi lintas asal membawa cookie sesi; `503` Source Freeze | Opsional (idempoten) | **Wajib same-origin** bila memakai cookie sesi (Bearer murni bebas CSRF) | Tidak ada | **SMTP:** tidak digunakan. **DB:** gagal hapus sesi diteruskan ke error handler (`500`/`503`). |
| 5 | `POST /api/auth/verify-email` | `{ token }` (64-char hex) | `200`: `{ success: true, user, message }` | `400` format tidak valid / token palsu / kedaluwarsa (>24j) / sudah digunakan / tergantikan, `429` (`RATE_LIMIT_EXCEEDED`), `503` (`RATE_LIMIT_UNAVAILABLE`) | Publik | Cek `Origin`/`Referer`/`Sec-Fetch-Site` jika header browser/cookie dikirim | `token_validate_ip`: **25 req / 15m** per IP (`Retry-After`) | **SMTP:** tidak digunakan. **DB/RateLimit:** transaksi atomik & fail-closed `503`. |
| 6 | `POST /api/auth/resend-verification` | — | `200`: `{ success: true, message }` | `401` belum login, `403` `INACTIVE` / `CSRF_ORIGIN_REJECTED`, `429` (`TOO_MANY_REQUESTS`, `Retry-After`), `502` (`EMAIL_DELIVERY_FAILED`), `503` (`RATE_LIMIT_UNAVAILABLE`) | **Wajib** (`requireAuth`) | **Wajib same-origin** bila memakai cookie sesi | `resend_verification`: **1 req / 2m** per `userId` (`Retry-After`) | **SMTP:** jika gagal kirim, mengembalikan **`502 EMAIL_DELIVERY_FAILED`** tanpa detail internal. **DB/RateLimit:** fail-closed `503`. |
| 7 | `POST /api/auth/resend-verification-public` | `{ email }` | `200`: `{ success: true, message }` (pesan generik anti-enumerasi) | `400` email tidak valid / >255 kar, `429` (`RATE_LIMIT_EXCEEDED` / `TOO_MANY_REQUESTS`, `Retry-After`), `503` (`RATE_LIMIT_UNAVAILABLE`) | Publik (tanpa sesi) | Cek `Origin`/`Referer`/`Sec-Fetch-Site` jika header browser dikirim | `resend_verification` IP: **5 req / 15m** per IP; per-email: **1 req / 2m** (sebelum lookup); shared user cooldown 2m | **SMTP:** jika gagal kirim, log error tersanitasi & tetap `200` generik (anti-enumerasi bounce). **DB/RateLimit:** fail-closed `503`. |
| 8 | `POST /api/auth/forgot-password` | `{ email }` | `200`: `{ success: true, message }` (pesan generik anti-enumerasi) | `400` email tidak valid / >255 kar, `429` (`TOO_MANY_REQUESTS`, `Retry-After`), `503` (`RATE_LIMIT_UNAVAILABLE`) | Publik | Cek `Origin`/`Referer`/`Sec-Fetch-Site` jika header browser dikirim | `forgot_password`: **3 req / 10m** per email (`Retry-After`) | **SMTP:** non-blocking, error disanitasi ke log, respons tetap `200` generik. **DB/RateLimit:** fail-closed `503`. |
| 9 | `GET /api/auth/reset-password/validate` | Query `?token=<rawToken>` | `200`: `{ valid: true, email }` | `400`: `{ valid: false, error }` (format salah / palsu / kedaluwarsa >30m / terpakai), `429` (`RATE_LIMIT_EXCEEDED`), `503` (`RATE_LIMIT_UNAVAILABLE`) | Publik | Bebas CSRF (safe method `GET`) | `token_validate_ip`: **25 req / 15m** per IP (`Retry-After`) | **SMTP:** tidak digunakan. **DB/RateLimit:** fail-closed `503`. |
| 10 | `POST /api/auth/reset-password` | `{ token, password, confirmPassword }` | `200`: `{ success: true, message }` (mencabut seluruh sesi aktif user) | `400` token tidak valid/kedaluwarsa/terpakai atau sandi tidak memenuhi aturan (8–128 kar / konfirmasi tidak cocok), `429` (`RATE_LIMIT_EXCEEDED`), `503` (`RATE_LIMIT_UNAVAILABLE`) | Publik | Cek `Origin`/`Referer`/`Sec-Fetch-Site` jika header browser dikirim | `reset_password_ip`: **10 req / 15m** per IP (`Retry-After`) | **SMTP:** tidak digunakan. **DB/RateLimit:** bcrypt di luar transaksi, konsumsi token + update sandi + hapus semua sesi atomik; fail-closed `503`. |

---

## 5. Status Kompatibilitas PostgreSQL & Migration `0003`

### Pertanyaan Kunci: Apakah Migration `0003` WAJIB diterapkan sebelum kode Stage 4B.22–4B.24 dijalankan pada PostgreSQL?
**YA — WAJIB MUTLAK (MANDATORY PREREQUISITE).**

### Hasil Audit Statis & Simulasi Offline
1. **Seluruh Scope Rate Limiter yang Digunakan Kode Saat Ini (8 Scope):**
   - Scope akun/email (3): `login`, `forgot_password`, `resend_verification` (digunakan juga dengan namespace identifier `public_ip:<ip>` dan `public_email:<email>` oleh `POST /api/auth/resend-verification-public`).
   - Scope IP bersama dari Stage 4B.22 (5): `login_ip`, `register_ip`, `reset_password_ip`, `token_validate_ip`, `accept_invitation_ip`.
2. **Perbandingan CHECK Constraint `auth_rate_limits`:**
   - **Skema Neon Saat Ini (Migration `0002_mushy_iron_patriot.sql`):**
     - `chk_auth_rate_limits_scope`: hanya mengizinkan `('login', 'forgot_password', 'resend_verification')`.
     - `chk_auth_rate_limits_rate_key_format`: hanya mengizinkan `^(login|forgot_password|resend_verification):[0-9a-f]{64}$`.
   - **Skema Target (Migration `0003_shared_ip_rate_limits.sql`):**
     - Memperluas kedua CHECK constraint untuk mengizinkan seluruh 8 scope di atas secara identik dengan `src/db/schema.ts` dan `RATE_LIMIT_KEY_REGEX` di `src/backend/infrastructure/rate-limit-key.ts`.
3. **Potensi Kegagalan Jika Kode Baru Berjalan pada Skema Lama (Migration `0002`):**
   - Dibuktikan secara otomatis pada test `stage4b24-auth-readiness.test.ts` (Test 3): setiap panggilan ke `/api/auth/register`, `/api/auth/login`, `/api/auth/verify-email`, `/api/auth/reset-password`, `/api/auth/reset-password/validate`, `/api/auth/invitation`, dan `/api/auth/accept-invitation` memicu pelanggaran CHECK constraint PostgreSQL (**SQLSTATE `23514`**) dan langsung direspons **HTTP `503 RATE_LIMIT_UNAVAILABLE`** karena mekanisme fail-closed.
4. **Kesesuaian Stage 4B.24 Tanpa Migration Tambahan:**
   - Karena `POST /api/auth/resend-verification-public` menggunakan scope `resend_verification` dengan kunci HMAC `resend_verification:<64hex>`, **TIDAK diperlukan Migration `0004`**. Migration `0003` sudah 100% mencukupi untuk seluruh kode Stage 4B.22 + 4B.23 + 4B.24.
5. **Urutan Deployment Aman (Expand-then-Deploy):**
   1. Pastikan backup / snapshot & PITR Neon aktif.
   2. Jalankan `drizzle-kit migrate` via `DATABASE_URL_DIRECT` untuk menerapkan `0003_shared_ip_rate_limits.sql` (aman untuk revisi aplikasi lama karena hanya memperluas CHECK constraint).
   3. Verifikasi `pg_constraint` pada `auth_rate_limits` memuat 8 scope.
   4. Deploy revisi kode baru (Stage 4B.22–4B.24) ke Cloud Run.

---

## 6. Status SMTP (Klasifikasi 4-Tahap)

### Pemeriksaan Variabel Lingkungan Saat Ini (Boolean Presence Only — Tanpa Mencetak Nilai)

| Variabel | Status di Runtime Saat Ini | Keterangan |
| --- | --- | --- |
| `SMTP_HOST` | **UNSET** | Belum dikonfigurasi |
| `SMTP_PORT` | **UNSET** | Default fallback `587` (STARTTLS wajib `requireTLS: true`) |
| `SMTP_USER` | **UNSET** | Belum dikonfigurasi |
| `SMTP_PASS` | **UNSET** | Belum dikonfigurasi |
| `SMTP_FROM` | **UNSET** | Default fallback `"CodePath Akun" <no-reply@codepath.id>` |
| `PUBLIC_APP_URL` | **UNSET** | Wajib HTTPS di production untuk tautan email & CSRF allowlist |
| `CSRF_ALLOWED_ORIGINS` | **UNSET** | Wajib dikonfigurasi jika ada origin HTTPS tambahan di luar `PUBLIC_APP_URL` |

### Status Klasifikasi SMTP

| Status | Kondisi Aktual | Penjelasan |
| --- | --- | --- |
| 1. `SMTP_SIMULATED` | **AKTIF (TRUE)** | Runtime saat ini berjalan pada mode simulasi ter-redaksi karena `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` belum disetel. |
| 2. `SMTP_CONFIGURED` | **FALSE / NOT VERIFIED** | Kredensial SMTP belum tersedia di environment/Secrets. |
| 3. `SMTP_CONNECTION_VERIFIED` | **NOT VERIFIED** | `verifySmtpConnection()` lulus pada mock transporter di unit test, namun belum pernah diuji terhadap server SMTP eksternal nyata. |
| 4. `EMAIL_DELIVERY_CONFIRMED` | **NOT VERIFIED** | Belum ada pengiriman dan bukti penerimaan email pada kotak masuk nyata. |

### Langkah Konfigurasi SMTP (Tanpa Membagikan Rahasia di Chat/Log)
1. Siapkan akun penyedia SMTP transaksional dengan domain terverifikasi (**SPF**, **DKIM**, **DMARC**).
2. Simpan `SMTP_HOST`, `SMTP_PORT` (`587` untuk STARTTLS atau `465` untuk implicit TLS), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `PUBLIC_APP_URL` (`https://...`), dan `CSRF_ALLOWED_ORIGINS` secara langsung di **Google Secret Manager / Cloud Run Secrets** (jangan pernah menempelkan kredensial di chat, terminal history, atau kode).
3. Jalankan validasi terkontrol `verifySmtpConnection()` pada staging untuk mencapai `SMTP_CONNECTION_VERIFIED`.
4. Lakukan uji registrasi + verifikasi + reset password ke alamat email uji nyata dan pastikan email masuk ke kotak masuk (bukan ditolak/bounced) sebelum menandai `EMAIL_DELIVERY_CONFIRMED`.

---

## 7. Status Pengiriman Email Nyata

**Status Resmi:** **`NOT VERIFIED`**

Tidak ada email yang dikirim ke jaringan eksternal selama Stage 4B.24. Seluruh pengujian pengiriman email menggunakan mock Nodemailer transport dan mode simulasi lokal terisolasi.

---

## 8. Hasil Pengujian & Validasi

| Suite / Validasi | Status | Hasil Aktual |
| --- | --- | --- |
| Stage 4B.24 Auth Readiness & Migration Compat (`stage4b24-auth-readiness.test.ts`) | **PASS** | **4 / 4** test lulus (mencakup 18 skenario E2E, public resend, Migration `0002` vs `0003`, fail-closed `503`, & 4-status SMTP) |
| Stage 4B.23 Auth & Email Suite (`stage4b23-auth-email.test.ts`) | **PASS** | **7 / 7** test lulus |
| Security Audit (`security-audit.test.ts`, bagian dari `npm test`) | **PASS** | **17 / 17** kategori keamanan lulus |
| Full Regression Suite (`npm test`) | **PASS** | **201 PASS, 0 FAIL, 1 SKIPPED** (live PG tidak dijalankan sesuai larangan), 18 suites |
| Ops-Readiness & Stage 4B.5 Remediation (`ops-readiness.test.ts`, `stage4b5-remediation.test.ts`) | **PASS** | **25 / 25** test lulus |
| TypeScript Check (`tsc --noEmit`) | **PASS** | **0 errors** |
| Production Build (`vite build`) | **PASS** | Build sukses |
| Drizzle Schema Check (Offline) | **PASS** | `Everything's fine` |
| Baseline JSON & Backup SHA-256 Check | **PASS** | Kedua file identik: `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54` |
| Live PostgreSQL Neon (`test:pg` / Migration `0003` execution) | **NOT VERIFIED / NOT RUN** | Dilarang pada Stage 4B.24 (menunggu persetujuan terpisah) |
| Live SMTP Handshake & Real Inbox Delivery | **NOT VERIFIED** | Kredensial SMTP tidak tersedia di environment (`SMTP_SIMULATED`) |

---

## 9. Risiko yang Masih Tersisa

1. **Auto-Session Pasca Registrasi (`POST /api/auth/register`):** Akun baru yang belum terverifikasi masih memperoleh sesi sementara saat mendaftar agar tidak memutus UI/kontrak frontend saat ini. Risiko ini bersifat terkontrol (login ulang diblokir dengan `403 EMAIL_NOT_VERIFIED`) dan harus ditutup secara terkoordinasi saat integrasi frontend.
2. **Ketiadaan IP Rate Limiter Terpisah pada `POST /api/auth/forgot-password`:** Endpoint `forgot-password` sudah memiliki shared PostgreSQL per-email rate limit (`3 req / 10m` per email, fail-closed `503`), namun belum memiliki shared IP-level limiter sendiri (penambahan scope baru akan membutuhkan DDL migration tambahan jika ingin diisolasi per IP; dapat dievaluasi pada tahap pasca-Migration 0003 atau di-protect oleh Cloud Armor / WAF di depan Cloud Run).
3. **Risiko Outage Autentikasi Bila Deployment Mendahului Migration `0003`:** Wajib menegakkan runbook *Migrate First, Deploy Second* di CI/CD Cloud Run.
4. **Belum Terverifikasinya Deliverability Email Nyata:** Risiko penolakan spam/SPF/DKIM/DMARC atau timeout provider SMTP belum dapat dinilai sebelum pengujian live SMTP di staging.

---

## 10. Checklist Persiapan Integrasi Frontend

- [ ] **Halaman Register (`RegisterPage`):** Tangani `requiresEmailVerification: true` dari `POST /api/auth/register` untuk menampilkan instruksi cek inbox serta tombol *Kirim Ulang Verifikasi*.
- [ ] **Halaman Login (`LoginPage`):** Tangani HTTP `403` dengan `code === 'EMAIL_NOT_VERIFIED'` dengan menampilkan pesan khusus dan CTA langsung *"Kirim Ulang Email Verifikasi"* yang memanggil `POST /api/auth/resend-verification-public` dengan `{ email }`.
- [ ] **Form Resend Publik (Tanpa Login):** Sediakan input email + countdown berdasarkan header/error `Retry-After` saat menerima HTTP `429`, dan tampilkan pesan sukses generik dari server tanpa mengasumsikan keberadaan akun.
- [ ] **Halaman Verifikasi Email (`?view=verify-email&token=...`):** Kirim `POST /api/auth/verify-email` sekali (hindari double-invoke pada React StrictMode agar token single-use tidak memicu false error pada panggilan kedua!), lalu arahkan pengguna ke Login (atau panggil `refreshUser()`).
- [ ] **Penanganan Error Terstruktur:** Tangani `429` (tampilkan waktu tunggu), `502 EMAIL_DELIVERY_FAILED` (tampilkan pesan coba lagi pada resend terautentikasi), dan `503 RATE_LIMIT_UNAVAILABLE` / `SOURCE_FROZEN_MAINTENANCE`.
- [ ] **Halaman Forgot & Reset Password (`?view=reset-password&token=...`):** Validasi token via `GET /api/auth/reset-password/validate?token=...`, lalu submit `POST /api/auth/reset-password` dan arahkan ke Login setelah sukses.
- [ ] **Keamanan Klien:** Pertahankan `credentials: 'include'` (cookie `HttpOnly`), dilarang menyimpan token sesi di `localStorage` atau `sessionStorage`.
- [ ] **Koordinasi Pencabutan Auto-Session:** Setelah layar verifikasi email frontend siap, lakukan perubahan terkoordinasi untuk menonaktifkan penerbitan sesi pada `POST /api/auth/register`.

---

## 11. Rekomendasi Tahapan Berikutnya (Menunggu Persetujuan Terpisah)

1. **Tahap 1 — Integrasi Frontend Alur Autentikasi & Verifikasi Email:** Hubungkan seluruh 10 endpoint (termasuk `POST /api/auth/resend-verification-public`, penanganan `403 EMAIL_NOT_VERIFIED`, perlindungan StrictMode double-submit pada `verify-email`, serta opsi pencabutan auto-session terkoordinasi).
2. **Tahap 2 — Persetujuan & Eksekusi Migration `0003` pada Neon Staging:** Terapkan `0003_shared_ip_rate_limits.sql` melalui `DATABASE_URL_DIRECT` dan jalankan validasi live PostgreSQL (`test:pg` + smoke test seluruh 8 scope rate limiter).
3. **Tahap 3 — Konfigurasi Secret SMTP & Verifikasi Pengiriman Inbox Nyata:** Setel secret SMTP & `PUBLIC_APP_URL` di lingkungan staging/Cloud Run, verifikasi `SMTP_CONNECTION_VERIFIED`, dan buktikan penerimaan email verifikasi & reset password di kotak masuk nyata (`EMAIL_DELIVERY_CONFIRMED`).
4. **Tahap 4 — Persiapan & Deployment Production Cloud Run:** Hanya setelah Migration `0003`, live SMTP inbox proof, dan verifikasi frontend/E2E seluruhnya berstatus `PASS`.

---

**STOP CONDITION TERPENUHI — Seluruh pekerjaan Stage 4B.24 selesai dan eksekusi dihentikan menunggu persetujuan eksplisit terpisah.**
