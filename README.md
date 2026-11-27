# CodePath — Platform Pembelajaran Pemrograman Interaktif

> **Tagline**: Learn to Code, Step by Step.  
> **Konsep Utama**: Membantu pemula belajar pemrograman dari nol melalui materi terstruktur, contoh kode nyata, latihan interaktif dengan evaluasi server, dan pelacakan perkembangan belajar otomatis.

---

## 🚀 Fitur Utama

1. **Jalur Belajar "JavaScript untuk Pemula" (9 Modul Lengkap)**:
   - **Modul 1**: Pengenalan JavaScript, ekosistem web, dan `console.log()`
   - **Modul 2**: Variabel (`let`, `const`) & ragam Tipe Data Primitif
   - **Modul 3**: Operator Aritmatika, Perbandingan Ketat (`===`), dan Logika
   - **Modul 4**: Percabangan `if`, `else if`, `else`, dan kondisi Boolean
   - **Modul 5**: Perulangan `for` loop, `while`, dan pencegahan infinite loop
   - **Modul 6**: Fungsi (`function`), parameter, argument, dan `return` value
   - **Modul 7**: Koleksi data terstruktur dengan Array dan Object
   - **Modul 8**: Manipulasi DOM dan Event Listener interaktif
   - **Modul 9**: Proyek Akhir aplikasi tugas interaktif terpadu

2. **Sistem Latihan & Evaluasi Interaktif**:
   - **Pilihan Ganda (Multiple Choice)**
   - **Prediksi Output (Predict Output)**
   - **Lengkapi Kode (Fill in the Blank / Code Pattern)**
   - Evaluasi di sisi server (Server-Side Evaluation): Kunci jawaban tidak pernah dibocorkan ke client sebelum evaluasi, mencegah manipulasi skor oleh frontend.
   - Efek visual perayaan keberhasilan (`canvas-confetti`) dan penjelasan konsep mendalam.

3. **Admin CMS (Content Management System)**:
   - Pembuatan dan pengeditan materi kurikulum secara dinamis tanpa mengubah source code.
   - Editor blok konten: Judul, Paragraf, Cuplikan Kode dengan syntax highlighting & one-click copy, Catatan Penting (Callout), Daftar Poin, dan Rangkuman.
   - Manajemen status publikasi: `DRAFT`, `PUBLISHED`, dan `ARCHIVED`.
   - Live Preview materi sebelum dipublikasikan ke siswa.
   - Pembuat latihan interaktif (Challenge Creator).
   - Dashboard Analitik & Manajemen Pengguna.

4. **Dashboard Siswa**:
   - Sapaan nama personal dan pelacakan metrik aktual dari database.
   - Kartu cepat "Lanjutkan Belajar" mengarah ke materi terakhir yang sedang dipelajari.
   - Riwayat pengerjaan latihan & akumulasi poin XP.

---

## 🔑 Autentikasi & Registrasi Akun
 
Setiap pengguna dapat mendaftarkan akun baru secara langsung melalui menu **"Daftar Baru"**. Akun administrator dapat dibuat saat inisialisasi awal atau melalui sistem undangan dari Super Administrator.

---

## 🛠️ Arsitektur Teknologi & Database

- **Frontend**: React 19 + TypeScript, Tailwind CSS v4, Lucide Icons, Canvas Confetti.
- **Backend**: Express 4.21, REST API `/api/v1/*`, HTTP-only session cookies & Bearer tokens.
- **Database Engine**: Persistent JSON Relational DB (`data/database.json`) dengan atomic rename writes, relasi bertingkat, dan skema typed.
- **Keamanan**: Hash kata sandi dengan `bcryptjs` (salt 10 rounds), proteksi kunci jawaban di backend, otorisasi RBAC (`STUDENT` vs `ADMIN`).

---

## 🧪 Menjalankan Pengujian (Unit Tests)

Pengujian aturan bisnis dan evaluator menggunakan test runner bawaan Node.js (`node:test`):

```bash
npm run test
# atau
npx tsx --test src/backend/rules.test.ts
```

Pengujian memverifikasi:
- Normalisasi teks dan pembersihan spasi/line-break
- Perhitungan persentase progres yang akurat dan terbatas (0-100%)
- Evaluasi akurat untuk pilihan ganda, prediksi output, dan pola kode
- Proteksi terhadap jawaban kosong
