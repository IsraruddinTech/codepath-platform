export interface PlaygroundTopicExample {
  id: string;
  topic: string;
  title: string;
  description: string;
  code: string;
}

export interface PlaygroundChallengePublic {
  id: string;
  title: string;
  topic: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  points: number;
  coinReward: number;
  instructions: string;
  concepts: string[];
  starterCode: string;
  expectedOutputExample?: string;
  hints: string[];
  orderIndex: number;
  testCases: Array<{
    description: string;
    testCall: string;
    expectedDisplay: string;
  }>;
}

export const PLAYGROUND_TOPIC_EXAMPLES: PlaygroundTopicExample[] = [
  {
    id: 'ex-var',
    topic: 'Variabel & Deklarasi',
    title: 'Perbedaan let dan const',
    description: 'Memahami kapan menggunakan let (bisa diubah) dan const (nilai tetap).',
    code: `// 1. Variabel 'let' bisa diubah nilainya (reassign)
let skor = 100;
console.log("Skor awal:", skor);

skor = skor + 50;
console.log("Skor setelah bonus:", skor);

// 2. Variabel 'const' nilainya tidak dapat diubah
const namaSekolah = "CodePath Academy";
console.log("Sekolah:", namaSekolah);

// Template literals (string interpolation)
console.log(\`Selamat belajar di \${namaSekolah}! Skor kamu sekarang: \${skor}\`);`,
  },
  {
    id: 'ex-types',
    topic: 'Tipe Data',
    title: 'Eksplorasi Tipe Data Primitif',
    description: 'Mengecek tipe data menggunakan operator typeof di JavaScript.',
    code: `const teks = "Halo Capybara";
const angka = 42;
const desimal = 3.14;
const isAktif = true;
const kosong = null;
let belumAda;

console.log("Nilai teks:", teks, "-> tipe:", typeof teks);
console.log("Nilai angka:", angka, "-> tipe:", typeof angka);
console.log("Nilai desimal:", desimal, "-> tipe:", typeof desimal);
console.log("Nilai boolean:", isAktif, "-> tipe:", typeof isAktif);
console.log("Nilai undefined:", belumAda, "-> tipe:", typeof belumAda);

// Array dan Object
const hobi = ["Membaca", "Ngoding", "Berenang"];
console.log("Array hobi:", hobi, "-> apakah Array?", Array.isArray(hobi));`,
  },
  {
    id: 'ex-operators',
    topic: 'Operator & Logika',
    title: 'Aritmetika, Perbandingan & Ternary',
    description: 'Operasi matematika dasar, perbandingan ketat (===), dan ternary operator.',
    code: `const a = 15;
const b = 4;

console.log("Penjumlahan:", a + b);
console.log("Pengurangan:", a - b);
console.log("Perkalian:", a * b);
console.log("Pembagian:", a / b);
console.log("Sisa Bagi (Modulus %):", a % b);

// Perbandingan ketat (===)
console.log("Apakah 5 === '5'?", 5 === "5"); // false (beda tipe)
console.log("Apakah 5 == '5'?", 5 == "5");   // true (tipe dikonversi)

// Ternary operator: kondisi ? nilaiJikaTrue : nilaiJikaFalse
const nilai = 80;
const statusKelulusan = nilai >= 75 ? "LULUS" : "REMIDI";
console.log(\`Nilai \${nilai}: \${statusKelulusan}\`);`,
  },
  {
    id: 'ex-conditionals',
    topic: 'Percabangan',
    title: 'Kondisi if...else if...else',
    description: 'Mengambil keputusan berdasarkan rentang nilai nilai siswa.',
    code: `function tentukanGrade(nilai) {
  if (nilai >= 90) {
    return "Grade A (Sangat Baik)";
  } else if (nilai >= 75) {
    return "Grade B (Baik)";
  } else if (nilai >= 60) {
    return "Grade C (Cukup)";
  } else {
    return "Grade D (Perlu Belajar Lebih Giat)";
  }
}

console.log("Nilai 95:", tentukanGrade(95));
console.log("Nilai 80:", tentukanGrade(80));
console.log("Nilai 65:", tentukanGrade(65));
console.log("Nilai 45:", tentukanGrade(45));`,
  },
  {
    id: 'ex-loops',
    topic: 'Perulangan',
    title: 'Perulangan for, while & for...of',
    description: 'Mengulang instruksi dengan mudah tanpa menulis baris yang sama berkali-kali.',
    code: `// 1. Loop for klasik
console.log("--- Loop For: Bilangan Genap 2 sampai 10 ---");
for (let i = 2; i <= 10; i += 2) {
  console.log("Angka:", i);
}

// 2. Loop for...of pada Array
const bahasa = ["JavaScript", "TypeScript", "Python", "HTML"];
console.log("--- Loop for...of Bahasa ---");
for (const item of bahasa) {
  console.log("Saya sedang belajar:", item);
}

// 3. Loop while
let countdown = 3;
console.log("--- Hitung Mundur ---");
while (countdown > 0) {
  console.log(\`\${countdown}...\`);
  countdown--;
}
console.log("Mulai ngoding!");`,
  },
  {
    id: 'ex-functions',
    topic: 'Fungsi',
    title: 'Deklarasi Fungsi & Arrow Function',
    description: 'Membuat potongan kode yang dapat dipakai berulang-ulang.',
    code: `// 1. Function declaration
function sapa(nama) {
  return \`Halo, \${nama}! Selamat datang di CodePath.\`;
}

// 2. Arrow function
const hitungDiskon = (harga, persenDiskon) => {
  const potongan = (harga * persenDiskon) / 100;
  return harga - potongan;
};

// 3. Arrow function ringkas (implicit return)
const kuadrat = (x) => x * x;

console.log(sapa("Budi"));
console.log("Harga setelah diskon 20%:", hitungDiskon(100000, 20));
console.log("Kuadrat dari 9 adalah:", kuadrat(9));`,
  },
  {
    id: 'ex-arrays',
    topic: 'Array & Koleksi Data',
    title: 'Metode Array: map, filter, reduce',
    description: 'Mengolah dan mentransformasi kumpulan data dengan metode modern.',
    code: `const nilaiUjian = [70, 85, 90, 65, 80, 55, 95];
console.log("Daftar nilai asli:", nilaiUjian);

// 1. filter(): mengambil yang lulus (>= 75)
const nilaiLulus = nilaiUjian.filter((n) => n >= 75);
console.log("Nilai lulus (>= 75):", nilaiLulus);

// 2. map(): menambah bonus 5 poin
const nilaiBonus = nilaiUjian.map((n) => Math.min(100, n + 5));
console.log("Setelah bonus 5 poin:", nilaiBonus);

// 3. reduce(): menghitung rata-rata
const totalNilai = nilaiUjian.reduce((acc, curr) => acc + curr, 0);
const rataRata = (totalNilai / nilaiUjian.length).toFixed(1);
console.log("Total nilai:", totalNilai);
console.log("Rata-rata kelas:", rataRata);`,
  },
  {
    id: 'ex-objects',
    topic: 'Objek',
    title: 'Objek, Properti & Method',
    description: 'Menyimpan entitas dunia nyata dalam struktur data key-value.',
    code: `const maskot = {
  nama: "Capy",
  spesies: "Capybara",
  level: 5,
  hobi: ["Makan semangka", "Bantu siswa ngoding", "Santai di air hangat"],
  status: {
    energi: 100,
    koin: 250,
  },
  perkenalan() {
    return \`Halo! Aku \${this.nama} si \${this.spesies} yang suka \${this.hobi[0]}!\`;
  },
};

console.log(maskot.perkenalan());
console.log("Nama maskot:", maskot.nama);
console.log("Energi:", maskot.status.energi);

// Destructuring object
const { nama, level } = maskot;
console.log(\`Level \${nama} sekarang adalah level \${level}.\`);`,
  },
];

export const PLAYGROUND_CHALLENGES: PlaygroundChallengePublic[] = [
  {
    id: 'pg-ch-1',
    title: 'Mencetak Salam Pertama',
    topic: 'Variabel & console.log',
    difficulty: 'EASY',
    points: 10,
    coinReward: 10,
    instructions: `Selamat datang di latihan pertama!
Tugasmu adalah membuat variabel bernama \`nama\` yang berisi nama kamu, lalu gunakan \`console.log()\` untuk mencetak kalimat salam persis sesuai format berikut:

\`Halo, nama saya [nama]! Selamat belajar JavaScript!\`

Contoh jika nama = "Budi":
\`Halo, nama saya Budi! Selamat belajar JavaScript!\``,
    concepts: ['const / let', 'console.log()', 'Template Literal'],
    starterCode: `// 1. Deklarasikan variabel nama
const nama = "Budi";

// 2. Cetak pesan salam persis sesuai petunjuk
console.log(\`Halo, nama saya \${nama}! Selamat belajar JavaScript!\`);
`,
    expectedOutputExample: 'Halo, nama saya Budi! Selamat belajar JavaScript!',
    hints: [
      'Gunakan kata kunci `const nama = "..."` atau `let nama = "..."`.',
      'Kamu bisa menggabungkan string dengan template literal menggunakan tanda backtick (\\`) dan \`\${nama}\`.',
      'Pastikan ada tanda seru (!) di kedua bagian sesuai petunjuk format.',
    ],
    orderIndex: 1,
    testCases: [
      {
        description: 'Mencetak kalimat salam lengkap ke konsol',
        testCall: '__test_pg_ch_1()',
        expectedDisplay: 'Halo, nama saya [nama]! Selamat belajar JavaScript!',
      },
    ],
  },
  {
    id: 'pg-ch-2',
    title: 'Kalkulator Luas Persegi Panjang',
    topic: 'Operator & Aritmetika',
    difficulty: 'EASY',
    points: 15,
    coinReward: 15,
    instructions: `Buat fungsi bernama \`hitungLuas(panjang, lebar)\` yang menerima dua parameter angka dan mengembalikan (return) hasil perkalian luas persegi panjang (\`panjang * lebar\`).

Contoh:
- \`hitungLuas(5, 4)\` menghasilkan \`20\`
- \`hitungLuas(10, 3)\` menghasilkan \`30\``,
    concepts: ['Function', 'Return Value', 'Perkalian (*)'],
    starterCode: `function hitungLuas(panjang, lebar) {
  // Tulis kode kamu di sini
  return panjang * lebar;
}

// Uji coba fungsimu:
console.log("Luas 5x4:", hitungLuas(5, 4));
`,
    expectedOutputExample: 'hitungLuas(5, 4) => 20',
    hints: [
      'Gunakan kata kunci `return` untuk mengembalikan hasil perhitungan ke pemanggil fungsi.',
      'Rumus luas adalah `panjang * lebar`.',
    ],
    orderIndex: 2,
    testCases: [
      {
        description: 'hitungLuas(5, 4) menghasilkan 20',
        testCall: 'hitungLuas(5, 4)',
        expectedDisplay: '20',
      },
      {
        description: 'hitungLuas(10, 3) menghasilkan 30',
        testCall: 'hitungLuas(10, 3)',
        expectedDisplay: '30',
      },
      {
        description: 'hitungLuas(7, 7) menghasilkan 49',
        testCall: 'hitungLuas(7, 7)',
        expectedDisplay: '49',
      },
    ],
  },
  {
    id: 'pg-ch-3',
    title: 'Pemeriksa Bilangan Ganjil atau Genap',
    topic: 'Percabangan (if...else)',
    difficulty: 'EASY',
    points: 15,
    coinReward: 15,
    instructions: `Buat fungsi bernama \`cekGanjilGenap(angka)\` yang menerima satu parameter bilangan bulat.
Fungsi harus mengembalikan:
- String \`"Genap"\` jika angka habis dibagi 2 (\`angka % 2 === 0\`)
- String \`"Ganjil"\` jika angka tidak habis dibagi 2

Perhatikan huruf besar-kecil string kembalian: "Genap" dan "Ganjil".`,
    concepts: ['if...else', 'Operator Modulus (%)', 'Strict Equality (===)'],
    starterCode: `function cekGanjilGenap(angka) {
  // Gunakan kondisi percabangan di sini
  if (angka % 2 === 0) {
    return "Genap";
  } else {
    return "Ganjil";
  }
}

console.log("4 adalah:", cekGanjilGenap(4));
console.log("7 adalah:", cekGanjilGenap(7));
`,
    expectedOutputExample: 'cekGanjilGenap(4) => "Genap", cekGanjilGenap(7) => "Ganjil"',
    hints: [
      'Gunakan operator modulus `%` untuk mencari sisa bagi.',
      'Jika `angka % 2 === 0`, maka bilangannya Genap.',
    ],
    orderIndex: 3,
    testCases: [
      {
        description: 'cekGanjilGenap(4) menghasilkan "Genap"',
        testCall: 'cekGanjilGenap(4)',
        expectedDisplay: '"Genap"',
      },
      {
        description: 'cekGanjilGenap(7) menghasilkan "Ganjil"',
        testCall: 'cekGanjilGenap(7)',
        expectedDisplay: '"Ganjil"',
      },
      {
        description: 'cekGanjilGenap(0) menghasilkan "Genap"',
        testCall: 'cekGanjilGenap(0)',
        expectedDisplay: '"Genap"',
      },
      {
        description: 'cekGanjilGenap(13) menghasilkan "Ganjil"',
        testCall: 'cekGanjilGenap(13)',
        expectedDisplay: '"Ganjil"',
      },
    ],
  },
  {
    id: 'pg-ch-4',
    title: 'Akumulator Jumlah Angka (Looping)',
    topic: 'Perulangan (Loop)',
    difficulty: 'MEDIUM',
    points: 20,
    coinReward: 20,
    instructions: `Buat fungsi bernama \`jumlahkanHingga(n)\` yang menjumlahkan semua bilangan bulat positif dari 1 sampai n.
Contoh:
- Jika n = 3, maka hasilnya 1 + 2 + 3 = 6
- Jika n = 5, maka hasilnya 1 + 2 + 3 + 4 + 5 = 15

Gunakan perulangan \`for\` atau \`while\` untuk mengakumulasi total.`,
    concepts: ['for Loop', 'Akumulator variabel', 'Increment ++'],
    starterCode: `function jumlahkanHingga(n) {
  let total = 0;

  // Tulis loop for dari 1 sampai n
  for (let i = 1; i <= n; i++) {
    total += i;
  }

  return total;
}

console.log("Jumlah 1..3:", jumlahkanHingga(3));
console.log("Jumlah 1..5:", jumlahkanHingga(5));
`,
    expectedOutputExample: 'jumlahkanHingga(5) => 15',
    hints: [
      'Inisialisasi variabel `let total = 0;` sebelum loop.',
      'Di dalam loop `for (let i = 1; i <= n; i++)`, tambahkan `total += i;`.',
      'Kembalikan `return total;` setelah loop selesai.',
    ],
    orderIndex: 4,
    testCases: [
      {
        description: 'jumlahkanHingga(3) menghasilkan 6',
        testCall: 'jumlahkanHingga(3)',
        expectedDisplay: '6',
      },
      {
        description: 'jumlahkanHingga(5) menghasilkan 15',
        testCall: 'jumlahkanHingga(5)',
        expectedDisplay: '15',
      },
      {
        description: 'jumlahkanHingga(1) menghasilkan 1',
        testCall: 'jumlahkanHingga(1)',
        expectedDisplay: '1',
      },
      {
        description: 'jumlahkanHingga(10) menghasilkan 55',
        testCall: 'jumlahkanHingga(10)',
        expectedDisplay: '55',
      },
    ],
  },
  {
    id: 'pg-ch-5',
    title: 'Konverter Suhu Celsius ke Fahrenheit',
    topic: 'Fungsi & Konversi',
    difficulty: 'EASY',
    points: 15,
    coinReward: 15,
    instructions: `Buat fungsi bernama \`celsiusKeFahrenheit(celsius)\` yang mengubah temperatur Celsius ke Fahrenheit menggunakan rumus matematika:
\`(celsius * 9 / 5) + 32\`

Contoh:
- \`celsiusKeFahrenheit(0)\` => \`32\`
- \`celsiusKeFahrenheit(100)\` => \`212\`
- \`celsiusKeFahrenheit(25)\` => \`77\``,
    concepts: ['Fungsi', 'Rumus Aritmetika', 'Preseden Operasi'],
    starterCode: `function celsiusKeFahrenheit(celsius) {
  // Hitung fahrenheit dengan rumus: (celsius * 9 / 5) + 32
  return (celsius * 9 / 5) + 32;
}

console.log("0 C =", celsiusKeFahrenheit(0), "F");
console.log("25 C =", celsiusKeFahrenheit(25), "F");
`,
    expectedOutputExample: 'celsiusKeFahrenheit(0) => 32',
    hints: [
      'Gunakan tanda kurung `(celsius * 9 / 5)` agar perkalian dan pembagian dihitung terlebih dahulu.',
    ],
    orderIndex: 5,
    testCases: [
      {
        description: 'celsiusKeFahrenheit(0) menghasilkan 32',
        testCall: 'celsiusKeFahrenheit(0)',
        expectedDisplay: '32',
      },
      {
        description: 'celsiusKeFahrenheit(100) menghasilkan 212',
        testCall: 'celsiusKeFahrenheit(100)',
        expectedDisplay: '212',
      },
      {
        description: 'celsiusKeFahrenheit(25) menghasilkan 77',
        testCall: 'celsiusKeFahrenheit(25)',
        expectedDisplay: '77',
      },
    ],
  },
  {
    id: 'pg-ch-6',
    title: 'Penyaring Nilai Kelulusan',
    topic: 'Array & Filter',
    difficulty: 'MEDIUM',
    points: 20,
    coinReward: 20,
    instructions: `Buat fungsi bernama \`saringNilaiLulus(daftarNilai, batasMinimal)\` yang menerima:
1. \`daftarNilai\`: array angka, contoh \`[60, 75, 80, 50, 90]\`
2. \`batasMinimal\`: angka standar kelulusan, contoh \`75\`

Fungsi harus mengembalikan array baru yang HANYA memuat nilai yang lebih besar atau sama dengan (\`>=\`) \`batasMinimal\`.
Kamu boleh menggunakan method \`daftarNilai.filter(...)\` atau perulangan biasa.`,
    concepts: ['Array.filter()', 'Perbandingan >=', 'Immutability'],
    starterCode: `function saringNilaiLulus(daftarNilai, batasMinimal) {
  // Filter array daftarNilai
  return daftarNilai.filter((nilai) => nilai >= batasMinimal);
}

const nilaiSiswa = [60, 75, 80, 50, 90];
console.log("Nilai Lulus (>= 75):", saringNilaiLulus(nilaiSiswa, 75));
`,
    expectedOutputExample: 'saringNilaiLulus([60, 75, 80, 50, 90], 75) => [75, 80, 90]',
    hints: [
      'Method `filter()` mengembalikan elemen yang memenuhi kondisi callback bernilai true.',
      'Contoh: `return daftarNilai.filter(item => item >= batasMinimal);`.',
    ],
    orderIndex: 6,
    testCases: [
      {
        description: 'Menyaring nilai [60, 75, 80, 50, 90] dengan batas 75 menghasilkan [75, 80, 90]',
        testCall: 'JSON.stringify(saringNilaiLulus([60, 75, 80, 50, 90], 75))',
        expectedDisplay: '[75, 80, 90]',
      },
      {
        description: 'Menyaring nilai [40, 50, 60] dengan batas 70 menghasilkan [] (array kosong)',
        testCall: 'JSON.stringify(saringNilaiLulus([40, 50, 60], 70))',
        expectedDisplay: '[]',
      },
      {
        description: 'Menyaring nilai [85, 95, 100] dengan batas 80 menghasilkan semua nilai',
        testCall: 'JSON.stringify(saringNilaiLulus([85, 95, 100], 80))',
        expectedDisplay: '[85, 95, 100]',
      },
    ],
  },
  {
    id: 'pg-ch-7',
    title: 'Ringkasan Objek Mahasiswa',
    topic: 'Objek & Properti',
    difficulty: 'EASY',
    points: 15,
    coinReward: 15,
    instructions: `Buat fungsi bernama \`formatMahasiswa(mhs)\` yang menerima satu objek mahasiswa dengan properti:
- \`nama\` (string)
- \`jurusan\` (string)
- \`ipk\` (number)

Fungsi harus mengembalikan string terformat persis:
\`"[nama] ([jurusan]) - IPK: [ipk]"\`

Contoh:
\`formatMahasiswa({ nama: "Siti", jurusan: "Informatika", ipk: 3.85 })\`
menghasilkan:
\`"Siti (Informatika) - IPK: 3.85"\``,
    concepts: ['Object Properties', 'Template Literals', 'Dot Notation'],
    starterCode: `function formatMahasiswa(mhs) {
  // Akses properti objek: mhs.nama, mhs.jurusan, mhs.ipk
  return \`\${mhs.nama} (\${mhs.jurusan}) - IPK: \${mhs.ipk}\`;
}

const siswa = { nama: "Siti", jurusan: "Informatika", ipk: 3.85 };
console.log(formatMahasiswa(siswa));
`,
    expectedOutputExample: 'formatMahasiswa(...) => "Siti (Informatika) - IPK: 3.85"',
    hints: [
      'Gunakan notasi titik (`mhs.nama`, `mhs.jurusan`, `mhs.ipk`) untuk membaca data.',
      'Gunakan template literal backtick (\\`) untuk menyusun string rapi.',
    ],
    orderIndex: 7,
    testCases: [
      {
        description: 'formatMahasiswa untuk Siti (Informatika) IPK 3.85',
        testCall: 'formatMahasiswa({ nama: "Siti", jurusan: "Informatika", ipk: 3.85 })',
        expectedDisplay: '"Siti (Informatika) - IPK: 3.85"',
      },
      {
        description: 'formatMahasiswa untuk Budi (Sistem Informasi) IPK 3.5',
        testCall: 'formatMahasiswa({ nama: "Budi", jurusan: "Sistem Informasi", ipk: 3.5 })',
        expectedDisplay: '"Budi (Sistem Informasi) - IPK: 3.5"',
      },
    ],
  },
  {
    id: 'pg-ch-8',
    title: 'Pembalikan Kata (Reverse String)',
    topic: 'Algoritma String & Array',
    difficulty: 'HARD',
    points: 25,
    coinReward: 25,
    instructions: `Buat fungsi bernama \`balikKata(kata)\` yang menerima sebuah string kata dan mengembalikan string tersebut dalam urutan terbalik dari belakang ke depan.

Contoh:
- \`balikKata("koding")\` menghasilkan \`"gnidok"\`
- \`balikKata("capybara")\` menghasilkan \`"arabypac"\`
- \`balikKata("halo")\` menghasilkan \`"olah"\`

Kamu bisa memecah string menjadi array (\`.split('')\`), membalik (\`.reverse()\`), dan menggabungkan kembali (\`.join('')\`), atau menggunakan perulangan mundur.`,
    concepts: ['String Methods', 'Array.reverse()', 'Looping Mundur'],
    starterCode: `function balikKata(kata) {
  // Balikkan string kata di sini
  return kata.split('').reverse().join('');
}

console.log("koding ->", balikKata("koding"));
console.log("capybara ->", balikKata("capybara"));
`,
    expectedOutputExample: 'balikKata("koding") => "gnidok"',
    hints: [
      '`kata.split("")` mengubah string jadi array karakter.',
      '`array.reverse()` membalik urutan elemen array.',
      '`array.join("")` menggabungkan kembali array jadi string.',
    ],
    orderIndex: 8,
    testCases: [
      {
        description: 'balikKata("koding") menghasilkan "gnidok"',
        testCall: 'balikKata("koding")',
        expectedDisplay: '"gnidok"',
      },
      {
        description: 'balikKata("capybara") menghasilkan "arabypac"',
        testCall: 'balikKata("capybara")',
        expectedDisplay: '"arabypac"',
      },
      {
        description: 'balikKata("halo") menghasilkan "olah"',
        testCall: 'balikKata("halo")',
        expectedDisplay: '"olah"',
      },
      {
        description: 'balikKata("a") menghasilkan "a"',
        testCall: 'balikKata("a")',
        expectedDisplay: '"a"',
      },
    ],
  },
];
