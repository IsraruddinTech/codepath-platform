import type {
  CapybaraAnimation,
  CapybaraExpression,
} from '../common/CapybaraMascot';

export type MagicalBookStage =
  | 'IDLE_READING'
  | 'OPEN_BOOK'
  | 'CAMERA_ZOOM_IN'
  | 'BOOK_INTERACTIVE'
  | 'CAMERA_ZOOM_OUT'
  | 'CLOSE_BOOK'
  | 'CTA_READY';

export type BookViewportKind = 'desktop' | 'tablet' | 'mobile';

export type RaraBookPawPose =
  | 'resting'
  | 'opening'
  | 'holding'
  | 'closing'
  | 'waving';

export interface CameraRigPose {
  scale: number;
  xPercent: number;
  yPercent: number;
}

export interface BookRigPose {
  /** Front hardcover 3D hinge angle in degrees (0 = closed, -176 = wide open) */
  coverRotateY: number;
  /** Secondary inner turning page angle in degrees (0 = right stack, -172 = turned left) */
  turnPageRotateY: number;
  /** Gentle tilt of the book desk plane */
  bookRotateX: number;
  /** Whether open spread content should be fully revealed */
  isSpreadRevealed: boolean;
  /** Whether the camera is focused inside the interactive storybook */
  isZoomedIn: boolean;
  /** Rara expression for CapybaraMascot */
  raraExpression: CapybaraExpression;
  /** Rara loop animation for CapybaraMascot */
  raraAnimation: CapybaraAnimation;
  /** Rara vertical head lift in pixels */
  raraLiftY: number;
  /** Paw gesture state interacting with the book cover */
  pawPose: RaraBookPawPose;
}

export interface StageCopy {
  heading: string;
  description: string;
  raraBubble: string;
  stageHint: string;
}

export const MAGICAL_BOOK_STAGES: MagicalBookStage[] = [
  'IDLE_READING',
  'OPEN_BOOK',
  'CAMERA_ZOOM_IN',
  'BOOK_INTERACTIVE',
  'CAMERA_ZOOM_OUT',
  'CLOSE_BOOK',
  'CTA_READY',
];

/**
 * Duration (in ms) before advancing automatically to the next stage.
 * Returns null for resting/interactive stages:
 * - IDLE_READING waits for user to open Rara's Adventure Book.
 * - BOOK_INTERACTIVE NEVER auto-closes while the user is reading!
 * - CTA_READY remains ready until user clicks CTA or reopens the book.
 */
export function getStageDurationMs(
  stage: MagicalBookStage,
  prefersReducedMotion = false
): number | null {
  if (prefersReducedMotion) {
    switch (stage) {
      case 'OPEN_BOOK':
        return 180;
      case 'CAMERA_ZOOM_IN':
        return 120;
      case 'CAMERA_ZOOM_OUT':
        return 120;
      case 'CLOSE_BOOK':
        return 180;
      case 'IDLE_READING':
      case 'BOOK_INTERACTIVE':
      case 'CTA_READY':
      default:
        return null;
    }
  }

  switch (stage) {
    case 'OPEN_BOOK':
      return 920;
    case 'CAMERA_ZOOM_IN':
      return 820;
    case 'CAMERA_ZOOM_OUT':
      return 780;
    case 'CLOSE_BOOK':
      return 960;
    case 'IDLE_READING':
    case 'BOOK_INTERACTIVE':
    case 'CTA_READY':
    default:
      return null;
  }
}

/**
 * Pure state transition along the 7-step cinematic timeline.
 */
export function getNextMagicalBookStage(
  stage: MagicalBookStage
): MagicalBookStage {
  const index = MAGICAL_BOOK_STAGES.indexOf(stage);
  if (index === -1 || index >= MAGICAL_BOOK_STAGES.length - 1) {
    return 'CTA_READY';
  }
  return MAGICAL_BOOK_STAGES[index + 1];
}

/**
 * Computes responsive camera zoom & pan targeted strictly at the open book.
 * Never applies desktop magnification to mobile viewports and honors reduced motion.
 */
export function getCameraTransformForStage(
  stage: MagicalBookStage,
  viewport: BookViewportKind,
  prefersReducedMotion = false
): CameraRigPose {
  if (prefersReducedMotion) {
    return { scale: 1, xPercent: 0, yPercent: 0 };
  }

  const isZoomed = stage === 'CAMERA_ZOOM_IN' || stage === 'BOOK_INTERACTIVE';
  if (!isZoomed) {
    return { scale: 1, xPercent: 0, yPercent: 0 };
  }

  if (viewport === 'mobile') {
    return { scale: 1.02, xPercent: 0, yPercent: 0 };
  }

  if (viewport === 'tablet') {
    return { scale: 1.08, xPercent: 0, yPercent: -4 };
  }

  // Desktop: smooth cinematic focus centering the spacious 2-page spread cleanly between header & footer controls
  return { scale: 1.16, xPercent: -30, yPercent: -8 };
}

/**
 * Resolves exact 3D book angles, Rara expression, and paw interaction per stage.
 */
export function getBookPoseForStage(stage: MagicalBookStage): BookRigPose {
  switch (stage) {
    case 'IDLE_READING':
      return {
        coverRotateY: -14,
        turnPageRotateY: -4,
        bookRotateX: 14,
        isSpreadRevealed: false,
        isZoomedIn: false,
        raraExpression: 'idle',
        raraAnimation: 'breathing',
        raraLiftY: 2,
        pawPose: 'resting',
      };
    case 'OPEN_BOOK':
      return {
        coverRotateY: -172,
        turnPageRotateY: -168,
        bookRotateX: 6,
        isSpreadRevealed: true,
        isZoomedIn: false,
        raraExpression: 'greeting',
        raraAnimation: 'breathing',
        raraLiftY: -6,
        pawPose: 'opening',
      };
    case 'CAMERA_ZOOM_IN':
      return {
        coverRotateY: -176,
        turnPageRotateY: -174,
        bookRotateX: 2,
        isSpreadRevealed: true,
        isZoomedIn: true,
        raraExpression: 'greeting',
        raraAnimation: 'breathing',
        raraLiftY: -6,
        pawPose: 'holding',
      };
    case 'BOOK_INTERACTIVE':
      return {
        coverRotateY: -176,
        turnPageRotateY: -174,
        bookRotateX: 0,
        isSpreadRevealed: true,
        isZoomedIn: true,
        raraExpression: 'greeting',
        raraAnimation: 'breathing',
        raraLiftY: -4,
        pawPose: 'holding',
      };
    case 'CAMERA_ZOOM_OUT':
      return {
        coverRotateY: -170,
        turnPageRotateY: -164,
        bookRotateX: 8,
        isSpreadRevealed: true,
        isZoomedIn: false,
        raraExpression: 'greeting',
        raraAnimation: 'breathing',
        raraLiftY: -4,
        pawPose: 'holding',
      };
    case 'CLOSE_BOOK':
      return {
        coverRotateY: 0,
        turnPageRotateY: 0,
        bookRotateX: 14,
        isSpreadRevealed: false,
        isZoomedIn: false,
        raraExpression: 'idle',
        raraAnimation: 'breathing',
        raraLiftY: 0,
        pawPose: 'closing',
      };
    case 'CTA_READY':
    default:
      return {
        coverRotateY: 0,
        turnPageRotateY: 0,
        bookRotateX: 14,
        isSpreadRevealed: false,
        isZoomedIn: false,
        raraExpression: 'greeting',
        raraAnimation: 'wave',
        raraLiftY: -12,
        pawPose: 'waving',
      };
  }
}

/**
 * Natural Indonesian copy synchronized with each cinematic stage.
 */
export function getStageCopy(stage: MagicalBookStage): StageCopy {
  switch (stage) {
    case 'IDLE_READING':
      return {
        heading: 'Buka Buku Petualangan Rara!',
        description:
          'Ada enam bab singkat tentang dunia coding, pilihan bahasa, Playground, hingga hadiah belajar yang bisa kamu balik halamannya sendiri.',
        raraBubble: 'Klik bukuku buat baca 6 bab cerita CodePath!',
        stageHint: 'Rara sedang membaca',
      };
    case 'OPEN_BOOK':
      return {
        heading: 'Yuk, intip isi buku Rara!',
        description:
          'Rara membukakan halaman pertama supaya kamu bisa menjelajahi setiap babnya.',
        raraBubble: 'Tunggu sebentar ya, aku buka halamannya!',
        stageHint: 'Rara membuka buku',
      };
    case 'CAMERA_ZOOM_IN':
    case 'BOOK_INTERACTIVE':
      return {
        heading: "Rara's Adventure Book",
        description:
          'Klik halaman kanan untuk lanjut atau halaman kiri untuk kembali ke bab sebelumnya.',
        raraBubble: 'Selamat membaca bareng Rara!',
        stageHint: 'Membaca buku interaktif',
      };
    case 'CAMERA_ZOOM_OUT':
    case 'CLOSE_BOOK':
      return {
        heading: 'Bukunya sudah ditutup rapi!',
        description:
          'Sekarang kamu sudah tahu peta perjalanan belajar coding di CodePath.',
        raraBubble: 'Seru kan ceritanya? Pelan-pelan aja ya!',
        stageHint: 'Rara menutup buku',
      };
    case 'CTA_READY':
    default:
      return {
        heading: 'Yuk, mulai dari satu langkah kecil!',
        description:
          'Belajar coding dari dasar bareng Rara. Pelan-pelan juga nggak masalah.',
        raraBubble: 'Buku Rara sudah siap. Sekarang giliranmu!',
        stageHint: 'Siap mulai belajar',
      };
  }
}
