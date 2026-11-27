import type {
  AchievementBadge,
  Lesson,
  LessonProgress,
  LessonProgressStatus,
  Module,
} from '../../types';
import type { CapybaraAnimation, CapybaraExpression } from '../common/CapybaraMascot';
import type {
  CampStationKey,
  LearningMilestonesSummary,
  ModuleWithLessons,
  PathProgressSummary,
} from './learning-camp-utils';
import {
  buildProgressMap,
  computeLearningMilestones,
  computePathProgressSummary,
  resolveStationKey,
} from './learning-camp-utils';

export type KingdomRegionKey = CampStationKey;
export type KingdomCameraMode = 'overview' | 'region' | 'checkpoint';
export type KingdomLandmarkKind =
  | 'village'
  | 'tower'
  | 'bridge'
  | 'cottage'
  | 'castle'
  | 'gate'
  | 'fountain'
  | 'garden'
  | 'grove'
  | 'cabin';

export type RaraKingdomEvent =
  | 'overview'
  | 'select_region'
  | 'open_checkpoint'
  | 'open_module'
  | 'continue_learning'
  | 'greet'
  | 'point_map'
  | 'note'
  | 'rest'
  | 'search';

export interface KingdomPoint {
  x: number;
  y: number;
}

export interface KingdomRegionConfig {
  key: KingdomRegionKey;
  slug: string;
  regionName: string;
  languageName: string;
  identityLabel: string;
  shortTagline: string;
  environmentSummary: string;
  signpostCoords: KingdomPoint;
  focusCenter: KingdomPoint;
  overviewZoomScale: number;
  regionZoomScale: number;
  checkpointZoomScale: number;
  accentHex: string;
  softBgClass: string;
  accentTextClass: string;
  borderClass: string;
  progressBarClass: string;
  trailSamples: KingdomPoint[];
  landmarkCycle: KingdomLandmarkKind[];
}

export interface KingdomCheckpoint {
  module: ModuleWithLessons;
  orderIndex: number;
  chapterCode: string;
  regionKey: KingdomRegionKey;
  point: KingdomPoint;
  trailFraction: number;
  landmarkKind: KingdomLandmarkKind;
  status: LessonProgressStatus;
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
}

export interface KingdomCameraTransform {
  scale: number;
  xPercent: number;
  yPercent: number;
}

export const KINGDOM_VIEWBOX = {
  width: 1400,
  height: 820,
} as const;

export const KINGDOM_REGION_ORDER: KingdomRegionKey[] = [
  'javascript',
  'html',
  'css',
  'python',
];

/**
 * Four regions of Rara's Knowledge Kingdom.
 * NOTE: Region names describe the storybook geography while preserving exact programming language names.
 * Rara's visual character NEVER changes per language or region.
 */
export const KINGDOM_REGIONS: Record<KingdomRegionKey, KingdomRegionConfig> = {
  javascript: {
    key: 'javascript',
    slug: 'javascript-untuk-pemula',
    regionName: 'Ember Valley',
    languageName: 'JavaScript',
    identityLabel: 'JavaScript untuk pemula',
    shortTagline: 'Lembah hijau keemasan, desa kecil, ladang, & menara pengetahuan',
    environmentSummary:
      'Lembah hangat berbukit lembut tempat logika dasar mengalir dari desa awal menuju menara pengetahuan.',
    signpostCoords: { x: 205, y: 452 },
    focusCenter: { x: 350, y: 605 },
    overviewZoomScale: 1,
    regionZoomScale: 1.54,
    checkpointZoomScale: 1.7,
    accentHex: '#C98A1E',
    softBgClass: 'bg-[#F4CA54]/18 dark:bg-[#F4CA54]/14',
    accentTextClass: 'text-[#8D5B0B] dark:text-[#F6D575]',
    borderClass: 'border-[#DFB14B]/50 dark:border-[#F4CA54]/35',
    progressBarClass: 'bg-[#C98A1E] dark:bg-[#F4CA54]',
    trailSamples: [
      { x: 132, y: 710 },
      { x: 185, y: 638 },
      { x: 245, y: 572 },
      { x: 320, y: 545 },
      { x: 386, y: 598 },
      { x: 446, y: 668 },
      { x: 516, y: 695 },
      { x: 572, y: 635 },
      { x: 598, y: 560 },
      { x: 538, y: 498 },
    ],
    landmarkCycle: ['village', 'cottage', 'bridge', 'tower', 'village', 'cottage'],
  },
  html: {
    key: 'html',
    slug: 'html-fundamentals',
    regionName: 'Structure Kingdom',
    languageName: 'HTML',
    identityLabel: 'HTML Fundamentals',
    shortTagline: 'Kastil batu, gerbang kerajaan, menara, & jembatan batu',
    environmentSummary:
      'Wilayah kastil dan kota tertata tempat pondasi kerangka web disusun batu demi batu.',
    signpostCoords: { x: 228, y: 122 },
    focusCenter: { x: 370, y: 248 },
    overviewZoomScale: 1,
    regionZoomScale: 1.54,
    checkpointZoomScale: 1.7,
    accentHex: '#C66D51',
    softBgClass: 'bg-[#E37B54]/16 dark:bg-[#E37B54]/14',
    accentTextClass: 'text-[#A2492B] dark:text-[#F09B7A]',
    borderClass: 'border-[#E37B54]/45 dark:border-[#E37B54]/30',
    progressBarClass: 'bg-[#C66D51] dark:bg-[#EE8C66]',
    trailSamples: [
      { x: 135, y: 342 },
      { x: 190, y: 282 },
      { x: 252, y: 234 },
      { x: 325, y: 222 },
      { x: 392, y: 266 },
      { x: 454, y: 312 },
      { x: 518, y: 325 },
      { x: 576, y: 282 },
      { x: 604, y: 215 },
      { x: 538, y: 168 },
    ],
    landmarkCycle: ['gate', 'castle', 'bridge', 'tower', 'castle', 'gate'],
  },
  css: {
    key: 'css',
    slug: 'modern-css',
    regionName: 'Colorful Garden',
    languageName: 'CSS',
    identityLabel: 'Modern CSS',
    shortTagline: 'Taman luas, bunga bermekaran, air mancur, kolam, & ornamen',
    environmentSummary:
      'Taman warna yang seimbang tempat tata letak, tipografi, dan ruang bernapas dirancang indah.',
    signpostCoords: { x: 935, y: 112 },
    focusCenter: { x: 1030, y: 248 },
    overviewZoomScale: 1,
    regionZoomScale: 1.54,
    checkpointZoomScale: 1.7,
    accentHex: '#4C87A8',
    softBgClass: 'bg-[#4C87A8]/15 dark:bg-[#5BA1C7]/14',
    accentTextClass: 'text-[#2D5A75] dark:text-[#86C4E3]',
    borderClass: 'border-[#4C87A8]/45 dark:border-[#5BA1C7]/30',
    progressBarClass: 'bg-[#4C87A8] dark:bg-[#66B2D9]',
    trailSamples: [
      { x: 805, y: 228 },
      { x: 862, y: 184 },
      { x: 924, y: 176 },
      { x: 984, y: 224 },
      { x: 1038, y: 284 },
      { x: 1104, y: 312 },
      { x: 1172, y: 286 },
      { x: 1234, y: 238 },
      { x: 1266, y: 178 },
      { x: 1200, y: 146 },
    ],
    landmarkCycle: ['garden', 'fountain', 'bridge', 'garden', 'fountain'],
  },
  python: {
    key: 'python',
    slug: 'python-dasar',
    regionName: 'Logic Forest',
    languageName: 'Python',
    identityLabel: 'Python Dasar',
    shortTagline: 'Hutan rimbun, jalur bercabang, jembatan kayu, & pondok belajar',
    environmentSummary:
      'Hutan tenang dengan jalur bercabang dan pondok kayu untuk melatih pola pikir algoritma langkah demi langkah.',
    signpostCoords: { x: 1155, y: 465 },
    focusCenter: { x: 1035, y: 598 },
    overviewZoomScale: 1,
    regionZoomScale: 1.54,
    checkpointZoomScale: 1.7,
    accentHex: '#597C5C',
    softBgClass: 'bg-[#78977A]/18 dark:bg-[#78977A]/16',
    accentTextClass: 'text-[#436146] dark:text-[#A5C6A7]',
    borderClass: 'border-[#78977A]/48 dark:border-[#78977A]/35',
    progressBarClass: 'bg-[#5D8060] dark:bg-[#8BB28E]',
    trailSamples: [
      { x: 802, y: 518 },
      { x: 858, y: 586 },
      { x: 920, y: 642 },
      { x: 982, y: 620 },
      { x: 1032, y: 552 },
      { x: 1096, y: 504 },
      { x: 1164, y: 532 },
      { x: 1222, y: 598 },
      { x: 1268, y: 664 },
      { x: 1192, y: 702 },
    ],
    landmarkCycle: ['grove', 'bridge', 'cabin', 'grove', 'cottage'],
  },
};

export function resolveKingdomRegionKey(language?: string, slug?: string): KingdomRegionKey {
  return resolveStationKey(language, slug);
}

export function getKingdomRegionConfig(language?: string, slug?: string): KingdomRegionConfig {
  return KINGDOM_REGIONS[resolveKingdomRegionKey(language, slug)];
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface QuadraticSegment {
  p0: KingdomPoint;
  c: KingdomPoint;
  p1: KingdomPoint;
}

export interface TrailSampleEvaluation {
  point: KingdomPoint;
  tangent: KingdomPoint;
  normal: KingdomPoint;
  t: number;
  arcLength: number;
  totalLength: number;
}

/**
 * Converts region control points into explicit continuous quadratic Bezier segments.
 * Both SVG path rendering (`buildSmoothTrailSvgPath`) and Rara/checkpoint tracking consume these
 * exact segments so coordinates never diverge from the painted trail.
 */
export function buildTrailBezierSegments(points: KingdomPoint[]): QuadraticSegment[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [{ p0: points[0], c: points[0], p1: points[0] }];
  }
  if (points.length === 2) {
    const mid = {
      x: (points[0].x + points[1].x) / 2,
      y: (points[0].y + points[1].y) / 2,
    };
    return [{ p0: points[0], c: mid, p1: points[1] }];
  }

  const segments: QuadraticSegment[] = [];
  let currentStart = points[0];

  for (let i = 1; i < points.length - 1; i++) {
    const isLastCtrl = i === points.length - 2;
    const endPoint = isLastCtrl
      ? points[points.length - 1]
      : {
          x: Number(((points[i].x + points[i + 1].x) / 2).toFixed(2)),
          y: Number(((points[i].y + points[i + 1].y) / 2).toFixed(2)),
        };
    segments.push({
      p0: currentStart,
      c: points[i],
      p1: endPoint,
    });
    currentStart = endPoint;
  }

  return segments;
}

function evalQuadPoint(seg: QuadraticSegment, u: number): KingdomPoint {
  const inv = 1 - u;
  return {
    x: inv * inv * seg.p0.x + 2 * inv * u * seg.c.x + u * u * seg.p1.x,
    y: inv * inv * seg.p0.y + 2 * inv * u * seg.c.y + u * u * seg.p1.y,
  };
}

function evalQuadTangent(seg: QuadraticSegment, u: number): KingdomPoint {
  const dx = 2 * (1 - u) * (seg.c.x - seg.p0.x) + 2 * u * (seg.p1.x - seg.c.x);
  const dy = 2 * (1 - u) * (seg.c.y - seg.p0.y) + 2 * u * (seg.p1.y - seg.c.y);
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

interface ArcLutEntry {
  arcLength: number;
  point: KingdomPoint;
  tangent: KingdomPoint;
}

interface RegionTrailArcTable {
  totalLength: number;
  entries: ArcLutEntry[];
}

const REGION_ARC_CACHE = new Map<KingdomRegionKey, RegionTrailArcTable>();

function getRegionTrailArcTable(regionKey: KingdomRegionKey): RegionTrailArcTable {
  const cached = REGION_ARC_CACHE.get(regionKey);
  if (cached) return cached;

  const segments = buildTrailBezierSegments(KINGDOM_REGIONS[regionKey].trailSamples);
  const stepsPerSeg = 28;
  const entries: ArcLutEntry[] = [];
  let accum = 0;
  let prevPt: KingdomPoint | null = null;

  segments.forEach((seg, segIdx) => {
    const startStep = segIdx === 0 ? 0 : 1;
    for (let s = startStep; s <= stepsPerSeg; s++) {
      const u = s / stepsPerSeg;
      const pt = evalQuadPoint(seg, u);
      const tan = evalQuadTangent(seg, u);
      if (prevPt) {
        accum += Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y);
      }
      entries.push({ arcLength: accum, point: pt, tangent: tan });
      prevPt = pt;
    }
  });

  const table: RegionTrailArcTable = {
    totalLength: accum || 1,
    entries,
  };
  REGION_ARC_CACHE.set(regionKey, table);
  return table;
}

/**
 * Evaluates exact (x, y), unit tangent, and unit normal along a region's curved SVG trail
 * at normalized arc-length fraction `t` in `[0..1]`.
 */
export function evaluateRegionTrailAtProgress(
  regionKey: KingdomRegionKey,
  t: number
): TrailSampleEvaluation {
  const table = getRegionTrailArcTable(regionKey);
  const clamped = clampNumber(t, 0, 1);
  const targetArc = clamped * table.totalLength;
  const { entries, totalLength } = table;

  if (entries.length === 0) {
    return {
      point: { x: 700, y: 410 },
      tangent: { x: 1, y: 0 },
      normal: { x: 0, y: -1 },
      t: clamped,
      arcLength: 0,
      totalLength: 1,
    };
  }

  let lo = 0;
  let hi = entries.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (entries[mid].arcLength <= targetArc) lo = mid;
    else hi = mid;
  }

  const a = entries[lo];
  const b = entries[hi];
  const span = Math.max(0.0001, b.arcLength - a.arcLength);
  const alpha = clampNumber((targetArc - a.arcLength) / span, 0, 1);

  const x = Number((a.point.x + (b.point.x - a.point.x) * alpha).toFixed(2));
  const y = Number((a.point.y + (b.point.y - a.point.y) * alpha).toFixed(2));
  const tx = a.tangent.x + (b.tangent.x - a.tangent.x) * alpha;
  const ty = a.tangent.y + (b.tangent.y - a.tangent.y) * alpha;
  const tLen = Math.hypot(tx, ty) || 1;
  const tangent = { x: Number((tx / tLen).toFixed(4)), y: Number((ty / tLen).toFixed(4)) };
  const normal = { x: Number((-tangent.y).toFixed(4)), y: Number(tangent.x.toFixed(4)) };

  return {
    point: { x, y },
    tangent,
    normal,
    t: Number(clamped.toFixed(4)),
    arcLength: Number(targetArc.toFixed(2)),
    totalLength: Number(totalLength.toFixed(2)),
  };
}

/**
 * Samples an exact (x, y) point along the region's curved storybook trail for t in [0..1].
 */
export function sampleRegionTrailPoint(regionKey: KingdomRegionKey, t: number): KingdomPoint {
  return evaluateRegionTrailAtProgress(regionKey, t).point;
}

/**
 * Builds the canonical SVG path string matching `buildTrailBezierSegments` 1-to-1.
 */
export function buildSmoothTrailSvgPath(points: KingdomPoint[]): string {
  const segments = buildTrailBezierSegments(points);
  if (segments.length === 0) return '';
  let d = `M ${segments[0].p0.x} ${segments[0].p0.y}`;
  for (const seg of segments) {
    d += ` Q ${seg.c.x} ${seg.c.y}, ${seg.p1.x} ${seg.p1.y}`;
  }
  return d;
}

/**
 * Maps real curriculum modules strictly in order onto checkpoints along the active region trail.
 * Never fabricates modules or completion statuses, and never adds locking.
 */
export function buildRegionCheckpoints(
  regionKey: KingdomRegionKey,
  modules: ModuleWithLessons[],
  progressMap: Record<string, LessonProgressStatus>,
  progressAvailable: boolean
): KingdomCheckpoint[] {
  const region = KINGDOM_REGIONS[regionKey];
  const ordered = [...modules].sort((a, b) => a.orderIndex - b.orderIndex);
  const count = ordered.length;

  return ordered.map((mod, idx) => {
    const lessons = [...(mod.lessons || [])].sort((a, b) => a.orderIndex - b.orderIndex);
    const totalLessons = lessons.length;
    const completedLessons = progressAvailable
      ? lessons.filter((l) => progressMap[l.id] === 'COMPLETED').length
      : 0;
    const inProgressLessons = progressAvailable
      ? lessons.filter((l) => progressMap[l.id] === 'IN_PROGRESS').length
      : 0;

    let status: LessonProgressStatus = 'NOT_STARTED';
    if (progressAvailable) {
      if (totalLessons > 0 && completedLessons === totalLessons) {
        status = 'COMPLETED';
      } else if (completedLessons > 0 || inProgressLessons > 0) {
        status = 'IN_PROGRESS';
      }
    }

    const rawT = count <= 1 ? 0.5 : idx / (count - 1);
    const trailFraction = Number(rawT.toFixed(4));
    const point = sampleRegionTrailPoint(regionKey, trailFraction);
    const landmarkKind = region.landmarkCycle[idx % region.landmarkCycle.length];

    return {
      module: mod,
      orderIndex: mod.orderIndex,
      chapterCode: String(mod.orderIndex).padStart(2, '0'),
      regionKey,
      point,
      trailFraction,
      landmarkKind,
      status,
      totalLessons,
      completedLessons,
      inProgressLessons,
    };
  });
}

/**
 * Computes bounded camera pan & zoom transform for Overview, Region Focus, and Checkpoint Focus.
 */
export function computeKingdomCamera(input: {
  mode: KingdomCameraMode;
  regionKey: KingdomRegionKey;
  focusedCheckpointPoint?: KingdomPoint | null;
  manualPanPercent?: KingdomPoint;
  zoomOffset?: number;
  isCompactViewport?: boolean;
}): KingdomCameraTransform {
  const {
    mode,
    regionKey,
    focusedCheckpointPoint = null,
    manualPanPercent = { x: 0, y: 0 },
    zoomOffset = 0,
    isCompactViewport = false,
  } = input;

  const region = KINGDOM_REGIONS[regionKey];
  const baseScale =
    mode === 'overview'
      ? 1
      : mode === 'checkpoint' && focusedCheckpointPoint
      ? isCompactViewport
        ? 1.38
        : region.checkpointZoomScale
      : isCompactViewport
      ? 1.28
      : region.regionZoomScale;

  const minScale = 1;
  const maxScale = isCompactViewport ? 1.85 : 2.1;
  const scale = Number(clampNumber(baseScale + zoomOffset, minScale, maxScale).toFixed(3));

  if (scale <= 1.01) {
    return {
      scale: 1,
      xPercent: 0,
      yPercent: 0,
    };
  }

  const targetPoint =
    mode === 'overview'
      ? { x: KINGDOM_VIEWBOX.width / 2, y: KINGDOM_VIEWBOX.height / 2 }
      : mode === 'checkpoint' && focusedCheckpointPoint
      ? focusedCheckpointPoint
      : region.focusCenter;

  const normX = targetPoint.x / KINGDOM_VIEWBOX.width - 0.5;
  const normY = targetPoint.y / KINGDOM_VIEWBOX.height - 0.5;

  const rawX = -normX * 100 * (scale - 0.14) + manualPanPercent.x;
  const rawY = -normY * 100 * (scale - 0.14) + manualPanPercent.y;

  const maxPan = ((scale - 1) / (2 * scale)) * 100 + 3;

  return {
    scale,
    xPercent: Number(clampNumber(rawX, -maxPan, maxPan).toFixed(2)),
    yPercent: Number(clampNumber(rawY, -maxPan, maxPan).toFixed(2)),
  };
}

export function clampKingdomPan(pan: KingdomPoint, scale: number): KingdomPoint {
  if (scale <= 1) return { x: 0, y: 0 };
  const limit = Math.max(6, ((scale - 1) / scale) * 44);
  return {
    x: Number(clampNumber(pan.x, -limit, limit).toFixed(2)),
    y: Number(clampNumber(pan.y, -limit, limit).toFixed(2)),
  };
}

export interface RaraTrailTarget {
  regionKey: KingdomRegionKey;
  trailT: number;
  point: KingdomPoint;
}

/**
 * Computes Rara's target normalized progress (`trailT`) and exact coordinate along the active
 * region's curved trail. Rara parks right ON/just slightly along the trail beside the active
 * checkpoint (~40 SVG units away along the curve) so she always tracks the trail closely without
 * covering the checkpoint emblem itself.
 */
export function computeRaraTrailTarget(input: {
  regionKey: KingdomRegionKey;
  cameraMode: KingdomCameraMode;
  checkpoints: KingdomCheckpoint[];
  selectedCheckpointId: string | null;
}): RaraTrailTarget {
  const { regionKey, cameraMode, checkpoints, selectedCheckpointId } = input;
  const totalLength = getRegionTrailArcTable(regionKey).totalLength;
  const stepAlongCurveT = clampNumber(46 / Math.max(200, totalLength), 0.03, 0.095);

  if (checkpoints.length === 0) {
    const fallbackT = cameraMode === 'overview' ? 0.12 : 0.08;
    const pt = sampleRegionTrailPoint(regionKey, fallbackT);
    return {
      regionKey,
      trailT: fallbackT,
      point: {
        x: Number(clampNumber(pt.x, 70, KINGDOM_VIEWBOX.width - 70).toFixed(2)),
        y: Number(clampNumber(pt.y - 6, 90, KINGDOM_VIEWBOX.height - 30).toFixed(2)),
      },
    };
  }

  const activeCp =
    (selectedCheckpointId && checkpoints.find((c) => c.module.id === selectedCheckpointId)) ||
    checkpoints.find((c) => c.status === 'IN_PROGRESS') ||
    checkpoints.find((c) => c.status === 'NOT_STARTED') ||
    checkpoints[0];

  const baseT = activeCp.trailFraction;
  const minDistToCheckpoints = (tVal: number) => {
    const pt = sampleRegionTrailPoint(regionKey, tVal);
    return Math.min(
      ...checkpoints.map((c) => Math.hypot(pt.x - c.point.x, pt.y - 6 - c.point.y))
    );
  };

  // Search small arc-length offsets behind & ahead of the active checkpoint to avoid crowding neighbors
  const offsets = [
    -stepAlongCurveT,
    -stepAlongCurveT * 0.78,
    stepAlongCurveT * 0.78,
    stepAlongCurveT,
    -stepAlongCurveT * 1.15,
    stepAlongCurveT * 1.15,
  ];
  const candidates = offsets
    .map((off) => Number(clampNumber(baseT + off, 0.015, 0.985).toFixed(4)))
    .filter((v, idx, arr) => arr.indexOf(v) === idx && Math.abs(v - baseT) >= 0.02);

  let chosenT = candidates[0] ?? clampNumber(baseT + 0.05, 0, 1);
  let bestScore = -1;
  for (const cand of candidates) {
    const minDist = minDistToCheckpoints(cand);
    const activeDist = Math.hypot(
      sampleRegionTrailPoint(regionKey, cand).x - activeCp.point.x,
      sampleRegionTrailPoint(regionKey, cand).y - 6 - activeCp.point.y
    );
    // Prefer candidates that stay close to activeCp (~34-48 SVG units) while clearing all neighbors (>=31)
    const clearanceScore = (minDist >= 31 ? 1000 : minDist * 20) - Math.abs(activeDist - 38);
    if (clearanceScore > bestScore) {
      bestScore = clearanceScore;
      chosenT = cand;
    }
  }

  const onCurvePt = sampleRegionTrailPoint(regionKey, chosenT);
  return {
    regionKey,
    trailT: Number(chosenT.toFixed(4)),
    point: {
      x: Number(clampNumber(onCurvePt.x, 70, KINGDOM_VIEWBOX.width - 70).toFixed(2)),
      // Sit just 6 SVG units above the dotted stroke so feet rest visually atop the path
      y: Number(clampNumber(onCurvePt.y - 6, 90, KINGDOM_VIEWBOX.height - 30).toFixed(2)),
    },
  };
}

/**
 * Legacy-compatible wrapper returning Rara's on-trail coordinates.
 */
export function computeClearRaraCoords(input: {
  cameraMode: KingdomCameraMode;
  regionKey?: KingdomRegionKey;
  targetPoint: KingdomPoint;
  checkpointPoints: KingdomPoint[];
  signpostPoints: KingdomPoint[];
}): KingdomPoint {
  const regionKey = input.regionKey || 'javascript';
  const table = getRegionTrailArcTable(regionKey);
  let bestEntry = table.entries[0];
  let bestDist = Infinity;
  for (const entry of table.entries) {
    const d = Math.hypot(entry.point.x - input.targetPoint.x, entry.point.y - input.targetPoint.y);
    if (d < bestDist) {
      bestDist = d;
      bestEntry = entry;
    }
  }
  const baseT = bestEntry ? bestEntry.arcLength / table.totalLength : 0.1;
  const stepT = clampNumber(44 / Math.max(200, table.totalLength), 0.03, 0.09);
  const candidates = [
    -stepT,
    -stepT * 0.78,
    stepT * 0.78,
    stepT,
  ].map((off) => clampNumber(baseT + off, 0.015, 0.985));

  let chosenT = candidates[0];
  let bestMinDist = -1;
  for (const cand of candidates) {
    const pt = sampleRegionTrailPoint(regionKey, cand);
    const minDist =
      input.checkpointPoints.length > 0
        ? Math.min(...input.checkpointPoints.map((c) => Math.hypot(pt.x - c.x, pt.y - 6 - c.y)))
        : 99;
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      chosenT = cand;
    }
  }

  const pt = sampleRegionTrailPoint(regionKey, chosenT);
  return {
    x: Number(clampNumber(pt.x, 70, KINGDOM_VIEWBOX.width - 70).toFixed(2)),
    y: Number(clampNumber(pt.y - 6, 90, KINGDOM_VIEWBOX.height - 30).toFixed(2)),
  };
}

export interface RaraKingdomMessageResult {
  headline: string;
  message: string;
  bubbleText: string;
  reactionMood: 'idle' | 'greeting' | 'pointing' | 'reading' | 'thinking' | 'celebrating' | 'rest';
  mascotExpression: CapybaraExpression;
  mascotAnimation: CapybaraAnimation;
}

export function getRaraKingdomMessage(input: {
  region: KingdomRegionConfig;
  cameraMode: KingdomCameraMode;
  isAuthenticated: boolean;
  progressLoaded: boolean;
  completedCount: number;
  inProgressCount: number;
  totalCount: number;
  selectedModuleTitle?: string;
  continueLessonTitle?: string;
  lastOpenedLessonTitle?: string;
  searchQuery?: string;
  event: RaraKingdomEvent;
}): RaraKingdomMessageResult {
  const {
    region,
    isAuthenticated,
    progressLoaded,
    completedCount,
    inProgressCount,
    totalCount,
    selectedModuleTitle,
    continueLessonTitle,
    lastOpenedLessonTitle,
    searchQuery,
    event,
  } = input;

  const hasRecordedProgress =
    isAuthenticated && progressLoaded && (completedCount > 0 || inProgressCount > 0);
  const isAllCompleted =
    isAuthenticated && progressLoaded && totalCount > 0 && completedCount === totalCount;

  if (event === 'rest') {
    return {
      headline: 'Beristirahat di taman kerajaan',
      message: hasRecordedProgress
        ? `Rehat sebentar, yuk. Jejak belajarmu di ${region.regionName} aman tercatat di ${completedCount} dari ${totalCount} materi.`
        : `Tidak perlu buru-buru. Kita beristirahat sebentar sebelum mulai menjelajahi ${region.regionName}.`,
      bubbleText: 'Istirahat sejenak, ya~',
      reactionMood: 'rest',
      mascotExpression: 'empty',
      mascotAnimation: 'breathing',
    };
  }

  if (event === 'greet') {
    return {
      headline: 'Menyapa Rara',
      message: hasRecordedProgress
        ? `Halo! Senang bertemu lagi di ${region.regionName}. Kamu sudah menuntaskan ${completedCount} materi ${region.languageName}.`
        : `Halo! Kita mau menjelajahi wilayah mana hari ini? Pilih saja salah satu wilayah di peta!`,
      bubbleText: 'Halo! Siap menjelajah?',
      reactionMood: 'greeting',
      mascotExpression: 'greeting',
      mascotAnimation: 'wave',
    };
  }

  if (event === 'point_map') {
    return {
      headline: `Menunjuk ${region.regionName}`,
      message: `Lihat jalur setapak di ${region.regionName}! Setiap checkpoint membawa kita ke satu bab ${region.languageName}.`,
      bubbleText: `Yuk lihat ${region.regionName}!`,
      reactionMood: 'pointing',
      mascotExpression: 'thinking',
      mascotAnimation: 'look',
    };
  }

  if (event === 'note') {
    if (isAllCompleted) {
      return {
        headline: 'Tuntas menjelajah wilayah',
        message: `Yeay! Semua ${totalCount} materi di ${region.regionName} (${region.languageName}) berhasil kamu selesaikan!`,
        bubbleText: 'Semua materi selesai!',
        reactionMood: 'celebrating',
        mascotExpression: 'celebrating',
        mascotAnimation: 'celebrate',
      };
    }
    if (completedCount > 0 && hasRecordedProgress) {
      return {
        headline: 'Catatan penjelajahan',
        message: `Yeay! Satu materi lagi selesai! Total ${completedCount} dari ${totalCount} materi tuntas di ${region.regionName}.${lastOpenedLessonTitle ? ` Terakhir: "${lastOpenedLessonTitle}".` : ''}`,
        bubbleText: 'Yeay! Satu materi lagi selesai!',
        reactionMood: 'celebrating',
        mascotExpression: 'celebrating',
        mascotAnimation: 'celebrate',
      };
    }
    return {
      headline: 'Membuka jurnal petualangan',
      message: `Tidak perlu buru-buru. Kita mulai dari awal saja dengan membuka Bab 01 di ${region.regionName}.`,
      bubbleText: 'Mulai pelan dari Bab 01.',
      reactionMood: 'reading',
      mascotExpression: 'reading',
      mascotAnimation: 'breathing',
    };
  }

  if (event === 'search' && searchQuery && searchQuery.trim().length > 0) {
    return {
      headline: 'Menelusuri kronik kerajaan',
      message: `Sedang mencari bab dan materi ${region.languageName} dengan kata kunci "${searchQuery.trim()}".`,
      bubbleText: 'Mencari di Royal Chronicle...',
      reactionMood: 'thinking',
      mascotExpression: 'thinking',
      mascotAnimation: 'look',
    };
  }

  if (event === 'open_checkpoint') {
    return {
      headline: 'Lokasi checkpoint dipilih',
      message: selectedModuleTitle
        ? `Sepertinya ada sesuatu yang menarik di sini — ${selectedModuleTitle}.`
        : `Sepertinya ada sesuatu yang menarik di sini.`,
      bubbleText: 'Ada materi seru di sini!',
      reactionMood: 'thinking',
      mascotExpression: 'thinking',
      mascotAnimation: 'tilt',
    };
  }

  if (event === 'open_module' && selectedModuleTitle) {
    return {
      headline: 'Membuka bab di Royal Chronicle',
      message: `Yuk, kita buka bab ini — ${selectedModuleTitle}.`,
      bubbleText: 'Yuk, kita buka bab ini.',
      reactionMood: 'reading',
      mascotExpression: 'reading',
      mascotAnimation: 'tilt',
    };
  }

  if (event === 'continue_learning' && hasRecordedProgress) {
    return {
      headline: 'Melanjutkan perjalanan',
      message: `Siap? Kita lanjut dari sini, ya${continueLessonTitle ? ` — "${continueLessonTitle}"` : '.'}`,
      bubbleText: 'Siap? Kita lanjut dari sini, ya.',
      reactionMood: 'reading',
      mascotExpression: 'reading',
      mascotAnimation: 'walk',
    };
  }

  if (event === 'select_region') {
    return {
      headline: `Memasuki ${region.regionName}`,
      message: hasRecordedProgress
        ? `Wah, kita sudah sampai di wilayah baru! Siap? Kita lanjut dari sini di ${region.regionName}, ya.`
        : `Wah, kita sudah sampai di wilayah baru! Di ${region.regionName}, kita mengenal ${region.identityLabel} langkah demi langkah.`,
      bubbleText: `Sampai di ${region.regionName}!`,
      reactionMood: 'greeting',
      mascotExpression: 'greeting',
      mascotAnimation: 'jump',
    };
  }

  if (isAllCompleted) {
    return {
      headline: `${region.regionName} tuntas`,
      message: `Yeay! Seluruh ${totalCount} materi di ${region.regionName} berhasil kamu selesaikan!`,
      bubbleText: 'Wilayah ini tuntas!',
      reactionMood: 'celebrating',
      mascotExpression: 'celebrating',
      mascotAnimation: 'celebrate',
    };
  }

  if (hasRecordedProgress) {
    return {
      headline: 'Perjalanan tercatat',
      message:
        completedCount > 0
          ? `Yeay! Satu materi lagi selesai! (${completedCount}/${totalCount} di ${region.regionName}). Siap? Kita lanjut dari sini, ya.`
          : `Siap? Kita lanjut dari sini, ya${lastOpenedLessonTitle ? ` — "${lastOpenedLessonTitle}"` : ''}.`,
      bubbleText: completedCount > 0 ? 'Satu materi lagi selesai!' : 'Kita lanjut dari sini, ya!',
      reactionMood: completedCount > 0 ? 'celebrating' : 'reading',
      mascotExpression: completedCount > 0 ? 'celebrating' : 'reading',
      mascotAnimation: 'breathing',
    };
  }

  return {
    headline: 'Gerbang Knowledge Kingdom',
    message:
      isAuthenticated && progressLoaded
        ? 'Tidak perlu buru-buru. Kita mulai dari awal saja.'
        : 'Hai! Mau menjelajah wilayah mana hari ini?',
    bubbleText:
      isAuthenticated && progressLoaded
        ? 'Kita mulai dari awal saja!'
        : 'Jelajahi wilayah mana?',
    reactionMood: 'greeting',
    mascotExpression: 'greeting',
    mascotAnimation: 'wave',
  };
}

export interface ExplorerSealItem {
  id: 'first_lesson' | 'first_module' | 'five_lessons' | 'complete_station';
  title: string;
  subtitle: string;
  sealCode: string;
  unlocked: boolean;
  progressText: string;
}

export function buildExplorerCollection(
  milestonesSummary: LearningMilestonesSummary,
  canEvaluate: boolean
): ExplorerSealItem[] {
  const metadataById: Record<
    ExplorerSealItem['id'],
    { title: string; subtitle: string; sealCode: string }
  > = {
    first_lesson: {
      title: 'First Discovery',
      subtitle: 'Menyelesaikan 1 materi pertama',
      sealCode: 'I',
    },
    first_module: {
      title: 'First Chapter Completed',
      subtitle: 'Menuntaskan 1 bab penuh di Kronik',
      sealCode: 'II',
    },
    five_lessons: {
      title: 'Five Lessons Completed',
      subtitle: 'Mengumpulkan 5 penemuan materi',
      sealCode: 'V',
    },
    complete_station: {
      title: 'Region Mastered',
      subtitle: 'Menjelajahi seluruh bab di wilayah ini',
      sealCode: '♛',
    },
  };

  return milestonesSummary.milestones.map((m) => {
    const meta = metadataById[m.id];
    return {
      id: m.id,
      title: meta.title,
      subtitle: meta.subtitle,
      sealCode: meta.sealCode,
      unlocked: canEvaluate && m.unlocked,
      progressText: canEvaluate ? `${m.current}/${m.target}` : 'Terkunci hingga tercatat',
    };
  });
}

export {
  buildProgressMap,
  computeLearningMilestones,
  computePathProgressSummary,
  type LearningMilestonesSummary,
  type ModuleWithLessons,
  type PathProgressSummary,
};
