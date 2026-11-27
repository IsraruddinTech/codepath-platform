import type { LearningPath } from '../../types';
import type {
  CapybaraAnimation,
  CapybaraExpression,
} from '../common/CapybaraMascot';

export type TrackLanguageKey = 'javascript' | 'html' | 'css' | 'python';

export interface HomepageTrackCardItem {
  slug: string;
  languageKey: TrackLanguageKey;
  name: string;
  tagline: string;
  description: string;
  difficulty: string;
  moduleSummary: string;
  accentTone: 'peach' | 'sage' | 'forest' | 'cocoa';
}

export type CozyCornerActionId = 'sapa' | 'ngobrol' | 'istirahat';

export interface RaraCozyMode {
  id: CozyCornerActionId;
  label: string;
  expression: CapybaraExpression;
  animation: CapybaraAnimation;
  dialog: string;
}

export interface RaraCustomizeOption {
  id: string;
  label: string;
  slot: 'head' | 'eyewear' | 'outfit' | 'back';
  assetRef: string;
}

export interface HomepageFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const HERO_RARA_GREETINGS: string[] = [
  'Halo! Aku Rara. Santai saja, kita mulai dari dasar ya.',
  'Bingung mulai dari mana? Coba intip peta di bawah yuk.',
  'Tidak perlu buru-buru. Sedikit demi sedikit, lama-lama bisa!',
  'Kalau capek, istirahat sebentar juga boleh kok.',
];

export function getNextHeroGreetingIndex(currentIndex: number): number {
  if (HERO_RARA_GREETINGS.length === 0) return 0;
  return (Math.max(0, Math.floor(currentIndex)) + 1) % HERO_RARA_GREETINGS.length;
}

/**
 * Clean visual language tracks — zero Rara clones, zero code snippets, natural Indonesian copy.
 */
export const DEFAULT_HOMEPAGE_TRACKS: HomepageTrackCardItem[] = [
  {
    slug: 'javascript-untuk-pemula',
    languageKey: 'javascript',
    name: 'JavaScript',
    tagline: 'Logika & interaksi web',
    description:
      'Belajar bikin halaman web jadi hidup dan bisa merespons klik atau input pengguna.',
    difficulty: 'Pemula',
    moduleSummary: '10 Modul',
    accentTone: 'peach',
  },
  {
    slug: 'html-fundamentals',
    languageKey: 'html',
    name: 'HTML',
    tagline: 'Kerangka halaman web',
    description:
      'Susun judul, paragraf, gambar, dan tautan agar halaman web rapi sejak awal.',
    difficulty: 'Dari Nol',
    moduleSummary: '10 Modul',
    accentTone: 'sage',
  },
  {
    slug: 'modern-css',
    languageKey: 'css',
    name: 'CSS',
    tagline: 'Warna & tata letak',
    description:
      'Atur warna, huruf, dan posisi elemen supaya tampilan web nyaman dilihat di laptop maupun HP.',
    difficulty: 'Pemula',
    moduleSummary: '10 Modul',
    accentTone: 'forest',
  },
  {
    slug: 'python-dasar',
    languageKey: 'python',
    name: 'Python',
    tagline: 'Dasar logika & otomasi',
    description:
      'Bahasa yang ringkas dan mudah dibaca untuk melatih cara berpikir pemrograman.',
    difficulty: 'Dari Nol',
    moduleSummary: '10 Modul',
    accentTone: 'cocoa',
  },
];

function normalizeTrackDifficulty(
  liveLevel: string | undefined,
  fallback: string
): string {
  if (!liveLevel) return fallback;
  const cleaned = liveLevel.replace(/\s*\([^)]*\)/g, '').trim();
  if (/hingga menengah/i.test(cleaned)) return 'Pemula–Menengah';
  return cleaned || fallback;
}

/**
 * Merges live API learning paths (if available) into the 4 homepage cards
 * while preserving concise beginner-friendly descriptions.
 */
export function mergeLivePathsWithTracks(
  livePaths: LearningPath[],
  defaults: HomepageTrackCardItem[] = DEFAULT_HOMEPAGE_TRACKS
): HomepageTrackCardItem[] {
  if (!Array.isArray(livePaths) || livePaths.length === 0) {
    return defaults;
  }

  return defaults.map((fallback) => {
    const live = livePaths.find((item) => item.slug === fallback.slug);
    if (!live) return fallback;
    return {
      ...fallback,
      difficulty: normalizeTrackDifficulty(live.level, fallback.difficulty),
    };
  });
}

/**
 * Rara's Rest Stop — Initial greeting and 3 natural conversational interactions.
 */
export const RARA_REST_STOP_INITIAL_DIALOG =
  'Hai! Mau ngobrol sebentar? Aku punya cerita, nih.';

export const RARA_COZY_MODES: Record<CozyCornerActionId, RaraCozyMode> = {
  sapa: {
    id: 'sapa',
    label: 'Sapa Rara',
    expression: 'greeting',
    animation: 'wave',
    dialog: 'Halo juga! Senang banget kamu mampir ke sini.',
  },
  ngobrol: {
    id: 'ngobrol',
    label: 'Ajak ngobrol',
    expression: 'happy',
    animation: 'tilt',
    dialog:
      'Tadi aku baru lewat Challenge Bridge. Seru, tapi bikin lapar juga, hehe.',
  },
  istirahat: {
    id: 'istirahat',
    label: 'Istirahat dulu',
    expression: 'sleepy',
    animation: 'breathing',
    dialog: 'Huwaa... duduk di sini adem banget. Tarik napas dulu, yuk.',
  },
};

export const RARA_COZY_ACTIONS: CozyCornerActionId[] = [
  'sapa',
  'ngobrol',
  'istirahat',
];

export function getNextCozyActionId(
  current: CozyCornerActionId | null
): CozyCornerActionId {
  if (!current) return RARA_COZY_ACTIONS[0];
  const idx = RARA_COZY_ACTIONS.indexOf(current);
  return RARA_COZY_ACTIONS[(idx + 1) % RARA_COZY_ACTIONS.length];
}

export const RARA_CUSTOMIZE_OPTIONS: RaraCustomizeOption[] = [
  { id: 'explorer', label: 'Topi Penjelajah', slot: 'head', assetRef: 'hat_explorer' },
  { id: 'glasses', label: 'Kacamata Dev', slot: 'eyewear', assetRef: 'glasses_dev' },
  { id: 'hoodie', label: 'Hoodie Cozy', slot: 'outfit', assetRef: 'outfit_hoodie' },
  { id: 'backpack', label: 'Tas Petualang', slot: 'back', assetRef: 'bag_backpack' },
];

/**
 * Pure toggle helper for client-side Rara customization preview on Treasure Island.
 * Never mutates backend data or creates transactions.
 */
export function togglePreviewAccessory(
  currentRefs: string[],
  assetRef: string
): string[] {
  if (currentRefs.includes(assetRef)) {
    return currentRefs.filter((ref) => ref !== assetRef);
  }
  return [...currentRefs, assetRef];
}

export const HOMEPAGE_FAQS: HomepageFaqItem[] = [
  {
    id: 'pemula',
    question: 'Saya belum pernah coding sama sekali, bisa ikut?',
    answer:
      'Bisa banget. Semua materi dimulai dari dasar dengan bahasa Indonesia yang santai dan contoh yang gampang diikuti.',
  },
  {
    id: 'tanpa-install',
    question: 'Perlu install aplikasi di laptop dulu?',
    answer:
      'Tidak perlu. Cukup buka lewat browser di laptop, tablet, atau HP untuk baca materi dan latihan langsung di Playground.',
  },
  {
    id: 'peran-rara',
    question: 'Rara tugasnya apa di sini?',
    answer:
      'Rara yang nemenin kamu selama belajar—nyapa waktu mulai, nyemangatin saat latihan, dan bisa kamu dandani pakai koin hasil belajar.',
  },
  {
    id: 'simpan-progres',
    question: 'Kalau bikin akun, progres belajarnya tersimpan?',
    answer:
      'Ya. Begitu kamu masuk akun, progres modul, lencana, koin, dan aksesori Rara otomatis tersimpan.',
  },
];
