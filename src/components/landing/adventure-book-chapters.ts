import type {
  CapybaraAnimation,
  CapybaraExpression,
} from '../common/CapybaraMascot';

export type ChapterLayoutVariant =
  | 'welcome-portrait'
  | 'concept-split'
  | 'language-grid'
  | 'practice-craft'
  | 'reward-preview'
  | 'finale-map';

export interface AdventureBookChapter {
  id: string;
  chapterNumber: number;
  chapterLabel: string;
  title: string;
  subtitle: string;
  narrative: string;
  supportingNote: string;
  highlights: string[];
  layout: ChapterLayoutVariant;
  leftPageTitle: string;
  raraExpression: CapybaraExpression;
  raraAnimation: CapybaraAnimation;
  raraBubble: string;
  footnote?: string;
  hasFinalCta?: boolean;
}

export type PageFlipDirection = 'next' | 'prev';

export const TOTAL_BOOK_CHAPTERS = 6;
export const TOTAL_BOOK_PAGES = TOTAL_BOOK_CHAPTERS * 2;

export const ADVENTURE_BOOK_CHAPTERS: AdventureBookChapter[] = [
  {
    id: 'bab-01-awal-petualangan',
    chapterNumber: 1,
    chapterLabel: 'Bab 01',
    title: 'Awal Petualangan',
    subtitle: 'Kenalan dengan Rara & CodePath',
    narrative:
      'Hai! Aku Rara. Selamat datang di CodePath. Yuk, kita mulai mengenal dunia coding bersama.',
    supportingNote:
      'Di sini kamu bisa belajar coding dari nol dengan suasana yang tenang, ramah, dan terarah.',
    highlights: [
      'Materi runtut dalam bahasa Indonesia',
      'Ditemani Rara di setiap langkah belajar',
      'Cocok untuk yang belum pernah coding',
    ],
    layout: 'welcome-portrait',
    leftPageTitle: 'Selamat Datang di CodePath',
    raraExpression: 'greeting',
    raraAnimation: 'breathing',
    raraBubble: 'Balik halaman kanan buat lanjut baca, ya!',
  },
  {
    id: 'bab-02-kenalan-dengan-coding',
    chapterNumber: 2,
    chapterLabel: 'Bab 02',
    title: 'Kenalan dengan Coding',
    subtitle: 'Apa itu coding dan apa gunanya?',
    narrative:
      'Coding adalah cara kita memberi instruksi kepada komputer. Dari sini, kita bisa membuat website, aplikasi, dan banyak hal menarik.',
    supportingNote:
      'Tidak perlu langsung jago. Semua programmer hebat juga mulai dari memahami langkah-langkah kecil.',
    highlights: [
      'Membuat halaman website interaktif',
      'Membangun aplikasi yang bermanfaat',
      'Melatih logika dan kreativitas sehari-hari',
    ],
    layout: 'concept-split',
    leftPageTitle: 'Dari Ide Menjadi Karya Nyata',
    raraExpression: 'thinking',
    raraAnimation: 'breathing',
    raraBubble: 'Ternyata coding dekat banget sama hidup kita!',
  },
  {
    id: 'bab-03-pilih-bahasa-favoritmu',
    chapterNumber: 3,
    chapterLabel: 'Bab 03',
    title: 'Pilih Bahasa Favoritmu',
    subtitle: 'Empat jalur dasar untuk pemula',
    narrative:
      'Ada banyak bahasa pemrograman yang bisa dipelajari. Kamu bisa mulai dari yang paling menarik buatmu.',
    supportingNote:
      'Pilih satu jalur dulu agar fokus, lalu lanjutkan ke bahasa lain kapan pun kamu siap.',
    highlights: [
      'JavaScript — logika & interaksi web',
      'HTML — kerangka halaman web',
      'CSS — warna & tata letak tampilan',
      'Python — dasar logika & otomasi',
    ],
    layout: 'language-grid',
    leftPageTitle: 'Empat Bahasa Utama CodePath',
    raraExpression: 'greeting',
    raraAnimation: 'breathing',
    raraBubble: 'Kamu paling penasaran sama bahasa yang mana?',
  },
  {
    id: 'bab-04-saatnya-praktik',
    chapterNumber: 4,
    chapterLabel: 'Bab 04',
    title: 'Saatnya Praktik!',
    subtitle: 'Coba langsung di Playground CodePath',
    narrative:
      'Belajar tidak cukup hanya membaca. Sekarang waktunya mencoba dan melihat hasil karyamu sendiri.',
    supportingNote:
      'Di halaman Playground CodePath, kamu bisa langsung bereksperimen lewat browser tanpa perlu install aplikasi tambahan.',
    highlights: [
      'Latihan singkat setelah membaca materi',
      'Langsung melihat hasil percobaanmu',
      'Salah coba lagi itu bagian dari belajar',
    ],
    layout: 'practice-craft',
    leftPageTitle: 'Belajar Sambil Mencoba',
    raraExpression: 'reading',
    raraAnimation: 'breathing',
    raraBubble: 'Coba sendiri bikin materinya jauh lebih nempel!',
  },
  {
    id: 'bab-05-hadiah-untukmu',
    chapterNumber: 5,
    chapterLabel: 'Bab 05',
    title: 'Hadiah Untukmu',
    subtitle: 'Tantangan, koin, lencana & aksesori Rara',
    narrative:
      'Setiap tantangan yang kamu selesaikan bisa membawamu lebih dekat dengan hadiah baru.',
    supportingNote:
      'Kumpulkan koin belajar, buka lencana pencapaian, dan padu-padankan aksesori untuk mendandani Rara.',
    highlights: [
      'Tantangan belajar di tiap modul',
      'Koin & lencana pencapaian',
      'Aksesori dan kustomisasi Rara',
    ],
    layout: 'reward-preview',
    leftPageTitle: 'Pratinjau Hadiah Petualangan',
    raraExpression: 'greeting',
    raraAnimation: 'breathing',
    raraBubble: 'Nanti Rara bisa pakai topi dan kacamata keren!',
    footnote:
      'Ilustrasi di samping hanya pratinjau. Koin, lencana, dan aksesori diperoleh setelah menyelesaikan tantangan belajar.',
  },
  {
    id: 'bab-06-petualangan-dimulai',
    chapterNumber: 6,
    chapterLabel: 'Bab 06',
    title: 'Petualangan Dimulai!',
    subtitle: 'Satu langkah kecil hari ini',
    narrative:
      'Sekarang giliranmu! Pilih materi pertama dan mulai belajar coding bersama Rara.',
    supportingNote:
      'Pelan-pelan juga tidak apa-apa. Yang penting kamu mulai membuka halaman pertamamu hari ini.',
    highlights: [
      'Pilih jalur belajar pertamamu',
      'Simpan progres otomatis di akunmu',
    ],
    layout: 'finale-map',
    leftPageTitle: 'Peta Petualangan CodePath',
    raraExpression: 'greeting',
    raraAnimation: 'wave',
    raraBubble: 'Yuk, kita mulai halaman pertamamu sekarang!',
    hasFinalCta: true,
  },
];

export function clampChapterIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(ADVENTURE_BOOK_CHAPTERS.length - 1, Math.trunc(index)));
}

export function canGoToPreviousChapter(index: number): boolean {
  return clampChapterIndex(index) > 0;
}

export function canGoToNextChapter(index: number): boolean {
  return clampChapterIndex(index) < ADVENTURE_BOOK_CHAPTERS.length - 1;
}

export function getSpreadPageNumbers(chapterIndex: number): {
  leftPage: number;
  rightPage: number;
  totalPages: number;
} {
  const safeIndex = clampChapterIndex(chapterIndex);
  return {
    leftPage: safeIndex * 2 + 1,
    rightPage: safeIndex * 2 + 2,
    totalPages: TOTAL_BOOK_PAGES,
  };
}

export function getChapterProgressPercent(chapterIndex: number): number {
  const safeIndex = clampChapterIndex(chapterIndex);
  return Math.round(((safeIndex + 1) / ADVENTURE_BOOK_CHAPTERS.length) * 100);
}

/**
 * Pure navigation guard: prevents out-of-bounds navigation and ignores
 * rapid double-clicks while a 3D page flip transition is already in flight.
 */
export function computeNextBookNavigationState(
  currentIndex: number,
  direction: PageFlipDirection,
  isFlipping: boolean
): { fromIndex: number; toIndex: number; direction: PageFlipDirection } | null {
  if (isFlipping) return null;

  const safeCurrent = clampChapterIndex(currentIndex);
  const delta = direction === 'next' ? 1 : -1;
  const candidate = safeCurrent + delta;

  if (candidate < 0 || candidate >= ADVENTURE_BOOK_CHAPTERS.length) {
    return null;
  }

  return {
    fromIndex: safeCurrent,
    toIndex: candidate,
    direction,
  };
}

/**
 * Resolves touch swipe gesture on mobile single-page view into a page navigation direction.
 */
export function resolveMobileSwipeDirection(
  deltaX: number,
  deltaY: number,
  thresholdPx = 42
): PageFlipDirection | null {
  if (Math.abs(deltaX) < thresholdPx) return null;
  // Ignore mostly vertical scroll gestures so scrolling the page never accidentally flips pages
  if (Math.abs(deltaY) > Math.abs(deltaX) * 0.85) return null;
  // Dragging finger right-to-left (deltaX < 0) turns to the next page; left-to-right turns to previous
  return deltaX < 0 ? 'next' : 'prev';
}
