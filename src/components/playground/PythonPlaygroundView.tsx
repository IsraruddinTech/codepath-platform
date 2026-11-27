import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  BookOpen,
  AlertCircle,
  X,
  ArrowRight,
  Columns2,
  Maximize,
  Terminal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api-client';
import { CodeEditor } from './CodeEditor';
import { OutputPanel } from './OutputPanel';
import { ResetConfirmModal } from './ResetConfirmModal';
import { PlaygroundCompanion } from './PlaygroundCompanion';
import { WorkshopControlBar } from './WorkshopControlBar';
import { WorkshopEnergyConduit } from './WorkshopEnergyConduit';
import { ExperimentNotebook } from './ExperimentNotebook';
import { useOptionalWorkshopShell } from './WorkshopShellContext';
import { WORKSHOP_ENGINES, getRaraWorkshopMessage } from './workshop-state';
import { CoinRewardToast } from '../common/CoinRewardToast';
import {
  executePythonSandbox,
  executePythonChallengeTests,
  PythonConsoleMessage,
} from '../../lib/sandbox/python-runner';
import { analyzePythonCode } from '../../backend/python-evaluator';

interface PythonPlaygroundViewProps {
  onNavigate?: (view: string, param?: string) => void;
  initialMode?: 'free' | 'practice';
  initialChallengeId?: string;
}

export interface PythonTopicExample {
  id: string;
  title: string;
  category: string;
  description: string;
  code: string;
}

export const PYTHON_TOPIC_EXAMPLES: PythonTopicExample[] = [
  {
    id: 'ex-py-1',
    title: '1. Program Pertama & print()',
    category: 'Dasar',
    description: 'Menampilkan teks dan hasil perhitungan ke terminal konsol.',
    code: `# Program Python Pertamaku di CodePath
print("Halo, Sahabat Capybara!")
print("Selamat datang di dunia Python!")

# Menampilkan hasil hitung langsung
print("Hasil 15 + 25 adalah:", 15 + 25)`,
  },
  {
    id: 'ex-py-2',
    title: '2. Variabel & Tipe Data',
    category: 'Dasar',
    description: 'Menyimpan data dan memeriksa tipe int, float, str, dan bool.',
    code: `# Mendefinisikan variabel tanpa let/const/var
nama = "Kiko si Capybara"
usia = 3
berat_kg = 45.5
gemar_koding = True

print("Nama:", nama, "| Tipe:", type(nama))
print("Usia:", usia, "| Tipe:", type(usia))
print("Berat:", berat_kg, "| Tipe:", type(berat_kg))
print("Status:", gemar_koding, "| Tipe:", type(gemar_koding))`,
  },
  {
    id: 'ex-py-3',
    title: '3. Format String Modern (f-string)',
    category: 'String',
    description: 'Menyematkan variabel dan ekspresi langsung di dalam string.',
    code: `nama = "Budi"
koin = 150
level = "Pemula"

# Format modern f-string
pesan = f"Halo {nama}! Kamu berada di level {level} dengan saldo {koin} koin."
print(pesan)

# Operasi langsung dalam ekspresi kurung kurawal
print(f"Jika kamu membeli topi seharga 40 koin, sisa koinmu adalah {koin - 40} koin.")`,
  },
  {
    id: 'ex-py-4',
    title: '4. Operator Aritmetika & Logika',
    category: 'Operator',
    description: 'Pembagian pecahan, pembagian bulat, sisa bagi, dan pangkat.',
    code: `a = 17
b = 5

print(f"{a} + {b} = {a + b}")
print(f"{a} / {b} = {a / b} (pembagian float)")
print(f"{a} // {b} = {a // b} (pembagian bulat)")
print(f"{a} % {b} = {a % b} (modulus sisa bagi)")
print(f"2 ** 5 = {2 ** 5} (pangkat eksponensial)")

# Operator logika kata kunci
bisa_lanjut = (a > 10) and (b < 10)
print("Syarat terpenuhi:", bisa_lanjut)`,
  },
  {
    id: 'ex-py-5',
    title: '5. Percabangan if, elif, else',
    category: 'Kontrol Alur',
    description: 'Logika pengambilan keputusan dengan indentasi 4 spasi rapi.',
    code: `nilai = 85

print(f"Memeriksa nilai: {nilai}")

if nilai >= 90:
    print("Predikat: A (Istimewa!)")
elif nilai >= 80:
    print("Predikat: B (Sangat Baik)")
elif nilai >= 70:
    print("Predikat: C (Cukup)")
else:
    print("Predikat: D (Perlu Belajar Lebih Giat)")`,
  },
  {
    id: 'ex-py-6',
    title: '6. Perulangan for & range()',
    category: 'Kontrol Alur',
    description: 'Mengulang deret angka dan menghitung total akumulasi.',
    code: `# Menghitung deret 1 sampai 5
for i in range(1, 6):
    print(f"Latihan ke-{i} bersama Capybara!")

# Menghitung total angka
total = 0
for angka in range(1, 11):
    total += angka

print("Total penjumlahan 1 sampai 10 adalah:", total)`,
  },
  {
    id: 'ex-py-7',
    title: '7. List & Dictionary',
    category: 'Struktur Data',
    description: 'Kumpulan data List terurut dan Dictionary pasangan key-value.',
    code: `# 1. List
daftar_belanja = ["Buku Catatan", "Kopi", "Topi Santai"]
daftar_belanja.append("Kacamata")
print("Daftar belanja:", daftar_belanja)
print("Item pertama:", daftar_belanja[0])
print("Item terakhir:", daftar_belanja[-1])

# 2. Dictionary
profil_maskot = {
    "nama": "Capy",
    "spesies": "Hydrochoerus hydrochaeris",
    "hobi": "Berenang & Koding",
    "level": 5
}
print("Nama Maskot:", profil_maskot["nama"])
print("Hobi:", profil_maskot.get("hobi"))`,
  },
  {
    id: 'ex-py-8',
    title: '8. Fungsi Modular (def)',
    category: 'Fungsi',
    description: 'Membuat fungsi kustom reusable dengan parameter dan return.',
    code: `def hitung_diskon(harga, persen=10):
    potongan = harga * (persen / 100)
    harga_akhir = harga - potongan
    return harga_akhir

# Uji fungsi dengan parameter default (10%)
harga1 = hitung_diskon(100000)
print(f"Diskon default (10%): Rp{harga1:,.0f}")

# Uji fungsi dengan diskon kustom (25%)
harga2 = hitung_diskon(100000, 25)
print(f"Diskon spesial (25%): Rp{harga2:,.0f}")`,
  },
  {
    id: 'ex-py-9',
    title: '9. Modul Standar & Try-Except',
    category: 'Lanjutan',
    description: 'Mengimpor math/random dan menangani potensi error runtime.',
    code: `import math
import random

# Modul math
print("Akar 81:", math.sqrt(81))

# Modul random dadu
lemparan = random.randint(1, 6)
print(f"Angka dadu yang didapat: {lemparan}")

# Penanganan error aman dengan try-except
input_teks = "seratus"
try:
    angka = int(input_teks)
    print("Angka:", angka)
except ValueError:
    print("Catatan aman: Input bukan angka valid, tapi program tetap tidak crash!")`,
  },
  {
    id: 'ex-py-10',
    title: '10. Proyek Akhir: Kalkulator Terminal',
    category: 'Proyek',
    description: 'Aplikasi kalkulator terminal lengkap dengan operasi dan penanganan pembagian nol.',
    code: `# Proyek Mini: Kalkulator Terminal Ramah Pemula
def kalkulator(a, b, op):
    if op == "+":
        return a + b
    elif op == "-":
        return a - b
    elif op == "*":
        return a * b
    elif op == "/":
        if b == 0:
            return "Error: Pembagian dengan angka nol tidak diizinkan!"
        return a / b
    else:
        return f"Error: Operator '{op}' tidak dikenali."

# Uji coba operasi
print("10 + 5 =", kalkulator(10, 5, "+"))
print("20 - 8 =", kalkulator(20, 8, "-"))
print("6 * 7  =", kalkulator(6, 7, "*"))
print("15 / 3 =", kalkulator(15, 3, "/"))
print("10 / 0 =", kalkulator(10, 0, "/"))`,
  },
];

export interface PythonChallengeItem {
  id: string;
  title: string;
  difficulty: 'Mudah' | 'Sedang' | 'Tantangan';
  description: string;
  starterCode: string;
}

export const PYTHON_PRACTICE_CHALLENGES: PythonChallengeItem[] = [
  {
    id: 'py-ch-1',
    title: 'Tantangan 1: Cetak Program Pertama',
    difficulty: 'Mudah',
    description: 'Gunakan fungsi print() untuk menampilkan teks "Halo, Capybara!" ke terminal. Tambahkan komentar di atasnya dengan tanda #.',
    starterCode: `# Tuliskan program pertamamu di bawah ini
print("Halo, Capybara!")
`,
  },
  {
    id: 'py-ch-2',
    title: 'Tantangan 2: Variabel dan type()',
    difficulty: 'Mudah',
    description: 'Buatlah variabel nama dan umur, periksa tipenya dengan fungsi type(), dan konversikan umur ke string menggunakan str().',
    starterCode: `# 1. Buat variabel
nama = "Capybara"
umur = 4

# 2. Periksa tipe dan konversi
print(type(nama))
print(type(umur))
umur_teks = str(umur)
print("Umur dalam teks:", umur_teks)
`,
  },
  {
    id: 'py-ch-3',
    title: 'Tantangan 3: Format Kalimat dengan f-string',
    difficulty: 'Mudah',
    description: 'Gunakan format f-string (f"...") untuk menggabungkan variabel nama dan poin ke dalam satu kalimat sapaan yang rapi.',
    starterCode: `nama = "Kiko"
poin = 85

# Susun kalimat dengan f-string
kalimat = f"Halo {nama}, poin belajarmu adalah {poin} XP!"
print(kalimat)
`,
  },
  {
    id: 'py-ch-4',
    title: 'Tantangan 4: Operator dan Kondisi Logika',
    difficulty: 'Mudah',
    description: 'Terapkan operator aritmetika pembagian bulat (//) dan operator logika and untuk memeriksa dua syarat sekaligus.',
    starterCode: `a = 25
b = 4

# Hitung pembagian bulat
hasil_bagi = a // b
print("Hasil bagi bulat:", hasil_bagi)

# Operator logika
syarat = (a > 20) and (b < 10)
print("Syarat terpenuhi:", syarat)
`,
  },
  {
    id: 'py-ch-5',
    title: 'Tantangan 5: Penilaian dengan if-elif-else',
    difficulty: 'Sedang',
    description: 'Buatlah struktur percabangan if-elif-else untuk mengelompokkan nilai siswa ke dalam kategori grade A, B, atau C dengan indentasi tepat.',
    starterCode: `nilai = 82

if nilai >= 90:
    print("Grade A")
elif nilai >= 80:
    print("Grade B")
else:
    print("Grade C")
`,
  },
  {
    id: 'py-ch-6',
    title: 'Tantangan 6: Perulangan for dan range()',
    difficulty: 'Sedang',
    description: 'Gunakan for loop bersama range(1, 6) untuk mencetak urutan angka 1 sampai 5 dan menghitung total penjumlahannya.',
    starterCode: `total = 0
for i in range(1, 6):
    print("Angka:", i)
    total += i

print("Total keseluruhan:", total)
`,
  },
  {
    id: 'py-ch-7',
    title: 'Tantangan 7: Kelola List dan Dictionary',
    difficulty: 'Sedang',
    description: 'Buatlah sebuah list barang belanjaan menggunakan kurung siku [] dan dictionary profil pengguna menggunakan kurung kurawal {}.',
    starterCode: `# 1. List
hobi = ["Koding", "Membaca"]
hobi.append("Ngopi")
print("Hobi:", hobi)

# 2. Dictionary
profil = {"nama": "Budi", "skor": 95}
print("Nama siswa:", profil["nama"])
`,
  },
  {
    id: 'py-ch-8',
    title: 'Tantangan 8: Membuat Fungsi def Luas Persegi Panjang',
    difficulty: 'Sedang',
    description: 'Definisikan fungsi hitung_luas(panjang, lebar) dengan def yang mengembalikan nilai perkaliannya dengan kata kunci return.',
    starterCode: `def hitung_luas(panjang, lebar):
    return panjang * lebar

hasil = hitung_luas(8, 5)
print("Luas persegi panjang adalah:", hasil)
`,
  },
  {
    id: 'py-ch-9',
    title: 'Tantangan 9: Modul dan Penanganan Error try-except',
    difficulty: 'Tantangan',
    description: 'Impor modul bawaan math atau random, dan terapkan blok try-except untuk menangani potensi error konversi angka.',
    starterCode: `import math

print("Akar 49 adalah:", math.sqrt(49))

try:
    angka = int("100")
    print("Konversi sukses:", angka)
except ValueError:
    print("Terjadi kesalahan input!")
`,
  },
  {
    id: 'py-ch-10',
    title: 'Tantangan 10: Proyek Mini Aplikasi Terminal',
    difficulty: 'Tantangan',
    description: 'Bangun sebuah kalkulator modular atau program catatan terminal yang menggabungkan fungsi, percabangan, dan output rapi.',
    starterCode: `# Proyek Akhir Python Dasar
def kalkulator(a, b, op):
    if op == "+":
        return a + b
    elif op == "-":
        return a - b
    elif op == "*":
        return a * b
    elif op == "/":
        return a / b if b != 0 else "Error: Dibagi nol"

hasil = kalkulator(20, 5, "*")
print("Hasil perhitungan:", hasil)
`,
  },
];

const DEFAULT_PYTHON_CODE = `# Tuliskan kode Python pertamamu di sini!
print("Halo, dunia coding!")
print("Belajar Python terasa tenang bersama Rara ~")

nama = "Sahabat CodePath"
koin = 100
print(f"Selamat datang, {nama}! Kamu punya {koin} koin.")
`;

export function PythonPlaygroundView({
  initialMode = 'free',
  initialChallengeId,
}: PythonPlaygroundViewProps) {
  const { user } = useAuth();
  const workshopShell = useOptionalWorkshopShell();
  const desk = WORKSHOP_ENGINES.python;
  const focusMode = workshopShell?.focusMode ?? false;

  // Mode: 'free' (Mode Bebas) vs 'practice' (Tantangan Praktik)
  const [mode, setMode] = useState<'free' | 'practice'>(initialMode);

  // Challenges State
  const [selectedChallenge, setSelectedChallenge] = useState<PythonChallengeItem>(
    PYTHON_PRACTICE_CHALLENGES.find((c) => c.id === initialChallengeId) ||
      PYTHON_PRACTICE_CHALLENGES[0]
  );
  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>([]);

  // Code state
  const [code, setCode] = useState<string>(DEFAULT_PYTHON_CODE);
  const [initialTemplateCode, setInitialTemplateCode] = useState<string>(DEFAULT_PYTHON_CODE);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [activeExampleTitle, setActiveExampleTitle] = useState<string | null>(null);
  const [activeExampleDesc, setActiveExampleDesc] = useState<string | null>(null);

  // Execution & Output state
  const [logs, setLogs] = useState<PythonConsoleMessage[]>([]);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [execStatus, setExecStatus] = useState<'IDLE' | 'RUNNING' | 'SUCCESS' | 'ERROR' | 'TIMEOUT'>('IDLE');
  const [currentError, setCurrentError] = useState<{
    name: string;
    message: string;
    friendlyTip: string;
    line?: number;
  } | undefined>(undefined);

  // Practice Test Suite state
  const [challengeDetails, setChallengeDetails] = useState<Array<{
    criterion: string;
    passed: boolean;
    hint?: string;
  }>>([]);
  const [allPassed, setAllPassed] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  // Mascot Companion state
  const [mascotStatus, setMascotStatus] = useState<
    'idle' | 'coding' | 'thinking' | 'happy' | 'encouraging' | 'celebrating'
  >('idle');
  const [mascotMessage, setMascotMessage] = useState<string | undefined>(undefined);

  // Modals & Responsive Tabs
  const [isExamplesOpen, setIsExamplesOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'editor' | 'output'>('editor');
  const [focusPane, setFocusPane] = useState<'split' | 'editor' | 'output'>('split');
  const [rewardToast, setRewardToast] = useState<{
    amount: number;
    reason: string;
    balance: number;
  } | null>(null);

  // Update initial code on challenge selection
  useEffect(() => {
    if (mode === 'practice') {
      setCode(selectedChallenge.starterCode);
      setInitialTemplateCode(selectedChallenge.starterCode);
      setIsDirty(false);
      setActiveExampleTitle(null);
      setActiveExampleDesc(null);
      setLogs([]);
      setExecStatus('IDLE');
      setCurrentError(undefined);
      setChallengeDetails([]);
      setAllPassed(false);
      setMascotStatus('coding');
      setMascotMessage(getRaraWorkshopMessage('idle', { challengeTitle: selectedChallenge.title }));
    } else {
      setCode(DEFAULT_PYTHON_CODE);
      setInitialTemplateCode(DEFAULT_PYTHON_CODE);
      setIsDirty(false);
      setActiveExampleTitle(null);
      setActiveExampleDesc(null);
      setMascotStatus('idle');
      setMascotMessage(getRaraWorkshopMessage('idle'));
    }
  }, [mode, selectedChallenge.id]);

  // Code change handler
  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    setIsDirty(newCode !== initialTemplateCode);

    // Dynamic linting feedback for Rara
    const lint = analyzePythonCode(newCode);
    if (!lint.isValid && lint.issues.length > 0) {
      const firstPitfall = lint.issues[0];
      setMascotStatus('thinking');
      setMascotMessage(`Rara mencatat: ${firstPitfall.suggestion}`);
    } else {
      setMascotStatus('coding');
      setMascotMessage(getRaraWorkshopMessage('typing'));
    }
  };

  // Run Python Code
  const handleRunCode = async () => {
    setExecStatus('RUNNING');
    setMascotStatus('thinking');
    setMascotMessage(getRaraWorkshopMessage('running'));
    workshopShell?.triggerConduitPulse();

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileTab('output');
    }

    const res = await executePythonSandbox(code);

    setLogs(res.logs);
    setDurationMs(res.durationMs);
    setExecStatus(res.status);

    if (res.status === 'SUCCESS') {
      setCurrentError(undefined);
      setMascotStatus('happy');
      setMascotMessage(getRaraWorkshopMessage('success'));
      workshopShell?.recordExperiment('python', 'success');
    } else if (res.status === 'TIMEOUT') {
      setCurrentError(res.error);
      setMascotStatus('encouraging');
      setMascotMessage('Mesin butuh waktu terlalu lama. Cek lagi apakah ada loop tanpa henti, ya.');
      workshopShell?.recordExperiment('python', 'error');
    } else {
      setCurrentError(res.error);
      setMascotStatus('encouraging');
      setMascotMessage(getRaraWorkshopMessage('error'));
      workshopShell?.recordExperiment('python', 'error');
    }
  };

  // Check Practice Challenge
  const handleCheckChallenge = async () => {
    setIsEvaluating(true);
    setExecStatus('RUNNING');
    setMascotStatus('thinking');
    setMascotMessage(getRaraWorkshopMessage('running'));
    workshopShell?.triggerConduitPulse();

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileTab('output');
    }

    const res = await executePythonChallengeTests(selectedChallenge.id, code);

    setLogs(res.logs);
    setDurationMs(res.durationMs);
    setChallengeDetails(res.details || []);
    const passed = res.status === 'ACCEPTED';
    setAllPassed(passed);
    setIsEvaluating(false);

    if (passed) {
      setExecStatus('SUCCESS');
      setCurrentError(undefined);
      setMascotStatus('celebrating');
      setMascotMessage('Wah, berhasil! Semua kriteria misi penemuan terpenuhi!');
      workshopShell?.recordExperiment('python', 'success');
      confetti({
        particleCount: 70,
        spread: 60,
        origin: { y: 0.6 },
      });

      if (!completedChallengeIds.includes(selectedChallenge.id)) {
        setCompletedChallengeIds((prev) => [...prev, selectedChallenge.id]);

        if (user) {
          try {
            const rewardRes = await api.evaluatePlaygroundChallenge(
              selectedChallenge.id,
              code
            );
            if (rewardRes.coinsAwarded && rewardRes.coinsAwarded > 0) {
              setRewardToast({
                amount: rewardRes.coinsAwarded,
                reason: `Menyelesaikan Tantangan Python: ${selectedChallenge.title}`,
                balance: rewardRes.wallet?.balance || 0,
              });
            }
          } catch (e) {
            console.error('Error awarding challenge coins:', e);
          }
        }
      }
    } else {
      setExecStatus('ERROR');
      setMascotStatus('encouraging');
      setMascotMessage(res.feedback || getRaraWorkshopMessage('error'));
      workshopShell?.recordExperiment('python', 'error');
    }
  };

  // Reset Code
  const handleConfirmReset = () => {
    const targetCode = mode === 'practice' ? selectedChallenge.starterCode : DEFAULT_PYTHON_CODE;
    setCode(targetCode);
    setInitialTemplateCode(targetCode);
    setIsDirty(false);
    setLogs([]);
    setExecStatus('IDLE');
    setCurrentError(undefined);
    setChallengeDetails([]);
    setAllPassed(false);
    setIsResetConfirmOpen(false);
    setMascotStatus('idle');
    setMascotMessage(getRaraWorkshopMessage('reset'));
  };

  // Clear Output
  const handleClearOutput = () => {
    setLogs([]);
    setExecStatus('IDLE');
    setCurrentError(undefined);
    setChallengeDetails([]);
  };

  // Select Topic Example
  const handleSelectExample = (ex: PythonTopicExample) => {
    setMode('free');
    setCode(ex.code);
    setInitialTemplateCode(ex.code);
    setIsDirty(false);
    setActiveExampleTitle(ex.title);
    setActiveExampleDesc(ex.description);
    setLogs([]);
    setExecStatus('IDLE');
    setCurrentError(undefined);
    setIsExamplesOpen(false);
    setMascotStatus('coding');
    setMascotMessage(getRaraWorkshopMessage('example-loaded', { exampleTitle: ex.title }));
  };

  const activeExperimentTitle =
    mode === 'practice'
      ? selectedChallenge.title
      : activeExampleTitle || 'Eksperimen Bebas Python';

  const activeExperimentGuide =
    mode === 'practice'
      ? selectedChallenge.description
      : activeExampleDesc || 'Tulis logika Python di Blueprint Desk, jalankan, dan amati hasilnya di Testing Chamber.';

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pb-8 space-y-3 animate-workshop-reveal relative z-10">
      {/* Workbench Control Bar */}
      <WorkshopControlBar
        mode={mode}
        onChangeMode={setMode}
        practiceLabel="Tantangan Praktik"
        completedCount={completedChallengeIds.length}
        onOpenExamples={() => setIsExamplesOpen(true)}
        examplesLabel="Contoh Materi"
        onReset={() => {
          if (isDirty) setIsResetConfirmOpen(true);
          else handleConfirmReset();
        }}
        onClearOutput={handleClearOutput}
        onRun={handleRunCode}
        isRunning={execStatus === 'RUNNING'}
        runLabel="Jalankan"
        onCheckChallenge={handleCheckChallenge}
        isCheckingChallenge={isEvaluating}
        accentHex={desk.accentHex}
      />

      {/* Experiment Notebook (Collapsible) */}
      {workshopShell && (
        <ExperimentNotebook
          isOpen={workshopShell.isNotebookOpen}
          onClose={() => workshopShell.setIsNotebookOpen(false)}
          engine="python"
          experimentTitle={activeExperimentTitle}
          experimentGuide={activeExperimentGuide}
          noteValue={workshopShell.notebookNotes.python}
          onChangeNote={(val) => workshopShell.updateNotebookNote('python', val)}
        />
      )}

      {/* Practice Mission Banner if in Practice Mode */}
      {mode === 'practice' && (
        <div className="bg-[#FAF6EE] dark:bg-[#151D20] border border-[#8B654A]/45 dark:border-[#2C3A36] rounded-2xl p-4 space-y-3 animate-workshop-reveal">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[#6B4D36] dark:text-[#9FC0A1]">
                <span>Misi Penemuan Python · Logic Forest</span>
                <span aria-hidden="true">·</span>
                <span>{selectedChallenge.difficulty}</span>
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#263B35] dark:text-[#F7F0E4] mt-0.5">
                {selectedChallenge.title}
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-300 mt-1 leading-relaxed">
                {selectedChallenge.description}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="python-challenge-select" className="sr-only">
                Pilih Tantangan Python
              </label>
              <select
                id="python-challenge-select"
                value={selectedChallenge.id}
                onChange={(e) => {
                  const ch = PYTHON_PRACTICE_CHALLENGES.find((c) => c.id === e.target.value);
                  if (ch) setSelectedChallenge(ch);
                }}
                className="w-full md:w-auto px-3 py-2 rounded-xl border border-[#D8B995]/65 dark:border-[#2F3E3A] bg-white dark:bg-[#101619] text-xs font-bold text-[#263B35] dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#78977A]"
              >
                {PYTHON_PRACTICE_CHALLENGES.map((ch, idx) => (
                  <option key={ch.id} value={ch.id}>
                    {idx + 1}. {ch.title} ({ch.difficulty})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {challengeDetails.length > 0 && (
            <div className="pt-3 border-t border-[#D8B995]/30 dark:border-[#263339] space-y-2">
              <div className="text-xs font-bold text-[#263B35] dark:text-slate-200">
                Kriteria Keberhasilan:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {challengeDetails.map((det, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                      det.passed
                        ? 'bg-[#78977A]/12 border-[#78977A]/40 text-[#263B35] dark:text-[#9FC0A1]'
                        : 'bg-[#D96B52]/10 border-[#D96B52]/40 text-[#8A3220] dark:text-[#F4B1A1]'
                    }`}
                  >
                    {det.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#78977A] shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-[#D96B52] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold">{det.criterion}</div>
                      {!det.passed && det.hint && (
                        <div className="text-[11px] opacity-90 mt-0.5">
                          Petunjuk: {det.hint}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Focus Mode Pane Switcher (Desktop) & Mobile/Tablet Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Mobile & Tablet Switcher (< lg) */}
        <div
          role="tablist"
          aria-label="Panel Playground Python"
          className="flex lg:hidden w-full items-center gap-1 bg-[#FAF6EE] dark:bg-[#151D20] p-1 rounded-xl border border-[#D8B995]/55 dark:border-[#2C3A36] text-xs font-bold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'editor'}
            onClick={() => setMobileTab('editor')}
            className={`flex-1 py-2 rounded-lg text-center transition cursor-pointer ${
              mobileTab === 'editor'
                ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#20B8A6] dark:text-[#111827]'
                : 'text-[#605043] dark:text-slate-300'
            }`}
          >
            Blueprint Desk
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'output'}
            onClick={() => setMobileTab('output')}
            className={`flex-1 py-2 rounded-lg text-center transition cursor-pointer ${
              mobileTab === 'output'
                ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                : 'text-[#605043] dark:text-slate-300'
            }`}
          >
            Testing Chamber {logs.length > 0 ? `(${logs.length})` : ''}
          </button>
        </div>

        {/* Focus Mode Pane Control (Desktop >= lg) */}
        {focusMode && (
          <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-[#FAF6EE] dark:bg-[#151D20] border border-[#8B654A]/40 dark:border-[#2C3A36] text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFocusPane('split')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                focusPane === 'split'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Split Panel</span>
            </button>
            <button
              type="button"
              onClick={() => setFocusPane('editor')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                focusPane === 'editor'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              <Maximize className="w-3.5 h-3.5" />
              <span>Fokus Editor</span>
            </button>
            <button
              type="button"
              onClick={() => setFocusPane('output')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                focusPane === 'output'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Fokus Testing Chamber</span>
            </button>
          </div>
        )}
      </div>

      {/* Blueprint Energy Conduit linking Editor -> Testing Chamber */}
      <WorkshopEnergyConduit
        status={execStatus}
        pulseId={workshopShell?.conduitPulseId ?? 0}
        accentHex={desk.accentHex}
      />

      {/* Main Blueprint Desk (60%) & Testing Chamber + Rara (40%) Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Column: Blueprint Desk */}
        <div
          className={`${
            focusMode && focusPane === 'editor'
              ? 'lg:col-span-12'
              : focusMode && focusPane === 'output'
              ? 'hidden'
              : 'lg:col-span-7'
          } ${mobileTab !== 'editor' ? 'hidden lg:flex' : 'flex'} flex-col`}
        >
          <CodeEditor
            code={code}
            onChange={handleCodeChange}
            onRun={handleRunCode}
            disabled={execStatus === 'RUNNING'}
            title="main.py"
            languageLabel={desk.runtimeLabel}
            isDirty={isDirty}
            indentSpaces={4}
            accentHex={desk.accentHex}
            focusMode={focusMode}
          />
        </div>

        {/* Right Column: The Testing Chamber + Rara's Inventor Assistant */}
        <div
          className={`${
            focusMode && focusPane === 'output'
              ? 'lg:col-span-12'
              : focusMode && focusPane === 'editor'
              ? 'hidden'
              : 'lg:col-span-5'
          } ${mobileTab !== 'output' ? 'hidden lg:flex' : 'flex'} flex-col gap-3.5`}
        >
          <div className="flex-1 flex flex-col">
            <OutputPanel
              logs={logs}
              durationMs={durationMs}
              status={execStatus}
              error={currentError}
              onClearOutput={handleClearOutput}
              accentHex={desk.accentHex}
              focusMode={focusMode}
            />
          </div>

          <PlaygroundCompanion
            status={mascotStatus}
            message={mascotMessage}
            accentHex={desk.accentHex}
            deskLabel={`${desk.deskName} · ${desk.kingdomLink}`}
            isPracticeMode={mode === 'practice'}
          />
        </div>
      </div>

      {/* Keep Rara reachable in Focus Editor mode */}
      {focusMode && focusPane === 'editor' && (
        <PlaygroundCompanion
          status={mascotStatus}
          message={mascotMessage}
          accentHex={desk.accentHex}
          deskLabel={`${desk.deskName} · ${desk.kingdomLink}`}
          isPracticeMode={mode === 'practice'}
        />
      )}

      {/* Examples Modal */}
      {isExamplesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pilihan Contoh Materi Python"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 animate-fade-in"
        >
          <div className="bg-[#F7F1E5] dark:bg-[#141A1E] border border-[#8B654A]/55 dark:border-[#2F3E3A] rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#D8B995]/40 dark:border-[#283430]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#597C5C]/20 text-[#4B6B4D] dark:text-[#9FC0A1] flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#263B35] dark:text-[#F7F0E4]">
                    Contoh Materi — Meja Logika Python
                  </h3>
                  <p className="text-xs text-[#605043] dark:text-slate-400">
                    Pilih materi untuk langsung memuat sketsa kode Python ke Blueprint Desk
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExamplesOpen(false)}
                aria-label="Tutup daftar contoh"
                className="p-1.5 rounded-lg text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {PYTHON_TOPIC_EXAMPLES.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => handleSelectExample(ex)}
                  className="workshop-tactile-btn w-full text-left p-3.5 rounded-xl border border-[#8B654A]/35 dark:border-[#2A3733] hover:border-[#597C5C] bg-white/90 dark:bg-[#192226] transition cursor-pointer flex items-center justify-between gap-3 group"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#597C5C] dark:text-[#9FC0A1]">
                      <span>{ex.category}</span>
                    </div>
                    <div className="font-bold text-xs sm:text-sm text-[#263B35] dark:text-[#F7F0E4] group-hover:text-[#4B6B4D] dark:group-hover:text-[#9FC0A1] transition">
                      {ex.title}
                    </div>
                    <p className="text-xs text-[#605043] dark:text-slate-400">
                      {ex.description}
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827] text-xs font-bold transition shrink-0 flex items-center gap-1">
                    <span>Muat</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      <ResetConfirmModal
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={handleConfirmReset}
      />

      {/* Coin Reward Toast */}
      {rewardToast && (
        <CoinRewardToast
          show={true}
          amount={rewardToast.amount}
          message={rewardToast.reason}
          onClose={() => setRewardToast(null)}
        />
      )}
    </div>
  );
}
