/**
 * Python Evaluator & Code Analysis Engine for CodePath
 * Provides syntax heuristics, friendly Indonesian error explanations,
 * and automated challenge test suites for the Python Dasar track.
 */

export interface PythonLintResult {
  isValid: boolean;
  issues: Array<{
    line?: number;
    type: 'syntax' | 'style' | 'pitfall';
    message: string;
    suggestion: string;
  }>;
  friendlyTip?: string;
}

export interface PythonChallengeEvaluation {
  status: 'ACCEPTED' | 'INCORRECT';
  score: number;
  feedback: string;
  details?: Array<{
    criterion: string;
    passed: boolean;
    hint?: string;
  }>;
}

/**
 * Checks student Python code for common beginner pitfalls and syntax slips.
 */
export function analyzePythonCode(code: string): PythonLintResult {
  const issues: PythonLintResult['issues'] = [];
  const lines = code.split('\n');

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const trimmed = rawLine.trim();

    // Skip empty lines or pure comments
    if (!trimmed || trimmed.startsWith('#')) return;

    // 1. JavaScript vs Python comment slip
    if (trimmed.startsWith('//')) {
      issues.push({
        line: lineNum,
        type: 'pitfall',
        message: 'Komentar menggunakan tanda "//"',
        suggestion: 'Dalam Python, komentar satu baris diawali dengan tanda pagar "#", bukan "//".',
      });
    }

    // 2. JavaScript variable declaration keywords (let, const, var)
    if (/^(let|const|var)\s+[a-zA-Z_]/.test(trimmed)) {
      issues.push({
        line: lineNum,
        type: 'pitfall',
        message: 'Penggunaan kata kunci deklarasi JavaScript (let/const/var)',
        suggestion: 'Python tidak membutuhkan let/const/var. Cukup tulis nama_variabel = nilai langsung.',
      });
    }

    // 3. JavaScript function keyword
    if (/^function\s+[a-zA-Z_]/.test(trimmed)) {
      issues.push({
        line: lineNum,
        type: 'pitfall',
        message: 'Penggunaan kata kunci "function"',
        suggestion: 'Fungsi dalam Python didefinisikan menggunakan kata kunci "def", contoh: def nama_fungsi():',
      });
    }

    // 4. Missing colon at the end of compound statements (if, elif, else, for, while, def, try, except, with)
    if (
      /^(if|elif|else|for|while|def|try|except|with|class)\b/.test(trimmed) &&
      !trimmed.endsWith(':') &&
      !trimmed.includes('#')
    ) {
      issues.push({
        line: lineNum,
        type: 'syntax',
        message: 'Titik dua (":") tidak ditemukan di akhir pernyataan blok',
        suggestion: 'Setiap blok percabangan, perulangan, fungsi, atau penanganan error di Python wajib diakhiri dengan tanda titik dua (:).',
      });
    }

    // 5. JavaScript boolean literals (true, false) or null
    if (/\b(true|false)\b/.test(trimmed)) {
      issues.push({
        line: lineNum,
        type: 'pitfall',
        message: 'Penggunaan boolean huruf kecil "true" atau "false"',
        suggestion: 'Nilai boolean dalam Python diawali huruf kapital: True dan False.',
      });
    }

    if (/\bnull\b/.test(trimmed)) {
      issues.push({
        line: lineNum,
        type: 'pitfall',
        message: 'Penggunaan literal "null"',
        suggestion: 'Dalam Python, nilai ketiadaan objek ditulis sebagai "None", bukan "null".',
      });
    }

    // 6. JavaScript logical operators (&&, ||, !)
    if (/&&|\|\|/.test(trimmed)) {
      issues.push({
        line: lineNum,
        type: 'pitfall',
        message: 'Penggunaan operator logika JavaScript ("&&" atau "||")',
        suggestion: 'Python menggunakan kata kunci bahasa Inggris sederhana: "and" dan "or".',
      });
    }

    // 7. Strict equality operator (=== or !==)
    if (/===|!==/.test(trimmed)) {
      issues.push({
        line: lineNum,
        type: 'pitfall',
        message: 'Penggunaan operator kesetaraan ketat "===" atau "!=="',
        suggestion: 'Python menggunakan "==" untuk kesetaraan nilai dan "!=" untuk pertidaksamaan.',
      });
    }

    // 8. Python 2 print statement without parentheses
    if (/^print\s+["'].*["']$/.test(trimmed) && !trimmed.startsWith('print(')) {
      issues.push({
        line: lineNum,
        type: 'syntax',
        message: 'Fungsi print tanpa tanda kurung',
        suggestion: 'Di Python 3 modern, print adalah fungsi sehingga wajib menggunakan tanda kurung: print(...).',
      });
    }
  });

  const isValid = issues.length === 0;
  let friendlyTip = isValid
    ? 'Struktur kode Python tampak rapi dan siap dijalankan!'
    : 'Capybara mendeteksi catatan penulisan kode di atas. Yuk perbaiki agar jalan mulus!';

  return { isValid, issues, friendlyTip };
}

/**
 * Returns friendly Indonesian explanations and actionable guidance for Python runtime/syntax errors.
 */
export function getPythonFriendlyErrorTip(errorName: string, errorMessage = ''): string {
  const normName = (errorName || '').trim();
  const normMsg = (errorMessage || '').toLowerCase();

  if (normName === 'IndentationError') {
    if (normMsg.includes('expected an indented block')) {
      return 'Capybara Note: Python mewajibkan indentasi (biasanya 4 spasi) untuk baris kode di dalam blok if, for, while, atau def setelah tanda titik dua (:).';
    }
    if (normMsg.includes('unindent does not match')) {
      return 'Capybara Note: Spasi mundur tidak sejajar dengan blok sebelumnya. Pastikan selalu konsisten menggunakan 4 spasi.';
    }
    return 'Capybara Note: Indentasi tidak sejajar. Di Python, spasi di awal baris menentukan hierarki blok kode.';
  }

  if (normName === 'SyntaxError') {
    if (normMsg.includes('invalid syntax') || normMsg.includes('expected :')) {
      return 'Capybara Note: Ada tanda baca yang terlewat, kemungkinan titik dua (:) di akhir if/for/def atau tanda kurung/kutip yang belum ditutup.';
    }
    if (normMsg.includes('unterminated string literal')) {
      return 'Capybara Note: Teks string belum ditutup dengan tanda kutip yang pasangannya sama (" atau \').';
    }
    return 'Capybara Note: Terjadi kesalahan sintaks penulisan kode. Periksa baris yang ditunjuk oleh panah error.';
  }

  if (normName === 'NameError') {
    return 'Capybara Note: Variabel atau fungsi ini belum pernah dibuat sebelum dipanggil. Pastikan huruf besar-kecilnya sudah cocok persis.';
  }

  if (normName === 'TypeError') {
    if (normMsg.includes('unsupported operand type') || normMsg.includes('can only concatenate')) {
      return 'Capybara Note: Kamu mencoba menggabungkan tipe data yang tidak cocok (misal string + angka). Ubah angka ke string dengan str() atau gunakan f-string f"{angka}".';
    }
    return 'Capybara Note: Operasi atau pemanggilan fungsi dilakukan pada tipe data yang tidak sesuai.';
  }

  if (normName === 'ValueError') {
    return 'Capybara Note: Nilai yang diberikan tidak dapat dikonversi. Contoh: int("halo") gagal karena "halo" bukan karakter angka.';
  }

  if (normName === 'IndexError') {
    return 'Capybara Note: Indeks yang diakses berada di luar jangkauan list atau tuple. Ingat, indeks Python dimulai dari angka 0.';
  }

  if (normName === 'KeyError') {
    return 'Capybara Note: Kunci (key) yang kamu minta tidak ada di dalam dictionary. Coba gunakan metode .get(kunci, nilai_bawaan) agar lebih aman.';
  }

  if (normName === 'ZeroDivisionError') {
    return 'Capybara Note: Suatu bilangan tidak dapat dibagi dengan angka nol (0). Tambahkan pengondisian if pembagi != 0 sebelum menghitung.';
  }

  return 'Capybara Note: Terjadi kendala saat program dijalankan. Baca pesan error di atas pelan-pelan untuk menemukan baris yang bermasalah.';
}

/**
 * Challenge evaluator for module coding tasks and mini-projects.
 */
export function evaluatePythonChallengeSubmission(
  challengeId: string,
  code: string,
  outputLogs: string[] = []
): PythonChallengeEvaluation {
  const normCode = code.replace(/\r\n/g, '\n');
  const combinedOutput = outputLogs.join('\n').trim();

  switch (challengeId) {
    case 'py-ch-1':
    case 'les-py-1': {
      // Modul 1: Program Pertama print()
      const hasPrint = /print\s*\(\s*["'].+["']\s*\)/.test(normCode);
      const hasComment = /#\s*.+/.test(normCode);
      const hasOutput = combinedOutput.length > 0;

      const criteria = [
        { criterion: 'Menggunakan fungsi print() dengan argumen teks', passed: hasPrint, hint: 'Tuliskan print("Halo, Capybara!")' },
        { criterion: 'Menyertakan komentar menggunakan tanda #', passed: hasComment, hint: 'Tambahkan komentar penjelas di atas kode, contoh: # Program pertamaku' },
        { criterion: 'Menghasilkan output teks di terminal', passed: hasOutput, hint: 'Jalankan program untuk melihat output konsol' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Luar biasa! Program Python pertamamu berhasil menampilkan pesan dengan rapi!'
          : 'Beberapa kriteria belum terpenuhi. Periksa petunjuk di bawah ya.',
        details: criteria,
      };
    }

    case 'py-ch-2':
    case 'les-py-2': {
      // Modul 2: Variabel & Tipe Data
      const hasVariables = /[a-zA-Z_]\w*\s*=\s*.+/.test(normCode);
      const hasTypeCheck = /type\s*\(/.test(normCode);
      const hasTypeCast = /(int|float|str)\s*\(/.test(normCode);

      const criteria = [
        { criterion: 'Mendefinisikan variabel Python yang valid', passed: hasVariables, hint: 'Buat variabel, contoh: nama = "Budi" dan umur = 17' },
        { criterion: 'Menggunakan fungsi type() untuk memeriksa tipe', passed: hasTypeCheck, hint: 'Coba panggil print(type(umur))' },
        { criterion: 'Menerapkan type casting (int, float, atau str)', passed: hasTypeCast, hint: 'Lakukan konversi, contoh: str(umur) atau int("25")' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Keren! Pemahamanmu tentang variabel, tipe data primitif, dan type casting sudah tepat.'
          : 'Periksa kembali pendefinisian variabel dan fungsi type()/konversi data.',
        details: criteria,
      };
    }

    case 'py-ch-3':
    case 'les-py-3': {
      // Modul 3: Input & F-String
      const hasFString = /f["'].*\{.*\}.*["']/.test(normCode);
      const hasConversion = /(int|float)\s*\(\s*(input\s*\(|[a-zA-Z_]\w*)/.test(normCode);

      const criteria = [
        { criterion: 'Menggunakan f-string untuk formatting teks', passed: hasFString, hint: 'Gunakan f"Halo {nama}" untuk menyematkan variabel dalam teks' },
        { criterion: 'Melakukan konversi input ke angka int() atau float()', passed: hasConversion, hint: 'Ingat bahwa input() mengembalikan string, ubah dengan int(input(...))' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Hebat! Format f-string dan konversi input angka sudah berhasil dipraktekkan.'
          : 'Pastikan sudah menggunakan f-string dan konversi angka dengan tepat.',
        details: criteria,
      };
    }

    case 'py-ch-4':
    case 'les-py-4': {
      // Modul 4: Operator Python
      const hasArithmetic = /(\+|-|\*|\/\/|%|\*\*)/.test(normCode);
      const hasComparison = /(==|!=|>|<|>=|<=)/.test(normCode);
      const hasLogicalOrMembership = /(\band\b|\bor\b|\bnot\b|\bin\b)/.test(normCode);

      const criteria = [
        { criterion: 'Menerapkan operator aritmetika (+, -, *, //, %, **)', passed: hasArithmetic, hint: 'Coba hitung operasi hitung menggunakan operator Python' },
        { criterion: 'Menerapkan operator perbandingan (==, !=, >, <)', passed: hasComparison, hint: 'Bandingkan dua nilai' },
        { criterion: 'Menggunakan operator logika (and, or, not) atau keanggotaan (in)', passed: hasLogicalOrMembership, hint: 'Gunakan and/or/in' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Mantap! Operator aritmetika, perbandingan, dan logika berhasil dioperasikan.'
          : 'Coba gunakan operator logika and/or atau perbandingan dengan lengkap.',
        details: criteria,
      };
    }

    case 'py-ch-5':
    case 'les-py-5': {
      // Modul 5: Percabangan if, elif, else
      const hasIf = /\bif\s+.+:/.test(normCode);
      const hasElse = /\belse\s*:/.test(normCode);
      const hasElif = /\belif\s+.+:/.test(normCode);

      const criteria = [
        { criterion: 'Membuat kondisi if dengan titik dua dan indentasi', passed: hasIf, hint: 'Gunakan if kondisi:' },
        { criterion: 'Menambahkan cabang elif untuk kondisi bertingkat', passed: hasElif, hint: 'Tambahkan elif kondisi:' },
        { criterion: 'Menyediakan blok alternatif else', passed: hasElse, hint: 'Tambahkan else: di akhir cabang' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Bagus sekali! Logika percabangan if-elif-else tersusun rapi dengan indentasi yang tepat.'
          : 'Lengkapi struktur percabanganmu dengan if, elif, dan else.',
        details: criteria,
      };
    }

    case 'py-ch-6':
    case 'les-py-6': {
      // Modul 6: Perulangan for, while, range
      const hasForOrWhile = /(\bfor\s+\w+\s+in\s+.+:|\bwhile\s+.+:)/.test(normCode);
      const hasRange = /range\s*\(/.test(normCode);

      const criteria = [
        { criterion: 'Menggunakan struktur loop for atau while', passed: hasForOrWhile, hint: 'Tuliskan loop, contoh for i in range(5):' },
        { criterion: 'Menggunakan fungsi generator deret angka range()', passed: hasRange, hint: 'Gunakan range(1, 11) untuk menghasilkan deret angka' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Super! Kamu berhasil menguasai perulangan Python dan fungsi range().'
          : 'Gunakan perulangan for dengan range() untuk mengulang eksekusi data.',
        details: criteria,
      };
    }

    case 'py-ch-7':
    case 'les-py-7': {
      // Modul 7: Struktur Data List & Dict
      const hasList = /\[.*\]/.test(normCode);
      const hasDict = /\{.*:.*}/.test(normCode);

      const criteria = [
        { criterion: 'Mendefinisikan struktur data List menggunakan kurung siku []', passed: hasList, hint: 'Buat list, contoh: buah = ["apel", "mangga"]' },
        { criterion: 'Mendefinisikan Dictionary key-value menggunakan {}', passed: hasDict, hint: 'Buat kamus, contoh: profil = {"nama": "Budi", "skor": 90}' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Sempurna! Kamu memahami perbedaan dan penggunaan List serta Dictionary di Python.'
          : 'Lengkapi kode dengan List [] dan Dictionary {key: value}.',
        details: criteria,
      };
    }

    case 'py-ch-8':
    case 'les-py-8': {
      // Modul 8: Fungsi def & return
      const hasDef = /\bdef\s+[a-zA-Z_]\w*\s*\(.*\)\s*:/.test(normCode);
      const hasReturn = /\breturn\b/.test(normCode);

      const criteria = [
        { criterion: 'Mendefinisikan fungsi menggunakan def dan parameter', passed: hasDef, hint: 'Buat fungsi dengan def hitung_total(a, b):' },
        { criterion: 'Mengembalikan hasil komputasi menggunakan kata kunci return', passed: hasReturn, hint: 'Gunakan kata kunci return hasil' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Hebat! Fungsimu telah didefinisikan dengan parameter dan mengembalikan nilai dengan return.'
          : 'Pastikan fungsi dideklarasikan dengan def dan mengembalikan nilai menggunakan return.',
        details: criteria,
      };
    }

    case 'py-ch-9':
    case 'les-py-9': {
      // Modul 9: String methods, Import, dan Try-Except
      const hasImport = /\b(import\s+(math|random)|from\s+(math|random)\s+import)/.test(normCode);
      const hasTryExcept = /\btry\s*:\s*[\s\S]*?\bexcept(\s+\w+)?\s*:/.test(normCode);

      const criteria = [
        { criterion: 'Mengimpor modul bawaan Python (math atau random)', passed: hasImport, hint: 'Gunakan import math atau import random' },
        { criterion: 'Menerapkan penanganan error dengan blok try dan except', passed: hasTryExcept, hint: 'Gunakan try: ... except ValueError: ...' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 10 : 0,
        feedback: allPassed
          ? 'Luar biasa! Penanganan error try-except dan impor modul berhasil diimplementasikan.'
          : 'Gunakan import math/random serta blok try-except untuk menangani potensi error.',
        details: criteria,
      };
    }

    case 'py-ch-10':
    case 'les-py-10': {
      // Modul 10: Proyek Akhir Python Dasar
      // Supports: Kalkulator Sederhana, Tebak Angka, atau Catatan Pengeluaran Terminal
      const isCalc = /(\+|-|\*|\/)/.test(normCode) && /\bdef\b|\bif\b/.test(normCode);
      const isGame = /\brandom\b/.test(normCode) && /\bwhile\b|\bif\b/.test(normCode);
      const isExpense = /\[.*\]|\{.*\}/.test(normCode) && /\b(append|sum|for)\b/.test(normCode);

      const validProject = isCalc || isGame || isExpense;
      const criteria = [
        { criterion: 'Memilih dan membangun salah satu proyek akhir Python', passed: validProject, hint: 'Bangun Kalkulator, Game Tebak Angka, atau Catatan Pengeluaran' },
        { criterion: 'Menggabungkan logika fungsi, perulangan, atau percabangan', passed: /\b(def|if|for|while)\b/.test(normCode), hint: 'Gunakan struktur kendali logika' },
        { criterion: 'Menampilkan ringkasan output yang terstruktur', passed: /print\s*\(/.test(normCode), hint: 'Gunakan print() untuk menampilkan hasil' },
      ];

      const allPassed = criteria.every((c) => c.passed);
      return {
        status: allPassed ? 'ACCEPTED' : 'INCORRECT',
        score: allPassed ? 25 : 0,
        feedback: allPassed
          ? 'SELAMAT! Kamu telah sukses menuntaskan Proyek Akhir Python Dasar! Portofolio kodingmu makin solid bersama Capybara!'
          : 'Lengkapi kode proyek akhirmu dengan logika kontrol dan output yang jelas.',
        details: criteria,
      };
    }

    default: {
      const basicPass = normCode.length > 5;
      return {
        status: basicPass ? 'ACCEPTED' : 'INCORRECT',
        score: basicPass ? 10 : 0,
        feedback: basicPass ? 'Tantangan berhasil diselesaikan!' : 'Tuliskan kode solusimu terlebih dahulu.',
      };
    }
  }
}
