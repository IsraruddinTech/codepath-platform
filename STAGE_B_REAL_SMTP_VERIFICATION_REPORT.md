# STAGE B — REAL SMTP VERIFICATION REPORT

**Proyek:** CodePath  
**Tanggal Audit:** 2026-11-24  
**Kerahasiaan:** Zero secrets, kredensial, token mentah, atau alamat email sensitif dicetak pada laporan ini.

---

## 1. Status SMTP 4-Tingkat Resmi

| Indikator Status | Nilai Aktual | Bukti Verifikasi |
|---|---|---|
| `SMTP_CONFIGURED` | **TRUE** | Terverifikasi pada proses server runtime (`data/ops-readiness-report.json`, `2026-11-24T14:38:35.389Z`): `smtp.configured: true`, `hasCustomFrom: true`, `portValid: true`, `secureTls: true`. |
| `SMTP_CONNECTION_VERIFIED` | **TRUE** | Terverifikasi oleh `transporter.verify()` pada server runtime (`data/ops-readiness-report.json`): `smtp.verified: true`. |
| `EMAIL_DELIVERY_CONFIRMED` | **NOT VERIFIED** | Pengiriman email verifikasi sungguhan ke inbox penerima riil dan konfirmasi klik tautan verifikasi pada inbox belum dijalankan (memerlukan Migration `0003` aktif di Neon terlebih dahulu dan konfirmasi penerima kotak masuk). |
| `EMAIL_VERIFICATION_E2E_PASSED` | **PASS (ISOLATED TEST) / NOT VERIFIED (LIVE INBOX)** | Alur penuh `register -> unverified login blocked (403) -> public resend -> old token invalidated -> verify -> login -> forgot/reset password` **PASS** pada test otomatis terisolasi (Stage 4B.23 & Stage 4B.24), tetapi belum diverifikasi pada pengiriman inbox SMTP sungguhan. |

---

## 2. Audit Konfigurasi & Implementasi Email (`src/backend/email-service.ts`)

1. **Kelengkapan Variabel Lingkungan (Runtime Server):**
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, dan `PUBLIC_APP_URL` terkonfigurasi di environment server runtime AI Studio (`ops-readiness-report.json`).
   - Catatan lingkungan: Shell subproses lokal (`bash`) tidak menerima injeksi Secrets tersebut secara langsung; hanya runtime server utama yang memilikinya. Tidak ada Secrets yang diubah atau dibuat selama audit ini.
2. **Keamanan Transport & Template Email:**
   - TLS diaktifkan (`secureTls: true`), timeout koneksi dikonfigurasi aman agar tidak menggantung request HTTP.
   - Seluruh input dinamis pada template HTML email (seperti nama pengguna) di-escape untuk mencegah HTML/XSS injection (terverifikasi pada `security-audit.test.ts` Cat 11 & Stage 4B.23 test B).
   - URL verifikasi dan reset password hanya dibangun dari `PUBLIC_APP_URL` / `APP_URL` tepercaya (anti Host-Header Injection, terverifikasi pada `security-audit.test.ts` Cat 12).
   - Tidak ada password, token verifikasi mentah, token reset mentah, maupun kredensial SMTP yang ditulis ke log aplikasi.
3. **Penanganan Kegagalan Pengiriman:**
   - Kegagalan koneksi SMTP saat mengirim ulang verifikasi ditangani dengan respons HTTP aman (`502` / pesan ramah) tanpa membocorkan stack trace atau kredensial.

---

## 3. Prasyarat untuk Menyelesaikan `EMAIL_DELIVERY_CONFIRMED`

Untuk membuktikan penerimaan inbox riil (Stage B.4):
1. Terapkan Migration `0003` ke target Neon (setelah persetujuan eksplisit Stage A) agar endpoint `POST /api/v1/auth/register` dan `POST /api/v1/auth/resend-verification-public` pada mode PostgreSQL tidak berhenti pada fail-closed `503`.
2. Lakukan uji registrasi satu akun uji dengan alamat email penerima sungguhan atas izin pemilik proyek.
3. Konfirmasi email tiba di Inbox/Spam, klik tautan `/verify-email?token=...`, verifikasi akun aktif (`emailVerified = true`), dan pastikan login berhasil.
