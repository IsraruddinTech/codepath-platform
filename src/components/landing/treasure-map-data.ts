import type {
  CapybaraAnimation,
  CapybaraExpression,
} from '../common/CapybaraMascot';

export type TreasureCheckpointId =
  | 'starting-village'
  | 'forest-of-knowledge'
  | 'challenge-bridge'
  | 'badge-mountain'
  | 'treasure-island';

export type TreasureCtaAction =
  | 'start-learning'
  | 'learning-paths'
  | 'playground'
  | 'companion';

export interface MapPoint {
  x: number;
  y: number;
}

export interface TreasureCheckpoint {
  id: TreasureCheckpointId;
  order: number;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  raraReactionText: string;
  demoCaption: string;
  ctaLabel: string;
  ctaAction: TreasureCtaAction;
  point: MapPoint;
  /** Fraction [0..1] along the full SVG trail path */
  trailFraction: number;
  zoomScale: number;
  arrivalExpression: CapybaraExpression;
  arrivalAnimation: CapybaraAnimation;
  accentColor: string;
  highlights: string[];
}

export const MAP_VIEWBOX = {
  width: 1200,
  height: 680,
} as const;

export const EXPLORER_RARA_BASE_ACCESSORIES = [
  'hat_explorer',
  'bag_backpack',
  'item_compass',
] as const;

/**
 * Winding adventure trail coordinates from Starting Village to Treasure Island.
 * Used both to construct the smooth SVG route and to animate Explorer Rara walking along the trail.
 */
export const MAP_TRAIL_SAMPLES: MapPoint[] = [
  { x: 165, y: 470 }, // 0.00 Starting Village
  { x: 215, y: 400 },
  { x: 270, y: 330 },
  { x: 325, y: 275 },
  { x: 385, y: 245 }, // 0.25 Forest of Knowledge
  { x: 455, y: 255 },
  { x: 515, y: 315 },
  { x: 565, y: 385 },
  { x: 620, y: 415 }, // 0.50 Challenge Bridge
  { x: 685, y: 390 },
  { x: 735, y: 320 },
  { x: 785, y: 245 },
  { x: 835, y: 210 }, // 0.75 Badge Mountain
  { x: 905, y: 235 },
  { x: 955, y: 300 },
  { x: 995, y: 375 },
  { x: 1035, y: 430 }, // 1.00 Treasure Island
];

/**
 * Smooth SVG cubic-bezier path connecting all 5 adventure checkpoints.
 */
export const MAP_TRAIL_SVG_PATH =
  'M 165 470 C 215 390, 285 265, 385 245 C 485 225, 535 415, 620 415 C 705 415, 745 225, 835 210 C 925 195, 970 355, 1035 430';

export const TREASURE_CHECKPOINTS: TreasureCheckpoint[] = [
  {
    id: 'starting-village',
    order: 1,
    code: '01',
    name: 'Starting Village',
    subtitle: 'Titik Awal',
    description:
      'Di desa kecil ini kamu mulai dari nol tanpa tekanan. Materinya urut, bahasanya santai, dan Rara ikut menemani.',
    raraReactionText: 'Kompas sudah siap! Kita mulai pelan-pelan dari sini ya.',
    demoCaption: 'Gratis untuk mulai',
    ctaLabel: 'Mulai Belajar Gratis',
    ctaAction: 'start-learning',
    point: { x: 165, y: 470 },
    trailFraction: 0.04,
    zoomScale: 1.48,
    arrivalExpression: 'greeting',
    arrivalAnimation: 'wave',
    accentColor: '#78977A',
    highlights: ['Mulai dari nol', 'Materi bertahap', 'Ditemani Rara'],
  },
  {
    id: 'forest-of-knowledge',
    order: 2,
    code: '02',
    name: 'Forest of Knowledge',
    subtitle: 'Empat Jalur Bahasa',
    description:
      'Ada empat jalan setapak di hutan ini: JavaScript, HTML, CSS, dan Python. Pilih satu bahasa yang paling bikin kamu penasaran.',
    raraReactionText: 'Pilih satu jalur dulu saja, tidak perlu buru-buru!',
    demoCaption: '4 bahasa dasar',
    ctaLabel: 'Lihat Jalur Belajar',
    ctaAction: 'learning-paths',
    point: { x: 385, y: 245 },
    trailFraction: 0.27,
    zoomScale: 1.5,
    arrivalExpression: 'reading',
    arrivalAnimation: 'look',
    accentColor: '#5D7A5F',
    highlights: ['JavaScript', 'HTML & CSS', 'Python dasar'],
  },
  {
    id: 'challenge-bridge',
    order: 3,
    code: '03',
    name: 'Challenge Bridge',
    subtitle: 'Latihan di Playground',
    description:
      'Begitu paham materinya, coba langsung latihan singkat di Playground. Salah itu biasa—tinggal coba lagi sampai pas.',
    raraReactionText: 'Pelan-pelan lewat jembatan, tiap latihan bikin makin paham.',
    demoCaption: 'Terhubung ke Playground',
    ctaLabel: 'Buka Playground',
    ctaAction: 'playground',
    point: { x: 620, y: 415 },
    trailFraction: 0.52,
    zoomScale: 1.52,
    arrivalExpression: 'thinking',
    arrivalAnimation: 'jump',
    accentColor: '#D49760',
    highlights: ['Latihan singkat', 'Hasil langsung tampil', 'Tanpa install'],
  },
  {
    id: 'badge-mountain',
    order: 4,
    code: '04',
    name: 'Badge Mountain',
    subtitle: 'Lencana Pencapaian',
    description:
      'Setiap modul dan latihan yang selesai membuka lencana baru. Sedikit demi sedikit, lama-lama bisa!',
    raraReactionText: 'Hore, sampai puncak! Lencana ini bukti usahamu sendiri.',
    demoCaption: 'Tersimpan saat masuk akun',
    ctaLabel: 'Mulai Kumpulkan Lencana',
    ctaAction: 'start-learning',
    point: { x: 835, y: 210 },
    trailFraction: 0.76,
    zoomScale: 1.52,
    arrivalExpression: 'achievement',
    arrivalAnimation: 'celebrate',
    accentColor: '#C5894B',
    highlights: ['Lencana modul', 'Rekam jejak belajar', 'Tersimpan di akun'],
  },
  {
    id: 'treasure-island',
    order: 5,
    code: '05',
    name: 'Treasure Island',
    subtitle: 'Koin & Aksesori Rara',
    description:
      'Koin hasil belajar bisa kamu tukar dengan topi, kacamata, atau tas lucu buat mendandani Rara sesuai seleramu.',
    raraReactionText: 'Harta karunnya ketemu! Coba aksesori Rara yuk.',
    demoCaption: 'Pratinjau aksesori Rara',
    ctaLabel: 'Buka Ruang Kustomisasi',
    ctaAction: 'companion',
    point: { x: 1035, y: 430 },
    trailFraction: 1,
    zoomScale: 1.54,
    arrivalExpression: 'celebrating',
    arrivalAnimation: 'celebrate',
    accentColor: '#E9B98F',
    highlights: ['Koin dari latihan', 'Koleksi aksesori', 'Pratinjau gaya Rara'],
  },
];

export interface CameraTransform {
  scale: number;
  /** Percentage translateX in [-50..50] relative to map box */
  xPercent: number;
  /** Percentage translateY in [-50..50] relative to map box */
  yPercent: number;
}

/**
 * Computes bounded camera pan & zoom transform so the focused checkpoint sits comfortably
 * inside the viewport without exposing blank edges or losing map orientation.
 */
export function computeCameraTransform(
  checkpointId: TreasureCheckpointId | null,
  manualPanPercent: MapPoint = { x: 0, y: 0 },
  isCompactViewport = false
): CameraTransform {
  if (!checkpointId) {
    return {
      scale: 1,
      xPercent: 0,
      yPercent: 0,
    };
  }

  const checkpoint = TREASURE_CHECKPOINTS.find((cp) => cp.id === checkpointId);
  if (!checkpoint) {
    return { scale: 1, xPercent: 0, yPercent: 0 };
  }

  const baseScale = isCompactViewport
    ? Math.min(1.24, checkpoint.zoomScale)
    : Math.min(1.38, checkpoint.zoomScale);

  // Offset needed to bring checkpoint comfortably inside viewport with Explorer Rara visible above pin
  const normX = checkpoint.point.x / MAP_VIEWBOX.width - 0.5;
  const normY = (checkpoint.point.y - 26) / MAP_VIEWBOX.height - 0.5;

  const rawX = -normX * 100 * (baseScale - 0.1) + manualPanPercent.x;
  const rawY = -normY * 100 * (baseScale - 0.1) + manualPanPercent.y;

  const maxPan = ((baseScale - 1) / (2 * baseScale)) * 100 + 4;

  return {
    scale: baseScale,
    xPercent: clampNumber(rawX, -maxPan, maxPan),
    yPercent: clampNumber(rawY, -maxPan, maxPan),
  };
}

export function clampPanPercent(
  pan: MapPoint,
  scale: number
): MapPoint {
  if (scale <= 1) {
    return { x: 0, y: 0 };
  }
  const limit = Math.max(8, ((scale - 1) / scale) * 45);
  return {
    x: clampNumber(pan.x, -limit, limit),
    y: clampNumber(pan.y, -limit, limit),
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Pure piecewise interpolation along MAP_TRAIL_SAMPLES for t in [0..1].
 * Lets Explorer Rara visibly follow the winding trail between any two checkpoints.
 */
export function sampleTrailPoint(t: number): MapPoint {
  const clamped = clampNumber(t, 0, 1);
  const lastIdx = MAP_TRAIL_SAMPLES.length - 1;
  if (clamped <= 0) return { ...MAP_TRAIL_SAMPLES[0] };
  if (clamped >= 1) return { ...MAP_TRAIL_SAMPLES[lastIdx] };

  const scaled = clamped * lastIdx;
  const idx = Math.floor(scaled);
  const localT = scaled - idx;
  const start = MAP_TRAIL_SAMPLES[idx];
  const end = MAP_TRAIL_SAMPLES[Math.min(lastIdx, idx + 1)];

  return {
    x: start.x + (end.x - start.x) * localT,
    y: start.y + (end.y - start.y) * localT,
  };
}

/**
 * Computes SVG stroke-dashoffset to illuminate the glowing trail up to targetFraction.
 */
export function computeTrailDashOffset(
  totalPathLength: number,
  targetFraction: number
): number {
  const safeLength = Math.max(0, totalPathLength);
  const clampedFraction = clampNumber(targetFraction, 0, 1);
  return Number((safeLength * (1 - clampedFraction)).toFixed(2));
}

/**
 * Returns adjacent checkpoint ID for Prev/Next navigation buttons.
 */
export function getAdjacentCheckpointId(
  currentId: TreasureCheckpointId | null,
  direction: 'prev' | 'next'
): TreasureCheckpointId {
  if (!currentId) {
    return direction === 'next'
      ? TREASURE_CHECKPOINTS[0].id
      : TREASURE_CHECKPOINTS[TREASURE_CHECKPOINTS.length - 1].id;
  }

  const idx = TREASURE_CHECKPOINTS.findIndex((cp) => cp.id === currentId);
  if (idx === -1) return TREASURE_CHECKPOINTS[0].id;

  const nextIdx =
    direction === 'next'
      ? (idx + 1) % TREASURE_CHECKPOINTS.length
      : (idx - 1 + TREASURE_CHECKPOINTS.length) % TREASURE_CHECKPOINTS.length;

  return TREASURE_CHECKPOINTS[nextIdx].id;
}
