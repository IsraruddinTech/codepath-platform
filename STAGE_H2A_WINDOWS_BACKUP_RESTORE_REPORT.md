# CODEPATH — STAGE H.2A: WINDOWS POWERSHELL BACKUP & RESTORE GUIDE & TRACKING REPORT

**Proyek**: CodePath  
**Tahap**: Stage H.2A — Windows 10/11 PowerShell Backup & Isolated Restore Guide  
**Status Eksekusi Saat Ini**: **MENUNGGU EKSEKUSI TAHAP 1 OLEH PENGGUNA** (Zero Migration Execution, Zero DDL/DML pada Neon, Zero Code/SQL/Secret Changes)  
**Tanggal Penyusunan**: 2026-11-24 (UTC)  
**Keputusan Akhir Saat Ini**: **`C. NO-GO / BLOCKED`** *(Menunggu bukti aktual dari Tahap 1–8 yang dijalankan pengguna di Windows 10/11)*

---

## 1. Executive Summary

Dokumen ini merupakan **panduan teknis bertahap Windows 10/11 PowerShell** sekaligus **laporan pelacakan bukti Stage H.2A** untuk menyelesaikan tiga blocker kritis dari Stage H dan Stage H.1:

1. **BLOCKER-1**: Backup PostgreSQL Neon staging (`pg_dump --format=custom`) beserta verifikasi integritas & SHA-256 belum tersedia.
2. **BLOCKER-2**: Uji pemulihan (`pg_restore`) pada PostgreSQL lokal terisolasi dan verifikasi status PITR di Neon Console belum dilakukan.
3. **BLOCKER-3**: File baseline `data/database.json` (checksum historis `04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54`) tidak ditemukan di workspace container.

**Pemisahan Status Saat Ini**:
- **Hasil Aktual dari Container (Sudah Terverifikasi Read-Only)**:
  - Target historis staging yang tercatat pada diagnostik runtime: Neon branch `codepath-etl-test`, database `neondb`, schema `public`, fingerprint `5f90029e6199`, 28 tabel, 30 foreign keys, 16 enums, 80 indexes, 1.392 records, Migration `0000`–`0002` terpasang, Migration `0003_shared_ip_rate_limits.sql` belum diterapkan (SHA-256: `b3ea69198df8cd7d633d72ad30fe911640c33eb55ec8d21a580a556fde415db8`).
  - *Peringatan*: Seluruh angka dan identitas di atas **wajib diverifikasi ulang** dari mesin Windows pengguna pada Tahap 2 & Tahap 3.
- **Instruksi Bertahap**: Disusun dalam **Tahap 1 s.d. Tahap 8** (Bagian 2 s.d. Bagian 11). Pengguna menjalankan **satu tahap pada satu waktu** dan melaporkan hasil sebelum melangkah ke tahap berikutnya.
- **Hal yang Masih Menunggu Pengguna**: Seluruh bukti aktual dari Windows (versi tools, hasil pemeriksaan PITR Neon Console, verifikasi koneksi Neon, file backup `.dump` + SHA-256, hasil `pg_restore` lokal terisolasi, validasi objek hasil restore, serta hasil pencarian `data/database.json` lokal).

### Aturan Keamanan Mutlak (Berlaku di Seluruh Tahap)
- **DILARANG** menjalankan Migration `0003`, DDL/DML pada Neon, `drizzle-kit migrate`, atau `drizzle-kit push`.
- **DILARANG** melakukan `pg_restore` ke Neon staging aktif, Neon production, atau database aplikasi CodePath mana pun.
- **DILARANG** mengubah Secrets, environment variables proyek, source code, SQL, atau melakukan deployment.
- **DILARANG** menghapus/menimpa backup lama atau membuat file pengganti `data/database.json`.
- **DILARANG** mengirim password, API key, token, atau connection string ke chat maupun menyimpannya di laporan atau PowerShell history.

---

## 2. Windows Environment (TAHAP 1 — Pemeriksaan Perangkat & Tools)

**Status Aktual**: **NOT VERIFIED — MENUNGGU EKSEKUSI PENGGUNA**

### Tujuan Tahap 1
Memastikan spesifikasi Windows 10/11, PowerShell, Node.js/npm, ruang disk yang cukup untuk arsip backup, serta memeriksa apakah `pg_dump`, `pg_restore`, `psql`, dan `docker` sudah terpasang.

### Perintah PowerShell (Jalankan Read-Only di Windows PowerShell / PowerShell 7)

```powershell
# 1. Cek versi Windows dan PowerShell
Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber
$PSVersionTable | Select-Object PSVersion, PSEdition, OS

# 2. Cek versi Node.js dan npm
node --version
npm --version

# 3. Cek ketersediaan PostgreSQL client tools dan Docker
Get-Command pg_dump -ErrorAction SilentlyContinue | Select-Object Name, Source
Get-Command pg_restore -ErrorAction SilentlyContinue | Select-Object Name, Source
Get-Command psql -ErrorAction SilentlyContinue | Select-Object Name, Source
Get-Command docker -ErrorAction SilentlyContinue | Select-Object Name, Source

# 4. Cek ruang kosong pada drive C dan drive penyimpanan backup
Get-PSDrive -PSProvider FileSystem | Select-Object Name, @{N='FreeGB';E={[math]::Round($_.Free/1GB,2)}}, @{N='UsedGB';E={[math]::Round($_.Used/1GB,2)}}
```

### Hasil yang Diharapkan
- Terlihat versi Windows 10/11 & versi PowerShell.
- Terlihat status ditemukan/tidak ditemukan untuk `pg_dump`, `pg_restore`, `psql`, dan `docker`.
- Ruang kosong drive penyimpanan backup memadai (minimal beberapa ratus MB–1 GB untuk arsip dump dan log).

### Kondisi Berhenti Tahap 1
- **STOP setelah perintah di atas selesai** dan kirimkan outputnya (tanpa data sensitif).
- Jika `pg_dump`, `pg_restore`, atau `psql` belum tersedia, **JANGAN** instal otomatis — ikuti panduan instalasi resmi di Bagian 3 setelah konfirmasi.

---

## 3. PostgreSQL Tools (Panduan Instalasi Resmi Windows Jika Belum Terpasang)

**Status Aktual**: **NOT VERIFIED — MENUNGGU HASIL TAHAP 1**

### Jika `pg_dump`, `pg_restore`, dan `psql` Belum Terpasang di Windows
Pilih salah satu metode resmi berikut (**hanya atas persetujuan dan eksekusi manual pengguna**):

1. **Opsi A — Installer Resmi PostgreSQL Windows (EDB / postgresql.org)** *(Direkomendasikan)*:
   - Unduh installer resmi dari situs resmi PostgreSQL (`postgresql.org/download/windows/`) versi **PostgreSQL 16 atau 17** (disarankan sama atau lebih tinggi dari versi server Neon agar `pg_dump` tidak gagal karena mismatch versi).
   - Saat instalasi, jika hanya membutuhkan client tools (bila sudah memiliki Docker untuk restore test), cukup centang **Command Line Tools** (`psql`, `pg_dump`, `pg_restore`). Jika tidak memiliki Docker, centang juga **PostgreSQL Server** untuk keperluan restore test lokal terisolasi di Tahap 5.
   - Tambahkan folder `bin` PostgreSQL ke `PATH` Windows (contoh umum: `C:\Program Files\PostgreSQL\17\bin` atau `C:\Program Files\PostgreSQL\16\bin`), lalu buka jendela PowerShell baru.
2. **Opsi B — Winget Resmi (Hanya Jika Pengguna Menyetujui Instalasi via Winget)**:
   - Cari paket resmi terlebih dahulu (read-only): `winget search PostgreSQL.PostgreSQL`
   - Instal secara manual hanya jika pengguna menyetujui paket dan versi yang sesuai.

### Pemeriksaan Versi Tools Setelah Instalasi (Jalankan di PowerShell Baru)

```powershell
pg_dump --version
pg_restore --version
psql --version
docker --version   # jika Docker terpasang
```

**Catatan Kompatibilitas Versi**: Versi mayor `pg_dump` wajib **sama dengan atau lebih baru** dari versi mayor server PostgreSQL Neon staging (mis. jika Neon menjalankan PostgreSQL 16/17, gunakan `pg_dump` 16/17).

---

## 4. Neon Target Verification (TAHAP 3 — Verifikasi Koneksi & Identitas Neon Staging)

**Status Aktual**: **NOT VERIFIED DARI WINDOWS — MENUNGGU TAHAP 3**

> **Catatan Urutan**: Jalankan Tahap 3 **hanya setelah Tahap 1 dan Tahap 2 (PITR) selesai diverifikasi**.

### Cara Mengambil Connection String Secara Aman dari Neon Console
1. Di Neon Console, buka proyek CodePath dan pilih branch **`codepath-etl-test`** (pastikan **BUKAN** production).
2. Buka panel koneksi (Connection Details / Connect) untuk branch `codepath-etl-test` dan database `neondb`.
3. Pilih **Direct connection** (non-pooler / tanpa `-pooler` pada hostname) agar `pg_dump` berjalan stabil tanpa interferensi connection pooler.
4. Jika tersedia role **read-only** yang memiliki hak `SELECT` penuh atas schema `public` dan `drizzle` serta sudah terverifikasi dapat membaca semua tabel, gunakan role tersebut; jika tidak, gunakan role staging standar hanya untuk perintah read-only & `pg_dump`.
5. **JANGAN** menempelkan connection string ke chat, **JANGAN** mengetiknya langsung pada baris perintah PowerShell (agar tidak tersimpan di `PSReadLine` history), dan **JANGAN** menggunakan nilai `DATABASE_URL_DIRECT` dari workspace Google AI Studio.

### Metode Aman PowerShell (`Read-Host -AsSecureString` — Nol Jejak di History)

```powershell
# 1. Input connection string Neon staging secara tersembunyi (tidak muncul di layar & tidak masuk command history)
$secConn = Read-Host -Prompt "Tempel DIRECT connection string Neon staging (tersembunyi)" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secConn)
try {
    $env:NEON_STAGING_DIRECT_URL = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

# 2. Verifikasi host (non-pooler), database, dan fingerprint hostname TANPA mencetak URL/password/hostname penuh
$uri = [System.Uri]$env:NEON_STAGING_DIRECT_URL
$sha = [System.Security.Cryptography.SHA256]::Create()
$hashBytes = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($uri.Host))
$fingerprint = ([System.BitConverter]::ToString($hashBytes).Replace("-", "").ToLower()).Substring(0, 12)
$dbName = $uri.AbsolutePath.TrimStart('/')
$isPooler = $uri.Host -match '-pooler\.'
[PSCustomObject]@{
    DatabaseFromUrl       = $dbName
    HostFingerprint12     = $fingerprint
    MatchesHistoricalFp   = ($fingerprint -eq '5f90029e6199')
    IsDirectNonPoolerHost = (-not $isPooler)
}
```

### Verifikasi Read-Only Identitas & Baseline Aktual Langsung ke Neon Staging

```powershell
# 3. Verifikasi identitas koneksi (READ-ONLY)
psql "$env:NEON_STAGING_DIRECT_URL" -X -v ON_ERROR_STOP=1 -c "BEGIN TRANSACTION READ ONLY; SELECT current_database(), current_schema(), current_user, version(); COMMIT;"

# 4. Catat metrik aktual database staging SEBELUM backup (READ-ONLY — untuk pembanding Tahap 6)
$preBackupAuditSql = @"
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT 'public_tables' AS metric, COUNT(*)::int AS value FROM pg_tables WHERE schemaname = 'public'
UNION ALL SELECT 'enums', COUNT(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typtype = 'e' AND n.nspname = 'public'
UNION ALL SELECT 'foreign_keys', COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'
UNION ALL SELECT 'primary_keys', COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'PRIMARY KEY' AND table_schema = 'public'
UNION ALL SELECT 'unique_constraints', COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'UNIQUE' AND table_schema = 'public'
UNION ALL SELECT 'indexes', COUNT(*)::int FROM pg_indexes WHERE schemaname = 'public'
UNION ALL SELECT 'drizzle_migrations', COUNT(*)::int FROM drizzle.__drizzle_migrations
UNION ALL SELECT 'auth_rate_limits_exists', CASE WHEN to_regclass('public.auth_rate_limits') IS NOT NULL THEN 1 ELSE 0 END;

SELECT SUM(cnt)::int AS actual_total_public_rows FROM (
  SELECT (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text::int AS cnt
  FROM pg_tables WHERE schemaname = 'public'
) s;
COMMIT;
"@
$preBackupAuditSql | psql "$env:NEON_STAGING_DIRECT_URL" -X -v ON_ERROR_STOP=1
```

### Hasil yang Diharapkan
- `DatabaseFromUrl = neondb`, `HostFingerprint12 = 5f90029e6199`, `MatchesHistoricalFp = True`, `IsDirectNonPoolerHost = True`.
- Query `current_database()` = `neondb`, `current_schema()` = `public`.
- Metrik aktual staging (tabel, enum, FK, PK, unique, index, `drizzle_migrations`, `auth_rate_limits_exists`, dan `actual_total_public_rows`) tercatat utuh.

### Kondisi Berhenti Tahap 3
- **STOP SEGERA** jika `DatabaseFromUrl`, `HostFingerprint12`, atau branch tidak cocok — bersihkan variabel `$env:NEON_STAGING_DIRECT_URL = $null` dan jangan lanjutkan ke Tahap 4.
- Jika cocok, kirim hasil ter-sanitasi (tanpa URL/password/username sensitif) sebelum menjalankan Tahap 4.

---

## 5. PITR Verification (TAHAP 2 — Pemeriksaan PITR melalui Neon Console)

**Status Aktual**: **`PITR NOT VERIFIED`** *(Menunggu pemeriksaan manual pengguna di Neon Console)*

### Tujuan Tahap 2
Memastikan secara langsung dari Neon Console apakah Point-in-Time Recovery (PITR) aktif pada branch `codepath-etl-test` beserta retensi dan waktu restore point terbarunya.

### Langkah Manual di Neon Console
1. Masuk ke **Neon Console** menggunakan browser pengguna dan buka proyek **CodePath**.
2. Buka daftar **Branches** dan pastikan memilih branch **`codepath-etl-test`** (konfirmasi visual bahwa ini bukan branch production).
3. Verifikasi bahwa database **`neondb`** berada pada branch `codepath-etl-test`.
4. Periksa bagian **Restore / History / Time Travel / Settings** pada branch atau proyek tersebut (nama menu dapat menyesuaikan pembaruan UI Neon) untuk mencatat:
   - Status PITR / History: aktif (`ENABLED`) atau tidak aktif (`DISABLED`).
   - Retensi history/PITR (mis. `6 hours`, `24 hours`, `7 days`, dsb.).
   - Restore point / rentang waktu pemulihan yang tersedia.
   - Timestamp restore point terbaru yang terlihat di Console.
5. **JANGAN** membuat branch baru atau restore point baru tanpa persetujuan eksplisit terlebih dahulu.
6. **JANGAN** menyertakan connection string, password, atau API key dalam tangkapan layar maupun teks laporan.

### Kategori Status yang Harus Dilaporkan
- `PITR VERIFIED ENABLED`
- `PITR VERIFIED DISABLED`
- `PITR NOT VERIFIED`

### Kondisi Berhenti Tahap 2
- **STOP setelah pemeriksaan Neon Console** dan kirim informasi hasil pemeriksaan PITR (atau screenshot tanpa credential) sebelum melanjutkan ke Tahap 3.

---

## 6. Backup Procedure (TAHAP 4 — Pembuatan Backup PostgreSQL `pg_dump`)

**Status Aktual**: **NOT PERFORMED — MENUNGGU VERIFIKASI TAHAP 3 & PERSETUJUAN PEMBUATAN BACKUP**

### Tujuan Tahap 4
Membuat arsip backup PostgreSQL penuh format custom (`pg_dump --format=custom`) dari Neon staging `codepath-etl-test` (`neondb`) mencakup schema `public` dan `drizzle` (seluruh 28 tabel termasuk `auth_rate_limits`, 16 enums, PK, FK, unique constraints, CHECK constraints, 80 indexes, data, dan `drizzle.__drizzle_migrations`).

### Perintah PowerShell (Jalankan Hanya Setelah Tahap 3 Lulus & Disetujui)

```powershell
# 1. Siapkan direktori backup lokal yang aman (tidak menimpa backup lama)
$backupDir = "C:\CodePath-Backups\postgres"
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

# 2. Buat nama file unik berbasis timestamp UTC
$ts = (Get-Date).ToUniversalTime().ToString("yyyyMMdd-HHmmss")
$backupFile = Join-Path $backupDir "codepath-staging-$ts.dump"
if (Test-Path $backupFile) { throw "File backup sudah ada! Hentikan agar tidak menimpa backup lama." }

# 3. Catat versi pg_dump dan waktu mulai
$pgDumpVersion = (pg_dump --version)
$backupTimestampUtc = (Get-Date).ToUniversalTime().ToString("o")
Write-Host "pg_dump version : $pgDumpVersion"
Write-Host "Start UTC       : $backupTimestampUtc"
Write-Host "Target file     : $backupFile"

# 4. Jalankan pg_dump format custom (BUKAN --data-only, BUKAN scripts/pg-backup.ts)
#    Mencakup schema public + drizzle secara lengkap
pg_dump `
  --format=custom `
  --compress=9 `
  --no-owner `
  --no-privileges `
  --schema=public `
  --schema=drizzle `
  --verbose `
  --file="$backupFile" `
  "$env:NEON_STAGING_DIRECT_URL"

if ($LASTEXITCODE -ne 0) {
    throw "pg_dump GAGAL dengan exit code $LASTEXITCODE. Jangan klaim backup berhasil!"
}

# 5. Bersihkan credential Neon dari environment sesi segera setelah pg_dump selesai
$env:NEON_STAGING_DIRECT_URL = $null
Write-Host "NEON_STAGING_DIRECT_URL telah dihapus dari memori sesi."
```

### Kondisi Berhenti Tahap 4
- Jika `pg_dump` gagal (`$LASTEXITCODE -ne 0`), **STOP**, catat pesan error yang telah disanitasi (tanpa URL/password), dan **jangan** klaim backup berhasil.
- Jika sukses, lanjutkan verifikasi integritas & SHA-256 pada Bagian 7 & 8 sebelum menuju Tahap 5.

---

## 7. Backup File Integrity

**Status Aktual**: **NOT VERIFIED — MENUNGGU TAHAP 4**

### Perintah PowerShell Verifikasi File & Daftar Objek Arsip

```powershell
# 1. Pastikan file fisik ada dan ukurannya > 0 bytes
$fileInfo = Get-Item $backupFile
[PSCustomObject]@{
    FileName    = $fileInfo.Name
    SizeBytes   = $fileInfo.Length
    SizeKB      = [math]::Round($fileInfo.Length / 1KB, 2)
    CreatedUtc  = $fileInfo.CreationTimeUtc.ToString("o")
}

# 2. Verifikasi arsip dapat dibaca oleh pg_restore --list dan memuat objek wajib
$toc = pg_restore --list "$backupFile"
if ($LASTEXITCODE -ne 0) { throw "pg_restore --list gagal membaca arsip backup!" }

Write-Host "Total entri TOC backup: $($toc.Count)"
$toc | Select-String -Pattern "TABLE public auth_rate_limits|TABLE drizzle __drizzle_migrations|uq_admin_invitations_pending_email|chk_auth_rate_limits_scope|chk_auth_rate_limits_rate_key_format"
```

---

## 8. SHA-256

**Status Aktual**: **NOT AVAILABLE — MENUNGGU TAHAP 4**

### Perintah PowerShell Perhitungan & Penyimpanan SHA-256

```powershell
$hashObj = Get-FileHash -Path $backupFile -Algorithm SHA256
$hashObj | Select-Object Algorithm, Hash, @{N='FileName';E={(Split-Path $_.Path -Leaf)}}

# Simpan file pendamping .sha256 tanpa menimpa file backup utama
"$($hashObj.Hash.ToLower())  $($fileInfo.Name)" | Set-Content -Path "$backupFile.sha256" -Encoding Ascii
```

### Tabel Pencatatan Bukti Backup (Diisi Setelah Tahap 4)
| Parameter | Nilai Aktual |
|---|---|
| Nama File Backup | *(menunggu pengguna)* |
| Ukuran File (Bytes / KB) | *(menunggu pengguna)* |
| Waktu Pembuatan (UTC) | *(menunggu pengguna)* |
| Versi `pg_dump` | *(menunggu pengguna)* |
| SHA-256 | *(menunggu pengguna)* |
| Target Branch & Database (Tanpa Credential) | *(menunggu pengguna)* |

---

## 9. Restore Test (TAHAP 5 — Restore Test Lokal Terisolasi)

**Status Aktual**: **`RESTORE TEST NOT PERFORMED`** *(Menunggu Tahap 4 & konfirmasi target lokal)*

### Aturan Isolasi Mutlak
- Target restore **WAJIB** `127.0.0.1` / `localhost` pada database sementara khusus pengujian.
- **DILARANG** menggunakan koneksi Neon, staging aktif, production, atau database aplikasi CodePath yang sudah ada.
- Pastikan `$env:NEON_STAGING_DIRECT_URL` sudah kosong (`$null`) sebelum menjalankan Tahap 5.

### Opsi A — Menggunakan Docker PostgreSQL Lokal Sementara *(Direkomendasikan jika Docker tersedia)*

```powershell
# 1. Pastikan variabel Neon sudah kosong
if ($env:NEON_STAGING_DIRECT_URL) { throw "HENTIKAN! Variabel koneksi Neon masih terisi di sesi." }

# 2. Konfigurasi target LOKAL terisolasi (port non-standar 55432, container sementara --rm)
$restoreHost = "127.0.0.1"
$restorePort = 55432
$restoreUser = "restore_tester"
$restoreDb   = "codepath_restore_test_" + (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss")
$containerName = "codepath-pg-restore-test"

# Buat password sementara acak hanya di memori sesi lokal
$tempPwd = [System.Guid]::NewGuid().ToString("N") + "A1!"

# 3. Jalankan container PostgreSQL sementara (sesuaikan versi mayor dengan versi server Neon, mis. postgres:16 atau postgres:17)
docker run -d --rm --name $containerName `
  -e POSTGRES_USER=$restoreUser `
  -e POSTGRES_PASSWORD=$tempPwd `
  -e POSTGRES_DB=$restoreDb `
  -p "${restoreHost}:${restorePort}:5432" `
  postgres:17

# Tunggu PostgreSQL lokal siap
do {
    Start-Sleep -Seconds 1
    docker exec $containerName pg_isready -U $restoreUser -d $restoreDb | Out-Null
} until ($LASTEXITCODE -eq 0)

# 4. TAMPILKAN PEMERIKSAAN TARGET & WAJIB KONFIRMASI PENGGUNA SEBELUM pg_restore
[PSCustomObject]@{
    TargetHost     = $restoreHost
    TargetPort     = $restorePort
    TargetDatabase = $restoreDb
    IsLocalhost    = ($restoreHost -eq "127.0.0.1" -or $restoreHost -eq "localhost")
    BackupSource   = (Split-Path $backupFile -Leaf)
}
$confirm = Read-Host "Pastikan TargetHost=127.0.0.1 & TargetDatabase adalah DB sementara. Ketik 'YES-LOCAL-RESTORE' untuk melanjutkan"
if ($confirm -ne "YES-LOCAL-RESTORE") { throw "Restore dibatalkan oleh pengguna." }

# 5. Jalankan pg_restore dengan --exit-on-error
$env:PGPASSWORD = $tempPwd
try {
    pg_restore `
      --host=$restoreHost `
      --port=$restorePort `
      --username=$restoreUser `
      --dbname=$restoreDb `
      --no-owner `
      --no-privileges `
      --exit-on-error `
      --verbose `
      "$backupFile"
    if ($LASTEXITCODE -ne 0) { throw "pg_restore GAGAL dengan exit code $LASTEXITCODE" }
    Write-Host "pg_restore selesai tanpa error (lanjutkan ke Tahap 6 Validasi Restore)."
} finally {
    # Biarkan PGPASSWORD dibersihkan setelah Tahap 6 selesai, atau bersihkan setelah validasi
}
```

### Opsi B — Alternatif Jika Docker Tidak Tersedia (PostgreSQL Lokal Terisolasi di Windows)

```powershell
# Hanya untuk instance PostgreSQL lokal di 127.0.0.1 (BUKAN Neon, BUKAN DB aplikasi)
if ($env:NEON_STAGING_DIRECT_URL) { throw "HENTIKAN! Variabel koneksi Neon masih terisi di sesi." }

$restoreHost = "127.0.0.1"
$restorePort = 5432
$restoreUser = "postgres"
$restoreDb   = "codepath_restore_test_" + (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss")

$secLocalPwd = Read-Host -Prompt "Masukkan password PostgreSQL LOKAL (tersembunyi)" -AsSecureString
$bstrLocal = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secLocalPwd)
try { $env:PGPASSWORD = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstrLocal) } finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstrLocal) }

# Pastikan koneksi lokal benar-benar 127.0.0.1 dan buat DB pengujian baru yang unik
psql -h $restoreHost -p $restorePort -U $restoreUser -d postgres -X -v ON_ERROR_STOP=1 -c "SELECT inet_server_addr(), current_database();"
psql -h $restoreHost -p $restorePort -U $restoreUser -d postgres -X -v ON_ERROR_STOP=1 -c "CREATE DATABASE $restoreDb;"

# Tampilkan ringkasan target dan minta konfirmasi eksplisit
[PSCustomObject]@{ TargetHost = $restoreHost; TargetPort = $restorePort; TargetDatabase = $restoreDb; IsLocalhost = ($restoreHost -eq "127.0.0.1") }
$confirm = Read-Host "Ketik 'YES-LOCAL-RESTORE' untuk memulihkan ke DB lokal sementara ini"
if ($confirm -ne "YES-LOCAL-RESTORE") { throw "Restore dibatalkan oleh pengguna." }

pg_restore --host=$restoreHost --port=$restorePort --username=$restoreUser --dbname=$restoreDb --no-owner --no-privileges --exit-on-error --verbose "$backupFile"
```

---

## 10. Restored Database Validation (TAHAP 6 — Validasi Hasil Restore)

**Status Aktual**: **NOT PERFORMED — MENUNGGU TAHAP 5**

### Perintah PowerShell Validasi Read-Only terhadap Database Hasil Restore

```powershell
$validateSql = @"
BEGIN TRANSACTION READ ONLY;

SELECT 'public_tables' AS metric, COUNT(*)::int AS value FROM pg_tables WHERE schemaname = 'public'
UNION ALL SELECT 'enums', COUNT(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typtype = 'e' AND n.nspname = 'public'
UNION ALL SELECT 'foreign_keys', COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'
UNION ALL SELECT 'primary_keys', COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'PRIMARY KEY' AND table_schema = 'public'
UNION ALL SELECT 'unique_constraints', COUNT(*)::int FROM information_schema.table_constraints WHERE constraint_type = 'UNIQUE' AND table_schema = 'public'
UNION ALL SELECT 'indexes', COUNT(*)::int FROM pg_indexes WHERE schemaname = 'public'
UNION ALL SELECT 'auth_rate_limits_exists', CASE WHEN to_regclass('public.auth_rate_limits') IS NOT NULL THEN 1 ELSE 0 END
UNION ALL SELECT 'drizzle_migrations_exists', CASE WHEN to_regclass('drizzle.__drizzle_migrations') IS NOT NULL THEN 1 ELSE 0 END
UNION ALL SELECT 'drizzle_migrations_count', COUNT(*)::int FROM drizzle.__drizzle_migrations;

-- Verifikasi CHECK constraints auth_rate_limits
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.auth_rate_limits'::regclass AND contype = 'c'
ORDER BY conname;

-- Verifikasi partial unique index B.6
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND indexname = 'uq_admin_invitations_pending_email';

-- Verifikasi jumlah record tabel penting & total baris
SELECT tablename,
       (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text::int AS row_count
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

SELECT SUM(cnt)::int AS restored_total_public_rows FROM (
  SELECT (xpath('/row/cnt/text()', query_to_xml(format('SELECT count(*) AS cnt FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text::int AS cnt
  FROM pg_tables WHERE schemaname = 'public'
) s;

COMMIT;
"@

$validateSql | psql -h $restoreHost -p $restorePort -U $restoreUser -d $restoreDb -X -v ON_ERROR_STOP=1

# Bersihkan environment sementara setelah validasi selesai
$env:PGPASSWORD = $null
# Jika memakai Opsi A (Docker): hentikan & hapus container sementara
# docker stop $containerName
# Jika memakai Opsi B (PG lokal): setelah hasil dicatat, hapus DB pengujian sementara saja:
# psql -h 127.0.0.1 -p 5432 -U postgres -d postgres -c "DROP DATABASE $restoreDb;"
```

### Aturan Penilaian Restore Test
- Bandingkan **setiap metrik** (tabel, enum, FK, PK, unique, index, `auth_rate_limits`, `drizzle.__drizzle_migrations`, dan `restored_total_public_rows`) terhadap **angka aktual staging saat backup pada Tahap 3** (bukan hanya angka historis 1.392 jika terjadi perubahan sebelum backup).
- Jika 100% cocok dan `pg_restore --exit-on-error` selesai tanpa error -> **`RESTORE TEST PASSED`**.
- Jika terdapat selisih atau error apa pun -> **`RESTORE TEST FAILED`** (hentikan penilaian PASS dan investigasi).
- Jika belum dijalankan -> **`RESTORE TEST NOT PERFORMED`**.

---

## 11. Baseline JSON (TAHAP 7 — Pemeriksaan Manual `data/database.json`)

**Status Aktual**: **`BASELINE NOT FOUND` (di Container) — MENUNGGU PEMERIKSAAN LOKAL PENGGUNA**

### Tujuan Tahap 7
Memeriksa secara manual apakah file asli `data/database.json` tersimpan pada komputer Windows pengguna (workspace lokal, folder proyek lama, folder backup, atau arsip proyek sebelumnya) dan memverifikasi SHA-256 tanpa memodifikasi file asli.

### Perintah PowerShell Read-Only

```powershell
# Ganti path akar pencarian sesuai lokasi proyek / arsip CodePath lokal pengguna
$searchRoots = @("$HOME\Projects", "$HOME\Documents", "$HOME\Desktop", "$HOME\Downloads") | Where-Object { Test-Path $_ }

# Cari berkas bernama database.json (read-only)
$found = foreach ($root in $searchRoots) {
    Get-ChildItem -Path $root -Filter "database.json" -Recurse -ErrorAction SilentlyContinue |
        Select-Object FullName, Length, LastWriteTimeUtc
}

if ($found) {
    $found | Format-Table -AutoSize
    # Hitung SHA-256 untuk setiap kandidat yang ditemukan dan bandingkan dengan checksum historis
    $expectedSha = "04a6216b3906aef6d4c8b82cf535ebecd4b037906584f9b08eb2ac3e4765ab54"
    foreach ($item in $found) {
        $h = (Get-FileHash -Path $item.FullName -Algorithm SHA256).Hash.ToLower()
        [PSCustomObject]@{
            FileName         = $item.FullName
            SHA256           = $h
            MatchesHistoric  = ($h -eq $expectedSha)
        }
    }
} else {
    Write-Host "BASELINE NOT FOUND"
}
```

### Aturan Ketat Tahap 7
- **JANGAN** mengubah file asli `data/database.json` jika ditemukan.
- Jika tidak ditemukan di seluruh perangkat/arsip, catat secara transparan: **`BASELINE NOT FOUND`**.
- **JANGAN** membuat file pengganti atau checksum baru.

---

## 12. Remaining Blockers

| Blocker | Status Saat Ini | Syarat Penutupan |
|---|---|---|
| **BLOCKER-1 — Backup PostgreSQL** | **OPEN / BLOCKED** | Output Tahap 4 (`pg_dump --format=custom` exit code 0, ukuran file > 0, `pg_restore --list` memuat `auth_rate_limits` & `drizzle.__drizzle_migrations`, dan SHA-256 tercatat). |
| **BLOCKER-2A — Restore Test Terisolasi** | **OPEN / BLOCKED (`RESTORE TEST NOT PERFORMED`)** | Output Tahap 5 & Tahap 6 menunjukkan `RESTORE TEST PASSED` pada PostgreSQL lokal `127.0.0.1` dengan kecocokan 100% terhadap metrik aktual Tahap 3. |
| **BLOCKER-2B — Verifikasi PITR Neon** | **OPEN / NOT VERIFIED (`PITR NOT VERIFIED`)** | Output Tahap 2 dari Neon Console menyatakan status PITR (`PITR VERIFIED ENABLED` / `DISABLED`), retensi, dan restore point terbaru pada `codepath-etl-test`. |
| **BLOCKER-3 — Baseline JSON `data/database.json`** | **OPEN / FAIL (`BASELINE NOT FOUND` di container)** | Output Tahap 7: checksum cocok `04a6216b...` atau pernyataan transparan `BASELINE NOT FOUND` + keputusan eksplisit pemilik proyek. |

---

## 13. Evidence (TAHAP 8 — Template Bukti untuk Dikirim Pengguna)

Setelah seluruh tahapan selesai dijalankan, isi template berikut **tanpa menyertakan password, API key, token, atau connection string**:

```text
- Windows version:
- PostgreSQL client version:
- Docker availability:
- Neon branch verified:
- Neon database verified:
- PITR status:
- PITR retention:
- Backup file:
- Backup size:
- Backup timestamp:
- Backup SHA-256:
- pg_dump result:
- Restore test result:
- Restored table count:
- Restored enum count:
- Restored FK count:
- Restored index count:
- auth_rate_limits present:
- drizzle migration history present:
- Baseline JSON found:
- Baseline SHA-256:
- Remaining errors:
```

---

## 14. Final Decision

> **KEPUTUSAN AKHIR STAGE H.2A SAAT INI: `C. NO-GO / BLOCKED`**

**Alasan**: Panduan Windows 10/11 PowerShell bertahap (Tahap 1–8) telah selesai disusun secara lengkap, aman, dan terverifikasi tanpa menyentuh Neon, source code, SQL, maupun Secrets. Namun belum ada bukti aktual yang dijalankan pengguna di komputer Windows (Tahap 1 belum dieksekusi). Laporan ini akan diperbarui secara bertahap seiring hasil nyata dari setiap tahap diterima, dan status akhir baru dapat dinilai ulang (`A. READY FOR STAGE H RE-AUDIT` / `B. PARTIALLY RESOLVED` / `C. NO-GO / BLOCKED`) setelah seluruh bukti terkumpul.

**Batas Penghentian**: Migration `0003_shared_ip_rate_limits.sql` **TIDAK** dijalankan. Menunggu pengguna menjalankan **Tahap 1** terlebih dahulu.
