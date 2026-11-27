export interface HtmlCssExample {
  id: string;
  title: string;
  category: 'HTML Dasar' | 'Formulir' | 'Flexbox' | 'CSS Grid' | 'Animasi & Tema' | 'Proyek Lengkap';
  description: string;
  defaultHtml: string;
  defaultCss: string;
}

export interface HtmlCssChallenge {
  id: string;
  title: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  topic: string;
  coinReward: number;
  instructions: string;
  requirements: string[];
  starterHtml: string;
  starterCss: string;
  solutionHint: string;
}

export const HTML_CSS_PRESET_EXAMPLES: HtmlCssExample[] = [
  {
    id: 'ex-semantic-doc',
    title: 'Struktur HTML5 & Teks Semantik',
    category: 'HTML Dasar',
    description: 'Dokumen HTML5 terstruktur rapi dengan header, main, section, dan footer semantik.',
    defaultHtml: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Catatan Belajar Capybara</title>
</head>
<body>
  <header class="site-header">
    <h1>Jurnal Koding Capybara</h1>
    <p>Belajar tenang, konsisten, dan bertahap.</p>
  </header>

  <main class="content-container">
    <article class="journal-card">
      <h2>Hari 1: Memahami Struktur Web</h2>
      <p>
        Hari ini saya belajar bahwa <strong>HTML</strong> bertugas menyusun kerangka,
        sedangkan <em>CSS</em> memberikan warna dan keindahan visual.
      </p>
      <blockquote cite="https://codepath.id">
        "Satu tag semantik setiap hari, membuat struktur kode rapi selamanya."
      </blockquote>
    </article>
  </main>

  <footer class="site-footer">
    <p>&copy; 2026 CodePath. Hak cipta dilindungi.</p>
  </footer>
</body>
</html>`,
    defaultCss: `body {
  font-family: system-ui, -apple-system, sans-serif;
  margin: 0;
  padding: 0;
  background-color: #F7F1E5;
  color: #263B35;
  line-height: 1.6;
}

.site-header {
  background-color: #263B35;
  color: #F7F1E5;
  padding: 2rem 1.5rem;
  text-align: center;
}

.site-header h1 {
  margin: 0 0 0.5rem 0;
  font-size: 1.85rem;
}

.content-container {
  max-width: 680px;
  margin: 2rem auto;
  padding: 0 1rem;
}

.journal-card {
  background: #FFFFFF;
  border: 1px solid #D8B995;
  border-radius: 16px;
  padding: 1.75rem;
  box-shadow: 0 4px 16px rgba(139, 101, 74, 0.08);
}

.journal-card h2 {
  color: #263B35;
  margin-top: 0;
}

blockquote {
  margin: 1.25rem 0;
  padding: 0.85rem 1.25rem;
  background: #FAF6EE;
  border-left: 4px solid #78977A;
  font-style: italic;
  color: #605043;
}

.site-footer {
  text-align: center;
  padding: 2rem;
  color: #605043;
  font-size: 0.875rem;
}`,
  },
  {
    id: 'ex-contact-form',
    title: 'Formulir Kontak Modern & Aksesibel',
    category: 'Formulir',
    description: 'Formulir dengan pasangan label-input, styling fokus keyboard, dan tombol interaktif.',
    defaultHtml: `<div class="form-wrapper">
  <h2>Hubungi Komunitas CodePath</h2>
  <p>Punya pertanyaan seputar materi? Tuliskan pesanmu di bawah ini.</p>

  <form class="contact-form">
    <div class="field-group">
      <label for="nama">Nama Lengkap:</label>
      <input type="text" id="nama" name="nama" placeholder="Budi Santoso" required>
    </div>

    <div class="field-group">
      <label for="email">Alamat Email:</label>
      <input type="email" id="email" name="email" placeholder="budi@contoh.id" required>
    </div>

    <div class="field-group">
      <label for="kategori">Topik Pertanyaan:</label>
      <select id="kategori" name="kategori">
        <option value="html">HTML Fundamentals</option>
        <option value="css">Modern CSS</option>
        <option value="js">JavaScript untuk Pemula</option>
      </select>
    </div>

    <div class="field-group">
      <label for="pesan">Pesan:</label>
      <textarea id="pesan" name="pesan" rows="4" placeholder="Tulis pertanyaanmu secara jelas..." required></textarea>
    </div>

    <button type="submit" class="btn-submit">Kirim Pesan</button>
  </form>
</div>`,
    defaultCss: `body {
  font-family: system-ui, -apple-system, sans-serif;
  background-color: #F7F1E5;
  color: #263B35;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  margin: 0;
  padding: 1.5rem;
  box-sizing: border-box;
}

.form-wrapper {
  background: #FFFFFF;
  border: 1px solid #D8B995;
  border-radius: 20px;
  max-width: 480px;
  width: 100%;
  padding: 2rem;
  box-shadow: 0 8px 24px rgba(139, 101, 74, 0.1);
}

.form-wrapper h2 {
  margin-top: 0;
  color: #263B35;
}

.field-group {
  margin-bottom: 1.25rem;
}

label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 0.35rem;
  color: #263B35;
}

input, select, textarea {
  width: 100%;
  padding: 0.75rem;
  border: 1.5px solid #D8B995;
  border-radius: 10px;
  font-family: inherit;
  font-size: 0.95rem;
  background-color: #FAF6EE;
  box-sizing: border-box;
  transition: border-color 0.2s, box-shadow 0.2s;
}

input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: #78977A;
  background-color: #FFFFFF;
  box-shadow: 0 0 0 3px rgba(120, 151, 122, 0.25);
}

.btn-submit {
  width: 100%;
  background-color: #263B35;
  color: #F7F1E5;
  border: none;
  padding: 0.85rem;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.2s, transform 0.1s;
}

.btn-submit:hover {
  background-color: #78977A;
  transform: translateY(-2px);
}`,
  },
  {
    id: 'ex-flexbox-card',
    title: 'Kartu Profil Cozy Capybara (Flexbox)',
    category: 'Flexbox',
    description: 'Penataan kartu profil modern menggunakan Flexbox dengan avatar melingkar dan lencana tags.',
    defaultHtml: `<div class="profile-card">
  <div class="avatar-container">
    <div class="avatar">🐾</div>
  </div>

  <div class="profile-info">
    <span class="badge">Maskot Pendamping</span>
    <h3 class="name">Kopi si Capybara</h3>
    <p class="role">Senior Cozy Mentor di CodePath</p>
    <p class="bio">
      Suka minum air hangat, santai di tepi danau, dan membantu pemula menguasai web development tanpa stres.
    </p>

    <div class="skills-list">
      <span class="skill-tag">HTML5</span>
      <span class="skill-tag">CSS Grid</span>
      <span class="skill-tag">Flexbox</span>
      <span class="skill-tag">JavaScript</span>
    </div>

    <div class="action-buttons">
      <button class="btn btn-primary">Mulai Belajar</button>
      <button class="btn btn-secondary">Lihat Profil</button>
    </div>
  </div>
</div>`,
    defaultCss: `body {
  font-family: system-ui, -apple-system, sans-serif;
  background: #F7F1E5;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  margin: 0;
  padding: 1rem;
}

.profile-card {
  background: #FFFFFF;
  border: 1px solid #D8B995;
  border-radius: 24px;
  max-width: 380px;
  width: 100%;
  padding: 2rem;
  box-shadow: 0 10px 30px rgba(139, 101, 74, 0.12);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.avatar-container {
  margin-bottom: 1rem;
}

.avatar {
  width: 88px;
  height: 88px;
  background: #FAF6EE;
  border: 3px solid #78977A;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.5rem;
}

.badge {
  display: inline-block;
  background: #D8B995;
  color: #263B35;
  font-size: 0.75rem;
  font-weight: 700;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  margin-bottom: 0.5rem;
}

.name {
  margin: 0;
  font-size: 1.5rem;
  color: #263B35;
}

.role {
  margin: 0.25rem 0 1rem 0;
  color: #78977A;
  font-weight: 600;
  font-size: 0.9rem;
}

.bio {
  color: #605043;
  font-size: 0.875rem;
  line-height: 1.5;
  margin-bottom: 1.25rem;
}

.skills-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: center;
  margin-bottom: 1.5rem;
}

.skill-tag {
  background: #FAF6EE;
  color: #263B35;
  border: 1px solid #D8B995;
  border-radius: 8px;
  padding: 0.2rem 0.6rem;
  font-size: 0.75rem;
  font-weight: 600;
}

.action-buttons {
  display: flex;
  gap: 0.75rem;
  width: 100%;
}

.btn {
  flex: 1;
  padding: 0.7rem;
  border-radius: 12px;
  font-weight: 700;
  font-size: 0.875rem;
  cursor: pointer;
  border: none;
  transition: all 0.2s ease;
}

.btn-primary {
  background: #263B35;
  color: #F7F1E5;
}

.btn-primary:hover {
  background: #78977A;
  transform: translateY(-2px);
}

.btn-secondary {
  background: #FAF6EE;
  color: #263B35;
  border: 1px solid #D8B995;
}

.btn-secondary:hover {
  background: #D8B995;
}`,
  },
  {
    id: 'ex-css-grid',
    title: 'Galeri Responsif Auto-Fit (CSS Grid)',
    category: 'CSS Grid',
    description: 'Pola CSS Grid modern yang otomatis menyesuaikan jumlah kolom tanpa media query.',
    defaultHtml: `<div class="gallery-wrapper">
  <div class="gallery-header">
    <h2>Koleksi Modul CodePath</h2>
    <p>Pilih jalur pembelajaran sesuai dengan minat dan targetmu.</p>
  </div>

  <div class="grid-container">
    <div class="card">
      <span class="icon">🏷️</span>
      <h3>HTML Fundamentals</h3>
      <p>Pahami kerangka dokumen, semantik HTML5, aksesibilitas, dan form.</p>
      <div class="meta">10 Modul &bull; Pemula</div>
    </div>

    <div class="card">
      <span class="icon">🎨</span>
      <h3>Modern CSS</h3>
      <p>Kuasai Flexbox, CSS Grid, custom properties, dan responsive design.</p>
      <div class="meta">10 Modul &bull; Pemula - Menengah</div>
    </div>

    <div class="card">
      <span class="icon">⚡</span>
      <h3>JavaScript Pemula</h3>
      <p>Logika kode, fungsi, array, objek, dan manipulasi antarmuka DOM.</p>
      <div class="meta">10 Modul &bull; Pemula</div>
    </div>
  </div>
</div>`,
    defaultCss: `body {
  font-family: system-ui, -apple-system, sans-serif;
  background-color: #F7F1E5;
  color: #263B35;
  margin: 0;
  padding: 2rem 1.5rem;
}

.gallery-wrapper {
  max-width: 960px;
  margin: 0 auto;
}

.gallery-header {
  text-align: center;
  margin-bottom: 2.5rem;
}

.gallery-header h2 {
  font-size: 2rem;
  margin: 0 0 0.5rem 0;
  color: #263B35;
}

.grid-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1.5rem;
}

.card {
  background: #FFFFFF;
  border: 1px solid #D8B995;
  border-radius: 20px;
  padding: 1.75rem;
  box-shadow: 0 6px 18px rgba(139, 101, 74, 0.08);
  display: flex;
  flex-direction: column;
  transition: transform 0.25s ease, box-shadow 0.25s ease;
}

.card:hover {
  transform: translateY(-6px);
  box-shadow: 0 12px 28px rgba(139, 101, 74, 0.16);
}

.icon {
  font-size: 2.25rem;
  margin-bottom: 0.75rem;
}

.card h3 {
  margin: 0 0 0.5rem 0;
  font-size: 1.25rem;
  color: #263B35;
}

.card p {
  color: #605043;
  font-size: 0.9rem;
  line-height: 1.5;
  margin: 0 0 1.25rem 0;
  flex: 1;
}

.meta {
  font-size: 0.8rem;
  font-weight: 700;
  color: #78977A;
  padding-top: 0.75rem;
  border-top: 1px dashed #D8B995;
}`,
  },
  {
    id: 'ex-animations',
    title: 'Animasi Mikro & Variabel CSS (:root)',
    category: 'Animasi & Tema',
    description: 'Penerapan CSS Custom Properties, transisi hover, dan keyframe animasi melayang santai.',
    defaultHtml: `<div class="canvas-box">
  <div class="floating-mascot">
    <div class="mascot-badge">🌱</div>
    <h2>Halo Teman!</h2>
    <p>Setiap baris kode yang kamu tulis membawamu satu langkah lebih dekat.</p>
    <button class="interactive-btn">Rasakan Efek Hover</button>
  </div>
</div>`,
    defaultCss: `:root {
  --theme-bg: #F7F1E5;
  --theme-card: #FFFFFF;
  --theme-forest: #263B35;
  --theme-sage: #78977A;
  --theme-sand: #D8B995;
  --radius-pill: 9999px;
}

body {
  margin: 0;
  background-color: var(--theme-bg);
  font-family: system-ui, -apple-system, sans-serif;
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
}

.canvas-box {
  padding: 2rem;
}

.floating-mascot {
  background: var(--theme-card);
  border: 2px solid var(--theme-sand);
  border-radius: 28px;
  padding: 2.5rem 2rem;
  text-align: center;
  max-width: 360px;
  box-shadow: 0 12px 32px rgba(139, 101, 74, 0.12);
  animation: float 4s ease-in-out infinite;
}

.mascot-badge {
  font-size: 3rem;
  margin-bottom: 0.5rem;
  display: inline-block;
  animation: sway 3s ease-in-out infinite;
}

.floating-mascot h2 {
  margin: 0 0 0.5rem 0;
  color: var(--theme-forest);
}

.floating-mascot p {
  color: #605043;
  font-size: 0.95rem;
  line-height: 1.5;
  margin-bottom: 1.5rem;
}

.interactive-btn {
  background-color: var(--theme-forest);
  color: var(--theme-bg);
  border: none;
  padding: 0.85rem 1.75rem;
  border-radius: var(--radius-pill);
  font-weight: 700;
  font-size: 0.95rem;
  cursor: pointer;
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s;
}

.interactive-btn:hover {
  background-color: var(--theme-sage);
  transform: scale(1.08) translateY(-2px);
}

@keyframes float {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-10px);
  }
}

@keyframes sway {
  0%, 100% {
    transform: rotate(0deg);
  }
  50% {
    transform: rotate(8deg);
  }
}`,
  },
];

export const HTML_CSS_PRACTICE_CHALLENGES: HtmlCssChallenge[] = [
  {
    id: 'ch-html-1',
    title: 'Tantangan 1: Struktur Semantik HTML5 Lengkap',
    difficulty: 'EASY',
    topic: 'Semantic HTML5',
    coinReward: 20,
    instructions:
      'Lengkapi dokumen HTML agar memiliki struktur semantik yang benar. Tambahkan elemen <header>, <nav>, <main>, <footer>, dan satu judul utama <h1> di dalam header.',
    requirements: [
      'Gunakan elemen semantik <header> untuk bagian atas halaman',
      'Sertakan elemen navigasi <nav> di dalam atau dekat header',
      'Sertakan elemen <main> sebagai wadah konten utama halaman',
      'Sertakan elemen catatan kaki <footer> di bagian bawah',
      'Gunakan tepat 1 tag <h1> untuk judul utama',
    ],
    starterHtml: `<!-- Lengkapi struktur semantik halaman di bawah ini -->
<header>
  <h1>Ruang Belajar Saya</h1>
  <nav>
    <a href="#materi">Materi</a>
  </nav>
</header>

<main>
  <p>Selamat datang di ruang pembelajaran web interaktif!</p>
</main>

<footer>
  <p>&copy; 2026 CodePath</p>
</footer>`,
    starterCss: `body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 1.5rem;
  background-color: #F7F1E5;
  color: #263B35;
}`,
    solutionHint: 'Pastikan dokumen memiliki <header>, <nav>, <main>, <footer>, dan <h1>.',
  },
  {
    id: 'ch-css-2',
    title: 'Tantangan 2: Kartu Profil Rata Tengah dengan Flexbox',
    difficulty: 'EASY',
    topic: 'Flexbox Alignment',
    coinReward: 25,
    instructions:
      'Gunakan Flexbox pada elemen .card-container untuk membuat kartu berada tepat di tengah layar secara horizontal dan vertikal. Atur display: flex, justify-content: center, dan align-items: center.',
    requirements: [
      'Tambahkan properti display: flex pada selektor .card-container',
      'Atur perataan horizontal sumbu utama dengan justify-content: center',
      'Atur perataan vertikal sumbu silang dengan align-items: center',
      'Tambahkan border-radius minimal 12px pada .card',
    ],
    starterHtml: `<div class="card-container">
  <div class="card">
    <h2>Kartu Capybara</h2>
    <p>Santai di tengah layar menggunakan Flexbox.</p>
  </div>
</div>`,
    starterCss: `.card-container {
  min-height: 80vh;
  /* Tambahkan aturan Flexbox di sini */
  display: flex;
  justify-content: center;
  align-items: center;
}

.card {
  background: #FFFFFF;
  border: 1px solid #D8B995;
  border-radius: 16px;
  padding: 2rem;
  text-align: center;
  max-width: 320px;
}`,
    solutionHint: 'Gunakan display: flex, justify-content: center, align-items: center pada .card-container, dan border-radius: 16px pada .card.',
  },
  {
    id: 'ch-html-3',
    title: 'Tantangan 3: Formulir Aksesibel dengan Label & Validasi',
    difficulty: 'MEDIUM',
    topic: 'HTML Forms & a11y',
    coinReward: 30,
    instructions:
      'Bangun formulir kontak aksesibel di dalam tag <form>. Pasangkan tag <label for="..."> dengan <input id="..."> untuk email bertipe email dengan atribut required, dan sertakan tombol submit.',
    requirements: [
      'Gunakan elemen <form>',
      'Sertakan <input type="email"> dengan atribut required',
      'Gunakan <label> yang memiliki atribut for sesuai id input email',
      'Sertakan tombol pengirim <button type="submit">',
    ],
    starterHtml: `<form class="contact-form">
  <div>
    <label for="emailUser">Alamat Email:</label>
    <input type="email" id="emailUser" name="email" required placeholder="nama@email.com">
  </div>
  <button type="submit">Kirim</button>
</form>`,
    starterCss: `body {
  font-family: system-ui, sans-serif;
  padding: 2rem;
  background-color: #F7F1E5;
}
.contact-form {
  background: white;
  padding: 1.5rem;
  border-radius: 12px;
  max-width: 360px;
}`,
    solutionHint: 'Pastikan ada <form>, <label for="..."> yang cocok dengan <input id="..." type="email" required>, dan <button type="submit">.',
  },
  {
    id: 'ch-css-4',
    title: 'Tantangan 4: Tata Letak Galeri dengan CSS Grid',
    difficulty: 'MEDIUM',
    topic: 'CSS Grid & Gap',
    coinReward: 35,
    instructions:
      'Gunakan CSS Grid pada selektor .gallery-grid untuk menyusun item galeri. Atur display: grid, tentukan kolom menggunakan repeat(), dan beri jarak pemisah menggunakan properti gap minimal 1rem.',
    requirements: [
      'Tambahkan display: grid pada .gallery-grid',
      'Gunakan grid-template-columns dengan repeat(3, 1fr) atau repeat(auto-fit, minmax(...))',
      'Tambahkan properti gap minimal 1rem atau 16px',
    ],
    starterHtml: `<div class="gallery-grid">
  <div class="item">Item 1</div>
  <div class="item">Item 2</div>
  <div class="item">Item 3</div>
</div>`,
    starterCss: `.gallery-grid {
  /* Terapkan aturan CSS Grid di sini */
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.25rem;
}

.item {
  background: #FFFFFF;
  border: 1px solid #D8B995;
  padding: 2rem;
  text-align: center;
  border-radius: 12px;
  font-weight: bold;
  color: #263B35;
}`,
    solutionHint: 'Gunakan display: grid, grid-template-columns: repeat(3, 1fr), dan gap: 1.25rem pada .gallery-grid.',
  },
  {
    id: 'ch-css-5',
    title: 'Tantangan 5: Variabel Tema (:root) & Efek Hover Transisi',
    difficulty: 'HARD',
    topic: 'Custom Properties & Transitions',
    coinReward: 40,
    instructions:
      'Definisikan minimal 1 variabel kustom di blok :root (contoh: --primary-color: #263B35;). Gunakan variabel tersebut dengan fungsi var(), dan berikan efek :hover dengan properti transition pada tombol .btn-theme.',
    requirements: [
      'Definisikan variabel CSS diawali dengan dua tanda strip (misal: --primary-color) di dalam :root',
      'Gunakan fungsi var(--...) untuk memanggil variabel pada elemen',
      'Terapkan pseudo-class .btn-theme:hover',
      'Tambahkan properti transition pada .btn-theme untuk transisi yang mulus',
    ],
    starterHtml: `<div class="theme-box">
  <h2>Sistem Tema Mandiri</h2>
  <button class="btn-theme">Tombol Bertema</button>
</div>`,
    starterCss: `:root {
  --primary-color: #263B35;
  --accent-color: #78977A;
}

.theme-box {
  padding: 2rem;
  text-align: center;
}

.btn-theme {
  background-color: var(--primary-color);
  color: #F7F1E5;
  padding: 0.75rem 1.5rem;
  border: none;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.25s ease, transform 0.25s ease;
}

.btn-theme:hover {
  background-color: var(--accent-color);
  transform: translateY(-2px);
}`,
    solutionHint: 'Definisikan --primary-color di :root, gunakan var(--primary-color) di .btn-theme, lalu tambahkan transition dan :hover.',
  },
];
