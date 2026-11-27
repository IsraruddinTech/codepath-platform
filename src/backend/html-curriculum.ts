import { LearningPath, Module, Lesson, LessonBlock, Challenge, ChallengeOption, ChallengeAnswer } from './types';
import { QuestionSeedItem } from './question-bank';

export const HTML_PATH_ID = 'lp-html-intro';

export const HTML_LEARNING_PATH: LearningPath = {
  id: HTML_PATH_ID,
  title: 'HTML Fundamentals',
  slug: 'html-fundamentals',
  description:
    'Pelajari pondasi dasar web dari nol dengan HTML modern. Pahami struktur dokumen standar, elemen semantik HTML5, formulir interaktif, tabel, multimedia, hingga aksesibilitas (a11y) dan SEO.',
  language: 'HTML',
  level: 'Pemula (Beginner)',
  orderIndex: 2,
  status: 'PUBLISHED',
  createdAt: '2026-10-24T00:00:00.000Z',
  updatedAt: '2026-10-24T00:00:00.000Z',
};

// 10 Modules for HTML Fundamentals
export const HTML_MODULES: Module[] = [
  {
    id: 'mod-html-1',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 1 — Pengenalan HTML & Struktur Dokumen',
    description: 'Pahami apa itu HTML, anatomi elemen (tag pembuka, konten, tag penutup), dan struktur wajib dokumen HTML5 standar.',
    orderIndex: 1,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-2',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 2 — Heading, Paragraf, dan Format Teks',
    description: 'Hierarki heading h1 sampai h6, paragraf, pemisah, dan formatting teks semantik (strong, em, mark, blockquote).',
    orderIndex: 2,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-3',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 3 — Link, Gambar, dan Path File',
    description: 'Membuat hyperlink navigasi aman, menyematkan gambar dengan alt text aksesibel, dan perbedaan path relatif vs absolut.',
    orderIndex: 3,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-4',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 4 — List dan Tabel Terstruktur',
    description: 'Menyusun daftar unordered (ul), ordered (ol), description list (dl), serta tabel data lengkap dengan caption, thead, tbody, th, dan td.',
    orderIndex: 4,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-5',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 5 — Elemen Semantik HTML5',
    description: 'Menghindari div soup dengan elemen bermakna: header, nav, main, article, section, aside, footer, figure, dan figcaption.',
    orderIndex: 5,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-6',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 6 — Formulir dan Input Pengguna',
    description: 'Membangun formulir interaktif dengan form, label berpasangan, beragam tipe input modern, textarea, select, dan validasi bawaan browser.',
    orderIndex: 6,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-7',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 7 — Audio, Video, dan Embed Multimedia',
    description: 'Menyematkan pemutar audio dan video native HTML5 dengan kontrol ramah pengguna, poster, source cadangan, dan iframe yang aman.',
    orderIndex: 7,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-8',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 8 — Atribut Global, Class, dan ID',
    description: 'Perbedaan mendasar ID unik vs Class reusable, atribut global seperti title, hidden, tabindex, lang, serta data-* kustom.',
    orderIndex: 8,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-9',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 9 — Aksesibilitas (a11y) & SEO Dasar',
    description: 'Membangun web yang inklusif untuk semua pengguna: alt text deskriptif, navigasi keyboard, hirarki heading, meta description, dan Open Graph.',
    orderIndex: 9,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'mod-html-10',
    learningPathId: HTML_PATH_ID,
    title: 'Modul 10 — Proyek Mini: Halaman Profil Portofolio',
    description: 'Proyek akhir terpadu: membangun halaman portofolio pribadi lengkap dengan elemen semantik, bio, keahlian, form kontak, dan footer.',
    orderIndex: 10,
    status: 'PUBLISHED',
    passingScore: 70,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
];

// 10 Detailed Lessons for HTML Fundamentals
export const HTML_LESSONS: Lesson[] = [
  {
    id: 'les-html-1',
    moduleId: 'mod-html-1',
    title: 'Pondasi HTML dan Kerangka Dokumen Standar',
    slug: 'pondasi-html-dan-kerangka-dokumen-standar',
    summary: 'Pelajari peran HyperText Markup Language, anatomi tag dan elemen, serta struktur wajib <!DOCTYPE html>, <html>, <head>, dan <body>.',
    objectives: [
      'Memahami fungsi HTML sebagai kerangka struktural halaman web.',
      'Membedakan tag pembuka, isi elemen, tag penutup, dan void (self-closing) elements.',
      'Menulis struktur lengkap dokumen HTML5 standar beserta meta charset dan viewport.',
    ],
    estimatedMinutes: 15,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-2',
    moduleId: 'mod-html-2',
    title: 'Menyusun Konten dengan Heading, Paragraf, dan Format Teks',
    slug: 'heading-paragraf-dan-format-teks',
    summary: 'Kuasai hierarki heading h1-h6 untuk SEO & pembaca layar, penataan paragraf, serta tag semantik strong, em, mark, dan blockquote.',
    objectives: [
      'Menyusun struktur hirarkis konten menggunakan heading yang benar (h1 sampai h6).',
      'Menggunakan elemen semantik seperti <strong> dan <em> alih-alih sekadar tag visual usang.',
      'Menyajikan kutipan dan referensi menggunakan blockquote dan cite.',
    ],
    estimatedMinutes: 15,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-3',
    moduleId: 'mod-html-3',
    title: 'Hyperlink Navigasi, Gambar Responsif, dan Path File',
    slug: 'link-gambar-dan-path-file',
    summary: 'Hubungkan halaman dengan link aman (noopener noreferrer), tampilkan gambar ber-alt text, dan pahami jalur file absolut vs relatif.',
    objectives: [
      'Membuat hyperlink internal, eksternal, anchor hash, dan email.',
      'Menyematkan elemen gambar <img> dengan atribut src dan alt deskriptif.',
      'Menghindari broken link dengan navigasi path relatif (./, ../, /).',
    ],
    estimatedMinutes: 18,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-4',
    moduleId: 'mod-html-4',
    title: 'Daftar List dan Tabel Data Terstruktur',
    slug: 'list-dan-tabel-terstruktur',
    summary: 'Gunakan ul, ol, dan dl untuk daftar informasi, serta rancang tabel tabular dengan thead, tbody, th scope, colspan, dan caption.',
    objectives: [
      'Memilih jenis list yang tepat: unordered (bullet), ordered (nomor), atau description list.',
      'Membangun tabel data yang rapi dan aksesibel dengan elemen <caption>, <th>, dan <scope>.',
      'Menggabungkan baris dan kolom dengan atribut colspan dan rowspan.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-5',
    moduleId: 'mod-html-5',
    title: 'Struktur Web Modern dengan Elemen Semantik HTML5',
    slug: 'elemen-semantik-html5',
    summary: 'Tinggalkan kebiasaan membungkus seluruh konten dengan <div>. Gunakan header, nav, main, article, section, aside, dan footer.',
    objectives: [
      'Menjelaskan keuntungan Semantic HTML untuk aksesibilitas, SEO, dan kemudahan perawatan kode.',
      'Menempatkan elemen <main>, <header>, <nav>, dan <footer> secara tepat.',
      'Membedakan penggunaan <article> (konten mandiri) dan <section> (bagian tematik).',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-6',
    moduleId: 'mod-html-6',
    title: 'Formulir Interaktif dan Validasi Input Pengguna',
    slug: 'formulir-dan-input-pengguna',
    summary: 'Koneksikan label dan input, gunakan beragam type input (email, password, number, radio, checkbox), textarea, select, dan validasi html5.',
    objectives: [
      'Memasangkan elemen <label for="..."> dengan <input id="..."> demi aksesibilitas maksimal.',
      'Memanfaatkan tipe input HTML5 modern yang memicu keyboard ramah gawai mobile.',
      'Menerapkan validasi dasar seperti required, min/max, dan pattern tanpa JavaScript.',
    ],
    estimatedMinutes: 22,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-7',
    moduleId: 'mod-html-7',
    title: 'Multimedia Native: Audio, Video, dan Aman Menggunakan Iframe',
    slug: 'audio-video-dan-embed-multimedia',
    summary: 'Sematkan media modern dengan tag <audio> dan <video> native tanpa plugin eksternal, serta integrasikan iframe secara aman.',
    objectives: [
      'Menyajikan audio dan video dengan atribut controls, poster, dan multi-format <source>.',
      'Memahami kebijakan browser modern mengenai autoplay dan keharusan mute.',
      'Menyematkan konten eksternal melalui <iframe> dengan atribut title dan loading="lazy".',
    ],
    estimatedMinutes: 18,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-8',
    moduleId: 'mod-html-8',
    title: 'Manajemen Elemen: ID Unik, Class Reusable, dan Atribut Global',
    slug: 'atribut-class-dan-id',
    summary: 'Pahami kapan harus menggunakan ID dan kapan menggunakan Class, serta manfaatkan atribut global title, hidden, tabindex, dan data-*.',
    objectives: [
      'Membedakan peran ID unik per halaman dengan Class yang dapat dipakai berulang kali.',
      'Menggunakan dataset kustom data-* untuk menyimpan informasi tambahan bagi CSS & JavaScript.',
      'Menjaga konsistensi penamaan atribut standar industri.',
    ],
    estimatedMinutes: 16,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-9',
    moduleId: 'mod-html-9',
    title: 'Aksesibilitas Web (a11y) dan Optimasi Mesin Pencari (SEO)',
    slug: 'aksesibilitas-dan-seo-dasar',
    summary: 'Bangun situs yang dapat diakses siapa saja: alt text deskriptif, tombol asli, struktur heading, meta tags SEO, dan Open Graph share card.',
    objectives: [
      'Menerapkan prinsip Web Content Accessibility Guidelines (WCAG) dasar pada markup HTML.',
      'Menulis meta tags penting di <head> untuk ranking Google dan kartu media sosial.',
      'Menggunakan atribut lang="id" dan tag semantik agar screen reader bekerja optimal.',
    ],
    estimatedMinutes: 20,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
  {
    id: 'les-html-10',
    moduleId: 'mod-html-10',
    title: 'Proyek Akhir Terpadu: Halaman Portofolio Personal',
    slug: 'proyek-mini-halaman-profil-pribadi',
    summary: 'Satukan seluruh kemampuan HTML-mu dengan merancang halaman profil personal yang semantik, aksesibel, dan terstruktur rapi.',
    objectives: [
      'Menggabungkan elemen semantik, gambar profil, tabel info, dan tautan navigasi.',
      'Menyediakan formulir kontak pengguna dengan validasi dan aksesibilitas penuh.',
      'Menghasilkan dokumen HTML5 valid yang siap dihias dengan CSS.',
    ],
    estimatedMinutes: 25,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
  },
];

// Rich Educational Lesson Blocks for HTML
export const HTML_LESSON_BLOCKS: Record<string, Array<Omit<LessonBlock, 'id' | 'lessonId' | 'createdAt' | 'updatedAt'>>> = {
  'les-html-1': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Apa Itu HTML?' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'HTML adalah singkatan dari HyperText Markup Language. HTML bukanlah bahasa pemrograman logika (seperti JavaScript atau Python), melainkan bahasa markup yang bertugas mendefinisikan struktur kerangka konten dari sebuah halaman web. Jika website diibaratkan seperti sebuah rumah, maka HTML adalah pondasi beton, tiang penyangga, dan susunan dinding batanya.',
      },
      orderIndex: 2,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'info',
        title: 'Peran Tiga Pilar Web',
        text: '1. HTML menyusun isi dan kerangka (struktur).\n2. CSS mengatur warna, ukuran, tata letak, dan animasi (estetika).\n3. JavaScript memberikan interaktivitas dan logika aksi (perilaku).',
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Anatomi Sebuah Elemen HTML' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Sebagian besar elemen HTML tersusun atas tiga bagian utama: tag pembuka (<tag>), konten teks/elemen di dalamnya, dan tag penutup (</tag>). Selain itu, tag pembuka bisa memiliki atribut untuk memberikan informasi ekstra.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Contoh Anatomi Elemen Paragraf dengan Atribut Class',
        code: '<p class="catatan-belajar">Halo Capybara, saya sedang belajar HTML!</p>',
      },
      orderIndex: 6,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          '<p>: Tag pembuka (Opening tag) yang memberitahu browser ini adalah paragraf.',
          'class="catatan-belajar": Atribut elemen yang terdiri dari nama atribut (class) dan nilainya ("catatan-belajar").',
          'Halo Capybara...: Konten teks yang akan dibaca oleh pengunjung website.',
          '</p>: Tag penutup (Closing tag) yang ditandai dengan garis miring.',
        ],
      },
      orderIndex: 7,
    },
    {
      type: 'heading',
      content: { level: 2, text: '3. Struktur Lengkap Dokumen HTML5' },
      orderIndex: 8,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Setiap halaman web modern wajib memiliki kerangka standar seperti di bawah ini agar browser dapat me-render dokumen dalam mode standar (standards mode) dan mendukung tampilan mobile.',
      },
      orderIndex: 9,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Kerangka Dasar Dokumen HTML5 Standar',
        code: `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Situs Pertamaku — CodePath</title>
  </head>
  <body>
    <h1>Selamat Datang di Dunia Web!</h1>
    <p>Ini adalah halaman web pertama yang saya buat secara terstruktur.</p>
  </body>
</html>`,
      },
      orderIndex: 10,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          '<!DOCTYPE html>: Deklarasi versi HTML yang digunakan (HTML5). Wajib diletakkan di baris paling atas.',
          '<html lang="id">: Elemen induk (root) dari seluruh dokumen. Atribut lang="id" memberi tahu mesin pencari dan screen reader bahwa bahasa dokumen adalah Bahasa Indonesia.',
          '<head>: Berisi metadata (informasi teknis tentang halaman) yang tidak langsung terlihat di layar konten.',
          '<meta charset="UTF-8">: Pengkodean karakter universal agar huruf, angka, dan emoji dapat ditampilkan tanpa eror.',
          '<meta name="viewport" ...>: Pengaturan wajib agar website tampil proporsional di smartphone dan tablet.',
          '<title>: Judul halaman yang muncul di tab browser pengguna.',
          '<body>: Seluruh konten visual yang dilihat dan diinteraksikan oleh pengunjung website.',
        ],
      },
      orderIndex: 11,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'tip',
        title: 'Tips Capybara: Void Elements',
        text: 'Beberapa elemen tidak memiliki konten atau tag penutup, seperti <meta>, <img>, <br>, dan <hr>. Elemen semacam ini disebut Void Elements (atau self-closing elements).',
      },
      orderIndex: 12,
    },
  ],

  'les-html-2': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Hierarki Heading (h1 sampai h6)' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'HTML menyediakan 6 tingkatan heading dari <h1> (paling utama / judul halaman) hingga <h6> (sub-bagian terkecil). Heading bukan sekadar alat untuk memperbesar ukuran huruf, melainkan penentu struktur logika dokumen bagi pembaca layar (screen reader) dan algoritma mesin pencari Google.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Hierarki Heading yang Logis dan Benar',
        code: `<h1>Panduan Lengkap Belajar Web</h1>
<h2>1. Pengenalan HTML</h2>
<h3>1.1. Mengapa HTML Penting?</h3>
<h3>1.2. Anatomi Tag</h3>
<h2>2. Pengenalan CSS</h2>`,
      },
      orderIndex: 3,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'warning',
        title: 'Aturan Emas Heading',
        text: 'Jangan melompati tingkatan heading (misalnya dari <h1> langsung ke <h3> tanpa <h2>). Pastikan juga hanya ada 1 buah <h1> di setiap halaman sebagai penanda topik utama.',
      },
      orderIndex: 4,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Paragraf, Pemisah Garis, dan Format Semantik' },
      orderIndex: 5,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Elemen <p> digunakan untuk membungkus blok teks paragraf. Selain itu, HTML modern membedakan elemen dengan makna semantik dan elemen usang yang hanya bersifat visual:',
      },
      orderIndex: 6,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Formatting Teks Semantik Modern',
        code: `<p>
  Belajar coding membutuhkan <strong>ketekunan</strong> dan <em>konsistensi</em> setiap hari.
  Kita juga bisa menandai teks penting dengan <mark>warna stabilo</mark>,
  serta menyertakan singkatan teknis atau kutipan singkat.
</p>
<hr />
<blockquote cite="https://codepath.id">
  "Konsistensi kecil setiap hari akan menghasilkan dampak besar di kemudian hari."
</blockquote>`,
      },
      orderIndex: 7,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          '<strong>: Memberikan penekanan penting (strong importance) dan diucapkan lebih tegas oleh screen reader. Hindari penggunaan tag usang <b> untuk teks penting.',
          '<em>: Memberikan penekanan nada bicara (stress emphasis). Hindari penggunaan tag usang <i> jika maknanya memang penekanan.',
          '<mark>: Menyoroti teks seperti stabilo kuning.',
          '<small>: Menampilkan teks catatan kaki atau klausul hak cipta.',
          '<hr>: Horisontal thematic break untuk memisahkan topik pembahasan secara semantik.',
          '<blockquote>: Kutipan panjang dari sumber eksternal.',
        ],
      },
      orderIndex: 8,
    },
  ],

  'les-html-3': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Hyperlink: Menghubungkan Jagat Web' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Kekuatan utama World Wide Web terletak pada tautan (hyperlink) menggunakan tag <a> (anchor). Atribut href (hypertext reference) menentukan alamat tujuan tautan.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Contoh Variasi Tautan Hyperlink Aman',
        code: `<!-- Tautan Eksternal Aman -->
<a href="https://google.com" target="_blank" rel="noopener noreferrer">Buka Google di Tab Baru</a>

<!-- Tautan Internal Halaman yang Sama (Anchor Hash) -->
<a href="#kontak-saya">Lompat ke Formulir Kontak</a>

<!-- Tautan Email & Telepon Langsung -->
<a href="mailto:halo@codepath.id">Kirim Email ke Kami</a>
<a href="tel:+628123456789">Hubungi Kami</a>`,
      },
      orderIndex: 3,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'danger',
        title: 'Keamanan Tabnabbing: rel="noopener noreferrer"',
        text: 'Saat menggunakan target="_blank", selalu sertakan rel="noopener noreferrer". Tanpa atribut ini, tab halaman yang baru dibuka dapat memanipulasi halaman aslimu melalui objek window.opener (kerentanan reverse tabnabbing).',
      },
      orderIndex: 4,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Menyematkan Gambar dengan Benar' },
      orderIndex: 5,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Elemen <img> adalah void element yang memerlukan atribut src (sumber gambar) dan alt (alternative text deskriptif).',
      },
      orderIndex: 6,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Penerapan Elemen Gambar Aksesibel & Cepat',
        code: `<img 
  src="/assets/mascot/capybara-laptop-clean.png" 
  alt="Rara si capybara santai mengetik kode di depan laptop"
  width="400"
  height="300"
  loading="lazy"
/>`,
      },
      orderIndex: 7,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'alt wajib diisi: Jika koneksi internet lambat atau gambar rusak, teks alt akan muncul sebagai gantinya. Teks alt juga dibacakan oleh pembaca layar tunanetra.',
          'loading="lazy": Menunda pemuatan gambar di luar layar hingga pengguna men-scroll ke posisinya (menghemat kuota internet dan mempercepat loading situs).',
          'width & height eksplisit: Mencegah Cumulative Layout Shift (CLS) saat gambar baru selesai dimuat.',
        ],
      },
      orderIndex: 8,
    },
  ],

  'les-html-4': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Daftar List: Unordered, Ordered, dan Description' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Untuk menyajikan daftar hal atau langkah instruksi, jangan pernah menggunakan paragraf dengan simbol strip manual. Gunakan elemen list resmi agar dikenali oleh browser dan pembaca layar.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Tiga Jenis List dalam HTML',
        code: `<!-- 1. Unordered List (Daftar Poin / Bullet) -->
<ul>
  <li>Air minum hangat</li>
  <li>Laptop atau smartphone</li>
  <li>Koneksi internet stabil</li>
</ul>

<!-- 2. Ordered List (Daftar Urutan Berangka) -->
<ol>
  <li>Buka browser Google Chrome atau Firefox</li>
  <li>Masuk ke platform belajar CodePath</li>
  <li>Pilih materi yang ingin dipelajari</li>
</ol>

<!-- 3. Description List (Daftar Istilah & Penjelasan) -->
<dl>
  <dt>HTML</dt>
  <dd>Bahasa penata struktur dasar dokumen web.</dd>
  <dt>CSS</dt>
  <dd>Bahasa penata gaya visual dan tata letak halaman.</dd>
</dl>`,
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Tabel Data Terstruktur dan Aksesibel' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Tabel dibuat menggunakan tag <table> untuk menyajikan data tabular berbaris dan berkolom. Hindari menggunakan tabel untuk tata letak halaman (layout).',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Struktur Tabel Data Lengkap dan Aksesibel',
        code: `<table border="1">
  <caption>Daftar Modul Belajar CodePath</caption>
  <thead>
    <tr>
      <th scope="col">Modul</th>
      <th scope="col">Topik</th>
      <th scope="col">Perkiraan Waktu</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Modul 1</td>
      <td>Pengenalan HTML</td>
      <td>15 Menit</td>
    </tr>
    <tr>
      <td>Modul 2</td>
      <td>Heading & Paragraf</td>
      <td>15 Menit</td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <th scope="row" colspan="2">Total Waktu Belajar</th>
      <td>30 Menit</td>
    </tr>
  </tfoot>
</table>`,
      },
      orderIndex: 6,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          '<caption>: Judul tabel yang dibacakan terlebih dahulu oleh screen reader.',
          '<thead> & <tbody> & <tfoot>: Memisahkan bagian kepala tabel, isi data utama, dan ringkasan footer.',
          '<th> dengan scope="col" atau scope="row": Menjelaskan sel header apakah berlaku untuk satu kolom ke bawah atau baris ke samping.',
          'colspan & rowspan: Menggabungkan beberapa kolom atau baris menjadi satu sel.',
        ],
      },
      orderIndex: 7,
    },
  ],

  'les-html-5': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Mengapa Semantic HTML Sangat Penting?' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Pada era HTML lama, pengembang sering membungkus seluruh konten dengan tag <div> tanpa makna (dikenal sebagai "div soup"). HTML5 memperkenalkan elemen semantik yang secara gamblang mendeskripsikan arti konten tersebut kepada browser, pengembang lain, dan mesin pencari.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Struktur Halaman Web Semantik HTML5',
        code: `<header>
  <h1>CodePath — Ruang Belajar Coding</h1>
  <nav aria-label="Navigasi Utama">
    <ul>
      <li><a href="#materi">Materi</a></li>
      <li><a href="#kuis">Kuis</a></li>
      <li><a href="#kontak">Kontak</a></li>
    </ul>
  </nav>
</header>

<main>
  <article>
    <h2>Mengenal Semantic HTML5</h2>
    <p>Semantic HTML membuat situs kita ramah bagi pengguna pembaca layar tunanetra.</p>
    
    <figure>
      <img src="/assets/mascot/capybara-sprout-clean.png" alt="Capybara dengan tunas daun di kepalanya" />
      <figcaption>Gambar 1: Rara yang sabar mendampingi belajarmu.</figcaption>
    </figure>
  </article>

  <aside>
    <h3>Tips Belajar Hari Ini</h3>
    <p>Istirahat sejenak setiap 25 menit agar pikiran tetap segar!</p>
  </aside>
</main>

<footer>
  <p>&copy; 2026 CodePath. Hak cipta dilindungi.</p>
</footer>`,
      },
      orderIndex: 3,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          '<header>: Wadah kepala halaman atau artikel (biasanya berisi judul, logo, atau banner).',
          '<nav>: Blok navigasi utama website.',
          '<main>: Konten utama halaman. HANYA BOLEH ADA 1 elemen <main> per dokumen!',
          '<article>: Bagian konten independen yang dapat berdiri sendiri jika dibagikan ke situs lain (contoh: postingan blog, berita, komentar).',
          '<section>: Bagian tematik dokumen yang biasanya memiliki heading tersendiri.',
          '<aside>: Konten sampingan yang terkait secara tidak langsung (sidebar, banner promosi, tips).',
          '<footer>: Catatan kaki halaman (hak cipta, tautan bantuan, informasi kontak).',
          '<figure> & <figcaption>: Pasangan gambar/diagram beserta keterangan takarirnya.',
        ],
      },
      orderIndex: 4,
    },
  ],

  'les-html-6': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Anatomi Formulir HTML' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Formulir (<form>) memungkinkan pengunjung memasukkan data ke sistem. Setiap input wajib dipasangkan secara eksplisit dengan tag <label> menggunakan atribut for yang merujuk pada id input terkait.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Formulir Pendaftaran Lengkap dan Aksesibel',
        code: `<form action="/api/submit" method="POST">
  <!-- Input Teks & Email Berpasangan Label -->
  <div>
    <label for="namaLengkap">Nama Lengkap:</label>
    <input type="text" id="namaLengkap" name="nama" required minlength="3" placeholder="Contoh: Budi Santoso" />
  </div>

  <div>
    <label for="emailUser">Alamat Email:</label>
    <input type="email" id="emailUser" name="email" required placeholder="nama@email.com" />
  </div>

  <div>
    <label for="usia">Usia (Tahun):</label>
    <input type="number" id="usia" name="usia" min="10" max="100" />
  </div>

  <!-- Pilihan Dropdown Select -->
  <div>
    <label for="jalurBelajar">Pilihan Jalur Belajar:</label>
    <select id="jalurBelajar" name="jalur">
      <option value="html">HTML Fundamentals</option>
      <option value="css">Modern CSS</option>
      <option value="js">JavaScript untuk Pemula</option>
    </select>
  </div>

  <!-- Radio Button (Name harus sama agar saling eksklusif) -->
  <fieldset>
    <legend>Pilih Waktu Belajar Favorit:</legend>
    <label>
      <input type="radio" name="waktu" value="pagi" checked /> Pagi Hari
    </label>
    <label>
      <input type="radio" name="waktu" value="malam" /> Malam Hari
    </label>
  </fieldset>

  <!-- Textarea Catatan -->
  <div>
    <label for="pesan">Pesan / Target Belajarmu:</label>
    <textarea id="pesan" name="pesan" rows="4" placeholder="Tuliskan harapanmu..."></textarea>
  </div>

  <!-- Tombol Aksi Form -->
  <button type="submit">Kirim Pendaftaran</button>
  <button type="reset">Bersihkan Formulir</button>
</form>`,
      },
      orderIndex: 3,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'label for="id": Membuat label dapat diklik untuk memfokuskan kursor ke dalam kotak input.',
          'type="email" / type="number": Memunculkan keyboard khusus huruf @ atau papan angka di ponsel.',
          'required: Mencegah form dikirim jika kolom input masih kosong.',
          '<fieldset> & <legend>: Mengelompokkan pilihan radio button atau checkbox secara semantik.',
        ],
      },
      orderIndex: 4,
    },
  ],

  'les-html-7': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Audio dan Video Native HTML5' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Sebelum HTML5, pemutaran video memerlukan plugin Flash yang berat dan rawan celah keamanan. Kini browser modern dapat memutar media secara native dan cepat menggunakan elemen <audio> dan <video>.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Penerapan Pemutar Audio dan Video',
        code: `<!-- 1. Pemutar Audio -->
<audio controls preload="metadata">
  <source src="suara-gemericik-air.mp3" type="audio/mpeg" />
  <source src="suara-gemericik-air.ogg" type="audio/ogg" />
  Browser Anda tidak mendukung pemutar audio native HTML5.
</audio>

<!-- 2. Pemutar Video Responsif -->
<video controls width="640" height="360" poster="thumbnail-capybara.jpg" preload="none">
  <source src="tutorial-html.mp4" type="video/mp4" />
  <source src="tutorial-html.webm" type="video/webm" />
  <p>Browser Anda tidak mendukung tag video HTML5. Silakan unduh video secara langsung.</p>
</video>`,
      },
      orderIndex: 3,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'info',
        title: 'Kebijakan Autoplay Browser',
        text: 'Browser modern melarang video atau audio memutar suara secara otomatis (autoplay) tanpa interaksi pengguna. Jika ingin menggunakan autoplay pada video presentasi, kamu wajib menambahkan atribut muted: <video autoplay muted loop ...>',
      },
      orderIndex: 4,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Menyematkan Konten Eksternal dengan Iframe' },
      orderIndex: 5,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Tag <iframe> (inline frame) menyematkan dokumen atau media eksternal (seperti peta Google Maps atau video) ke dalam halaman web kita.',
      },
      orderIndex: 6,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Penerapan Iframe yang Aman dan Cepat',
        code: `<iframe
  src="https://example.com/embed-widget"
  title="Peta Lokasi Komunitas Belajar CodePath"
  width="600"
  height="400"
  loading="lazy"
  allowfullscreen
></iframe>`,
      },
      orderIndex: 7,
    },
  ],

  'les-html-8': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Perbedaan Mendasar ID vs Class' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Dua atribut yang paling sering digunakan untuk menghubungkan HTML dengan CSS dan JavaScript adalah id dan class. Memahami perbedaan keduanya adalah kunci penulisan kode yang bersih:',
      },
      orderIndex: 2,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'ID (id="..."): Harus UNIK di seluruh dokumen. Tidak boleh ada dua elemen yang memiliki ID sama dalam satu halaman. Dipakai untuk anchor link (#hero) dan penanda form label.',
          'Class (class="..."): REUSABLE (dapat dipakai berulang kali). Banyak elemen boleh memiliki class yang sama, dan satu elemen boleh memiliki beberapa class sekaligus yang dipisahkan oleh spasi.',
        ],
      },
      orderIndex: 3,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Contoh Penerapan ID dan Multi-Class',
        code: `<!-- ID Unik untuk Bagian Utama -->
<section id="fitur-unggulan">
  <h2>Keunggulan CodePath</h2>

  <!-- Elemen Berbagi Class yang Sama -->
  <div class="card card-sorotan">
    <h3>Belajar Santai</h3>
    <p>Penjelasan ramah pemula tanpa istilah rumit.</p>
  </div>

  <div class="card card-biasa">
    <h3>Kuis Interaktif</h3>
    <p>Uji pemahaman langsung di browser.</p>
  </div>
</section>`,
      },
      orderIndex: 4,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Atribut Kustom data-* (Data Attributes)' },
      orderIndex: 5,
    },
    {
      type: 'paragraph',
      content: {
        text: 'HTML5 mengizinkan kita menyimpan data metadata kustom ke dalam elemen menggunakan awalan data-. Data ini dapat dibaca oleh CSS maupun JavaScript tanpa melanggar standar validasi W3C.',
      },
      orderIndex: 6,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Contoh Penggunaan Atribut data-*',
        code: `<button 
  type="button" 
  class="btn-favorit" 
  data-lesson-id="les-html-1" 
  data-category="fundamental"
>
  Simpan ke Favorit
</button>`,
      },
      orderIndex: 7,
    },
  ],

  'les-html-9': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Mengapa Aksesibilitas (a11y) Penting?' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Aksesibilitas web (sering disingkat a11y) memastikan bahwa situs web dapat digunakan oleh semua orang, termasuk mereka yang memiliki disabilitas visual, motorik, pendengaran, atau kognitif. Membangun situs yang aksesibel juga otomatis mendongkrak performa SEO (Search Engine Optimization) di Google.',
      },
      orderIndex: 2,
    },
    {
      type: 'bullet_list',
      content: {
        items: [
          'Alt Text yang Bermakna: Jika gambar adalah tombol panah, alt="Lanjut ke halaman berikutnya" jauh lebih baik daripada sekadar alt="panah.png".',
          'Gambar Dekoratif: Jika gambar hanya hiasan latar belakang yang tidak menambah arti konten, gunakan alt="" agar diabaikan oleh pembaca layar.',
          'Gunakan Tombol Asli: Selalu gunakan <button> untuk aksi klik, bukan <div onclick="...">, agar pengguna keyboard dapat menekan tombol Enter/Spasi.',
          'Kontras Warna dan Atribut Lang: Selalu tentukan atribut <html lang="id"> agar pembaca layar melafalkan intonasi kata dengan benar.',
        ],
      },
      orderIndex: 3,
    },
    {
      type: 'heading',
      content: { level: 2, text: '2. Meta Tags Penting untuk SEO & Media Sosial' },
      orderIndex: 4,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Di dalam tag <head>, kita menyematkan informasi penting agar saat tautan website dibagikan ke WhatsApp, LinkedIn, atau Twitter, kartu preview muncul dengan cantik.',
      },
      orderIndex: 5,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Meta Tags Lengkap untuk SEO & Open Graph',
        code: `<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  
  <!-- SEO Dasar -->
  <title>CodePath — Platform Belajar Coding Interaktif</title>
  <meta name="description" content="Kuasai HTML, CSS, dan JavaScript dari nol dengan bimbingan santai bersama maskot Capybara." />

  <!-- Open Graph untuk Social Sharing (Facebook, WhatsApp, LinkedIn) -->
  <meta property="og:title" content="CodePath — Belajar Coding Santai & Terarah" />
  <meta property="og:description" content="Platform pembelajaran ramah pemula dengan kuis dan latihan kode interaktif." />
  <meta property="og:image" content="https://codepath.id/preview-banner.jpg" />
  <meta property="og:type" content="website" />
</head>`,
      },
      orderIndex: 6,
    },
  ],

  'les-html-10': [
    {
      type: 'heading',
      content: { level: 2, text: '1. Blueprint Proyek: Halaman Profil Portofolio' },
      orderIndex: 1,
    },
    {
      type: 'paragraph',
      content: {
        text: 'Selamat telah tiba di modul penutup HTML Fundamentals! Di proyek ini, kamu akan mempraktikkan seluruh konsep yang telah dipelajari untuk merancang sebuah halaman portofolio personal mandiri yang semantik, memiliki tabel keahlian, gambar avatar, tautan navigasi, dan formulir kontak.',
      },
      orderIndex: 2,
    },
    {
      type: 'code',
      content: {
        language: 'html',
        caption: 'Template Kode Proyek Profil Personal Lengkap',
        code: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Profil Budi Santoso — Junior Web Developer</title>
</head>
<body>
  <!-- Header Navigasi -->
  <header>
    <h1>Budi Santoso</h1>
    <p>Junior Web Developer & Penggemar Capybara</p>
    <nav>
      <ul>
        <li><a href="#tentang">Tentang Saya</a></li>
        <li><a href="#keahlian">Keahlian</a></li>
        <li><a href="#kontak">Hubungi Saya</a></li>
      </ul>
    </nav>
  </header>

  <!-- Konten Utama -->
  <main>
    <section id="tentang">
      <h2>Tentang Saya</h2>
      <figure>
        <img 
          src="/assets/mascot/capybara-laptop-clean.png" 
          alt="Foto profil Budi Santoso sedang belajar coding bersama maskot Capybara"
          width="320"
          height="240"
        />
        <figcaption>Belajar konsisten setiap hari di CodePath.</figcaption>
      </figure>
      <p>
        Halo! Saya seorang pembelajar antusias yang sedang mendalami dunia pengembangan web modern.
        Saya senang membangun antarmuka web yang <strong>bersih</strong>, <em>aksesibel</em>, dan ramah pengguna.
      </p>
    </section>

    <section id="keahlian">
      <h2>Tabel Keahlian Teknis</h2>
      <table border="1">
        <caption>Keahlian Pengembangan Web</caption>
        <thead>
          <tr>
            <th scope="col">Teknologi</th>
            <th scope="col">Tingkat Kemahiran</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>HTML5 Semantik</td>
            <td>Dasar Menengah</td>
            <td>Selesai Dipelajari</td>
          </tr>
          <tr>
            <td>Modern CSS</td>
            <td>Pemula</td>
            <td>Sedang Berjalan</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section id="kontak">
      <h2>Kirim Pesan Kolaborasi</h2>
      <form action="/kontak" method="POST">
        <div>
          <label for="nama">Nama Anda:</label>
          <input type="text" id="nama" name="nama" required />
        </div>
        <div>
          <label for="email">Email Anda:</label>
          <input type="email" id="email" name="email" required />
        </div>
        <div>
          <label for="pesan">Pesan:</label>
          <textarea id="pesan" name="pesan" rows="4" required></textarea>
        </div>
        <button type="submit">Kirim Pesan</button>
      </form>
    </section>
  </main>

  <!-- Footer Hak Cipta -->
  <footer>
    <p>&copy; 2026 Budi Santoso. Dibuat dengan cinta menggunakan HTML5 murni.</p>
  </footer>
</body>
</html>`,
      },
      orderIndex: 3,
    },
    {
      type: 'callout',
      content: {
        calloutType: 'tip',
        title: 'Langkah Selanjutnya: Menghias dengan CSS!',
        text: 'Kerangka dokumen HTML di atas sudah tersusun rapi secara semantik. Di jalur berikutnya (Modern CSS), kita akan mewarnai, menata grid, dan memberikan animasi menarik pada halaman ini!',
      },
      orderIndex: 4,
    },
  ],
};

// In-Lesson Challenges & Interactive Exercises for HTML
export const HTML_CHALLENGES: Array<{
  challenge: Omit<Challenge, 'id' | 'createdAt' | 'updatedAt'>;
  options: string[];
  answer: { correctAnswer: string; explanation: string; evaluationConfig?: any };
}> = [
  {
    challenge: {
      lessonId: 'les-html-1',
      title: 'Latihan 1: Deklarasi Versi Dokumen HTML5',
      instructions: 'Tuliskan baris deklarasi standar pertama yang wajib ada di baris paling atas setiap dokumen HTML5 modern.',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: '',
    },
    options: [],
    answer: {
      correctAnswer: '<!DOCTYPE html>',
      explanation: '<!DOCTYPE html> adalah deklarasi versi HTML5 yang memastikan browser merender dokumen dalam standard rendering mode.',
      evaluationConfig: { caseSensitive: false, acceptedAlternatives: ['<!doctype html>'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-html-2',
      title: 'Latihan 2: Memilih Elemen Penekanan Teks Semantik',
      instructions: 'Tag mana yang tepat dan bernilai semantik untuk memberikan penekanan penting pada teks (strong importance) bagi mesin pencari dan screen reader?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['<b>', '<strong>', '<bold>', '<big>'],
    answer: {
      correctAnswer: '<strong>',
      explanation: 'Elemen <strong> memiliki arti semantik penekanan penting (strong importance), sedangkan tag <b> hanya mengubah gaya visual teks menjadi tebal tanpa nilai semantik.',
    },
  },
  {
    challenge: {
      lessonId: 'les-html-3',
      title: 'Latihan 3: Keamanan Membuka Tautan di Tab Baru',
      instructions: 'Saat menggunakan atribut target="_blank" pada tag <a>, atribut pengaman apa yang wajib disertakan untuk mencegah kerentanan reverse tabnabbing?',
      type: 'FILL_IN_BLANK',
      difficulty: 'MEDIUM',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: 'rel="noopener noreferrer"',
    },
    options: [],
    answer: {
      correctAnswer: 'rel="noopener noreferrer"',
      explanation: 'Atribut rel="noopener noreferrer" mencegah tab baru mengakses properti window.opener dari halaman asal.',
      evaluationConfig: {
        acceptedAlternatives: [
          'noopener noreferrer',
          'rel="noopener"',
          'rel="noreferrer noopener"',
          'noopener',
        ],
      },
    },
  },
  {
    challenge: {
      lessonId: 'les-html-4',
      title: 'Latihan 4: Judul Semantik Tabel Data',
      instructions: 'Tag apa yang digunakan secara resmi di dalam elemen <table> untuk memberikan judul takarir tabel yang akan dibacakan oleh pembaca layar tunanetra?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
      starterCode: '<caption>',
    },
    options: [],
    answer: {
      correctAnswer: '<caption>',
      explanation: 'Elemen <caption> diletakkan tepat setelah tag pembuka <table> untuk memberikan takarir atau judul tabel secara semantik.',
      evaluationConfig: { acceptedAlternatives: ['caption', '<caption></caption>'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-html-5',
      title: 'Latihan 5: Batasan Elemen Utama <main>',
      instructions: 'Berapa jumlah maksimal elemen <main> yang diizinkan berada di dalam satu dokumen halaman web?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['Hanya 1 elemen', 'Maksimal 3 elemen', 'Bebas sesuai jumlah section', 'Tidak boleh ada elemen main'],
    answer: {
      correctAnswer: 'Hanya 1 elemen',
      explanation: 'Berdasarkan spesifikasi W3C/WHATWG HTML5, hanya boleh ada satu elemen <main> per dokumen untuk merepresentasikan konten sentral yang unik dari halaman tersebut.',
    },
  },
  {
    challenge: {
      lessonId: 'les-html-6',
      title: 'Latihan 6: Menghubungkan Label dan Input',
      instructions: 'Atribut apa pada tag <label> yang nilainya harus sama persis dengan atribut "id" pada tag <input> agar keduanya terhubung secara aksesibel?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: [],
    answer: {
      correctAnswer: 'for',
      explanation: 'Atribut for pada elemen <label for="username"> merujuk ke elemen <input id="username">.',
      evaluationConfig: { acceptedAlternatives: ['for=""', 'atribut for'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-html-7',
      title: 'Latihan 7: Atribut Kontrol Media Video',
      instructions: 'Atribut boolean apa yang wajib ada pada tag <video> atau <audio> agar tombol play, pause, volume slider, dan fullscreen muncul di layar pengguna?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: [],
    answer: {
      correctAnswer: 'controls',
      explanation: 'Atribut controls menampilkan UI kendali bawaan browser seperti tombol putar/jeda, durasi, dan pengaturan volume.',
      evaluationConfig: { acceptedAlternatives: ['controls="controls"', 'control'] },
    },
  },
  {
    challenge: {
      lessonId: 'les-html-8',
      title: 'Latihan 8: Aturan Keunikan ID',
      instructions: 'Bolehkah dua elemen berbeda di dalam satu halaman HTML yang sama memiliki nilai atribut id="..." yang identik?',
      type: 'TRUE_FALSE',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['Benar', 'Salah'],
    answer: {
      correctAnswer: 'Salah',
      explanation: 'Salah! Nilai atribut ID harus unik di seluruh dokumen. Jika ingin memberikan tanda pengenal yang sama ke banyak elemen, gunakan atribut class.',
    },
  },
  {
    challenge: {
      lessonId: 'les-html-9',
      title: 'Latihan 9: Gambar Dekoratif dan Aksesibilitas',
      instructions: 'Bagaimana cara penulisan atribut alt yang benar untuk gambar yang murni dekoratif agar tidak mengganggu pengguna screen reader?',
      type: 'MULTIPLE_CHOICE',
      difficulty: 'MEDIUM',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: ['alt="" (string kosong)', 'Hapus atribut alt sama sekali', 'alt="dekorasi"', 'alt="null"'],
    answer: {
      correctAnswer: 'alt="" (string kosong)',
      explanation: 'Menyertakan alt="" (string kosong) memberi sinyal eksplisit pada assistive technology (screen reader) bahwa gambar tersebut hanyalah hiasan visual dan boleh dilewati.',
    },
  },
  {
    challenge: {
      lessonId: 'les-html-10',
      title: 'Latihan 10: Tipe Tombol Formulir',
      instructions: 'Atribut type apa yang wajib diberikan pada tag <button> di dalam form agar secara otomatis memicu pengiriman data formulir saat ditekan?',
      type: 'FILL_IN_BLANK',
      difficulty: 'EASY',
      points: 10,
      orderIndex: 1,
      published: true,
    },
    options: [],
    answer: {
      correctAnswer: 'type="submit"',
      explanation: 'Nilai type="submit" menjadikan tombol tersebut sebagai pemicu pengiriman formulir ke URL tujuan atribut action.',
      evaluationConfig: { acceptedAlternatives: ['submit', 'type=\'submit\''] },
    },
  },
];

// Question Bank for HTML Modules (Quizzes)
export const HTML_QUESTIONS: QuestionSeedItem[] = [
  // Module 1 Quiz
  {
    id: 'q-html-1-1',
    moduleId: 'mod-html-1',
    lessonId: 'les-html-1',
    title: 'Kepanjangan Resmi HTML',
    prompt: 'Apa kepanjangan resmi dari singkatan HTML dalam teknologi web?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'HyperText Markup Language',
      'Hyperlink and Text Management Language',
      'High Technology Modern Language',
      'Home Tool Markup Language',
    ],
    correctAnswer: 'HyperText Markup Language',
    explanation: 'HTML adalah singkatan dari HyperText Markup Language, yaitu bahasa standar untuk menstrukturkan halaman web.',
  },
  {
    id: 'q-html-1-2',
    moduleId: 'mod-html-1',
    lessonId: 'les-html-1',
    title: 'Deklarasi <!DOCTYPE html>',
    prompt: 'Deklarasi <!DOCTYPE html> berfungsi untuk memberitahu browser bahwa dokumen menggunakan standar spesifikasi HTML5.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! <!DOCTYPE html> adalah deklarasi DTD modern untuk HTML5 yang mengaktifkan mode rendering standar di browser.',
  },
  {
    id: 'q-html-1-3',
    moduleId: 'mod-html-1',
    lessonId: 'les-html-1',
    title: 'Void Elements',
    prompt: 'Manakah di antara elemen berikut yang tergolong sebagai void element (tidak memiliki tag penutup)?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: ['<meta>', '<p>', '<title>', '<h1>'],
    correctAnswer: '<meta>',
    explanation: '<meta>, <img>, <br>, <hr>, dan <input> adalah contoh void elements yang tidak memiliki tag penutup.',
  },
  {
    id: 'q-html-1-4',
    moduleId: 'mod-html-1',
    lessonId: 'les-html-1',
    title: 'Lokasi Tag <title>',
    prompt: 'Di dalam elemen manakah tag <title>...</title> wajib diletakkan?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 4,
    options: ['Di dalam tag <head>', 'Di dalam tag <body>', 'Di luar tag <html>', 'Di dalam tag <header>'],
    correctAnswer: 'Di dalam tag <head>',
    explanation: 'Tag <title> adalah metadata halaman dan harus berada di dalam kontainer <head>.',
  },

  // Module 2 Quiz
  {
    id: 'q-html-2-1',
    moduleId: 'mod-html-2',
    lessonId: 'les-html-2',
    title: 'Tingkatan Heading Tertinggi',
    prompt: 'Tag heading manakah yang mewakili judul paling utama dari sebuah halaman web?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['<h1>', '<h6>', '<head>', '<header>'],
    correctAnswer: '<h1>',
    explanation: '<h1> adalah level heading tertinggi dan paling penting dalam hierarki dokumen.',
  },
  {
    id: 'q-html-2-2',
    moduleId: 'mod-html-2',
    lessonId: 'les-html-2',
    title: 'Makna Semantik <strong> vs <b>',
    prompt: 'Mengapa pengembang web modern lebih disarankan menggunakan <strong> dibandingkan <b>?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 2,
    options: [
      'Karena <strong> memberikan arti semantik penekanan penting bagi screen reader & SEO',
      'Karena tag <b> sudah dihapus total dari spesifikasi browser',
      'Karena <strong> otomatis mengubah warna teks menjadi merah',
      'Karena <b> tidak bisa dihias dengan CSS',
    ],
    correctAnswer: 'Karena <strong> memberikan arti semantik penekanan penting bagi screen reader & SEO',
    explanation: '<strong> memiliki bobot semantik "strong importance", sedangkan <b> hanyalah perubahan tipografi visual tanpa nilai semantik.',
  },
  {
    id: 'q-html-2-3',
    moduleId: 'mod-html-2',
    lessonId: 'les-html-2',
    title: 'Kutipan Panjang',
    prompt: 'Elemen HTML apa yang paling tepat digunakan untuk menyajikan kutipan panjang dari sumber eksternal?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 3,
    options: ['<blockquote>', '<quote>', '<q>', '<cite>'],
    correctAnswer: '<blockquote>',
    explanation: '<blockquote> digunakan untuk kutipan blok panjang, sedangkan <q> digunakan untuk kutipan pendek di dalam baris kalimat.',
  },

  // Module 3 Quiz
  {
    id: 'q-html-3-1',
    moduleId: 'mod-html-3',
    lessonId: 'les-html-3',
    title: 'Fungsi Atribut Alt pada Gambar',
    prompt: 'Apa fungsi utama dari atribut alt pada tag <img>?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Menyediakan teks alternatif bagi pembaca layar tunanetra dan saat gambar gagal dimuat',
      'Mengatur filter bayangan pada gambar',
      'Membuat gambar bisa diklik otomatis',
      'Menentukan format kompresi file gambar',
    ],
    correctAnswer: 'Menyediakan teks alternatif bagi pembaca layar tunanetra dan saat gambar gagal dimuat',
    explanation: 'Atribut alt adalah fondasi utama aksesibilitas web untuk pengguna yang mengandalkan pembaca layar atau saat koneksi internet lambat.',
  },
  {
    id: 'q-html-3-2',
    moduleId: 'mod-html-3',
    lessonId: 'les-html-3',
    title: 'Target Tab Baru',
    prompt: 'Nilai atribut target apa yang digunakan agar tautan terbuka di tab baru browser?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['target="_blank"', 'target="_new"', 'target="_tab"', 'target="_parent"'],
    correctAnswer: 'target="_blank"',
    explanation: 'target="_blank" memberi instruksi kepada browser untuk membuka tautan pada tab atau jendela browsing baru.',
  },
  {
    id: 'q-html-3-3',
    moduleId: 'mod-html-3',
    lessonId: 'les-html-3',
    title: 'Path Relatif Folder Induk',
    prompt: 'Simbol path relatif apa yang digunakan untuk naik satu tingkat ke folder induk (parent directory)?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 3,
    options: ['../', './', '//', '.../'],
    correctAnswer: '../',
    explanation: 'Dua titik dan garis miring (../) berarti naik satu level ke direktori di atasnya dalam sistem file.',
  },

  // Module 4 Quiz
  {
    id: 'q-html-4-1',
    moduleId: 'mod-html-4',
    lessonId: 'les-html-4',
    title: 'List Berurutan (Nomor)',
    prompt: 'Tag apa yang digunakan untuk membuat daftar yang urutannya dinomori secara otomatis oleh browser?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['<ol>', '<ul>', '<dl>', '<list>'],
    correctAnswer: '<ol>',
    explanation: '<ol> adalah Ordered List yang secara otomatis menomori item daftar (1, 2, 3...).',
  },
  {
    id: 'q-html-4-2',
    moduleId: 'mod-html-4',
    lessonId: 'les-html-4',
    title: 'Header Kolom Tabel',
    prompt: 'Di dalam tabel, elemen apa yang digunakan untuk mendefinisikan sel header kolom yang teksnya dicetak tebal?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['<th>', '<td>', '<trhead>', '<head>'],
    correctAnswer: '<th>',
    explanation: '<th> (Table Header) mendefinisikan sel tajuk kolom atau baris pada tabel data.',
  },

  // Module 5 Quiz
  {
    id: 'q-html-5-1',
    moduleId: 'mod-html-5',
    lessonId: 'les-html-5',
    title: 'Beda <article> vs <section>',
    prompt: 'Kapan sebaiknya kita memilih elemen <article> dibandingkan <section>?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 1,
    options: [
      'Ketika konten bersifat mandiri dan masuk akal jika dibagikan secara terpisah (misal artikel berita atau posting blog)',
      'Ketika konten hanya berupa tombol navigasi kecil',
      'Ketika kita ingin membuat warna latar belakang otomatis menjadi biru',
      'Keduanya sama persis tanpa perbedaan apapun',
    ],
    correctAnswer: 'Ketika konten bersifat mandiri dan masuk akal jika dibagikan secara terpisah (misal artikel berita atau posting blog)',
    explanation: '<article> dirancang untuk konten mandiri (self-contained), sedangkan <section> adalah pengelompokan tematik.',
  },
  {
    id: 'q-html-5-2',
    moduleId: 'mod-html-5',
    lessonId: 'les-html-5',
    title: 'Elemen Navigasi',
    prompt: 'Tag semantik HTML5 apa yang khusus diperuntukkan membungkus menu navigasi utama situs?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: '<nav>',
    explanation: '<nav> memberitahu pengguna assistive technology bahwa bagian tersebut adalah daftar tautan navigasi utama.',
    evaluationConfig: { acceptedAlternatives: ['nav', '<nav></nav>'] },
  },

  // Module 6 Quiz
  {
    id: 'q-html-6-1',
    moduleId: 'mod-html-6',
    lessonId: 'les-html-6',
    title: 'Input Type Khusus Email',
    prompt: 'Apa keuntungan menggunakan <input type="email"> dibandingkan sekadar <input type="text">?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Keyboard smartphone memunculkan tombol @ secara otomatis dan browser memvalidasi format email sebelum dikirim',
      'Email langsung terkirim otomatis tanpa perlu backend',
      'Kotak input berubah warna menjadi emas',
      'Pengguna tidak bisa menghapus apa yang sudah diketik',
    ],
    correctAnswer: 'Keyboard smartphone memunculkan tombol @ secara otomatis dan browser memvalidasi format email sebelum dikirim',
    explanation: 'Tipe input email menyediakan keyboard ramah gawai seluler dan validasi sintaks bawaan.',
  },
  {
    id: 'q-html-6-2',
    moduleId: 'mod-html-6',
    lessonId: 'les-html-6',
    title: 'Atribut Wajib Isi',
    prompt: 'Atribut apa yang dapat ditambahkan pada elemen form input agar pengguna tidak bisa mengirim form jika kolom tersebut kosong?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'required',
    explanation: 'Atribut required mengaktifkan validasi wajib isi bawaan browser.',
    evaluationConfig: { acceptedAlternatives: ['required="required"'] },
  },

  // Module 7 Quiz
  {
    id: 'q-html-7-1',
    moduleId: 'mod-html-7',
    lessonId: 'les-html-7',
    title: 'Atribut Poster pada Video',
    prompt: 'Apa kegunaan atribut poster pada elemen <video>?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'Menampilkan gambar thumbnail sebelum video diputar oleh pengguna',
      'Memutar video dengan kecepatan 2x lipat',
      'Mengunduh video secara otomatis ke komputer',
      'Mengubah video menjadi hitam putih',
    ],
    correctAnswer: 'Menampilkan gambar thumbnail sebelum video diputar oleh pengguna',
    explanation: 'Atribut poster menentukan gambar pratinjau (thumbnail) yang tampil di layar pemutar video sebelum diputar.',
  },
  {
    id: 'q-html-7-2',
    moduleId: 'mod-html-7',
    lessonId: 'les-html-7',
    title: 'Aksesibilitas Iframe',
    prompt: 'Atribut apa yang wajib ada pada tag <iframe> agar pembaca layar mengetahui konten apa yang disematkan di dalam frame tersebut?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'title',
    explanation: 'Atribut title pada <iframe> wajib untuk aksesibilitas agar pengguna screen reader tahu tujuan frame tersebut.',
    evaluationConfig: { acceptedAlternatives: ['title="..."', 'atribut title'] },
  },

  // Module 8 Quiz
  {
    id: 'q-html-8-1',
    moduleId: 'mod-html-8',
    lessonId: 'les-html-8',
    title: 'Perbedaan Utama ID dan Class',
    prompt: 'Pernyataan mana yang benar mengenai perbedaan ID dan Class dalam dokumen HTML?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      'ID harus unik satu kali per halaman, sedangkan Class dapat dipakai berulang kali ke banyak elemen',
      'Class harus unik satu kali per halaman, sedangkan ID boleh dipakai berulang',
      'ID hanya boleh ditulis dengan angka, sedangkan Class hanya dengan huruf',
      'ID hanya untuk CSS, sedangkan Class hanya untuk JavaScript',
    ],
    correctAnswer: 'ID harus unik satu kali per halaman, sedangkan Class dapat dipakai berulang kali ke banyak elemen',
    explanation: 'Atribut ID bersifat unik per dokumen, sedangkan Class dirancang untuk dapat dipakai berulang kali (reusable).',
  },
  {
    id: 'q-html-8-2',
    moduleId: 'mod-html-8',
    lessonId: 'les-html-8',
    title: 'Awalan Atribut Kustom Data',
    prompt: 'Semua atribut kustom data yang sah dalam spesifikasi HTML5 harus diawali dengan awalan apa?',
    type: 'FILL_IN_BLANK',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'data-',
    explanation: 'Atribut kustom dalam HTML5 selalu diawali dengan "data-", contohnya data-id, data-category.',
    evaluationConfig: { acceptedAlternatives: ['data', 'data-*'] },
  },

  // Module 9 Quiz
  {
    id: 'q-html-9-1',
    moduleId: 'mod-html-9',
    lessonId: 'les-html-9',
    title: 'Bahasa Dokumen untuk Screen Reader',
    prompt: 'Di manakah atribut lang="id" sebaiknya diletakkan agar browser dan mesin pencari tahu bahwa dokumen menggunakan Bahasa Indonesia?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: ['Pada tag <html> root paling atas', 'Pada tag <head>', 'Pada tag <body>', 'Pada setiap tag <p>'],
    correctAnswer: 'Pada tag <html> root paling atas',
    explanation: 'Atribut lang disematkan pada tag pembuka <html lang="id"> di tingkat teratas dokumen.',
  },
  {
    id: 'q-html-9-2',
    moduleId: 'mod-html-9',
    lessonId: 'les-html-9',
    title: 'Protokol Open Graph',
    prompt: 'Awalan atribut apa yang digunakan untuk metadata kartu berbagi sosial (seperti judul dan gambar preview WhatsApp/Facebook)?',
    type: 'FILL_IN_BLANK',
    difficulty: 'MEDIUM',
    points: 10,
    orderIndex: 2,
    options: [],
    correctAnswer: 'og:',
    explanation: 'Protokol Open Graph menggunakan awalan property="og:title", "og:description", "og:image".',
    evaluationConfig: { acceptedAlternatives: ['og', 'og:title', 'open graph'] },
  },

  // Module 10 Quiz
  {
    id: 'q-html-10-1',
    moduleId: 'mod-html-10',
    lessonId: 'les-html-10',
    title: 'Struktur Portofolio Ideal',
    prompt: 'Dalam merancang portofolio web modern, bagian mana yang paling tepat untuk membungkus nama pemilik situs dan navigasi tautan antar seksi?',
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 1,
    options: [
      '<header> yang berisi heading dan elemen <nav>',
      '<aside> di pojok kanan bawah',
      '<div class="kotak-bebas">',
      '<footer> di paling bawah halaman',
    ],
    correctAnswer: '<header> yang berisi heading dan elemen <nav>',
    explanation: 'Bagian perkenalan awal dan menu navigasi idealnya dibungkus di dalam elemen semantik <header>.',
  },
  {
    id: 'q-html-10-2',
    moduleId: 'mod-html-10',
    lessonId: 'les-html-10',
    title: 'Formulir Kontak Portofolio',
    prompt: 'Setiap kolom masukan di form kontak portofolio harus selalu memiliki pasangan tag <label> demi memenuhi standar aksesibilitas web.',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    points: 10,
    orderIndex: 2,
    options: ['Benar', 'Salah'],
    correctAnswer: 'Benar',
    explanation: 'Benar! Memasangkan <label> dengan <input> adalah aturan dasar aksesibilitas (WCAG) agar pengguna pembaca layar mengetahui nama dan maksud kolom isian.',
  },
];
