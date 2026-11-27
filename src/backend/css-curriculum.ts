import { LearningPath, Module, Lesson, LessonBlock, Challenge, ChallengeOption, ChallengeAnswer } from './types';
import { QuestionSeedItem } from './question-bank';

export const CSS_PATH_ID = 'lp-css-intro';

export const CSS_LEARNING_PATH: LearningPath = {
  id: CSS_PATH_ID,
  title: 'Modern CSS',
  slug: 'modern-css',
  description:
    'Kuasai tata letak visual web modern dengan CSS. Pelajari selector & spesifisitas, box model, Flexbox 1 dimensi, CSS Grid 2 dimensi, desain responsif mobile-first, custom properties (variabel CSS), hingga transisi dan animasi mikro.',
  language: 'CSS',
  level: 'Pemula hingga Menengah',
  orderIndex: 3,
  status: 'PUBLISHED',
  createdAt: '2026-10-24T00:00:00.000Z',
  updatedAt: '2026-10-24T00:00:00.000Z',
};

// 10 Modules for Modern CSS
export const CSS_MODULES: Module[] = [
  {
    id: 'mod-css-1',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 1 — Pengenalan CSS & Metode Penerapannya',
    description: 'Pahami apa itu CSS, aturan sintaks selector { properti: nilai; }, tiga cara penerapan (External, Internal, Inline), dan reset dasar.',
    orderIndex: 1,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-2',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 2 — Selector, Cascade, Spesifisitas, & Inheritance',
    description: 'Aturan selektor (type, class, id, combinator), bobot spesifisitas (0-0-0-0), aturan cascade, dan pewarisan nilai antar elemen.',
    orderIndex: 2,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-3',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 3 — Warna, Tipografi, dan Satuan Modern',
    description: 'Format warna HEX, RGB, HSL, alpha channel, tipografi web Google Fonts, dan satuan relatif rem, em, %, vw, vh.',
    orderIndex: 3,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-4',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 4 — Membedah CSS Box Model',
    description: 'Content, padding, border, margin. Kuasai rahasia box-sizing: border-box, margin collapsing, dan outline aksesibel.',
    orderIndex: 4,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-5',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 5 — Display, Positioning, dan Stacking Context',
    description: 'Display block, inline, inline-block, none. Positioning static, relative, absolute, fixed, sticky, serta z-index dan susunan lapisan.',
    orderIndex: 5,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-6',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 6 — Tata Letak Modern dengan Flexbox',
    description: 'Sumbu utama (main axis) vs sumbu silang (cross axis), justify-content, align-items, flex-wrap, gap, flex-grow, dan perataan tengah sempurna.',
    orderIndex: 6,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-7',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 7 — Tata Letak Dua Dimensi dengan CSS Grid',
    description: 'Grid container, grid-template-columns, satuan fr, repeat, minmax, auto-fit, auto-fill, dan penempatan area kolom baris.',
    orderIndex: 7,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-8',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 8 — Responsive Design & Media Queries',
    description: 'Filosofi Mobile-First, sintaks @media (min-width: ...), gambar responsif max-width 100%, serta tipografi dinamis fluid clamp().',
    orderIndex: 8,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-9',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 9 — Custom Properties, Pseudo-Class, & Animasi',
    description: 'Variabel CSS (:root, var(--...)), pseudo-class :hover dan :focus-visible, transisi halus, serta @keyframes animasi dinamis.',
    orderIndex: 9,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-css-10',
    learningPathId: CSS_PATH_ID,
    title: 'Modul 10 — Proyek Mini: Landing Page Responsif',
    description: 'Proyek akhir terpadu: merakit landing page bertema Cozy Capybara yang responsif dengan navbar Flexbox, hero Grid, dan micro-interactions.',
    orderIndex: 10,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
];

// 10 Detailed Lessons for Modern CSS
export const CSS_LESSONS: Lesson[] = [
  {
    id: 'les-css-1',
    moduleId: 'mod-css-1',
    title: 'Pengenalan CSS dan Tiga Cara Penerapannya',
    slug: 'pengenalan-css-dan-penerapannya',
    summary: 'Pelajari peran Cascading Style Sheets, anatomi selector, properti, dan nilai, serta keunggulan menghubungkan External CSS.',
    objectives: [
      'Memahami fungsi CSS dalam memisahkan konten (HTML) dari gaya visual (CSS).',
      'Membedakan External Stylesheet, Internal Style, dan Inline Style.',
      'Menerapkan aturan reset dasar universal (* { box-sizing: border-box; }).',
    ],
    estimatedMinutes: 15,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-2',
    moduleId: 'mod-css-2',
    title: 'Selector, Cascade, Spesifisitas, dan Inheritance',
    slug: 'selector-cascade-specificity-inheritance',
    summary: 'Kuasai bagaimana browser menentukan gaya mana yang menang jika terjadi konflik melalui rumus spesifisitas dan pewarisan.',
    objectives: [
      'Menggunakan tipe selector: element, class (.nama), id (#nama), attribute, dan combinator.',
      'Menghitung nilai bobot spesifisitas (Inline > ID > Class > Element).',
      'Menghindari ketergantungan buruk pada deklarasi !important.',
    ],
    estimatedMinutes: 18,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-3',
    moduleId: 'mod-css-3',
    title: 'Warna, Tipografi, dan Satuan Relatif Modern',
    slug: 'warna-tipografi-dan-satuan-modern',
    summary: 'Gunakan format warna modern (HEX, HSL, alpha channel), tipografi yang nyaman dibaca, dan satuan aksesibel (rem, em, vw, vh).',
    objectives: [
      'Memilih format warna yang tepat dan mengatur transparansi warna.',
      'Menentukan font-family web-safe, line-height proporsional, dan font-size yang nyaman.',
      'Menerapkan satuan rem untuk ukuran font agar mendukung fitur zoom pada browser pengguna.',
    ],
    estimatedMinutes: 18,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-4',
    moduleId: 'mod-css-4',
    title: 'Membedah Box Model: Content, Padding, Border, Margin',
    slug: 'membedah-box-model',
    summary: 'Pahami cara browser menghitung dimensi elemen, peran box-sizing: border-box, margin collapsing, dan outline vs border.',
    objectives: [
      'Menjelaskan 4 lapisan Box Model: content, padding, border, dan margin.',
      'Menerapkan box-sizing: border-box untuk perhitungan dimensi yang intuitif dan bebas luapan (overflow).',
      'Mengantisipasi perilaku pelipatan margin vertikal (margin collapsing).',
    ],
    estimatedMinutes: 18,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-5',
    moduleId: 'mod-css-5',
    title: 'Display, Positioning, dan Stacking Context',
    slug: 'display-positioning-stacking-context',
    summary: 'Kendalikan aliran dokumen dengan display block/inline, serta posisi static, relative, absolute, fixed, sticky, dan z-index.',
    objectives: [
      'Membedakan perilaku display: block, inline, inline-block, dan none.',
      'Memposisikan elemen menggunakan position: relative, absolute, fixed, dan sticky.',
      'Mengelola lapisan kedalaman elemen (z-index) dan memahami terbentuknya stacking context.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-6',
    moduleId: 'mod-css-6',
    title: 'Tata Letak Satu Dimensi dengan Flexbox',
    slug: 'tata-letak-flexbox-komprehensif',
    summary: 'Susun navigasi, tombol, dan kartu dalam hitungan baris dengan display: flex, justify-content, align-items, flex-wrap, dan gap.',
    objectives: [
      'Memahami orientasi Main Axis dan Cross Axis pada container Flexbox.',
      'Mengatur perataan dan distribusi ruang dengan justify-content dan align-items.',
      'Menggunakan properti modern gap untuk jarak antar elemen yang konsisten.',
    ],
    estimatedMinutes: 22,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-7',
    moduleId: 'mod-css-7',
    title: 'Tata Letak Dua Dimensi dengan CSS Grid',
    slug: 'tata-letak-dua-dimensi-css-grid',
    summary: 'Rancang layout baris dan kolom sekaligus dengan CSS Grid, satuan fraksional (fr), fungsi repeat(), minmax(), dan auto-fit.',
    objectives: [
      'Membedakan skenario penggunaan Flexbox (1D) versus CSS Grid (2D).',
      'Membangun grid responsif otomatis menggunakan repeat(auto-fit, minmax(280px, 1fr)).',
      'Menempatkan elemen merentang kolom atau baris dengan grid-column dan grid-row.',
    ],
    estimatedMinutes: 22,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-8',
    moduleId: 'mod-css-8',
    title: 'Responsive Web Design dan Media Queries Modern',
    slug: 'responsive-design-dan-media-queries',
    summary: 'Terapkan strategi Mobile-First dengan media query min-width, penataan media responsif, dan fluid typography fungsi clamp().',
    objectives: [
      'Menerapkan paradigma Mobile-First: menulis CSS dasar untuk layar kecil lalu memperkaya di layar lebar.',
      'Menulis aturan breakpoint yang tepat menggunakan @media (min-width: 768px).',
      'Menggunakan fungsi CSS clamp() untuk ukuran teks yang otomatis menyesuaikan lebar layar.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-9',
    moduleId: 'mod-css-9',
    title: 'Custom Properties, Pseudo-Class, Transisi, dan Animasi',
    slug: 'custom-properties-pseudo-class-transisi-animasi',
    summary: 'Bangun sistem tema dengan variabel CSS (--primary), efek interaktif :hover dan :focus-visible, transisi mulus, dan @keyframes.',
    objectives: [
      'Mendefinisikan dan menggunakan CSS Custom Properties di dalam blok :root.',
      'Menerapkan pseudo-class :hover dan :focus-visible demi estetika dan aksesibilitas keyboard.',
      'Membuat transisi halus dan animasi berulang dengan @keyframes.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-css-10',
    moduleId: 'mod-css-10',
    title: 'Proyek Akhir Terpadu: Landing Page Responsif',
    slug: 'proyek-mini-landing-page-responsif',
    summary: 'Rakit landing page showcase modern yang responsif memadukan Flexbox, Grid, Custom Properties, dan animasi mikro.',
    objectives: [
      'Menerapkan sistem tema Cozy Capybara dengan CSS Custom Properties.',
      'Merancang navbar flexbox, hero grid 2-kolom, kartu fitur, dan tombol interaktif.',
      'Memastikan tampilan sempurna di layar ponsel 375px hingga monitor desktop 1440px.',
    ],
    estimatedMinutes: 25,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
];

// Rich Educational Lesson Blocks for Modern CSS
export const CSS_LESSON_BLOCKS: Record<string, Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>> = {
  'les-css-1': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Apa Itu CSS dan Mengapa Kita Membutuhkannya?' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'CSS (Cascading Style Sheets) adalah bahasa yang digunakan untuk menata tampilan visual, format warna, tipografi, dan tata letak halaman yang telah disusun oleh HTML. Tanpa CSS, seluruh website di dunia akan terlihat membosankan seperti dokumen teks hitam-putih biasa dari era 1990-an.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Anatomi Aturan CSS (Ruleset)',
        code: `/* Selector menargetkan elemen */
h1 {
  color: #263B35;        /* properti: nilai; */
  font-size: 2.25rem;
  text-align: center;
}`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Tiga Cara Penerapan CSS' },
      orderIndex: 4,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'External Stylesheet: Disimpan dalam file terpisah (contoh: style.css) dan dihubungkan via <link rel="stylesheet" href="style.css"> di dalam <head>. Ini adalah PRAKTIK TERBAIK INDUSTRI karena efisien dicache oleh browser dan kode tetap rapi.',
          'Internal Stylesheet: Ditulis di dalam tag <style>...</style> pada bagian <head> file HTML.',
          'Inline Style: Ditulis langsung di atribut elemen HTML menggunakan style="color: red;". HINDARI cara ini untuk pengembangan aplikasi skala besar karena sulit dirawat.',
        ],
      },
      orderIndex: 5,
    },
    {
      type: 'heading',
      content: { level: 2, text: '3. CSS Reset Universal Modern' },
      orderIndex: 6,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Setiap browser (Chrome, Safari, Firefox) memiliki gaya bawaan default yang sedikit berbeda. Oleh karena itu, pengembang profesional selalu menyertakan aturan reset dasar universal di baris pertama CSS mereka:',
      },
      orderIndex: 7,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Reset Universal Wajib untuk Setiap Proyek Web',
        code: `*, *::before, *::after {
  box-sizing: border-box; /* Memudahkan penghitungan ukuran kotak */
  margin: 0;
  padding: 0;
}

body {
  font-family: system-ui, -apple-system, sans-serif;
  line-height: 1.6;
  background-color: #F7F1E5;
  color: #263B35;
}`,
      },
      orderIndex: 8,
    },
  ],

  'les-css-2': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Jenis-Jenis Selector CSS' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Selector adalah cara kita memilih elemen HTML mana yang ingin diberi gaya visual. Berikut adalah tipe selektor yang paling sering digunakan:',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Contoh Variasi Selektor CSS',
        code: `/* 1. Element Selector (Semua paragraf) */
p {
  color: #605043;
}

/* 2. Class Selector (Elemen berkelas .btn) */
.btn {
  padding: 0.75rem 1.5rem;
  border-radius: 8px;
}

/* 3. ID Selector (Hanya satu elemen ber-ID #hero) */
#hero {
  background-color: #FAF6EE;
}

/* 4. Descendant Selector (Tautan di dalam nav) */
nav a {
  text-decoration: none;
}

/* 5. Direct Child Selector (Hanya anak langsung) */
ul > li {
  list-style: none;
}`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Rumus Bobot Spesifisitas (Specificity)' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Ketika ada dua aturan CSS yang menargetkan elemen yang sama dan saling berlawanan, browser menghitung nilai bobot spesifisitas untuk menentukan pemenangnya:',
      },
      orderIndex: 5,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'Inline Style (style="..."): Nilai 1-0-0-0 (Paling kuat)',
          'ID Selector (#header): Nilai 0-1-0-0 (Kuat)',
          'Class, Attribute, & Pseudo-class (.card, [type="text"], :hover): Nilai 0-0-1-0 (Sedang)',
          'Element Selector (p, div, h1): Nilai 0-0-0-1 (Dasar)',
        ],
      },
      orderIndex: 6,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'danger',
        title: 'Bahaya Penggunaan !important',
        text: 'Menambahkan !important akan memaksa aturan menang secara paksa dan merusak aliran alami spesifisitas. Sebisa mungkin HINDARI penggunaan !important kecuali untuk utilitas isolasi kritis.',
      },
      orderIndex: 7,
    },
  ],

  'les-css-3': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Format Warna Modern' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'CSS menyediakan berbagai cara mendefinisikan warna. HSL (Hue, Saturation, Lightness) dan HEX adalah dua format paling populer:',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Format Warna dan Transparansi Alpha',
        code: `/* Format HEX 6-digit */
.header-bg { background-color: #263B35; }

/* Format RGB dengan transparansi alpha */
.overlay-gelap { background-color: rgba(38, 59, 53, 0.75); }

/* Format HSL Modern (Sintaks CSS Color Module Level 4) */
.aksen-sage { background-color: hsl(125deg 13% 54% / 0.8); }`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Satuan Relatif: px vs rem vs em' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Jangan memakai pixel (px) untuk seluruh ukuran font dan jarak website. Pengguna yang memiliki gangguan penglihatan sering memperbesar default font browser mereka. Jika kita memakai px, teks tidak akan membesar. Gunakan rem:',
      },
      orderIndex: 5,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'rem (Root EM): Relatif terhadap ukuran font elemen <html> (default browser: 1rem = 16px). Jika font root membesar, seluruh layout berbasis rem ikut membesar proporsional. SANGAT DISARANKAN untuk font dan padding!',
          'em: Relatif terhadap ukuran font elemen induknya (parent) atau dirinya sendiri.',
          'vw dan vh (Viewport Units): 1vw = 1% lebar layar, 1vh = 1% tinggi layar.',
        ],
      },
      orderIndex: 6,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Penerapan Tipografi Skala Rem yang Aksesibel',
        code: `body {
  font-size: 1rem;       /* 16px default */
  line-height: 1.6;      /* Tanpa satuan agar proporsional */
}

h1 {
  font-size: 2.25rem;    /* 36px */
  line-height: 1.2;
  margin-bottom: 1rem;
}`,
      },
      orderIndex: 7,
    },
  ],

  'les-css-4': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Empat Lapisan CSS Box Model' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Semua elemen HTML di layar pada hakikatnya adalah sebuah kotak persegi panjang. Kotak ini tersusun atas 4 lapisan dari dalam ke luar:',
      },
      orderIndex: 2,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'Content: Tempat teks, gambar, atau elemen anak berada.',
          'Padding: Ruang bantalan transparan antara konten dengan garis batas border.',
          'Border: Garis tepi yang membungkus padding dan konten.',
          'Margin: Ruang kosong di luar border untuk memisahkan kotak dengan elemen sekitarnya.',
        ],
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Keajaiban box-sizing: border-box' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Secara default, browser menggunakan content-box. Artinya jika kamu memberi width: 200px dan padding: 20px, maka lebar total kotak menjadi 240px! Ini sering membuat layout hancur dan meluap ke samping (horizontal scroll). Solusinya adalah selalu menggunakan border-box:',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Perbandingan content-box vs border-box',
        code: `/* Kotak ini tetap memiliki total lebar 300px meski diberi padding & border! */
.kartu-produk {
  box-sizing: border-box;
  width: 300px;
  padding: 24px;
  border: 2px solid #D8B995;
  margin: 16px auto;
}`,
      },
      orderIndex: 6,
    },
  ],

  'les-css-5': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Nilai Properti Display' },
      orderIndex: 1,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'display: block: Mengambil lebar penuh (100%), memulai baris baru di bawahnya. Contoh bawaan: <div>, <p>, <h1>.',
          'display: inline: Mengalir mengikuti teks kalimat, tidak bisa diberi width dan height. Contoh bawaan: <span>, <a>, <strong>.',
          'display: inline-block: Mengalir sejajar horizontal seperti teks, tetapi BISA diberi nilai width, height, dan padding.',
          'display: none: Menyembunyikan elemen sepenuhnya dari pandangan dan melepaskannya dari aliran tata letak.',
        ],
      },
      orderIndex: 2,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Positioning CSS' },
      orderIndex: 3,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Contoh Penggunaan Positioning',
        code: `/* 1. Relative: Bergeser dari posisi asal tanpa merusak aliran elemen lain */
.badge-notifikasi {
  position: relative;
  top: -4px;
}

/* 2. Absolute: Melayang lepas dari aliran, relatif ke induk yang memiliki position non-static */
.kartu-induk {
  position: relative; /* Menjadi acuan patokan bagi anak absolute */
}

.ikon-tutup {
  position: absolute;
  top: 12px;
  right: 12px;
}

/* 3. Sticky: Mengalir normal saat scroll, lalu menempel saat mencapai batas tertentu */
.navbar-menempel {
  position: sticky;
  top: 0;
  z-index: 100;
}`,
      },
      orderIndex: 4,
    },
  ],

  'les-css-6': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Filosofi Flexbox (Satu Dimensi)' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Flexbox (Flexible Box Layout) dirancang untuk menata elemen dalam SATU dimensi: berupa baris horizontal ATAU kolom vertikal. Begitu elemen diberi display: flex, anak-anak langsungnya otomatis menjadi Flex Items yang sangat fleksibel.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Container Flexbox: Perataan Tengah Sempurna & Spasi Rapi',
        code: `.navbar {
  display: flex;
  justify-content: space-between; /* Pisahkan logo di kiri & menu di kanan */
  align-items: center;            /* Sejajarkan vertikal tepat di tengah */
  gap: 1.5rem;                    /* Jarak konsisten antar anak elemen */
  padding: 1rem 2rem;
}

/* Membuat Kotak Rata Tengah Sempurna */
.hero-tengah {
  display: flex;
  justify-content: center;        /* Sumbu Utama (Horizontal) */
  align-items: center;            /* Sumbu Silang (Vertikal) */
  min-height: 50vh;
}`,
      },
      orderIndex: 3,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'justify-content: Mengatur perataan di sumbu utama (flex-start, center, flex-end, space-between, space-around, space-evenly).',
          'align-items: Mengatur perataan di sumbu silang (stretch, center, flex-start, flex-end, baseline).',
          'flex-wrap: wrap: Mengizinkan flex items turun ke baris baru jika ruang tidak mencukupi.',
          'gap: Memberi jarak bersih antar item tanpa perlu trik margin-right minus!',
        ],
      },
      orderIndex: 4,
    },
  ],

  'les-css-7': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Filosofi CSS Grid (Dua Dimensi)' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Jika Flexbox mengatur satu baris atau satu kolom, CSS Grid mengatur DUA dimensi sekaligus (baris DAN kolom) membentuk sistem matriks yang sangat kokoh untuk layout halaman dan galeri.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Pola Galeri Responsif Ajaib Tanpa Media Query',
        code: `/* Pola CSS Grid auto-fit yang otomatis membuat 1, 2, atau 3 kolom sesuai lebar layar */
.galeri-kartu {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 1.5rem;
}

/* Menempatkan satu elemen melebar 2 kolom */
.kartu-sorotan-lebar {
  grid-column: span 2;
}`,
      },
      orderIndex: 3,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'display: grid: Mengaktifkan mode grid formatting context.',
          '1fr (Fractional Unit): Membagi sisa ruang kosong secara proporsional.',
          'repeat(auto-fit, minmax(280px, 1fr)): Otomatis menyesuaikan jumlah kolom: jika layar sempit (HP) menjadi 1 kolom, layar tablet 2 kolom, dan desktop 3+ kolom tanpa menulis satu baris pun media query!',
        ],
      },
      orderIndex: 4,
    },
  ],

  'les-css-8': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Pendekatan Mobile-First' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Lebih dari 60% trafik internet dunia berasal dari smartphone. Pendekatan Mobile-First mengharuskan kita menulis CSS awal untuk layar ponsel terlebih dahulu tanpa media query, lalu menggunakan @media (min-width: ...) untuk menambahkan kompleksitas layout di layar tablet dan desktop.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Pola Media Query Mobile-First',
        code: `/* 1. Gaya Dasar (Default untuk Smartphone Layar Kecil) */
.hero-layout {
  display: flex;
  flex-direction: column; /* Ditumpuk vertikal satu kolom */
  gap: 1rem;
}

/* 2. Tablet & Layar Lebih Lebar (>= 768px) */
@media (min-width: 768px) {
  .hero-layout {
    flex-direction: row;  /* Berjejer berdampingan dua kolom */
    align-items: center;
    gap: 2rem;
  }
}

/* Gambar Responsif Aman */
img {
  max-width: 100%;
  height: auto;
  display: block;
}`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Fluid Typography dengan clamp()' },
      orderIndex: 4,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Ukuran Font Dinamis Mengikuti Layar',
        code: `/* Font h1: minimal 1.75rem (di HP), ideal 4vw, maksimal 3.5rem (di Desktop) */
h1 {
  font-size: clamp(1.75rem, 4vw, 3.5rem);
}`,
      },
      orderIndex: 5,
    },
  ],

  'les-css-9': [
    {
      type: 'heading',
      content: { level: 2, text: '1. CSS Custom Properties (Variabel)' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Variabel CSS didefinisikan dengan awalan dua tanda strip (--nama-variabel) dan dipanggil menggunakan fungsi var(). Variabel di dalam :root dapat diakses di seluruh dokumen.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Mendefinisikan Tema Warna dengan Custom Properties',
        code: `:root {
  --color-primary: #263B35;
  --color-accent: #78977A;
  --color-bg: #F7F1E5;
  --radius-card: 16px;
  --transition-smooth: 0.25s ease-in-out;
}

.tombol-capybara {
  background-color: var(--color-primary);
  color: var(--color-bg);
  border-radius: var(--radius-card);
  transition: transform var(--transition-smooth), background-color var(--transition-smooth);
}

.tombol-capybara:hover {
  background-color: var(--color-accent);
  transform: translateY(-2px);
}`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Animasi Berulang dengan @keyframes' },
      orderIndex: 4,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Animasi Melayang Santai Khas Rara',
        code: `@keyframes float {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-8px);
  }
}

.maskot-melayang {
  animation: float 4s ease-in-out infinite;
}`,
      },
      orderIndex: 5,
    },
  ],

  'les-css-10': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Proyek Akhir: Landing Page Responsif Cozy Capybara' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Waktunya membuktikan seluruh kemampuanmu! Proyek ini menggabungkan variabel tema CSS, navbar Flexbox, hero grid 2-kolom, kartu fitur, tombol hover mikro, dan media query mobile-first.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'css',
        caption: 'Kode CSS Lengkap Proyek Landing Page Responsif',
        code: `/* ==========================================================
   1. RESET & VARIABEL SISTEM DESAIN
   ========================================================== */
:root {
  --cp-forest: #263B35;
  --cp-sage: #78977A;
  --cp-sand: #D8B995;
  --cp-cream: #F7F1E5;
  --cp-white: #FFFFFF;
  --radius-lg: 20px;
  --shadow-warm: 0 8px 24px -4px rgba(139, 101, 74, 0.12);
}

*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: system-ui, -apple-system, sans-serif;
  background-color: var(--cp-cream);
  color: var(--cp-forest);
  line-height: 1.6;
}

/* ==========================================================
   2. NAVBAR DENGAN FLEXBOX
   ========================================================== */
.site-header {
  background-color: var(--cp-white);
  border-bottom: 2px solid var(--cp-sand);
  padding: 1rem 1.5rem;
  position: sticky;
  top: 0;
  z-index: 50;
}

.nav-container {
  max-width: 1100px;
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.nav-links {
  display: flex;
  gap: 1.25rem;
  list-style: none;
}

.nav-links a {
  text-decoration: none;
  color: var(--cp-forest);
  font-weight: 600;
  transition: color 0.2s;
}

.nav-links a:hover {
  color: var(--cp-sage);
}

/* ==========================================================
   3. HERO SECTION (GRID RESPONSIVE MOBILE-FIRST)
   ========================================================== */
.hero {
  max-width: 1100px;
  margin: 3rem auto;
  padding: 0 1.5rem;
  display: grid;
  grid-template-columns: 1fr; /* 1 kolom di layar HP */
  gap: 2.5rem;
  align-items: center;
}

@media (min-width: 768px) {
  .hero {
    grid-template-columns: 1.2fr 1fr; /* 2 kolom di tablet & desktop */
  }
}

.hero-title {
  font-size: clamp(2rem, 5vw, 3.25rem);
  line-height: 1.15;
  color: var(--cp-forest);
  margin-bottom: 1rem;
}

.btn-primary {
  display: inline-block;
  background-color: var(--cp-forest);
  color: var(--cp-cream);
  padding: 0.85rem 1.75rem;
  border-radius: var(--radius-lg);
  text-decoration: none;
  font-weight: 700;
  transition: transform 0.2s, background-color 0.2s;
  box-shadow: var(--shadow-warm);
}

.btn-primary:hover {
  background-color: var(--cp-sage);
  transform: translateY(-3px);
}

.btn-primary:focus-visible {
  outline: 3px solid var(--cp-sand);
  outline-offset: 3px;
}

/* ==========================================================
   4. FITUR CARDS DENGAN AUTO-FIT GRID
   ========================================================== */
.features-grid {
  max-width: 1100px;
  margin: 4rem auto;
  padding: 0 1.5rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 1.5rem;
}

.feature-card {
  background-color: var(--cp-white);
  border: 1px solid var(--cp-sand);
  border-radius: var(--radius-lg);
  padding: 2rem;
  box-shadow: var(--shadow-warm);
  transition: transform 0.25s ease, box-shadow 0.25s ease;
}

.feature-card:hover {
  transform: translateY(-6px);
  box-shadow: 0 16px 32px -4px rgba(139, 101, 74, 0.18);
}`,
      },
      orderIndex: 3,
    },
  ],
};

// In-Lesson Challenges & Interactive Exercises for Modern CSS
export const CSS_CHALLENGES: Array<{
  challenge: Omit<Challenge, 'id' | 'createdAt' | 'updatedAt'>;
  options: string[];
  answer: { correctAnswer: string; explanation: string; evaluationConfig?: any };
}> = [
  {
    challenge: {
      lessonId: 'les-css-1',
      title: 'Latihan 1: Format Deklarasi External Stylesheet',
      instructions: 'Tag HTML apa yang digunakan di dalam elemen <head> untuk menghubungkan file CSS eksternal (style.css)?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: '<link rel="stylesheet" href="style.css">',
    },
    options: [],
    answer: {
      correctAnswer: '<link rel="stylesheet" href="style.css">',
      explanation: 'Tag <link> dengan rel="stylesheet" dan atribut href merujuk ke file CSS eksternal.',
      evaluationConfig: { acceptedAlternatives: ['<link>', 'link', '<link rel="stylesheet" href="style.css" />'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-css-2',
      title: 'Latihan 2: Bobot Spesifisitas Tertinggi',
      instructions: 'Manakah di antara jenis selektor berikut yang memiliki nilai bobot spesifisitas paling tinggi dalam CSS?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['ID Selector (#judul)', 'Class Selector (.judul)', 'Element Selector (h1)', 'Universal Selector (*)'],
    answer: {
      correctAnswer: 'ID Selector (#judul)',
      explanation: 'ID Selector memiliki bobot (0,1,0,0) yang mengalahkan Class Selector (0,0,1,0) dan Element Selector (0,0,0,1).',
    },
  },
  {
    challenge: {
      lessonId: 'les-css-3',
      title: 'Latihan 3: Satuan Relatif Root EM',
      instructions: 'Satuan ukuran font apa yang bersifat relatif terhadap ukuran font elemen <html> dan sangat ramah aksesibilitas pengguna?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: [],
    answer: {
      correctAnswer: 'rem',
      explanation: 'rem (Root EM) menghitung ukuran relatif terhadap font-size elemen root <html> sehingga dapat membesar saat pengguna melakukan zoom font browser.',
      evaluationConfig: { acceptedAlternatives: ['rem unit', 'satuan rem'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-css-4',
      title: 'Latihan 4: Mencegah Ukuran Kotak Membesar',
      instructions: 'Nilai apa yang diberikan pada properti box-sizing agar padding dan border dihitung ke dalam total width dan height elemen?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'border-box',
    },
    options: [],
    answer: {
      correctAnswer: 'border-box',
      explanation: 'box-sizing: border-box memastikan total lebar elemen tetap sesuai deklarasi width tanpa ditambah padding atau border.',
      evaluationConfig: { acceptedAlternatives: ['box-sizing: border-box', 'box-sizing: border-box;'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-css-5',
      title: 'Latihan 5: Posisi Elemen Melayang Acuan',
      instructions: 'Agar elemen dengan position: absolute berada relatif terhadap kotak induknya, properti position apa yang minimal harus disematkan pada kotak induk tersebut?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'MEDIUM',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['position: relative', 'position: static', 'position: initial', 'position: unset'],
    answer: {
      correctAnswer: 'position: relative',
      explanation: 'Memberikan position: relative pada elemen induk menjadikannya patokan koordinat (nearest positioned ancestor) bagi elemen anak yang berposisi absolute.',
    },
  },
  {
    challenge: {
      lessonId: 'les-css-6',
      title: 'Latihan 6: Meratakan Anak Flexbox di Sumbu Utama',
      instructions: 'Properti Flexbox apa yang digunakan untuk mengatur perataan elemen di sepanjang sumbu utama (Main Axis), misalnya membuat elemen ke tengah?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'justify-content',
    },
    options: [],
    answer: {
      correctAnswer: 'justify-content',
      explanation: 'justify-content mengatur distribusi ruang di sepanjang main axis (contoh: justify-content: center atau space-between).',
      evaluationConfig: { acceptedAlternatives: ['justify-content: center', 'justify-content;'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-css-7',
      title: 'Latihan 7: Satuan Fraksional CSS Grid',
      instructions: 'Satuan unit fleksibel apa dalam CSS Grid yang merepresentasikan satu bagian pecahan dari sisa ruang kosong kontainer?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: [],
    answer: {
      correctAnswer: 'fr',
      explanation: 'fr (fractional unit) membagi ruang sisa kontainer grid secara fleksibel dan proporsional.',
      evaluationConfig: { acceptedAlternatives: ['1fr', 'fraction'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-css-8',
      title: 'Latihan 8: Aturan Gambar Responsif',
      instructions: 'Properti CSS apa yang wajib disematkan pada tag <img> agar gambar tidak meluap keluar dari kontainernya saat layar mengecil?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'max-width: 100%',
    },
    options: [],
    answer: {
      correctAnswer: 'max-width: 100%',
      explanation: 'max-width: 100% dan height: auto membuat gambar mengecil secara proporsional mengikuti lebar kontainernya.',
      evaluationConfig: { acceptedAlternatives: ['max-width: 100%;', 'max-width:100%'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-css-9',
      title: 'Latihan 9: Memanggil Custom Property (Variabel)',
      instructions: 'Fungsi CSS apa yang digunakan untuk memanggil nilai dari sebuah variabel custom property (misal: --color-primary)?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'var()',
    },
    options: [],
    answer: {
      correctAnswer: 'var()',
      explanation: 'Fungsi var(--nama-variabel) mengambil nilai dari CSS custom property yang telah didefinisikan sebelumnya.',
      evaluationConfig: { acceptedAlternatives: ['var', 'var(--color-primary)'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-css-10',
      title: 'Latihan 10: Efek Aksesibel Fokus Keyboard',
      instructions: 'Pseudo-class apa yang disarankan untuk menampilkan outline indikator fokus hanya saat pengguna bernavigasi menggunakan keyboard (tombol Tab)?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'MEDIUM',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: [':focus-visible', ':hover', ':active', ':visited'],
    answer: {
      correctAnswer: ':focus-visible',
      explanation: ':focus-visible hanya memicu outline saat elemen difokuskan melalui keyboard, sehingga tidak memunculkan kotak fokus yang mengganggu saat diklik mouse biasa.',
    },
  },
];

// Question Bank for Modern CSS Modules (Quizzes)
export const CSS_QUESTIONS: QuestionSeedItem[] = [
  // Module 1 Quiz
  {
    id: 'q-css-1-1',
    moduleId: 'mod-css-1',
    lessonId: 'les-css-1',
    title: 'Kepanjangan CSS',
    prompt: 'Apa kepanjangan resmi dari singkatan CSS dalam pengembangan web?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Cascading Style Sheets',
      'Computer Styled Syntax',
      'Creative System Sheets',
      'Color Styling Standard',
    ],
    correctAnswer: 'Cascading Style Sheets',
    explanation: 'CSS adalah singkatan dari Cascading Style Sheets, bahasa penata gaya visual dokumen web.',
  },
  {
    id: 'q-css-1-2',
    moduleId: 'mod-css-1',
    lessonId: 'les-css-1',
    title: 'Keunggulan External CSS',
    prompt: 'Mengapa penggunaan External CSS (<link rel="stylesheet" ...>) menjadi standar terbaik di industri web?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [
      'Memisahkan logika konten dari styling, mudah dirawat, dan file dapat dicache oleh browser sehingga web lebih cepat',
      'Hanya external CSS yang mendukung warna selain hitam',
      'External CSS otomatis membuat website menjadi aplikasi Android',
      'Tidak ada keunggulan, sama persis dengan inline style',
    ],
    correctAnswer: 'Memisahkan logika konten dari styling, mudah dirawat, dan file dapat dicache oleh browser sehingga web lebih cepat',
    explanation: 'External CSS memungkinkan caching efisien di browser dan menjaga file HTML tetap bersih dan terorganisir.',
  },

  // Module 2 Quiz
  {
    id: 'q-css-2-1',
    moduleId: 'mod-css-2',
    lessonId: 'les-css-2',
    title: 'Menghitung Spesifisitas',
    prompt: 'Di antara aturan berikut, mana yang memiliki prioritas spesifisitas paling tinggi untuk mewarnai teks judul?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 1,
    options: [
      '#header-utama (ID Selector)',
      '.judul-teks (Class Selector)',
      'h1 (Element Selector)',
      '* (Universal Selector)',
    ],
    correctAnswer: '#header-utama (ID Selector)',
    explanation: 'ID Selector memiliki bobot spesifisitas (0,1,0,0) yang jauh mengalahkan Class (0,0,1,0) dan Element (0,0,0,1).',
  },
  {
    id: 'q-css-2-2',
    moduleId: 'mod-css-2',
    lessonId: 'les-css-2',
    title: 'Inheritance Properti CSS',
    prompt: 'Manakah di antara properti CSS berikut yang nilainya diwariskan (inherited) secara otomatis dari elemen induk ke anaknya?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['color dan font-family', 'padding dan margin', 'border dan width', 'background-color dan display'],
    correctAnswer: 'color dan font-family',
    explanation: 'Properti teks seperti color, font-family, font-size, dan line-height diwariskan ke elemen anak, sedangkan properti kotak (margin, padding, border) tidak diwariskan.',
  },

  // Module 3 Quiz
  {
    id: 'q-css-3-1',
    moduleId: 'mod-css-3',
    lessonId: 'les-css-3',
    title: 'Perbedaan rem dan em',
    prompt: 'Apa perbedaan mendasar antara satuan rem dan em dalam CSS?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 1,
    options: [
      'rem relatif terhadap ukuran font elemen root <html>, sedangkan em relatif terhadap elemen induk atau dirinya sendiri',
      'rem hanya bisa untuk warna, em untuk ukuran',
      'rem selalu berukuran 100px tetap',
      'Keduanya sama persis tanpa perbedaan',
    ],
    correctAnswer: 'rem relatif terhadap ukuran font elemen root <html>, sedangkan em relatif terhadap elemen induk atau dirinya sendiri',
    explanation: 'rem (Root EM) konsisten mengacu pada font root <html>, sehingga menghindari masalah efek pengali bertumpuk (compounding) pada em bertingkat.',
  },
  {
    id: 'q-css-3-2',
    moduleId: 'mod-css-3',
    lessonId: 'les-css-3',
    title: 'Satuan Viewport Height',
    prompt: 'Satuan CSS apa yang mewakili 1% dari total tinggi layar viewport browser?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'vh',
    explanation: '1vh sama dengan 1% dari tinggi jendela tampilan (viewport height).',
    evaluationConfig: { acceptedAlternatives: ['vh unit', 'viewport height'] },
  },

  // Module 4 Quiz
  {
    id: 'q-css-4-1',
    moduleId: 'mod-css-4',
    lessonId: 'les-css-4',
    title: 'Tujuan box-sizing: border-box',
    prompt: 'Mengapa deklarasi *, *::before, *::after { box-sizing: border-box; } sangat penting di awal file CSS?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Agar padding dan border tidak menambah lebar total elemen melebihi deklarasi width',
      'Agar semua gambar menjadi bulat',
      'Agar font teks menjadi otomatis tebal',
      'Agar website tidak bisa di-scroll',
    ],
    correctAnswer: 'Agar padding dan border tidak menambah lebar total elemen melebihi deklarasi width',
    explanation: 'Dengan border-box, jika elemen diberi width: 200px dan padding: 20px, total lebarnya tetap tepat 200px.',
  },
  {
    id: 'q-css-4-2',
    moduleId: 'mod-css-4',
    lessonId: 'les-css-4',
    title: 'Margin Collapsing',
    prompt: 'Margin collapsing terjadi pada margin horizontal (kiri dan kanan) elemen bersebelahan.',
    type: 'TRUE_FALSE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Salah',
    explanation: 'Salah! Margin collapsing hanya terjadi pada margin vertikal (atas dan bawah) antar elemen blok yang bersentuhan.',
  },

  // Module 5 Quiz
  {
    id: 'q-css-5-1',
    moduleId: 'mod-css-5',
    lessonId: 'les-css-5',
    title: 'Perilaku display: none',
    prompt: 'Apa yang terjadi pada elemen yang diberi deklarasi display: none;?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Elemen tersembunyi total dan ruang kosongnya tidak memakan tempat di layout',
      'Elemen tetap memakan ruang kosong transparan',
      'Elemen berubah menjadi abu-abu pudar',
      'Elemen terhapus permanen dari server database',
    ],
    correctAnswer: 'Elemen tersembunyi total dan ruang kosongnya tidak memakan tempat di layout',
    explanation: 'display: none menyembunyikan elemen dan menghilangkannya dari aliran dokumen (berbeda dengan visibility: hidden yang masih menyisakan ruang kosong).',
  },
  {
    id: 'q-css-5-2',
    moduleId: 'mod-css-5',
    lessonId: 'les-css-5',
    title: 'Nilai Default Position',
    prompt: 'Apa nilai default properti position untuk setiap elemen HTML jika tidak diatur secara eksplisit?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'static',
    explanation: 'Semua elemen HTML memiliki position: static secara default, di mana elemen mengalir normal sesuai urutan markup.',
    evaluationConfig: { acceptedAlternatives: ['position: static'] },
  },

  // Module 6 Quiz
  {
    id: 'q-css-6-1',
    moduleId: 'mod-css-6',
    lessonId: 'les-css-6',
    title: 'Perataan Cross Axis Flexbox',
    prompt: 'Properti Flexbox apa yang digunakan untuk mengatur perataan elemen di sepanjang sumbu silang (Cross Axis)?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['align-items', 'justify-content', 'flex-direction', 'align-content'],
    correctAnswer: 'align-items',
    explanation: 'align-items mengontrol posisi elemen pada sumbu silang (tegak lurus terhadap main axis).',
  },
  {
    id: 'q-css-6-2',
    moduleId: 'mod-css-6',
    lessonId: 'les-css-6',
    title: 'Jarak Bersih dengan Gap',
    prompt: 'Properti modern apa yang digunakan di dalam Flexbox atau Grid untuk memberikan jarak seragam antar anak elemen?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'gap',
    explanation: 'Properti gap memberikan ruang jarak bersih antar item tanpa perlu margin pada elemen terakhir.',
    evaluationConfig: { acceptedAlternatives: ['gap;', 'properti gap'] },
  },

  // Module 7 Quiz
  {
    id: 'q-css-7-1',
    moduleId: 'mod-css-7',
    lessonId: 'les-css-7',
    title: 'Dimensi CSS Grid vs Flexbox',
    prompt: 'Pernyataan mana yang paling tepat membedakan peran CSS Grid dan Flexbox?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'CSS Grid dirancang untuk tata letak 2 dimensi (baris dan kolom), sedangkan Flexbox untuk tata letak 1 dimensi (baris ATAU kolom)',
      'CSS Grid hanya bisa berjalan di Google Chrome',
      'Flexbox hanya bisa dipakai untuk teks, CSS Grid untuk gambar',
      'Keduanya sama persis dan saling menggantikan tanpa perbedaan',
    ],
    correctAnswer: 'CSS Grid dirancang untuk tata letak 2 dimensi (baris dan kolom), sedangkan Flexbox untuk tata letak 1 dimensi (baris ATAU kolom)',
    explanation: 'CSS Grid unggul dalam tata letak makro 2D sistem koordinat, sementara Flexbox unggul dalam penataan linier 1D komponen UI.',
  },
  {
    id: 'q-css-7-2',
    moduleId: 'mod-css-7',
    lessonId: 'les-css-7',
    title: 'Satuan fr dalam CSS Grid',
    prompt: 'Satuan fr (fractional unit) dalam CSS Grid digunakan untuk mendistribusikan sisa ruang kosong kontainer.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! 1fr mewakili 1 bagian fraksi dari ruang bebas yang tersedia di dalam kontainer grid.',
  },

  // Module 8 Quiz
  {
    id: 'q-css-8-1',
    moduleId: 'mod-css-8',
    lessonId: 'les-css-8',
    title: 'Strategi Mobile-First',
    prompt: 'Dalam pendekatan Mobile-First, jenis query media apa yang paling umum digunakan untuk memperluas layout ke layar yang lebih besar?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['@media (min-width: ...)', '@media (max-width: ...)', '@media (orientation: landscape)', '@media (device-pixel-ratio: 2)'],
    correctAnswer: '@media (min-width: ...)',
    explanation: 'Mobile-first menggunakan min-width: kode dasar ditulis untuk HP tanpa query, lalu min-width menambahkan styling untuk tablet/desktop saat layar bertambah lebar.',
  },
  {
    id: 'q-css-8-2',
    moduleId: 'mod-css-8',
    lessonId: 'les-css-8',
    title: 'Fungsi CSS clamp()',
    prompt: 'Fungsi CSS apa yang menerima 3 parameter (nilai minimum, nilai preferensi ideal, nilai maksimum) untuk menghasilkan nilai fluida dinamis?',
    type: 'FILL_IN_BLANK',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'clamp()',
    explanation: 'Fungsi clamp(min, val, max) menjaga nilai berada di antara batas minimum dan maksimum.',
    evaluationConfig: { acceptedAlternatives: ['clamp', 'clamp(min, preferred, max)'] },
  },

  // Module 9 Quiz
  {
    id: 'q-css-9-1',
    moduleId: 'mod-css-9',
    lessonId: 'les-css-9',
    title: 'Deklarasi Variabel CSS Global',
    prompt: 'Di manakah selector terbaik untuk mendefinisikan Custom Properties (variabel CSS) global agar dapat diakses di seluruh dokumen?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [':root', 'body', 'html', '*'],
    correctAnswer: ':root',
    explanation: ':root merepresentasikan elemen tertinggi dari pohon dokumen HTML dan memiliki spesifisitas standar untuk variabel tema.',
  },
  {
    id: 'q-css-9-2',
    moduleId: 'mod-css-9',
    lessonId: 'les-css-9',
    title: 'Aturan Keyframes',
    prompt: 'Kata kunci CSS apa yang digunakan untuk mendefinisikan langkah-langkah tahapan animasi visual (misal dari 0% hingga 100%)?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: '@keyframes',
    explanation: '@keyframes digunakan untuk mendefinisikan timeline animasi CSS secara bertahap.',
    evaluationConfig: { acceptedAlternatives: ['keyframes', '@keyframe'] },
  },

  // Module 10 Quiz
  {
    id: 'q-css-10-1',
    moduleId: 'mod-css-10',
    lessonId: 'les-css-10',
    title: 'Aksesibilitas Tombol Interaktif',
    prompt: 'Saat memberikan efek :hover pada tombol kartu landing page, mengapa kita juga perlu menyertakan aturan :focus-visible?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Agar pengguna yang menavigasi website dengan keyboard (tombol Tab) dapat melihat dengan jelas tombol mana yang sedang aktif',
      'Agar tombol berkedip warna pelangi',
      'Agar kursor mouse tidak bisa bergerak',
      'Hanya formalitas tanpa pengaruh apapun',
    ],
    correctAnswer: 'Agar pengguna yang menavigasi website dengan keyboard (tombol Tab) dapat melihat dengan jelas tombol mana yang sedang aktif',
    explanation: ':focus-visible adalah pilar penting aksesibilitas web untuk navigasi keyboard non-mouse.',
  },
  {
    id: 'q-css-10-2',
    moduleId: 'mod-css-10',
    lessonId: 'les-css-10',
    title: 'Tata Letak Responsif Auto-fit',
    prompt: 'Deklarasi repeat(auto-fit, minmax(280px, 1fr)) memungkinkan grid membungkus kartu secara responsif tanpa perlu media query tambahan.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Kombinasi auto-fit dan minmax secara cerdas menghitung jumlah kolom yang muat di kontainer secara dinamis.',
  },
];
