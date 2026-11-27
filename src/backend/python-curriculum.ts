import { LearningPath, Module, Lesson, LessonBlock, Challenge, ChallengeOption, ChallengeAnswer } from './types';
import { QuestionSeedItem } from './question-bank';

export const PYTHON_PATH_ID = 'lp-python-intro';

export const PYTHON_LEARNING_PATH: LearningPath = {
  id: PYTHON_PATH_ID,
  title: 'Python Dasar',
  slug: 'python-dasar',
  description:
    'Pelajari dasar pemrograman Python modern dari nol. Pahami sintaks bersih Python, variabel & tipe data, input-output, operator, percabangan if-elif-else, perulangan for & while, struktur data list & dictionary, pembuatan fungsi def, hingga membangun proyek mini aplikasi berbasis terminal.',
  language: 'Python',
  level: 'Pemula (Beginner)',
  orderIndex: 4,
  status: 'PUBLISHED',
  createdAt: '2026-10-25T00:00:00.000Z',
  updatedAt: '2026-10-25T00:00:00.000Z',
};

// 10 Modules for Python Dasar
export const PYTHON_MODULES: Module[] = [
  {
    id: 'mod-py-1',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 1 — Pengenalan Python',
    description: 'Pengertian dan kegunaan Python, cara kerja interpreter, fungsi print(), komentar tanda #, dan menulis program pertama.',
    orderIndex: 1,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-2',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 2 — Variabel dan Tipe Data',
    description: 'Variabel dan aturan penamaan, tipe data int, float, str, dan bool, fungsi type(), type casting, dan kesalahan umum pemula.',
    orderIndex: 2,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-3',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 3 — Input, Output, dan Konversi Data',
    description: 'Fungsi input(), konversi input teks menjadi angka dengan int() dan float(), string formatting dengan f-string, dan program interaktif.',
    orderIndex: 3,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-4',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 4 — Operator Python',
    description: 'Operator aritmetika (+, -, *, /, //, %, **), perbandingan, logika (and, or, not), penugasan, dan operator keanggotaan (in, not in).',
    orderIndex: 4,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-5',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 5 — Percabangan (If, Elif, Else)',
    description: 'Logika pengambilan keputusan dengan if, elif, else, aturan indentasi Python, kondisi gabungan, dan percabangan bersarang.',
    orderIndex: 5,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-6',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 6 — Perulangan (For dan While)',
    description: 'Perulangan terhitung for dan range(), perulangan kondisi while, kontrol break dan continue, serta pencegahan infinite loop.',
    orderIndex: 6,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-7',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 7 — Struktur Data Dasar (List, Tuple, Dictionary)',
    description: 'Mengelola kumpulan data dengan List mutable, Tuple immutable, Dictionary key-value, manipulasi elemen, dan pengenalan Set.',
    orderIndex: 7,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-8',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 8 — Fungsi (Functions)',
    description: 'Mendefinisikan fungsi reusable dengan def, parameter, argumen posisi & kata kunci, return value, default parameter, dan scope.',
    orderIndex: 8,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-9',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 9 — String, Modul, dan Penanganan Error',
    description: 'Operasi & metode string populer, impor modul bawaan (math & random), penanganan pengecualian try-except, dan membaca traceback error.',
    orderIndex: 9,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'mod-py-10',
    learningPathId: PYTHON_PATH_ID,
    title: 'Modul 10 — Proyek Akhir Python Dasar',
    description: 'Proyek akhir terpadu: membangun Kalkulator Terminal, Game Tebak Angka, atau Catatan Pengeluaran Interaktif tanpa dependensi database.',
    orderIndex: 10,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
];

// 10 Detailed Lessons for Python Dasar
export const PYTHON_LESSONS: Lesson[] = [
  {
    id: 'les-py-1',
    moduleId: 'mod-py-1',
    title: 'Mengenal Python & Program Pertama',
    slug: 'mengenal-python-dan-program-pertama',
    summary: 'Pahami mengapa Python sangat populer, cara kerja interpreter, fungsi print(), komentar #, dan menulis program pertamamu.',
    objectives: [
      'Memahami kelebihan sintaks Python yang bersih dan mudah dipahami.',
      'Menulis dan menjalankan perintah print() untuk menampilkan teks dan data.',
      'Menggunakan komentar tanda # untuk dokumentasi dan catatan kode.',
    ],
    estimatedMinutes: 15,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-2',
    moduleId: 'mod-py-2',
    title: 'Variabel, Tipe Data Primitif, dan Type Casting',
    slug: 'variabel-tipe-data-dan-type-casting',
    summary: 'Pelajari cara menyimpan data ke memori dengan variabel, tipe int, float, str, bool, fungsi type(), dan konversi tipe data.',
    objectives: [
      'Menerapkan aturan penamaan variabel Python yang valid dan bergaya snake_case.',
      'Membedakan tipe data integer, float, string, dan boolean (True/False).',
      'Melakukan type casting antar tipe data dan menghindari TypeError pemula.',
    ],
    estimatedMinutes: 18,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-3',
    moduleId: 'mod-py-3',
    title: 'Input Pengguna, Format f-string, dan Konversi Numerik',
    slug: 'input-pengguna-dan-format-f-string',
    summary: 'Terima masukan interaktif dari pengguna dengan input(), ubah teks menjadi angka, dan format teks modern menggunakan f-string.',
    objectives: [
      'Menggunakan fungsi input() untuk menerima teks dari pengguna secara dinamis.',
      'Mengonversi hasil input teks menjadi int atau float sebelum melakukan operasi hitung.',
      'Menyusun teks yang rapi dan mudah dibaca menggunakan f-string (f"Halo, {nama}").',
    ],
    estimatedMinutes: 18,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-4',
    moduleId: 'mod-py-4',
    title: 'Operator Komputasi, Logika, dan Keanggotaan',
    slug: 'operator-komputasi-dan-logika',
    summary: 'Kuasai seluruh operator penting Python: aritmetika, perbandingan, logika kata kunci and/or/not, dan operator in/not in.',
    objectives: [
      'Menggunakan operator pembagian biasa (/) vs pembagian bulat (//) dan sisa bagi (%).',
      'Mengevaluasi ekspresi perbandingan (==, !=, >, <, >=, <=).',
      'Menerapkan operator logika kata and, or, not serta memeriksa keanggotaan dengan in.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-5',
    moduleId: 'mod-py-5',
    title: 'Percabangan Keputusan: If, Elif, Else & Indentasi',
    slug: 'percabangan-keputusan-if-elif-else',
    summary: 'Buat program yang mampu mengambil keputusan cerdas dengan if-elif-else, kuasai aturan indentasi 4 spasi, dan hindari IndentationError.',
    objectives: [
      'Menulis struktur percabangan if, elif, dan else dengan tanda titik dua (:).',
      'Memahami peran krusial indentasi (4 spasi) sebagai penanda blok kode di Python.',
      'Menggabungkan beberapa syarat kondisi menggunakan operator logika.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-6',
    moduleId: 'mod-py-6',
    title: 'Perulangan Iteratif: For, While, dan Range',
    slug: 'perulangan-iteratif-for-while-range',
    summary: 'Otomatisasi tugas berulang dengan for loop dan generator deret range(), perulangan bersyarat while, serta kontrol break dan continue.',
    objectives: [
      'Mengiterasi deret angka menggunakan for loop bersama fungsi range().',
      'Membangun perulangan while berbasis kondisi dan mencegah infinite loop.',
      'Menghentikan loop lebih cepat dengan break dan melompati langkah dengan continue.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-7',
    moduleId: 'mod-py-7',
    title: 'Koleksi Data: List, Tuple, Dictionary, dan Set',
    slug: 'koleksi-data-list-tuple-dictionary',
    summary: 'Kelola kumpulan data terstruktur: List dinamis [], Tuple permanen (), Dictionary pasangan key-value {}, dan Set data unik.',
    objectives: [
      'Membuat dan memanipulasi List (append, pop, index negatif, slicing).',
      'Memahami sifat imutabilitas pada Tuple untuk data yang tidak boleh diubah.',
      'Menyimpan data terasosiasi menggunakan Dictionary dan mengakses nilai dengan aman.',
    ],
    estimatedMinutes: 22,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-8',
    moduleId: 'mod-py-8',
    title: 'Fungsi Modular: Def, Parameter, dan Return',
    slug: 'fungsi-modular-def-parameter-return',
    summary: 'Pecah kode menjadi blok-blok rapi dan dapat digunakan berulang kali dengan kata kunci def, parameter nilai default, dan return.',
    objectives: [
      'Mendefinisikan fungsi kustom dengan def dan memberikan nama deskriptif.',
      'Menerima argumen input, menyediakan nilai parameter default, dan membedakan scope.',
      'Mengembalikan hasil komputasi fungsi ke pemanggil menggunakan kata kunci return.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-9',
    moduleId: 'mod-py-9',
    title: 'Metode String, Modul Standar, dan Penanganan Error (Try-Except)',
    slug: 'metode-string-modul-dan-penanganan-error',
    summary: 'Manipulasi teks dengan metode bawaan string, manfaatkan modul math dan random, serta tangani potensi crash dengan try-except.',
    objectives: [
      'Menggunakan metode string umum (.lower(), .upper(), .strip(), .replace(), .split()).',
      'Mengimpor modul bawaan Python (import math, import random).',
      'Menangkap dan menangani kesalahan runtime dengan blok try dan except.',
    ],
    estimatedMinutes: 22,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
  {
    id: 'les-py-10',
    moduleId: 'mod-py-10',
    title: 'Proyek Akhir Terpadu: Aplikasi Terminal Python',
    slug: 'proyek-akhir-terpadu-aplikasi-terminal',
    summary: 'Satukan semua konsep yang telah kamu pelajari dengan membangun aplikasi terminal lengkap: Kalkulator, Tebak Angka, atau Catatan Pengeluaran.',
    objectives: [
      'Mengintegrasikan input, percabangan, perulangan, dan fungsi dalam satu aplikasi.',
      'Menyediakan penanganan error agar program terminal tidak mudah crash saat input tidak valid.',
      'Membangun portofolio kode Python pertamamu yang rapi dan terstruktur.',
    ],
    estimatedMinutes: 30,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-25T00:00:00.000Z',
    updatedAt: '2026-10-25T00:00:00.000Z',
  },
];

// Rich Educational Lesson Blocks for Python
export const PYTHON_LESSON_BLOCKS: Record<string, Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>> = {
  'les-py-1': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Mengapa Belajar Python?' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Python adalah bahasa pemrograman tingkat tinggi yang diciptakan oleh Guido van Rossum dan pertama kali dirilis pada tahun 1991. Filosofi utama Python adalah keterbacaan kode (code readability). Kode Python dirancang sedemikian rupa agar mirip dengan bahasa Inggris sehari-hari, bebas dari tanda kurung kurawal yang rumit atau titik koma wajib di setiap baris.',
      },
      orderIndex: 2,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'info',
        title: 'Di Mana Saja Python Digunakan?',
        text: 'Python digunakan secara luas di berbagai bidang industri:\n1. Otomatisasi & Scripting (mempercepat tugas rutin di komputer).\n2. Backend Web Development (menggunakan framework seperti FastAPI atau Django).\n3. Data Science & Machine Learning (analisis data, kecerdasan buatan).\n4. Game Development & Desktop Tools sederhana.',
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Fungsi print() dan Program Pertamamu' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Untuk menampilkan teks atau angka ke konsol/terminal, kita menggunakan fungsi bawaan print(). Teks yang ingin ditampilkan harus diapit oleh tanda kutip (bisa kutip dua "..." atau kutip tunggal \'...\').',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 1: Menampilkan teks dan angka dengan print()',
        code: `# Menampilkan kalimat sapaan
print("Halo, dunia coding!")
print('Selamat datang di CodePath bersama Capybara!')

# Menampilkan angka dan hasil operasi hitung langsung
print(2026)
print(10 + 5)`,
      },
      orderIndex: 6,
    },
    {
      type: 'heading',
      content: { level: 2, text: '3. Komentar Menggunakan Tanda #' },
      orderIndex: 7,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Komentar adalah catatan yang kita tuliskan di dalam kode untuk membantu manusia memahami maksud baris kode tersebut. Interpreter Python akan mengabaikan apapun yang berada setelah tanda pagar (#) hingga akhir baris.',
      },
      orderIndex: 8,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'warning',
        title: 'Kesalahan Umum Pemula',
        text: '1. Menggunakan // untuk komentar (itu format JavaScript/C++, Python memakai #).\n2. Menulis print tanpa tanda kurung: print "Halo" adalah sintaks Python 2 lama. Di Python 3 wajib pakai kurung: print("Halo").\n3. Lupa menutup tanda kutip string.',
      },
      orderIndex: 9,
    },
  ],

  'les-py-2': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Apa Itu Variabel di Python?' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Variabel adalah wadah dalam memori komputer untuk menyimpan suatu nilai data. Berbeda dengan bahasa seperti JavaScript atau Java, di Python kita TIDAK memerlukan kata kunci seperti let, const, atau var. Kita cukup menuliskan nama variabel diikuti tanda sama dengan (=) dan nilainya.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 2: Mendefinisikan variabel dan 4 tipe data primitif utama',
        code: `# 1. Integer (bilangan bulat)
umur = 20
skor = -5

# 2. Float (bilangan berkoma / desimal)
harga = 99.50
suhu = 36.6

# 3. String (teks yang diapit tanda kutip)
nama = "Capybara Santai"
pesan = 'Ayo belajar koding!'

# 4. Boolean (hanya bernilai True atau False — perhatikan huruf kapital di awal!)
sudah_login = True
sedang_libur = False`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Memeriksa Tipe Data dengan type() & Konversi Tipe (Type Casting)' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Gunakan fungsi type() untuk mengetahui tipe data suatu variabel. Jika ingin mengubah suatu tipe ke tipe lain, gunakan fungsi konversi: int(), float(), atau str().',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 3: Type casting yang aman',
        code: `angka_teks = "100"
print(type(angka_teks))  # <class 'str'>

# Mengubah teks angka menjadi integer sungguhan
angka_asli = int(angka_teks)
total = angka_asli + 25
print("Total:", total)   # Output: Total: 125`,
      },
      orderIndex: 6,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'warning',
        title: 'Waspada TypeError Saat Menggabungkan String dan Angka',
        text: 'Menulis print("Umurku: " + 20) akan menyebabkan TypeError: can only concatenate str (not "int") to str. Solusinya: ubah angka ke string dengan str(20) atau gunakan koma di print("Umurku:", 20).',
      },
      orderIndex: 7,
    },
  ],

  'les-py-3': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Menerima Input Interaktif dengan input()' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Fungsi input() menghentikan program sejenak dan menunggu pengguna mengetikkan sesuatu di keyboard lalu menekan Enter. Hal paling krusial yang harus diingat: fungsi input() SELALU menghasilkan nilai bertipe string (teks), meskipun pengguna mengetik angka!',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 4: Menerima input dan konversi angka secara langsung',
        code: `# Menerima nama (string)
nama = input("Siapa namamu? ")

# Menerima usia dan langsung mengonversinya ke integer
usia_str = input("Berapa usiamu? ")
usia = int(usia_str)

# Menghitung usia tahun depan
usia_depan = usia + 1`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Format Teks Modern Menggunakan f-string' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Mulai Python 3.6, cara termudah, paling rapi, dan paling cepat untuk menggabungkan teks dengan variabel adalah formatted string literal (f-string). Cukup tambahkan huruf f sebelum tanda kutip pembuka, lalu tuliskan nama variabel atau ekspresi di dalam kurung kurawal {}.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 5: Penggunaan f-string elegan',
        code: `nama = "Kiko"
koin = 150
barang = "Kacamata Hitam"

# Menggunakan f-string
kalimat = f"Halo {nama}, kamu memiliki {koin} koin untuk membeli {barang}!"
print(kalimat)

# Bisa juga menyematkan operasi hitung langsung di dalam kurung kurawal
print(f"Jika kamu beli, sisa koinmu adalah {koin - 50} koin.")`,
      },
      orderIndex: 6,
    },
  ],

  'les-py-4': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Operator Aritmetika Lengkap' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Python menyediakan operator hitung matematika lengkap. Perhatikan perbedaan penting antara pembagian pecahan (/) dan pembagian bulat (//), serta operator pangkat (**):',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 6: Operator matematika Python',
        code: `print(10 + 3)   # Penjumlahan: 13
print(10 - 3)   # Pengurangan: 7
print(10 * 3)   # Perkalian: 30
print(10 / 3)   # Pembagian biasa (hasil float): 3.3333333333333335
print(10 // 3)  # Pembagian bulat (floor division): 3
print(10 % 3)   # Sisa bagi (modulus): 1
print(2 ** 4)   # Pangkat (2 pangkat 4): 16`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Operator Logika Kata Kunci: and, or, not' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Di Python, kita tidak menggunakan simbol simbol &&, ||, atau ! seperti di bahasa C atau JavaScript. Python menggunakan kata kunci bahasa Inggris yang sangat mudah dibaca: and, or, dan not.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 7: Operator perbandingan dan logika',
        code: `usia = 19
punya_kartu = True

# and: bernilai True hanya jika KEDUA sisi bernilai True
boleh_masuk = (usia >= 17) and punya_kartu
print("Boleh masuk:", boleh_masuk)  # True

# or: bernilai True jika SALAH SATU sisi bernilai True
punya_tiket_vip = False
bisa_nonton = punya_kartu or punya_tiket_vip
print("Bisa nonton:", bisa_nonton)   # True

# not: membalikkan nilai boolean
print(not True)   # False`,
      },
      orderIndex: 6,
    },
    {
      type: 'heading',
      content: { level: 2, text: '3. Operator Keanggotaan: in dan not in' },
      orderIndex: 7,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Operator in digunakan untuk memeriksa apakah suatu nilai atau substring ada di dalam suatu kumpulan data (seperti string teks atau list).',
      },
      orderIndex: 8,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 8: Operator in pada string dan list',
        code: `kalimat = "Belajar Python bersama Capybara sangat menyenangkan"
print("Python" in kalimat)      # True
print("JavaScript" in kalimat)  # False

daftar_angka = [1, 2, 3, 4, 5]
print(10 not in daftar_angka)   # True`,
      },
      orderIndex: 9,
    },
  ],

  'les-py-5': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Sintaks Percabangan if, elif, dan else' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Percabangan memungkinkan program kita mengambil rute tindakan yang berbeda berdasarkan kondisi tertentu. Di akhir baris kondisi if, elif, dan else, wajib disertakan tanda titik dua (:).',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 9: Sistem penilaian nilai siswa dengan if-elif-else',
        code: `nilai = 85

if nilai >= 90:
    print("Grade: A (Istimewa!)")
elif nilai >= 80:
    print("Grade: B (Sangat Baik)")
elif nilai >= 70:
    print("Grade: C (Cukup)")
else:
    print("Grade: D (Perlu latihan lagi)")`,
      },
      orderIndex: 3,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'warning',
        title: 'Kunci Sukses Python: Indentasi Wajib 4 Spasi',
        text: 'Bahasa lain menggunakan kurung kurawal { } untuk membatasi blok kode. Di Python, blok ditentukan sepenuhnya oleh INDENTASI (spasi di awal baris). Standar resmi Python (PEP 8) menggunakan 4 spasi untuk setiap tingkatan blok. Jika spasi tidak sejajar, Python akan melempar pesan kesalahan IndentationError.',
      },
      orderIndex: 4,
    },
  ],

  'les-py-6': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Perulangan for dan Fungsi range()' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Perulangan for digunakan untuk mengulang kode sejumlah iterasi tertentu. Fungsi range(awal, akhir, langkah) menghasilkan deret angka (ingat: batas akhir tidak diikutsertakan/exclusive).',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 10: for loop dengan range()',
        code: `# range(5) menghasilkan angka: 0, 1, 2, 3, 4
for i in range(5):
    print(f"Putaran ke-{i + 1}")

# range(1, 11) menghitung 1 sampai 10
total = 0
for angka in range(1, 11):
    total += angka
print("Jumlah 1 sampai 10 adalah:", total)  # 55`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Perulangan while dan Pencegahan Infinite Loop' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Perulangan while akan terus berjalan selama kondisinya bernilai True. Kita harus memastikan ada baris kode di dalam blok loop yang memperbarui kondisi agar loop dapat berhenti dan tidak membeku.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 11: while loop dengan kontrol break dan continue',
        code: `hitung = 5
while hitung > 0:
    print("Hitung mundur:", hitung)
    hitung -= 1  # Pembaruan variabel wajib ada!

print("Meluncur!")`,
      },
      orderIndex: 6,
    },
  ],

  'les-py-7': [
    {
      type: 'heading',
      content: { level: 2, text: '1. List: Koleksi Data Terurut dan Dinamis []' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'List adalah kumpulan data yang terurut dan bisa diubah isinya (mutable). List dibuat dengan tanda kurung siku []. Elemen pertama berada di indeks 0, dan elemen terakhir bisa diakses dengan indeks negatif -1.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 12: Bekerja dengan List Python',
        code: `hobi = ["Membaca", "Koding", "Ngopi"]

# Menambah elemen di akhir list
hobi.append("Berenang")

# Mengakses elemen
print(hobi[0])   # "Membaca"
print(hobi[-1])  # "Berenang" (elemen paling akhir)

# Menghitung panjang list
print("Banyak hobi:", len(hobi))  # 4`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Dictionary: Pasangan Kunci dan Nilai (Key-Value) {}' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Dictionary menyimpan data dalam bentuk pasangan kunci (key) dan nilai (value) menggunakan kurung kurawal {}. Kunci bertindak seperti label untuk mencari informasi secara cepat.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 13: Dictionary dan metode .get() yang aman',
        code: `profil_siswa = {
    "nama": "Budi Santoso",
    "level": "Pemula",
    "koin": 120,
    "lulus": True
}

# Akses dengan key
print(profil_siswa["nama"])  # "Budi Santoso"

# Menambah key-value baru
profil_siswa["maskot"] = "Capybara"

# Akses aman dengan .get(key, default) agar tidak memicu KeyError jika key tidak ada
skor = profil_siswa.get("skor", 0)
print("Skor:", skor)  # 0 (karena belum ada key 'skor')`,
      },
      orderIndex: 6,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'info',
        title: 'Tuple vs Set secara Singkat',
        text: '1. Tuple () mirip List namun isinya tidak bisa diubah (immutable). Contoh: koordinat = (10, 20).\n2. Set {} menyimpan data tanpa urutan dan otomatis menolak nilai duplikat. Contoh: {1, 2, 2, 3} menjadi {1, 2, 3}.',
      },
      orderIndex: 7,
    },
  ],

  'les-py-8': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Mendefinisikan Fungsi dengan def' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Fungsi adalah sekumpulan instruksi kode yang diberi nama agar dapat dipanggil berkali-kali tanpa menulis ulang. Di Python, fungsi didefinisikan dengan kata kunci def diikuti nama fungsi, parameter di dalam tanda kurung, dan tanda titik dua (:).',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 14: Fungsi dengan parameter dan return value',
        code: `def hitung_persegi_panjang(panjang, lebar):
    luas = panjang * lebar
    keliling = 2 * (panjang + lebar)
    return luas, keliling

# Memanggil fungsi
hasil_luas, hasil_keliling = hitung_persegi_panjang(10, 4)
print(f"Luas: {hasil_luas}, Keliling: {hasil_keliling}")`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Nilai Default Parameter' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Kita dapat memberikan nilai bawaan (default value) pada parameter fungsi jika pemanggil fungsi tidak menyertakan argumen tertentu.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 15: Parameter dengan nilai default',
        code: `def sambut_pengguna(nama="Kawan", waktu="Pagi"):
    return f"Selamat {waktu}, {nama}! Semangat belajar Python."

print(sambut_pengguna("Budi", "Sore"))
print(sambut_pengguna())  # Menggunakan default: "Selamat Pagi, Kawan!"`,
      },
      orderIndex: 6,
    },
  ],

  'les-py-9': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Metode String yang Sering Digunakan' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'String di Python memiliki banyak metode bawaan yang mempermudah pembersihan dan manipulasi teks input pengguna:',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 16: Metode string Python',
        code: `teks = "  Halo, Sahabat Capybara!  "

print(teks.strip())          # Menghapus spasi di awal dan akhir
print(teks.lower())          # Mengubah semua menjadi huruf kecil
print(teks.upper())          # Mengubah semua menjadi huruf besar
print(teks.replace("Halo", "Hai"))  # Mengganti kata

kata_kata = "apel,jeruk,mangga".split(",")
print(kata_kata)             # ['apel', 'jeruk', 'mangga']`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Mengimpor Modul Bawaan (math & random)' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Python memiliki semboyan "batteries included", artinya banyak library canggih yang sudah tersedia langsung di dalam instalasi Python tanpa perlu diunduh lagi. Gunakan kata kunci import.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 17: Mengimpor modul math dan random',
        code: `import math
import random

# Menghitung akar kuadrat dan pembulatan
print("Akar 64:", math.sqrt(64))  # 8.0
print("Ceil 4.2:", math.ceil(4.2)) # 5

# Menghasilkan angka acak antara 1 sampai 10
dadu = random.randint(1, 6)
print(f"Hasil lemparan dadu: {dadu}")`,
      },
      orderIndex: 6,
    },
    {
      type: 'heading',
      content: { level: 2, text: '3. Penanganan Error dengan Try-Except' },
      orderIndex: 7,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Agar program kita tidak langsung berhenti mendadak saat terjadi kesalahan (misal pengguna memasukkan teks saat diminta angka), kita bisa membungkusnya dalam blok try dan except.',
      },
      orderIndex: 8,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Contoh 18: Menangani ValueError dengan try-except',
        code: `teks_input = "bukan_angka"

try:
    angka = int(teks_input)
    print("Angka dikali 2:", angka * 2)
except ValueError:
    print("Peringatan ramah: Masukan harus berupa angka yang valid!")`,
      },
      orderIndex: 9,
    },
  ],

  'les-py-10': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Selamat Datang di Proyek Akhir Python Dasar!' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Selamat! Kamu telah mempelajari semua pondasi utama pemrograman Python dari variabel, kontrol alur, struktur data, fungsi, hingga penanganan error. Sekarang saatnya menyatukan semuanya ke dalam satu proyek aplikasi terminal yang interaktif dan ramah pengguna.',
      },
      orderIndex: 2,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'info',
        title: '3 Pilihan Proyek Akhir Ramah Pemula',
        text: 'Pilih salah satu proyek di bawah untuk kamu selesaikan di Playground:\n1. Kalkulator Interaktif Terminal: Menerima dua angka dan operator (+, -, *, /), menangani pembagian nol, dan menampilkan hasil.\n2. Permainan Tebak Angka: Komputer memilih angka rahasia antara 1 sampai 100 dengan random.randint, lalu memandu pemain apakah tebakannya "terlalu tinggi" atau "terlalu rendah" hingga berhasil ditebak.\n3. Catatan Pengeluaran Sederhana: Mencatat daftar belanjaan dan nominal ke dalam list dictionary, menghitung total pengeluaran, dan menampilkan rekap rapi.',
      },
      orderIndex: 3,
    },
    {
      type: 'code',
      content: {
        language: 'python',
        caption: 'Starter Code: Template Kalkulator Modular Ramah Pemula',
        code: `# Proyek Akhir: Kalkulator Sederhana Berbasis Terminal
def kalkulator(angka1, angka2, operator):
    if operator == "+":
        return angka1 + angka2
    elif operator == "-":
        return angka1 - angka2
    elif operator == "*":
        return angka1 * angka2
    elif operator == "/":
        if angka2 == 0:
            return "Error: Pembagian dengan angka nol tidak diizinkan!"
        return angka1 / angka2
    else:
        return f"Error: Operator '{operator}' tidak dikenali."

# Uji coba program
hasil = kalkulator(25, 5, "*")
print("Hasil perhitungan:", hasil)`,
      },
      orderIndex: 4,
    },
  ],
};

// 10 In-lesson Challenges for Python
export const PYTHON_CHALLENGES: Array<{
  challenge: Omit<Challenge, 'id' | 'createdAt' | 'updatedAt'>;
  options: string[];
  answer: { correctAnswer: string; explanation: string; evaluationConfig?: any };
}> = [
  {
    challenge: {
      lessonId: 'les-py-1',
      title: 'Latihan 1: Mencetak Teks Pertama dengan print()',
      instructions: 'Tuliskan satu baris perintah Python 3 untuk mencetak kalimat persis: print("Halo, Capybara!")',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'print("Halo, Capybara!")',
    },
    options: [],
    answer: {
      correctAnswer: 'print("Halo, Capybara!")',
      explanation: 'Fungsi print() di Python 3 memerlukan tanda kurung dan teks diapit oleh tanda kutip.',
      evaluationConfig: {
        acceptedAlternatives: [
          'print(\'Halo, Capybara!\')',
          'print( "Halo, Capybara!" )',
          'print( \'Halo, Capybara!\' )',
        ],
      },
    },
  },
  {
    challenge: {
      lessonId: 'les-py-2',
      title: 'Latihan 2: Memeriksa Tipe Data Variabel',
      instructions: 'Fungsi bawaan Python apa yang digunakan untuk mengetahui jenis tipe data dari suatu variabel (misal variabel umur)?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'type()',
    },
    options: [],
    answer: {
      correctAnswer: 'type()',
      explanation: 'Fungsi type(objek) mengembalikan jenis tipe data dari objek yang diperiksa.',
      evaluationConfig: {
        acceptedAlternatives: ['type', 'type(umur)', 'type(variabel)'],
      },
    },
  },
  {
    challenge: {
      lessonId: 'les-py-3',
      title: 'Latihan 3: Mengubah Input String ke Bilangan Bulat',
      instructions: 'Saat menerima angka dari input("Masukkan umur: "), fungsi apa yang wajib digunakan untuk mengubah hasil string tersebut menjadi integer?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['int()', 'str()', 'number()', 'parse()'],
    answer: {
      correctAnswer: 'int()',
      explanation: 'Fungsi int() mengubah teks string yang berisi karakter angka menjadi tipe data integer.',
    },
  },
  {
    challenge: {
      lessonId: 'les-py-4',
      title: 'Latihan 4: Operator Pembagian Bulat (Floor Division)',
      instructions: 'Operator apa di Python yang digunakan untuk menghasilkan pembagian bulat ke bawah tanpa angka desimal (contoh: 10 // 3 menghasilkan 3)?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: '//',
    },
    options: [],
    answer: {
      correctAnswer: '//',
      explanation: 'Operator garis miring ganda (//) adalah floor division yang membulatkan hasil pembagian ke bilangan bulat di bawahnya.',
      evaluationConfig: { acceptedAlternatives: ['//'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-py-5',
      title: 'Latihan 5: Tanda Wajib di Akhir Kondisi Percabangan',
      instructions: 'Tanda baca apa yang wajib dituliskan di paling akhir baris pernyataan if, elif, atau else di Python?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: ':',
    },
    options: [],
    answer: {
      correctAnswer: ':',
      explanation: 'Tanda titik dua (:) memberi tahu Python bahwa baris berikutnya adalah blok kode yang harus berindentasi.',
      evaluationConfig: { acceptedAlternatives: ['titik dua', ':', 'colon'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-py-6',
      title: 'Latihan 6: Menghentikan Loop Lebih Awal',
      instructions: 'Kata kunci apa yang digunakan untuk langsung keluar dan menghentikan perulangan for atau while sebelum iterasinya habis?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['break', 'continue', 'stop', 'exit'],
    answer: {
      correctAnswer: 'break',
      explanation: 'Kata kunci break langsung menghentikan jalannya loop dan melanjutkan ke baris di luar perulangan.',
    },
  },
  {
    challenge: {
      lessonId: 'les-py-7',
      title: 'Latihan 7: Menambahkan Elemen ke Akhir List',
      instructions: 'Metode apa yang digunakan untuk memasukkan data baru ke urutan paling akhir dari sebuah list di Python?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['.append()', '.push()', '.add()', '.insert_last()'],
    answer: {
      correctAnswer: '.append()',
      explanation: 'Metode list.append(nilai) menambahkan elemen ke akhir list secara in-place.',
    },
  },
  {
    challenge: {
      lessonId: 'les-py-8',
      title: 'Latihan 8: Mendefinisikan Fungsi di Python',
      instructions: 'Kata kunci resmi apa yang digunakan untuk membuat atau mendeklarasikan fungsi baru di Python?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'def',
    },
    options: [],
    answer: {
      correctAnswer: 'def',
      explanation: 'def (singkatan dari define) adalah kata kunci resmi pembuatan fungsi dalam bahasa Python.',
      evaluationConfig: { acceptedAlternatives: ['def'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-py-9',
      title: 'Latihan 9: Penanganan Error di Python',
      instructions: 'Pasangan blok apa yang digunakan di Python untuk menangkap dan menangani potensi kesalahan error saat program berjalan?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['try dan except', 'try dan catch', 'check dan handle', 'begin dan rescue'],
    answer: {
      correctAnswer: 'try dan except',
      explanation: 'Python menggunakan kata kunci try dan except (bukan try-catch seperti JavaScript/Java).',
    },
  },
  {
    challenge: {
      lessonId: 'les-py-10',
      title: 'Latihan 10: Format String Modern (f-string)',
      instructions: 'Huruf apa yang diletakkan persis sebelum tanda kutip pembuka string untuk mengaktifkan fitur interpolasi f-string di Python 3?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'f',
    },
    options: [],
    answer: {
      correctAnswer: 'f',
      explanation: 'Huruf "f" atau "F" di depan string menandakan format string literal (f-string).',
      evaluationConfig: { acceptedAlternatives: ['f', 'F'] },
    },
  },
];

// Question Bank for Python Modules (8-10 questions per module, total 85+ questions!)
export const PYTHON_QUESTIONS: QuestionSeedItem[] = [
  // --- Modul 1: Pengenalan Python ---
  {
    id: 'q-py-1-1',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Pencipta Bahasa Python',
    prompt: 'Siapakah tokoh pembuat bahasa pemrograman Python yang merilisnya pertama kali pada tahun 1991?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['Guido van Rossum', 'Brendan Eich', 'James Gosling', 'Dennis Ritchie'],
    correctAnswer: 'Guido van Rossum',
    explanation: 'Guido van Rossum menciptakan Python di Belanda pada akhir 1980-an dan merilisnya pada 1991.',
  },
  {
    id: 'q-py-1-2',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Karakter Komentar di Python',
    prompt: 'Tanda baca apa yang digunakan untuk membuat komentar satu baris di Python?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: '#',
    explanation: 'Komentar di Python diawali dengan tanda pagar (#). Semua teks setelah # hingga akhir baris akan diabaikan oleh interpreter.',
    evaluationConfig: { acceptedAlternatives: ['#', 'tanda pagar', 'hash'] },
  },
  {
    id: 'q-py-1-3',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Sintaks print() di Python 3',
    prompt: 'Di Python 3, penulisan print "Halo" tanpa tanda kurung akan menghasilkan kesalahan SyntaxError.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Pada Python 3, print adalah sebuah fungsi, sehingga argumennya wajib diletakkan di dalam tanda kurung: print("Halo").',
  },
  {
    id: 'q-py-1-4',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Output print berganda',
    prompt: 'Apa output yang dihasilkan dari kode berikut: print("Capy", "Bara", sep="-")?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 4,
    options: [],
    correctAnswer: 'Capy-Bara',
    explanation: 'Parameter sep="-" mengatur karakter pemisah antar argumen dalam print, sehingga menghasilkan "Capy-Bara".',
    evaluationConfig: { acceptedAlternatives: ['Capy-Bara', '"Capy-Bara"'] },
  },
  {
    id: 'q-py-1-5',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Ekstensi File Python',
    prompt: 'Ekstensi file standar untuk menyimpan script kode pemrograman Python adalah...',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: ['.py', '.python', '.pt', '.js'],
    correctAnswer: '.py',
    explanation: 'File script Python disimpan dengan ekstensi .py (misalnya main.py atau script.py).',
  },
  {
    id: 'q-py-1-6',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Titik Koma Wajib?',
    prompt: 'Python mewajibkan tanda titik koma (;) di akhir setiap baris instruksi kode seperti pada bahasa C atau Java.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Salah',
    explanation: 'Salah! Python menggunakan pergantian baris (newline) sebagai pemisah instruksi dan tidak mewajibkan titik koma di akhir baris.',
  },
  {
    id: 'q-py-1-7',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Temukan Kesalahan Sintaks Komentar',
    prompt: 'Manakah baris berikut yang BUKAN komentar yang valid di Python?',
    type: 'FIND_ERROR',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 7,
    options: [
      '// Ini komentar untuk fungsi',
      '# Ini komentar satu baris',
      '# Hitung total belanja',
      '# Selesai',
    ],
    correctAnswer: '// Ini komentar untuk fungsi',
    explanation: 'Tanda // digunakan untuk pembagian bulat (floor division) dalam matematika Python, bukan untuk komentar.',
  },
  {
    id: 'q-py-1-8',
    moduleId: 'mod-py-1',
    lessonId: 'les-py-1',
    title: 'Mencetak Angka Matematika',
    prompt: 'Apa output dari perintah: print(4 + 3 * 2)?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 8,
    options: [],
    correctAnswer: '10',
    explanation: 'Python menerapkan urutan operasi matematika standar (perkalian 3 * 2 = 6 didahulukan, baru dijumlah 4 + 6 = 10).',
    evaluationConfig: { acceptedAlternatives: ['10'] },
  },

  // --- Modul 2: Variabel dan Tipe Data ---
  {
    id: 'q-py-2-1',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Aturan Penamaan Variabel',
    prompt: 'Manakah nama variabel di bawah ini yang TIDAK valid di Python?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['2nama_siswa', 'nama_siswa_2', '_total_nilai', 'hargaBarang'],
    correctAnswer: '2nama_siswa',
    explanation: 'Nama variabel di Python tidak boleh diawali dengan angka.',
  },
  {
    id: 'q-py-2-2',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Huruf Kapital Nilai Boolean',
    prompt: 'Penulisan nilai boolean yang benar di Python adalah true (huruf kecil semua).',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Salah',
    explanation: 'Salah! Nilai boolean di Python harus diawali dengan huruf kapital: True dan False.',
  },
  {
    id: 'q-py-2-3',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Hasil type(3.14)',
    prompt: 'Apa tipe data yang dikembalikan oleh fungsi type(3.14)?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: ['float', 'int', 'decimal', 'double'],
    correctAnswer: 'float',
    explanation: 'Bilangan dengan angka desimal di Python memiliki tipe data float (floating point).',
  },
  {
    id: 'q-py-2-4',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Type Casting int("25")',
    prompt: 'Apa hasil dan tipe dari ekspresi int("25") + 5?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: [],
    correctAnswer: '30',
    explanation: 'int("25") mengonversi teks string "25" menjadi integer 25, lalu 25 + 5 menghasilkan 30.',
    evaluationConfig: { acceptedAlternatives: ['30'] },
  },
  {
    id: 'q-py-2-5',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Case Sensitive Variabel',
    prompt: 'Di Python, variabel bernama nama dan Nama dianggap sebagai dua variabel yang berbeda.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Python bersifat case-sensitive (membedakan huruf besar dan huruf kecil pada nama pengenal).',
  },
  {
    id: 'q-py-2-6',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Konversi Angka ke String',
    prompt: 'Fungsi bawaan apa yang digunakan untuk mengonversi angka 50 menjadi teks string "50"?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: [],
    correctAnswer: 'str()',
    explanation: 'Fungsi str() mengonversi objek apapun menjadi representasi string.',
    evaluationConfig: { acceptedAlternatives: ['str', 'str()', 'str(50)'] },
  },
  {
    id: 'q-py-2-7',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Deteksi Kesalahan TypeError',
    prompt: 'Baris kode manakah yang akan menghasilkan TypeError jika dijalankan?',
    type: 'FIND_ERROR',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 7,
    options: [
      '"Umur: " + 20',
      '"Umur: " + str(20)',
      '"Umur: " + "20"',
      'print("Umur:", 20)',
    ],
    correctAnswer: '"Umur: " + 20',
    explanation: 'Python tidak mengizinkan operasi penjumlahan (+) antara string dan integer secara implisit.',
  },
  {
    id: 'q-py-2-8',
    moduleId: 'mod-py-2',
    lessonId: 'les-py-2',
    title: 'Gaya Penamaan Python PEP 8',
    prompt: 'Gaya penamaan konvensi resmi Python (PEP 8) untuk variabel menggunakan format...',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 8,
    options: [
      'snake_case (semua huruf kecil dipisah garis bawah)',
      'camelCase (huruf awal kata berikutnya besar)',
      'PascalCase (setiap awal kata huruf besar)',
      'kebab-case (dipisah tanda minus)',
    ],
    correctAnswer: 'snake_case (semua huruf kecil dipisah garis bawah)',
    explanation: 'PEP 8 merekomendasikan gaya snake_case untuk nama fungsi dan variabel (contoh: total_harga, nama_depan).',
  },

  // --- Modul 3: Input, Output, dan Konversi Data ---
  {
    id: 'q-py-3-1',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Tipe Data Kembalian input()',
    prompt: 'Apa tipe data default yang selalu dikembalikan oleh fungsi input() di Python 3?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['str (string)', 'int (integer)', 'float', 'bool'],
    correctAnswer: 'str (string)',
    explanation: 'Fungsi input() selalu membaca masukan keyboard pengguna sebagai teks bertipe string (str).',
  },
  {
    id: 'q-py-3-2',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Interpolasi f-string',
    prompt: 'Jika nama = "Kiko" dan skor = 100, apa output dari print(f"{nama}: {skor} poin")?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'Kiko: 100 poin',
    explanation: 'f-string mengganti ekspresi {nama} dengan nilai variabel nama ("Kiko") dan {skor} dengan 100.',
    evaluationConfig: { acceptedAlternatives: ['Kiko: 100 poin', '"Kiko: 100 poin"'] },
  },
  {
    id: 'q-py-3-3',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Konversi Input Desimal',
    prompt: 'Fungsi apa yang tepat untuk mengubah input teks "3.75" menjadi angka desimal berkoma?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: [],
    correctAnswer: 'float()',
    explanation: 'Fungsi float() mengonversi teks string angka desimal menjadi tipe bilangan float.',
    evaluationConfig: { acceptedAlternatives: ['float', 'float()'] },
  },
  {
    id: 'q-py-3-4',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Penggabungan Teks Tanpa Konversi',
    prompt: 'Jika variabel a = input() dan pengguna mengetik 5, lalu b = input() dan pengguna mengetik 5, apa hasil dari print(a + b)?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 4,
    options: [],
    correctAnswer: '55',
    explanation: 'Karena input() menghasilkan string, "5" + "5" adalah penggabungan teks (concatenation) yang menghasilkan "55", bukan 10.',
    evaluationConfig: { acceptedAlternatives: ['55', '"55"'] },
  },
  {
    id: 'q-py-3-5',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Argumen Prompt pada input()',
    prompt: 'Teks instruksi di dalam input("Masukkan namamu: ") akan ditampilkan ke layar sebelum pengguna mengetik.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! String argumen di dalam input() berfungsi sebagai teks prompt bagi pengguna.',
  },
  {
    id: 'q-py-3-6',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Format Presisi Angka f-string',
    prompt: 'Dalam f-string, format spesifik apa yang digunakan untuk menampilkan angka float dengan tepat 2 angka di belakang koma (contoh: 3.14159 jadi 3.14)?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 6,
    options: [':.2f', ':.2d', ':round(2)', ':format(2)'],
    correctAnswer: ':.2f',
    explanation: 'Spesifikasi format :.2f di dalam {nilai:.2f} membatasi tampilan desimal hingga 2 angka di belakang koma.',
  },
  {
    id: 'q-py-3-7',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Simbol f-string yang Hilang',
    prompt: 'Perhatikan kode berikut: pesan = "Halo {nama}, saldo: {koin}". Mengapa variabel tidak terganti nilainya?',
    type: 'FIND_ERROR',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 7,
    options: [
      'Lupa menambahkan awalan huruf "f" di depan tanda kutip string',
      'Kurung kurawal {} tidak didukung di Python',
      'Nama variabel di dalam string harus memakai tanda kutip',
      'Harus menggunakan tanda tambah (+)',
    ],
    correctAnswer: 'Lupa menambahkan awalan huruf "f" di depan tanda kutip string',
    explanation: 'Tanpa awalan "f" (misal: f"Halo {nama}"), string akan diperlakukan sebagai teks biasa.',
  },
  {
    id: 'q-py-3-8',
    moduleId: 'mod-py-3',
    lessonId: 'les-py-3',
    title: 'Parameter end pada print()',
    prompt: 'Secara bawaan, setiap panggilan print() akan mencetak karakter baris baru (\\n) di akhir teksnya.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 8,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Default parameter print adalah end="\\n". Kita bisa mengubahnya dengan end=" " jika tidak ingin berganti baris.',
  },

  // --- Modul 4: Operator Python ---
  {
    id: 'q-py-4-1',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Operator Modulus (Sisa Bagi)',
    prompt: 'Apa output dari operasi: print(17 % 5)?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [],
    correctAnswer: '2',
    explanation: '17 dibagi 5 adalah 3 dengan sisa 2 (karena 5 * 3 = 15, dan 17 - 15 = 2). Operator % mengambil sisa bagi.',
    evaluationConfig: { acceptedAlternatives: ['2'] },
  },
  {
    id: 'q-py-4-2',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Operator Pangkat (Eksponensial)',
    prompt: 'Operator matematika apa yang digunakan di Python untuk menghitung perpangkatan (misal 3 pangkat 3 = 27)?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: '**',
    explanation: 'Tanda bintang ganda (**) adalah operator eksponen/pangkat di Python (contoh 3 ** 3 = 27).',
    evaluationConfig: { acceptedAlternatives: ['**'] },
  },
  {
    id: 'q-py-4-3',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Logika and',
    prompt: 'Kapan ekspresi (A and B) menghasilkan nilai True?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: [
      'Hanya jika kedua kondisi A dan B sama-sama True',
      'Jika salah satu kondisi A atau B bernilai True',
      'Hanya jika kondisi A bernilai False',
      'Selalu bernilai True jika tidak kosong',
    ],
    correctAnswer: 'Hanya jika kedua kondisi A dan B sama-sama True',
    explanation: 'Operator logika and mensyaratkan kedua operand bernilai True agar hasilnya True.',
  },
  {
    id: 'q-py-4-4',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Operator Keanggotaan in',
    prompt: 'Apa output dari: print("a" in "Capybara")?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: [],
    correctAnswer: 'True',
    explanation: 'Karakter "a" ada di dalam kata "Capybara", sehingga operator in mengembalikan True.',
    evaluationConfig: { acceptedAlternatives: ['True'] },
  },
  {
    id: 'q-py-4-5',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Perbedaan = dan ==',
    prompt: 'Operator = digunakan untuk penugasan (assign) nilai, sedangkan == digunakan untuk menguji kesetaraan nilai.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! x = 10 menyimpan nilai 10 ke variabel x, sedangkan x == 10 membandingkan apakah nilai x bernilai 10.',
  },
  {
    id: 'q-py-4-6',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Operator Penugasan Singkat +=',
    prompt: 'Jika skor = 10, lalu dieksekusi skor += 5, berapa nilai skor sekarang?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: [],
    correctAnswer: '15',
    explanation: 'skor += 5 adalah bentuk ringkas dari skor = skor + 5 (10 + 5 = 15).',
    evaluationConfig: { acceptedAlternatives: ['15'] },
  },
  {
    id: 'q-py-4-7',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Operator Pembagian Biasa / Menghasilkan Float',
    prompt: 'Operasi pembagian biasa 10 / 2 di Python menghasilkan nilai bertipe float (5.0), bukan integer (5).',
    type: 'TRUE_FALSE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 7,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Di Python 3, operator / selalu mengembalikan tipe data float.',
  },
  {
    id: 'q-py-4-8',
    moduleId: 'mod-py-4',
    lessonId: 'les-py-4',
    title: 'Operator Logika not',
    prompt: 'Apa output dari: print(not (5 > 2))?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 8,
    options: [],
    correctAnswer: 'False',
    explanation: '5 > 2 adalah True, maka not True adalah False.',
    evaluationConfig: { acceptedAlternatives: ['False'] },
  },

  // --- Modul 5: Percabangan (If, Elif, Else) ---
  {
    id: 'q-py-5-1',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'Urutan Pernyataan Percabangan',
    prompt: 'Manakah urutan struktur percabangan yang benar di Python?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'if, dilanjutkan elif (opsional), lalu else (opsional)',
      'else, dilanjutkan if, lalu elif',
      'elif selalu harus ditulis sebelum if',
      'if dan else wajib ditulis berpasangan tanpa pengecualian',
    ],
    correctAnswer: 'if, dilanjutkan elif (opsional), lalu else (opsional)',
    explanation: 'Percabangan selalu diawali if, bisa diikuti nol atau lebih elif, dan diakhiri maksimal satu else.',
  },
  {
    id: 'q-py-5-2',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'IndentationError Penyebab',
    prompt: 'Apa penyebab paling umum terjadinya pesan kesalahan IndentationError di Python?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [
      'Jumlah spasi di awal baris blok kode tidak rata atau tidak ada indentasi setelah titik dua',
      'Lupa menuliskan tanda titik koma di akhir baris',
      'Variabel ditulis dengan huruf kecil',
      'Menggunakan tanda kurung siku alih-alih kurung biasa',
    ],
    correctAnswer: 'Jumlah spasi di awal baris blok kode tidak rata atau tidak ada indentasi setelah titik dua',
    explanation: 'Python mengandalkan spasi indentasi untuk membaca hierarki blok. Jika tidak rapi, muncul IndentationError.',
  },
  {
    id: 'q-py-5-3',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'Prediksi Output if-elif',
    prompt: 'Perhatikan: skor = 75. if skor >= 80: print("A") elif skor >= 70: print("B") else: print("C"). Apa yang dicetak?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: [],
    correctAnswer: 'B',
    explanation: '75 tidak >= 80 (A dilewati), tapi 75 >= 70 bernilai True, sehingga "B" dicetak.',
    evaluationConfig: { acceptedAlternatives: ['B', '"B"'] },
  },
  {
    id: 'q-py-5-4',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'Kondisi Percabangan Bersarang',
    prompt: 'Sebuah blok if boleh diletakkan di dalam blok if lainnya (dikenal sebagai nested if).',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Percabangan bersarang (nested if) adalah fitur standar yang sah di Python dengan menambah tingkatan indentasi.',
  },
  {
    id: 'q-py-5-5',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'Kata Kunci pass',
    prompt: 'Kata kunci apa yang digunakan sebagai placeholder kosong agar Python tidak melempar IndentationError saat kita belum menulis isi blok if?',
    type: 'FILL_IN_BLANK',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 5,
    options: [],
    correctAnswer: 'pass',
    explanation: 'Pernyataan pass adalah instruksi null yang tidak melakukan apapun, berguna sebagai placeholder blok kode.',
    evaluationConfig: { acceptedAlternatives: ['pass'] },
  },
  {
    id: 'q-py-5-6',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'Kombinasi Kondisi dengan or',
    prompt: 'Jika hari = "Minggu", ekspresi (hari == "Sabtu" or hari == "Minggu") bernilai True.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Operator or bernilai True jika salah satu syarat terpenuhi (hari == "Minggu" adalah True).',
  },
  {
    id: 'q-py-5-7',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'Temukan Kesalahan Titik Dua',
    prompt: 'Baris manakah yang memiliki kesalahan sintaksis Python?',
    type: 'FIND_ERROR',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 7,
    options: [
      'if nilai > 50',
      'if nilai > 50:',
      'elif nilai == 50:',
      'else:',
    ],
    correctAnswer: 'if nilai > 50',
    explanation: 'Baris tersebut kurang tanda titik dua (:) di akhir pernyataan if.',
  },
  {
    id: 'q-py-5-8',
    moduleId: 'mod-py-5',
    lessonId: 'les-py-5',
    title: 'Ternary Operator di Python',
    prompt: 'Penulisan conditional expression (ternary) yang benar di Python adalah: status = "Lulus" if nilai >= 70 else "Gagal".',
    type: 'TRUE_FALSE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 8,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Format ternary di Python adalah: nilai_jika_true if kondisi else nilai_jika_false.',
  },

  // --- Modul 6: Perulangan (For dan While) ---
  {
    id: 'q-py-6-1',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Output range(3)',
    prompt: 'Urutan angka apa yang dihasilkan oleh range(3)?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['0, 1, 2', '1, 2, 3', '0, 1, 2, 3', '1, 2'],
    correctAnswer: '0, 1, 2',
    explanation: 'range(n) menghasilkan deret dari 0 hingga n - 1 (batas atas tidak diikutsertakan).',
  },
  {
    id: 'q-py-6-2',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Perbedaan break dan continue',
    prompt: 'Kata kunci continue melompati sisa instruksi di iterasi saat ini dan langsung berpindah ke putaran loop berikutnya.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! continue melompati sisa langkah pada putaran sekarang, sedangkan break menghentikan seluruh perulangan.',
  },
  {
    id: 'q-py-6-3',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Menghitung Iterasi Loop',
    prompt: 'Berapa kali kata "Halo" dicetak dari kode: for i in range(1, 4): print("Halo")?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: [],
    correctAnswer: '3',
    explanation: 'range(1, 4) menghasilkan angka 1, 2, 3 (total 3 iterasi).',
    evaluationConfig: { acceptedAlternatives: ['3', '3 kali'] },
  },
  {
    id: 'q-py-6-4',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Mencegah Infinite Loop pada while',
    prompt: 'Perulangan while True yang tidak memiliki pernyataan break akan berjalan selamanya dan membekukan program.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Kondisi True tidak pernah menjadi False dengan sendirinya, sehingga butuh perintah break untuk berhenti.',
  },
  {
    id: 'q-py-6-5',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Langkah Step pada range()',
    prompt: 'Apa output dari list(range(0, 10, 2))?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 5,
    options: [
      '[0, 2, 4, 6, 8]',
      '[0, 2, 4, 6, 8, 10]',
      '[2, 4, 6, 8, 10]',
      '[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]',
    ],
    correctAnswer: '[0, 2, 4, 6, 8]',
    explanation: 'range(0, 10, 2) melompat tiap 2 angka dan berhenti sebelum mencapai 10.',
  },
  {
    id: 'q-py-6-6',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Iterasi Huruf dalam String',
    prompt: 'Perulangan for di Python dapat mengiterasi setiap karakter di dalam sebuah string secara langsung.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! for huruf in "KODING": akan mengulang huruf K, O, D, I, N, G satu demi satu.',
  },
  {
    id: 'q-py-6-7',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Blok else pada Perulangan',
    prompt: 'Python mendukung penulisan blok else setelah perulangan for atau while yang akan dieksekusi jika loop selesai secara normal (tanpa break).',
    type: 'TRUE_FALSE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 7,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! for-else dan while-else adalah fitur unik Python di mana blok else dieksekusi saat loop tuntas tanpa terkena break.',
  },
  {
    id: 'q-py-6-8',
    moduleId: 'mod-py-6',
    lessonId: 'les-py-6',
    title: 'Akumulasi Total dengan Loop',
    prompt: 'Jika total = 0, dan dijalankan for x in [10, 20, 30]: total += x, berapa nilai akhir total?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 8,
    options: [],
    correctAnswer: '60',
    explanation: '10 + 20 + 30 = 60.',
    evaluationConfig: { acceptedAlternatives: ['60'] },
  },

  // --- Modul 7: Struktur Data Dasar (List, Tuple, Dictionary) ---
  {
    id: 'q-py-7-1',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'Indeks Negatif pada List',
    prompt: 'Jika data = [10, 20, 30, 40], apa nilai yang dihasilkan dari ekspresi data[-1]?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [],
    correctAnswer: '40',
    explanation: 'Indeks -1 selalu merujuk pada elemen paling akhir dalam list atau urutan Python.',
    evaluationConfig: { acceptedAlternatives: ['40'] },
  },
  {
    id: 'q-py-7-2',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'Imutabilitas Tuple',
    prompt: 'Elemen di dalam Tuple () dapat diubah atau ditimpa nilainya setelah dibuat sama seperti List [].',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Salah',
    explanation: 'Salah! Tuple bersifat immutable (isinya tidak dapat diubah, ditambah, atau dihapus setelah didefinisikan).',
  },
  {
    id: 'q-py-7-3',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'Metode Dictionary .keys() dan .values()',
    prompt: 'Metode dictionary apa yang digunakan untuk mengiterasi pasangan kunci dan nilainya sekaligus dalam for loop?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 3,
    options: ['.items()', '.entries()', '.pairs()', '.all()'],
    correctAnswer: '.items()',
    explanation: 'kamus.items() mengembalikan pasangan (key, value) yang bisa di-unpack: for k, v in kamus.items():',
  },
  {
    id: 'q-py-7-4',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'Fungsi Menghitung Jumlah Elemen',
    prompt: 'Fungsi bawaan Python apa yang digunakan untuk mengetahui jumlah total elemen di dalam sebuah List atau Dictionary?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: [],
    correctAnswer: 'len()',
    explanation: 'Fungsi len(koleksi) mengembalikan banyak elemen (length).',
    evaluationConfig: { acceptedAlternatives: ['len', 'len()'] },
  },
  {
    id: 'q-py-7-5',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'Menghapus Elemen Terakhir List',
    prompt: 'Metode apa yang menghapus dan mengembalikan elemen paling belakang dari sebuah list?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: ['.pop()', '.delete()', '.remove_last()', '.shift()'],
    correctAnswer: '.pop()',
    explanation: 'list.pop() menghapus dan mengembalikan elemen terakhir (atau elemen di indeks tertentu jika diberi argumen).',
  },
  {
    id: 'q-py-7-6',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'Set dan Duplikasi Data',
    prompt: 'Struktur data Set di Python secara otomatis menolak dan membuang elemen data yang duplikat.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Set adalah himpunan elemen unik tanpa urutan. {1, 1, 2} otomatis disimpan sebagai {1, 2}.',
  },
  {
    id: 'q-py-7-7',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'Akses Dictionary yang Aman',
    prompt: 'Apa keunggulan menggunakan kamus.get("kunci") dibandingkan kamus["kunci"]?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 7,
    options: [
      '.get() tidak memicu KeyError jika kuncinya tidak ditemukan, melainkan mengembalikan None atau nilai default',
      '.get() otomatis membuat kunci baru di dalam dictionary',
      '.get() membuat dictionary menjadi tidak bisa diedit',
      '.get() hanya bisa membaca tipe data angka',
    ],
    correctAnswer: '.get() tidak memicu KeyError jika kuncinya tidak ditemukan, melainkan mengembalikan None atau nilai default',
    explanation: 'Menggunakan .get() mencegah program crash dari KeyError jika key belum ada.',
  },
  {
    id: 'q-py-7-8',
    moduleId: 'mod-py-7',
    lessonId: 'les-py-7',
    title: 'List Slicing [1:3]',
    prompt: 'Jika data = ["a", "b", "c", "d"], apa output dari print(data[1:3])?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 8,
    options: [],
    correctAnswer: "['b', 'c']",
    explanation: 'Slicing data[1:3] mengambil elemen dari indeks 1 sampai sebelum indeks 3 (yaitu indeks 1 dan 2).',
    evaluationConfig: { acceptedAlternatives: ["['b', 'c']", '["b", "c"]'] },
  },

  // --- Modul 8: Fungsi (Functions) ---
  {
    id: 'q-py-8-1',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Kata Kunci Pengembalian Nilai',
    prompt: 'Kata kunci apa yang digunakan di dalam fungsi untuk mengirimkan kembali hasil komputasi ke baris pemanggilnya?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [],
    correctAnswer: 'return',
    explanation: 'Kata kunci return mengakhiri eksekusi fungsi dan mengembalikan nilai ke pemanggil.',
    evaluationConfig: { acceptedAlternatives: ['return'] },
  },
  {
    id: 'q-py-8-2',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Nilai Default Parameter',
    prompt: 'Perhatikan fungsi: def sapa(nama="Sahabat"): return f"Halo {nama}". Apa output dari print(sapa())?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'Halo Sahabat',
    explanation: 'Karena tidak ada argumen yang dikirim saat pemanggilan, fungsi menggunakan nilai default nama="Sahabat".',
    evaluationConfig: { acceptedAlternatives: ['Halo Sahabat', '"Halo Sahabat"'] },
  },
  {
    id: 'q-py-8-3',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Fungsi Tanpa return Mengembalikan Apa?',
    prompt: 'Jika sebuah fungsi Python selesai dieksekusi tanpa menemukan kata kunci return, nilai apa yang dikembalikan secara implisit?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 3,
    options: ['None', '0', 'False', 'undefined'],
    correctAnswer: 'None',
    explanation: 'Fungsi di Python yang tidak memiliki return eksplisit secara otomatis mengembalikan nilai None.',
  },
  {
    id: 'q-py-8-4',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Scope Variabel Lokal',
    prompt: 'Variabel yang dibuat di dalam sebuah fungsi tidak dapat diakses langsung dari luar fungsi tersebut (bersifat lokal).',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Variabel yang didefinisikan di dalam fungsi memiliki local scope dan terhapus dari memori saat fungsi selesai.',
  },
  {
    id: 'q-py-8-5',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Keyword Arguments (Argumen Bernama)',
    prompt: 'Saat memanggil fungsi, kita dapat menyebutkan nama parameternya secara eksplisit, contoh: luas(lebar=5, panjang=10).',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Fitur keyword arguments memungkinkan pengiriman argumen tanpa terikat urutan posisi.',
  },
  {
    id: 'q-py-8-6',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Mengembalikan Banyak Nilai Sekaligus',
    prompt: 'Python mendukung pengembalian beberapa nilai sekaligus dari satu fungsi (yang sebenarnya dikemas sebagai Tuple).',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Menulis return x, y akan mengembalikan tuple (x, y) yang bisa langsung di-unpack oleh pemanggil.',
  },
  {
    id: 'q-py-8-7',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Prinsip DRY (Don\'t Repeat Yourself)',
    prompt: 'Apa manfaat utama memecah program besar menjadi fungsi-fungsi kecil?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 7,
    options: [
      'Menghindari duplikasi kode, mempermudah pengujian, dan membuat kode lebih modular',
      'Membuat program berjalan seribu kali lebih cepat',
      'Mengurangi kebutuhan memori komputer hingga nol',
      'Menghilangkan keharusan menggunakan tipe data',
    ],
    correctAnswer: 'Menghindari duplikasi kode, mempermudah pengujian, dan membuat kode lebih modular',
    explanation: 'Fungsi meningkatkan keterbacaan, memudahkan pemeliharaan kode (maintainability), dan menerapkan prinsip DRY.',
  },
  {
    id: 'q-py-8-8',
    moduleId: 'mod-py-8',
    lessonId: 'les-py-8',
    title: 'Prediksi Output Fungsi Rekursif Sederhana',
    prompt: 'Jika def f(n): return 1 if n <= 1 else n * f(n - 1). Berapa nilai f(3)?',
    type: 'PREDICT_OUTPUT',
    difficulty: 'HARD',
    points: 10,
    orderIndex: 8,
    options: [],
    correctAnswer: '6',
    explanation: 'f(3) menghitung 3 * f(2) = 3 * (2 * f(1)) = 3 * 2 * 1 = 6 (perhitungan faktorial 3!).',
    evaluationConfig: { acceptedAlternatives: ['6'] },
  },

  // --- Modul 9: String, Modul, dan Penanganan Error ---
  {
    id: 'q-py-9-1',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Metode String Pembersih Spasi',
    prompt: 'Metode string apa yang digunakan untuk membuang spasi kosong di awal dan di akhir teks?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [],
    correctAnswer: '.strip()',
    explanation: 'teks.strip() menghapus karakter whitespace di kedua ujung string.',
    evaluationConfig: { acceptedAlternatives: ['strip()', 'strip', '.strip()', '.strip'] },
  },
  {
    id: 'q-py-9-2',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Modul Angka Acak',
    prompt: 'Modul bawaan apa yang diimpor untuk menghasilkan angka acak dengan fungsi randint()?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'random',
    explanation: 'Modul random menyediakan fungsi pengacakan seperti random.randint(a, b) dan random.choice(list).',
    evaluationConfig: { acceptedAlternatives: ['random', 'modul random', 'import random'] },
  },
  {
    id: 'q-py-9-3',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Error Pembagian dengan Nol',
    prompt: 'Apa nama tipe error yang muncul jika program mencoba membagi angka dengan nol (misal: 10 / 0)?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: ['ZeroDivisionError', 'NullDivisionException', 'ArithmeticCrash', 'MathError'],
    correctAnswer: 'ZeroDivisionError',
    explanation: 'ZeroDivisionError dilemparkan oleh Python saat angka dibagi dengan nol.',
  },
  {
    id: 'q-py-9-4',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Menangkap Error Spesifik',
    prompt: 'Kita dapat menangkap jenis error tertentu dengan menulis except ValueError: agar error lain tidak tertelan tanpa sengaja.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Best practice di Python adalah menangkap exception yang spesifik alih-alih bare except:.',
  },
  {
    id: 'q-py-9-5',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Metode String .split()',
    prompt: 'Apa hasil yang dikembalikan oleh "apel jeruk mangga".split()?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: [
      "Sebuah list: ['apel', 'jeruk', 'mangga']",
      "Sebuah string: 'apel, jeruk, mangga'",
      "Sebuah tuple: ('apel', 'jeruk', 'mangga')",
      'Angka 3',
    ],
    correctAnswer: "Sebuah list: ['apel', 'jeruk', 'mangga']",
    explanation: '.split() memecah string berdasarkan spasi dan mengembalikan hasilnya dalam bentuk List.',
  },
  {
    id: 'q-py-9-6',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Blok finally pada try-except',
    prompt: 'Blok finally pada struktur try-except akan selalu dieksekusi baik terjadi error maupun tidak.',
    type: 'TRUE_FALSE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 6,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Blok finally selalu dijalankan di akhir, sangat berguna untuk pembersihan sumber daya (cleanup).',
  },
  {
    id: 'q-py-9-7',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Mengimpor Fungsi Spesifik',
    prompt: 'Sintaks mana yang benar untuk hanya mengimpor fungsi sqrt dari modul math?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 7,
    options: [
      'from math import sqrt',
      'import sqrt from math',
      'using math.sqrt',
      'include math(sqrt)',
    ],
    correctAnswer: 'from math import sqrt',
    explanation: 'Sintaks Python yang tepat adalah from nama_modul import nama_fungsi.',
  },
  {
    id: 'q-py-9-8',
    moduleId: 'mod-py-9',
    lessonId: 'les-py-9',
    title: 'Membaca Pesan Traceback',
    prompt: 'Di Python, baris terakhir pada pesan traceback error biasanya menyebutkan nama error dan penjelasan singkat penyebabnya.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 8,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Membaca baris paling bawah dari traceback adalah cara tercepat mengetahui penyebab error.',
  },

  // --- Modul 10: Proyek Akhir Python Dasar ---
  {
    id: 'q-py-10-1',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Penanganan Validasi Input Pengguna',
    prompt: 'Mengapa aplikasi terminal wajib menyertakan validasi masukan saat menerima data dari pengguna?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Mencegah program crash akibat konversi tipe data yang salah atau masukan di luar rentang',
      'Agar kode terlihat lebih panjang',
      'Supaya pengguna tidak bisa keluar dari aplikasi',
      'Karena diwajibkan oleh sistem operasi',
    ],
    correctAnswer: 'Mencegah program crash akibat konversi tipe data yang salah atau masukan di luar rentang',
    explanation: 'Validasi input memastikan aplikasi tetap stabil dan aman saat pengguna mengetik nilai tak terduga.',
  },
  {
    id: 'q-py-10-2',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Logika Game Tebak Angka',
    prompt: 'Dalam permainan tebak angka, jika tebakan pemain lebih kecil dari angka rahasia, petunjuk yang harus diberikan adalah "Terlalu kecil!".',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Petunjuk "Terlalu kecil" membantu pemain mempersempit tebakan berikutnya ke angka yang lebih tinggi.',
  },
  {
    id: 'q-py-10-3',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Menghitung Total Pengeluaran dengan sum()',
    prompt: 'Jika kita memiliki list biaya = [15000, 20000, 35000], fungsi bawaan apa yang tercepat untuk menjumlahkan semua angka tersebut?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: [],
    correctAnswer: 'sum()',
    explanation: 'Fungsi sum(list_angka) menjumlahkan seluruh elemen numerik secara langsung.',
    evaluationConfig: { acceptedAlternatives: ['sum', 'sum()', 'sum(biaya)'] },
  },
  {
    id: 'q-py-10-4',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Pola Menu Terminal Berulang',
    prompt: 'Struktur kontrol apa yang umum digunakan untuk menjaga menu aplikasi terminal tetap terbuka hingga pengguna memilih opsi "Keluar"?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 4,
    options: [
      'while loop (misal while running: atau while True:)',
      'for loop 100 kali',
      'Percabangan if-else tunggal',
      'Fungsi rekursif tanpa henti',
    ],
    correctAnswer: 'while loop (misal while running: atau while True:)',
    explanation: 'Loop while adalah standar pembuatan antarmuka berbasis teks (CLI) yang terus menyajikan menu sampai pengguna memilih opsi keluar.',
  },
  {
    id: 'q-py-10-5',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Kalkulator dan Pembagian Nol',
    prompt: 'Sebuah fungsi kalkulator yang andal harus mengecek apakah pembagi == 0 sebelum melakukan operasi pembagian.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 5,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Pengecekan kondisi if b == 0: mencegah terjadinya ZeroDivisionError.',
  },
  {
    id: 'q-py-10-6',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Pemisahan Tanggung Jawab Kode',
    prompt: 'Membuat fungsi terpisah untuk perhitungan matematika dan fungsi terpisah untuk menampilkan output adalah praktik pemrograman yang baik.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 6,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Prinsip Separation of Concerns (pemisahan tanggung jawab) membuat kode lebih bersih, mudah dibaca, dan mudah diuji.',
  },
  {
    id: 'q-py-10-7',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Menyimpan Catatan dengan List of Dictionaries',
    prompt: 'Format data apa yang cocok untuk menyimpan daftar transaksi belanja di memori, di mana setiap item memiliki "keterangan" dan "jumlah"?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 7,
    options: [
      'List berisi Dictionary, contoh: [{"item": "Buku", "harga": 25000}]',
      'Satu string panjang yang dipisah spasi',
      'Satu integer tunggal',
      'Boolean True/False',
    ],
    correctAnswer: 'List berisi Dictionary, contoh: [{"item": "Buku", "harga": 25000}]',
    explanation: 'List of Dictionaries adalah struktur data yang sangat fleksibel dan terstruktur untuk merepresentasikan kumpulan rekaman data.',
  },
  {
    id: 'q-py-10-8',
    moduleId: 'mod-py-10',
    lessonId: 'les-py-10',
    title: 'Kesiapan Portofolio Koding',
    prompt: 'Setelah menuntaskan 10 modul Python Dasar, kamu kini memahami pondasi logika koding yang dapat diterapkan di berbagai bidang teknologi web dan data.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 8,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Logika pemrograman, tipe data, perulangan, dan fungsi adalah pondasi universal yang sangat berharga!',
  },
];
