export interface EvaluationCheck {
  description: string;
  passed: boolean;
  tip?: string;
}

export interface HtmlCssEvaluationResult {
  status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
  score: number;
  feedback: string;
  checks: EvaluationCheck[];
}

const MAX_HTML_CSS_LENGTH = 50_000;

export function evaluateHtmlCssChallenge(
  challengeId: string,
  htmlCode: string,
  cssCode: string
): HtmlCssEvaluationResult {
  const rawHtml = typeof htmlCode === 'string' ? htmlCode : '';
  const rawCss = typeof cssCode === 'string' ? cssCode : '';

  if (rawHtml.length > MAX_HTML_CSS_LENGTH || rawCss.length > MAX_HTML_CSS_LENGTH) {
    return {
      status: 'ERROR',
      score: 0,
      feedback: `Kode HTML atau CSS melebihi batas maksimum (${MAX_HTML_CSS_LENGTH.toLocaleString('id-ID')} karakter).`,
      checks: [
        {
          description: 'Ukuran kode dalam batas aman',
          passed: false,
          tip: 'Ringkas kode HTML dan CSS sebelum melakukan evaluasi.',
        },
      ],
    };
  }

  const cleanHtml = rawHtml.trim();
  const cleanCss = rawCss.trim();

  const checks: EvaluationCheck[] = [];

  if (!cleanHtml && !cleanCss) {
    return {
      status: 'INCORRECT',
      score: 0,
      feedback: 'Kode HTML dan CSS tidak boleh kosong. Silakan tulis kode solusimu.',
      checks: [
        {
          description: 'Kode terisi dan dapat dievaluasi',
          passed: false,
          tip: 'Tuliskan kode HTML atau CSS sesuai instruksi tantangan.',
        },
      ],
    };
  }

  if (challengeId === 'ch-html-1') {
    // Challenge 1: Struktur Semantik HTML5
    const hasHeader = /<header\b[^>]*>[\s\S]*?<\/header>/i.test(cleanHtml);
    checks.push({
      description: 'Elemen semantik <header>...</header>',
      passed: hasHeader,
      tip: 'Gunakan tag <header> untuk membungkus bagian tajuk kepala halaman.',
    });

    const hasNav = /<nav\b[^>]*>[\s\S]*?<\/nav>/i.test(cleanHtml);
    checks.push({
      description: 'Elemen navigasi semantik <nav>...</nav>',
      passed: hasNav,
      tip: 'Gunakan tag <nav> untuk menandai daftar tautan navigasi.',
    });

    const hasMain = /<main\b[^>]*>[\s\S]*?<\/main>/i.test(cleanHtml);
    checks.push({
      description: 'Elemen konten sentral tunggal <main>...</main>',
      passed: hasMain,
      tip: 'Gunakan tag <main> sebagai wadah utama konten halaman.',
    });

    const hasFooter = /<footer\b[^>]*>[\s\S]*?<\/footer>/i.test(cleanHtml);
    checks.push({
      description: 'Elemen catatan kaki semantik <footer>...</footer>',
      passed: hasFooter,
      tip: 'Gunakan tag <footer> untuk mencantumkan informasi hak cipta atau kontak bawah.',
    });

    const h1Matches = cleanHtml.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi);
    const hasSingleH1 = h1Matches !== null && h1Matches.length === 1;
    checks.push({
      description: 'Tepat memiliki 1 buah judul utama <h1>',
      passed: hasSingleH1,
      tip: 'Pastikan hanya ada satu tag <h1> di dalam dokumen sebagai topik utama halaman.',
    });
  } else if (challengeId === 'ch-css-2') {
    // Challenge 2: Kartu Profil Rata Tengah dengan Flexbox
    const containerBlockMatch = cleanCss.match(/\.card-container\s*\{([^}]+)\}/i);
    const containerBody = containerBlockMatch ? containerBlockMatch[1] : cleanCss;

    const hasDisplayFlex = /display\s*:\s*flex\b/i.test(containerBody);
    checks.push({
      description: 'display: flex pada .card-container',
      passed: hasDisplayFlex,
      tip: 'Tambahkan properti display: flex; pada selektor .card-container.',
    });

    const hasJustifyCenter = /justify-content\s*:\s*center\b/i.test(containerBody);
    checks.push({
      description: 'justify-content: center (sumbu utama)',
      passed: hasJustifyCenter,
      tip: 'Tambahkan justify-content: center; untuk meratakan horizontal ke tengah.',
    });

    const hasAlignItemsCenter = /align-items\s*:\s*center\b/i.test(containerBody);
    checks.push({
      description: 'align-items: center (sumbu silang)',
      passed: hasAlignItemsCenter,
      tip: 'Tambahkan align-items: center; untuk meratakan vertikal ke tengah.',
    });

    const cardBlockMatch = cleanCss.match(/\.card\s*\{([^}]+)\}/i);
    const cardBody = cardBlockMatch ? cardBlockMatch[1] : cleanCss;
    const hasBorderRadius = /border-radius\s*:\s*(?:(?:1[2-9]|[2-9]\d|\d{3,})px|(?:0\.[7-9]|[1-9])rem)/i.test(
      cardBody
    );
    checks.push({
      description: 'border-radius minimal 12px pada .card',
      passed: hasBorderRadius,
      tip: 'Tambahkan border-radius minimal 12px (misal: 16px) pada selektor .card.',
    });
  } else if (challengeId === 'ch-html-3') {
    // Challenge 3: Formulir Aksesibel
    const hasForm = /<form\b[^>]*>[\s\S]*?<\/form>/i.test(cleanHtml);
    checks.push({
      description: 'Kontainer formulir <form>...</form>',
      passed: hasForm,
      tip: 'Bungkus seluruh kontrol input di dalam tag <form>.',
    });

    const hasEmailInput = /<input\b[^>]*\btype=["']?email["']?[^>]*>/i.test(cleanHtml);
    checks.push({
      description: 'Input bertipe email (<input type="email">)',
      passed: hasEmailInput,
      tip: 'Sertakan tag <input type="email">.',
    });

    const hasRequired = /<input\b[^>]*\btype=["']?email["']?[^>]*\brequired\b/i.test(cleanHtml) ||
      /<input\b[^>]*\brequired\b[^>]*\btype=["']?email["']?/i.test(cleanHtml);
    checks.push({
      description: 'Atribut validasi required pada input email',
      passed: hasRequired,
      tip: 'Tambahkan atribut required pada input email.',
    });

    // Check label for matching input id using escaped literal match (prevents ReDoS / regex injection)
    const labelForMatch = cleanHtml.match(/<label\b[^>]*\bfor=["']?([^"'\s>]+)["']?[^>]*>/i);
    let labelPaired = false;
    if (labelForMatch && labelForMatch[1]) {
      const targetId = labelForMatch[1];
      const escapedTargetId = targetId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const inputIdRegex = new RegExp(`<input\\b[^>]*\\bid=["']?${escapedTargetId}["']?(?=[\\s/>])`, 'i');
      labelPaired = inputIdRegex.test(cleanHtml);
    }
    checks.push({
      description: 'Pasangan <label for="id"> dengan <input id="id">',
      passed: labelPaired,
      tip: 'Pastikan nilai atribut for pada <label> sama persis dengan atribut id pada <input>.',
    });

    const hasSubmitButton =
      /<button\b[^>]*\btype=["']?submit["']?[^>]*>/i.test(cleanHtml) ||
      /<input\b[^>]*\btype=["']?submit["']?[^>]*>/i.test(cleanHtml) ||
      /<button\b[^>]*>[^<]*<\/button>/i.test(cleanHtml);
    checks.push({
      description: 'Tombol submit pengirim formulir (<button type="submit">)',
      passed: hasSubmitButton,
      tip: 'Sertakan tombol submit <button type="submit">Kirim</button>.',
    });
  } else if (challengeId === 'ch-css-4') {
    // Challenge 4: CSS Grid
    const hasDisplayGrid = /display\s*:\s*grid\b/i.test(cleanCss);
    checks.push({
      description: 'display: grid pada .gallery-grid',
      passed: hasDisplayGrid,
      tip: 'Aktifkan mode grid dengan display: grid;',
    });

    const hasGridColumns = /grid-template-columns\s*:\s*(?:repeat\([^)]+\)|[0-9a-z\s%fr]+)/i.test(cleanCss);
    checks.push({
      description: 'grid-template-columns dengan repeat(3, 1fr) atau auto-fit',
      passed: hasGridColumns,
      tip: 'Atur susunan kolom menggunakan grid-template-columns: repeat(3, 1fr);',
    });

    const hasGap = /(?:grid-)?gap\s*:\s*(?:[1-9]\d*px|[0-9.]+rem|[0-9.]+em)/i.test(cleanCss);
    checks.push({
      description: 'Properti gap minimal 1rem atau 16px',
      passed: hasGap,
      tip: 'Berikan jarak bersih antar item menggunakan properti gap: 1.25rem;',
    });
  } else if (challengeId === 'ch-css-5') {
    // Challenge 5: Custom Properties & Hover
    const hasRootVar = /:root\s*\{[^}]*--[a-zA-Z0-9_-]+\s*:[^}]+}/i.test(cleanCss);
    checks.push({
      description: 'Mendefinisikan CSS Custom Property (--variabel) di :root',
      passed: hasRootVar,
      tip: 'Definisikan variabel di blok :root, misalnya: --primary-color: #263B35;',
    });

    const hasVarUsage = /var\(\s*--[a-zA-Z0-9_-]+\s*\)/i.test(cleanCss);
    checks.push({
      description: 'Memanggil variabel dengan fungsi var(--...)',
      passed: hasVarUsage,
      tip: 'Panggil variabel pada properti styling, contoh: background-color: var(--primary-color);',
    });

    const hasHover = /:hover\b/i.test(cleanCss);
    checks.push({
      description: 'Pseudo-class :hover pada tombol',
      passed: hasHover,
      tip: 'Tambahkan efek interaktif saat kursor diarahkan dengan .btn-theme:hover { ... }',
    });

    const hasTransition = /transition\s*:/i.test(cleanCss);
    checks.push({
      description: 'Properti transition untuk kehalusan animasi',
      passed: hasTransition,
      tip: 'Tambahkan transition: background-color 0.25s ease, transform 0.25s ease; pada tombol.',
    });
  } else {
    // Generic fallback checks
    checks.push({
      description: 'Kode HTML & CSS valid terdeteksi',
      passed: cleanHtml.length > 10 || cleanCss.length > 10,
    });
  }

  const allPassed = checks.length > 0 && checks.every((c) => c.passed);

  if (allPassed) {
    return {
      status: 'ACCEPTED',
      score: 100,
      feedback: 'Luar biasa! Seluruh kriteria tantangan HTML & CSS berhasil kamu penuhi dengan sempurna.',
      checks,
    };
  }

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    status: 'INCORRECT',
    score: Math.round((passedCount / checks.length) * 100),
    feedback: `Masih ada ${checks.length - passedCount} kriteria yang belum terpenuhi. Periksa daftar checklist di bawah untuk melihat petunjuknya!`,
    checks,
  };
}
