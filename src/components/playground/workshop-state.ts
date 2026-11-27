export type WorkshopEngineId = 'python' | 'html-css' | 'javascript';

export type RaraWorkshopState =
  | 'idle'
  | 'typing'
  | 'running'
  | 'success'
  | 'error'
  | 'reset'
  | 'example-loaded';

export interface WorkshopEngineConfig {
  id: WorkshopEngineId;
  shortName: string;
  deskName: string;
  kingdomLink: string;
  tagline: string;
  runtimeLabel: string;
  accentHex: string;
  secondaryAccentHex: string;
  defaultFile: string;
}

export const WORKSHOP_ENGINES: Record<WorkshopEngineId, WorkshopEngineConfig> = {
  python: {
    id: 'python',
    shortName: 'Python',
    deskName: 'Meja Logika Python',
    kingdomLink: 'Terhubung ke Logic Forest',
    tagline: 'Logika, struktur data & algoritma',
    runtimeLabel: 'Python 3 Sandbox',
    accentHex: '#597C5C',
    secondaryAccentHex: '#78977A',
    defaultFile: 'main.py',
  },
  'html-css': {
    id: 'html-css',
    shortName: 'HTML & CSS',
    deskName: 'Meja Rancang Web',
    kingdomLink: 'Terhubung ke Structure Kingdom & Colorful Garden',
    tagline: 'Struktur web, tata letak & pratinjau langsung',
    runtimeLabel: 'HTML5 & CSS3 Preview',
    accentHex: '#C66D51',
    secondaryAccentHex: '#4C87A8',
    defaultFile: 'index.html',
  },
  javascript: {
    id: 'javascript',
    shortName: 'JavaScript',
    deskName: 'Meja Mekanik Interaktif',
    kingdomLink: 'Terhubung ke Ember Valley',
    tagline: 'Interaktivitas, fungsi & uji logika',
    runtimeLabel: 'JS ES2022 Worker',
    accentHex: '#C98A1E',
    secondaryAccentHex: '#E5A93B',
    defaultFile: 'scratchpad.js',
  },
};

export const WORKSHOP_ENGINE_LIST: WorkshopEngineConfig[] = [
  WORKSHOP_ENGINES.python,
  WORKSHOP_ENGINES['html-css'],
  WORKSHOP_ENGINES.javascript,
];

export type InventionSealId =
  | 'first-run'
  | 'first-success'
  | 'first-html-preview'
  | 'first-js-experiment'
  | 'first-python-experiment';

export interface InventionSealDef {
  id: InventionSealId;
  title: string;
  description: string;
  deskHint: string;
  romanCode: string;
}

export const INVENTION_SEALS: InventionSealDef[] = [
  {
    id: 'first-run',
    title: 'Uji Coba Pertama',
    description: 'Menyalakan meja eksperimen untuk pertama kalinya.',
    deskHint: 'Semua Meja',
    romanCode: 'I',
  },
  {
    id: 'first-success',
    title: 'Hasil Bersih Pertama',
    description: 'Menjalankan eksperimen kode hingga berhasil tanpa error.',
    deskHint: 'Python / JavaScript',
    romanCode: 'II',
  },
  {
    id: 'first-html-preview',
    title: 'Sketsa Web Pertama',
    description: 'Menampilkan hasil rancangan HTML & CSS di Testing Chamber.',
    deskHint: 'HTML & CSS',
    romanCode: 'III',
  },
  {
    id: 'first-js-experiment',
    title: 'Mekanik JavaScript',
    description: 'Menguji skrip pertamamu di Meja Mekanik Interaktif.',
    deskHint: 'JavaScript',
    romanCode: 'IV',
  },
  {
    id: 'first-python-experiment',
    title: 'Alkemis Logika Python',
    description: 'Menjalankan eksperimen pertamamu di Meja Logika Python.',
    deskHint: 'Python',
    romanCode: 'V',
  },
];

export type UnlockedSealsMap = Partial<Record<InventionSealId, string>>;

export const SEALS_STORAGE_KEY = 'codepath_workshop_seals_v1';
export const LEGACY_STAMPS_STORAGE_KEY = 'codepath_arcade_stamps_v1';
export const NOTEBOOK_STORAGE_KEY = 'codepath_workshop_notebook_v1';
export const LEGACY_NOTEBOOK_STORAGE_KEY = 'codepath_arcade_notebook_v1';

export function parseUnlockedSeals(raw: string | null): UnlockedSealsMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const validIds = new Set<string>(INVENTION_SEALS.map((s) => s.id));
    const cleaned: UnlockedSealsMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (validIds.has(key) && typeof value === 'string' && value.length > 0) {
        cleaned[key as InventionSealId] = value;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export interface RecordExperimentParams {
  currentSeals: UnlockedSealsMap;
  engine: WorkshopEngineId;
  outcome: 'success' | 'error' | 'preview';
  timestamp?: string;
}

export function recordWorkshopSeals({
  currentSeals,
  engine,
  outcome,
  timestamp = new Date().toISOString(),
}: RecordExperimentParams): {
  nextSeals: UnlockedSealsMap;
  newlyUnlocked: InventionSealId[];
} {
  const nextSeals: UnlockedSealsMap = { ...currentSeals };
  const newlyUnlocked: InventionSealId[] = [];

  const unlock = (id: InventionSealId) => {
    if (!nextSeals[id]) {
      nextSeals[id] = timestamp;
      newlyUnlocked.push(id);
    }
  };

  unlock('first-run');

  if (engine === 'python') {
    unlock('first-python-experiment');
    if (outcome === 'success') {
      unlock('first-success');
    }
  } else if (engine === 'javascript') {
    unlock('first-js-experiment');
    if (outcome === 'success') {
      unlock('first-success');
    }
  } else if (engine === 'html-css') {
    if (outcome === 'preview' || outcome === 'success') {
      unlock('first-html-preview');
    }
  }

  return { nextSeals, newlyUnlocked };
}

export function countUnlockedSeals(seals: UnlockedSealsMap): number {
  return INVENTION_SEALS.filter((s) => Boolean(seals[s.id])).length;
}

export interface NotebookNotesMap {
  python: string;
  'html-css': string;
  javascript: string;
}

export const EMPTY_NOTEBOOK_NOTES: NotebookNotesMap = {
  python: '',
  'html-css': '',
  javascript: '',
};

export function parseNotebookNotes(raw: string | null): NotebookNotesMap {
  if (!raw) return { ...EMPTY_NOTEBOOK_NOTES };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...EMPTY_NOTEBOOK_NOTES };
    }
    return {
      python: typeof parsed.python === 'string' ? parsed.python : '',
      'html-css': typeof parsed['html-css'] === 'string' ? parsed['html-css'] : '',
      javascript: typeof parsed.javascript === 'string' ? parsed.javascript : '',
    };
  } catch {
    return { ...EMPTY_NOTEBOOK_NOTES };
  }
}

export function mergeLegacyNotebookNotes(
  primaryRaw: string | null,
  legacyRaw: string | null
): NotebookNotesMap {
  const primary = parseNotebookNotes(primaryRaw);
  const legacy = parseNotebookNotes(legacyRaw);
  return {
    python: primary.python || legacy.python,
    'html-css': primary['html-css'] || legacy['html-css'],
    javascript: primary.javascript || legacy.javascript,
  };
}

export function getRaraWorkshopMessage(
  state: RaraWorkshopState,
  context?: {
    deskName?: string;
    exampleTitle?: string;
    challengeTitle?: string;
  }
): string {
  switch (state) {
    case 'typing':
      return 'Wah, lagi serius, nih!';
    case 'running':
      return 'Yuk, kita lihat hasilnya!';
    case 'success':
      return 'Wah, berhasil! Keren!';
    case 'error':
      return 'Hmm, coba kita periksa lagi, yuk.';
    case 'reset':
      return 'Siap mencoba lagi?';
    case 'example-loaded':
      return context?.exampleTitle
        ? `Contoh "${context.exampleTitle}" siap di meja. Yuk, coba jalankan!`
        : 'Contoh kode siap di meja. Yuk, coba jalankan!';
    case 'idle':
    default:
      if (context?.challengeTitle) {
        return `Misi "${context.challengeTitle}" siap dirakit. Coba ikuti petunjuknya ya!`;
      }
      return 'Hai! Mau bikin sesuatu hari ini?';
  }
}

export function mapRaraStateToMascotMood(
  state: RaraWorkshopState
): 'idle' | 'coding' | 'thinking' | 'happy' | 'confused' | 'celebrating' {
  switch (state) {
    case 'typing':
      return 'coding';
    case 'running':
      return 'thinking';
    case 'success':
      return 'happy';
    case 'error':
      return 'thinking';
    case 'example-loaded':
      return 'coding';
    case 'reset':
    case 'idle':
    default:
      return 'idle';
  }
}

export type ChamberVisualState = 'standby' | 'running' | 'success' | 'error';

export function resolveChamberVisualState(
  status: 'IDLE' | 'RUNNING' | 'SUCCESS' | 'ERROR' | 'TIMEOUT'
): ChamberVisualState {
  if (status === 'RUNNING') return 'running';
  if (status === 'SUCCESS') return 'success';
  if (status === 'ERROR' || status === 'TIMEOUT') return 'error';
  return 'standby';
}

export function resolveWorkshopEngineFromSearch(search: string): WorkshopEngineId {
  const params = new URLSearchParams(search);
  const engine = params.get('engine');
  if (engine === 'javascript' || engine === 'js') return 'javascript';
  if (engine === 'html-css' || engine === 'html' || engine === 'css') return 'html-css';
  return 'python';
}
