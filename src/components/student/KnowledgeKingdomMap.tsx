import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Globe2,
  HelpCircle,
  MapPin,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { LearningPath } from '../../types';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { playRaraVoice } from '../../lib/rara-voice';
import { LanguageIcon } from './LanguageIcon';
import { KnowledgeKingdomArtwork } from './KnowledgeKingdomArtwork';
import {
  KINGDOM_REGION_ORDER,
  KINGDOM_REGIONS,
  KINGDOM_VIEWBOX,
  clampKingdomPan,
  computeKingdomCamera,
  computeRaraTrailTarget,
  evaluateRegionTrailAtProgress,
  type KingdomCameraMode,
  type KingdomCheckpoint,
  type KingdomLandmarkKind,
  type KingdomPoint,
  type KingdomRegionConfig,
  type KingdomRegionKey,
  type PathProgressSummary,
  type RaraKingdomMessageResult,
} from './knowledge-kingdom-data';

interface KnowledgeKingdomMapProps {
  path: LearningPath;
  activeRegionKey: KingdomRegionKey;
  region: KingdomRegionConfig;
  cameraMode: KingdomCameraMode;
  checkpoints: KingdomCheckpoint[];
  selectedCheckpointId: string | null;
  progressAvailable: boolean;
  isAuthenticated: boolean;
  summary: PathProgressSummary;
  raraState: RaraKingdomMessageResult;
  onSelectRegion: (key: KingdomRegionKey) => void;
  onZoomOverview: () => void;
  onSelectCheckpoint: (checkpoint: KingdomCheckpoint) => void;
  onOpenModuleChronicle: (moduleId: string, moduleTitle: string) => void;
  onStartOrContinue: (lessonId: string) => void;
  onOpenQuiz?: (moduleId: string) => void;
  onGreetRara: () => void;
}

/**
 * Miniature storybook landmark glyph representing each real curriculum module along the map trail.
 */
function LandmarkMarkerSvg({
  kind,
  accentHex,
  isSelected,
  isCompleted,
}: {
  kind: KingdomLandmarkKind;
  accentHex: string;
  isSelected: boolean;
  isCompleted: boolean;
}) {
  const roof = isSelected ? '#E9B98F' : isCompleted ? '#78977A' : accentHex;
  const wall = isSelected ? '#FFFDF8' : '#FAF3E3';
  const ink = isSelected ? '#F7F0E4' : '#4A3828';

  switch (kind) {
    case 'castle':
      return (
        <svg viewBox="0 0 28 24" className="w-5 h-4 shrink-0" aria-hidden="true">
          <rect x="4" y="10" width="20" height="11" rx="1.5" fill={wall} stroke={ink} strokeWidth="1.4" />
          <path d="M4 10 H8 V7 H12 V10 H16 V7 H20 V10 H24" fill={wall} stroke={ink} strokeWidth="1.2" />
          <polygon points="10,7 14,2 18,7" fill={roof} stroke={ink} strokeWidth="1.2" />
          <path d="M12 21 V16 A2 2 0 0 1 16 16 V21 Z" fill="#6B4D36" />
        </svg>
      );
    case 'tower':
      return (
        <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <rect x="7" y="9" width="10" height="12" rx="1.5" fill={wall} stroke={ink} strokeWidth="1.4" />
          <polygon points="5,9 12,2 19,9" fill={roof} stroke={ink} strokeWidth="1.3" />
          <circle cx="12" cy="14" r="1.8" fill="#F4CA54" />
        </svg>
      );
    case 'bridge':
      return (
        <svg viewBox="0 0 28 22" className="w-5 h-4 shrink-0" aria-hidden="true">
          <path d="M3 16 Q14 7 25 16" fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M5 12 H23" stroke={roof} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="8" y1="9" x2="8" y2="15" stroke={ink} strokeWidth="1.3" />
          <line x1="20" y1="9" x2="20" y2="15" stroke={ink} strokeWidth="1.3" />
        </svg>
      );
    case 'gate':
      return (
        <svg viewBox="0 0 26 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <path d="M5 20 V11 A8 8 0 0 1 21 11 V20" fill={wall} stroke={ink} strokeWidth="1.5" />
          <path d="M9 20 V13 A4 4 0 0 1 17 13 V20" fill={roof} fillOpacity="0.65" stroke={ink} strokeWidth="1.2" />
        </svg>
      );
    case 'fountain':
      return (
        <svg viewBox="0 0 26 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <ellipse cx="13" cy="18" rx="9" ry="3.5" fill="#7EA9B8" stroke={ink} strokeWidth="1.3" />
          <rect x="11" y="10" width="4" height="7" fill={wall} stroke={ink} strokeWidth="1.2" />
          <path d="M13 5 Q9 7 8 10 M13 5 Q17 7 18 10" stroke="#CBE6EE" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'garden':
      return (
        <svg viewBox="0 0 26 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <circle cx="13" cy="11" r="4" fill="#F4CA54" stroke={ink} strokeWidth="1.2" />
          <circle cx="8" cy="14" r="3.2" fill="#E9B98F" stroke={ink} strokeWidth="1.2" />
          <circle cx="18" cy="14" r="3.2" fill="#D98A7C" stroke={ink} strokeWidth="1.2" />
          <path d="M7 19 H19" stroke="#78977A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'grove':
      return (
        <svg viewBox="0 0 26 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <rect x="11.5" y="16" width="3" height="5" fill="#6B4D36" />
          <polygon points="13,3 5,16 21,16" fill={isCompleted ? '#78977A' : '#587D57'} stroke={ink} strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'cabin':
    case 'village':
    case 'cottage':
    default:
      return (
        <svg viewBox="0 0 26 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <rect x="6" y="11" width="14" height="10" rx="1.5" fill={wall} stroke={ink} strokeWidth="1.4" />
          <polygon points="4,11 13,4 22,11" fill={roof} stroke={ink} strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="11" y="15" width="4" height="6" rx="0.8" fill="#6B4D36" />
        </svg>
      );
  }
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function KnowledgeKingdomMap({
  path,
  activeRegionKey,
  region,
  cameraMode,
  checkpoints,
  selectedCheckpointId,
  progressAvailable,
  isAuthenticated,
  summary,
  raraState,
  onSelectRegion,
  onZoomOverview,
  onSelectCheckpoint,
  onOpenModuleChronicle,
  onStartOrContinue,
  onOpenQuiz,
  onGreetRara,
}: KnowledgeKingdomMapProps) {
  const framerReducedMotion = useReducedMotion();
  const [mqReducedMotion, setMqReducedMotion] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [zoomOffset, setZoomOffset] = useState(0);
  const [manualPan, setManualPan] = useState<KingdomPoint>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const [isWalking, setIsWalking] = useState(false);
  const [footsteps, setFootsteps] = useState<
    { id: number; x: number; y: number; angleDeg: number }[]
  >([]);
  const footstepIdRef = useRef(0);
  const footstepTimerIdsRef = useRef<number[]>([]);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const raraGuideRef = useRef<HTMLDivElement | null>(null);
  const raraBubbleWrapRef = useRef<HTMLDivElement | null>(null);
  const raraBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    scrollLeft: number;
    scrollTop: number;
    moved: boolean;
    mode: 'camera' | 'scroll';
  } | null>(null);

  const [compactViewportWidth, setCompactViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(296, window.innerWidth - 24) : 351
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setMqReducedMotion(motionMq.matches);
    const syncWidth = () => {
      const compact = window.innerWidth < 768;
      setIsCompactViewport(compact);
      if (compact) {
        const expectedMax = Math.max(296, window.innerWidth - (window.innerWidth >= 640 ? 32 : 24));
        const rawMeasured = viewportRef.current?.clientWidth || expectedMax;
        setCompactViewportWidth(Math.max(296, Math.min(rawMeasured, expectedMax)));
      }
    };
    syncMotion();
    syncWidth();
    motionMq.addEventListener('change', syncMotion);
    window.addEventListener('resize', syncWidth);
    return () => {
      motionMq.removeEventListener('change', syncMotion);
      window.removeEventListener('resize', syncWidth);
    };
  }, []);

  const prefersReducedMotion = Boolean(framerReducedMotion || mqReducedMotion);

  // Reset manual pan/zoom offset cleanly when switching regions or returning to overview
  useEffect(() => {
    setManualPan({ x: 0, y: 0 });
    setZoomOffset(0);
  }, [activeRegionKey, cameraMode]);

  const selectedCheckpoint =
    checkpoints.find((c) => c.module.id === selectedCheckpointId) || null;

  const camera = computeKingdomCamera({
    mode: cameraMode,
    regionKey: activeRegionKey,
    focusedCheckpointPoint: selectedCheckpoint?.point || null,
    manualPanPercent: manualPan,
    zoomOffset,
    isCompactViewport,
  });

  // Mobile-only proportional canvas geometry preserving exact 1400:820 map aspect ratio.
  // In default overview mode, canvas height matches the stage height so vertical page scrolling
  // is never trapped while horizontal swipe glides smoothly across the landscape.
  const compactOverviewWidth = Math.max(444, compactViewportWidth);
  const compactStageHeight = Math.round(
    (compactOverviewWidth * KINGDOM_VIEWBOX.height) / KINGDOM_VIEWBOX.width
  );
  const mobileZoomFactor = Math.max(0.85, Math.min(1.5, Number((1 + zoomOffset).toFixed(2))));
  const mobileBaseWidth =
    cameraMode === 'checkpoint'
      ? Math.max(compactOverviewWidth, 920)
      : cameraMode === 'region'
      ? Math.max(compactOverviewWidth, 780)
      : compactOverviewWidth;
  const mobileCanvasWidth = Math.max(
    compactOverviewWidth,
    Math.round(mobileBaseWidth * mobileZoomFactor)
  );
  const mobileCanvasHeight = Math.round(
    (mobileCanvasWidth * KINGDOM_VIEWBOX.height) / KINGDOM_VIEWBOX.width
  );
  const mobileHasVerticalOverflow =
    isCompactViewport && mobileCanvasHeight > compactStageHeight + 2;

  const centerMobileMapViewport = (instant = false) => {
    const vp = viewportRef.current;
    if (!vp || !isCompactViewport) return;
    const targetPoint: KingdomPoint =
      cameraMode === 'checkpoint' && selectedCheckpoint
        ? selectedCheckpoint.point
        : cameraMode === 'region'
        ? {
            x: region.signpostCoords.x * 0.55 + region.focusCenter.x * 0.45,
            y: region.signpostCoords.y * 0.45 + region.focusCenter.y * 0.55,
          }
        : {
            x: region.focusCenter.x * 0.48 + (KINGDOM_VIEWBOX.width / 2) * 0.52,
            y: region.focusCenter.y * 0.48 + (KINGDOM_VIEWBOX.height / 2) * 0.52,
          };

    const targetPxX = (targetPoint.x / KINGDOM_VIEWBOX.width) * mobileCanvasWidth;
    const targetPxY = (targetPoint.y / KINGDOM_VIEWBOX.height) * mobileCanvasHeight;
    const maxScrollLeft = Math.max(0, mobileCanvasWidth - vp.clientWidth);
    const maxScrollTop = Math.max(0, mobileCanvasHeight - vp.clientHeight);
    const nextLeft = Math.max(0, Math.min(maxScrollLeft, targetPxX - vp.clientWidth / 2));
    const nextTop = Math.max(0, Math.min(maxScrollTop, targetPxY - vp.clientHeight / 2));

    vp.scrollTo({
      left: nextLeft,
      top: nextTop,
      behavior: instant || prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  useEffect(() => {
    if (!isCompactViewport) return;
    const rafId = window.requestAnimationFrame(() => {
      centerMobileMapViewport(false);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [
    isCompactViewport,
    activeRegionKey,
    cameraMode,
    selectedCheckpointId,
    mobileCanvasWidth,
    mobileCanvasHeight,
  ]);

  // Authoritative target along the active region's shared Bezier trail
  const targetTrail = useMemo(
    () =>
      computeRaraTrailTarget({
        regionKey: activeRegionKey,
        cameraMode,
        checkpoints,
        selectedCheckpointId,
      }),
    [activeRegionKey, cameraMode, checkpoints, selectedCheckpointId]
  );

  // Live mutable tracking state updated directly at 60fps in rAF without re-rendering SVG landscape
  const liveRaraRef = useRef<{
    regionKey: KingdomRegionKey;
    trailT: number;
    point: KingdomPoint;
    facingRight: boolean;
  }>({
    regionKey: targetTrail.regionKey,
    trailT: targetTrail.trailT,
    point: targetTrail.point,
    facingRight: true,
  });

  const applyRaraDomPosition = (
    rKey: KingdomRegionKey,
    tVal: number,
    pt: KingdomPoint,
    facingRight: boolean,
    walking: boolean
  ) => {
    const leftPct = `${(pt.x / KINGDOM_VIEWBOX.width) * 100}%`;
    const topPct = `${(pt.y / KINGDOM_VIEWBOX.height) * 100}%`;
    const el = raraGuideRef.current;
    if (el) {
      el.style.left = leftPct;
      el.style.top = topPct;
      el.setAttribute('data-region', rKey);
      el.setAttribute('data-trail-t', String(tVal));
      el.setAttribute('data-rara-x', String(pt.x));
      el.setAttribute('data-rara-y', String(pt.y));
      el.setAttribute('data-walking', walking ? 'true' : 'false');
    }
    if (raraBubbleWrapRef.current) {
      raraBubbleWrapRef.current.style.left = leftPct;
      raraBubbleWrapRef.current.style.top = topPct;
    }
    if (raraBtnRef.current) {
      raraBtnRef.current.style.transform = `scaleX(${facingRight ? 1 : -1})`;
    }
  };

  useEffect(() => {
    return () => {
      footstepTimerIdsRef.current.forEach((tid) => window.clearTimeout(tid));
      footstepTimerIdsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const current = liveRaraRef.current;

    // Switching regions: snap cleanly onto the new region's trail path rather than flying across rivers
    if (current.regionKey !== targetTrail.regionKey) {
      const initialEval = evaluateRegionTrailAtProgress(targetTrail.regionKey, targetTrail.trailT);
      const facing = initialEval.tangent.x >= -0.05;
      liveRaraRef.current = {
        regionKey: targetTrail.regionKey,
        trailT: targetTrail.trailT,
        point: targetTrail.point,
        facingRight: facing,
      };
      applyRaraDomPosition(targetTrail.regionKey, targetTrail.trailT, targetTrail.point, facing, false);
      setIsWalking(false);
      setFootsteps([]);
      return;
    }

    const startT = current.trailT;
    const endT = targetTrail.trailT;
    const deltaT = endT - startT;

    if (prefersReducedMotion || Math.abs(deltaT) < 0.002) {
      liveRaraRef.current = {
        ...current,
        regionKey: targetTrail.regionKey,
        trailT: targetTrail.trailT,
        point: targetTrail.point,
      };
      applyRaraDomPosition(
        targetTrail.regionKey,
        targetTrail.trailT,
        targetTrail.point,
        current.facingRight,
        false
      );
      setIsWalking(false);
      return;
    }

    const durationMs = Math.round(520 + Math.min(1, Math.abs(deltaT) * 1.4) * 520);
    const dirSign = deltaT >= 0 ? 1 : -1;
    let rafId = 0;
    let lastFootstepArc = evaluateRegionTrailAtProgress(targetTrail.regionKey, startT).arcLength;
    let lastFootstepTime = 0;
    const startTime = performance.now();
    setIsWalking(true);

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const rawRatio = Math.min(1, elapsed / durationMs);
      const eased = easeInOutCubic(rawRatio);
      const tNow = startT + deltaT * eased;
      const evaluated = evaluateRegionTrailAtProgress(targetTrail.regionKey, tNow);
      const moveX = evaluated.tangent.x * dirSign;
      const nextFacing =
        Math.abs(moveX) > 0.08 ? moveX >= 0 : liveRaraRef.current.facingRight;

      if (rawRatio < 1) {
        const ptNow = {
          x: evaluated.point.x,
          y: Number((evaluated.point.y - 6).toFixed(2)),
        };
        const roundedT = Number(tNow.toFixed(4));
        liveRaraRef.current = {
          regionKey: targetTrail.regionKey,
          trailT: roundedT,
          point: ptNow,
          facingRight: nextFacing,
        };
        applyRaraDomPosition(targetTrail.regionKey, roundedT, ptNow, nextFacing, true);

        // Throttled fading trail footprints behind walking Rara (zero 60fps React re-renders)
        if (
          Math.abs(evaluated.arcLength - lastFootstepArc) >= 16 &&
          now - lastFootstepTime >= 60
        ) {
          lastFootstepArc = evaluated.arcLength;
          lastFootstepTime = now;
          const stepId = ++footstepIdRef.current;
          const angleDeg = Math.round(
            (Math.atan2(evaluated.tangent.y * dirSign, evaluated.tangent.x * dirSign) * 180) /
              Math.PI
          );
          const sideOffset = stepId % 2 === 0 ? 2.5 : -2.5;
          const stepPt = {
            id: stepId,
            x: Number((evaluated.point.x + evaluated.normal.x * sideOffset).toFixed(1)),
            y: Number((evaluated.point.y + evaluated.normal.y * sideOffset).toFixed(1)),
            angleDeg,
          };
          setFootsteps((prev) => [...prev.slice(-6), stepPt]);
          const tid = window.setTimeout(() => {
            setFootsteps((prev) => prev.filter((f) => f.id !== stepId));
          }, 950);
          footstepTimerIdsRef.current.push(tid);
        }

        rafId = window.requestAnimationFrame(tick);
      } else {
        liveRaraRef.current = {
          regionKey: targetTrail.regionKey,
          trailT: targetTrail.trailT,
          point: targetTrail.point,
          facingRight: nextFacing,
        };
        applyRaraDomPosition(
          targetTrail.regionKey,
          targetTrail.trailT,
          targetTrail.point,
          nextFacing,
          false
        );
        setIsWalking(false);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [targetTrail, prefersReducedMotion]);

  const raraCoords = targetTrail.point;

  const bubbleAlignClass =
    raraCoords.x < 300
      ? 'left-0 translate-x-0'
      : raraCoords.x > 1100
      ? 'right-0 translate-x-0'
      : 'left-1/2 -translate-x-1/2';

  const handleResetView = () => {
    setManualPan({ x: 0, y: 0 });
    setZoomOffset(0);
    if (isCompactViewport) {
      window.requestAnimationFrame(() => centerMobileMapViewport(false));
    }
  };

  const handleZoomStep = (delta: number) => {
    setZoomOffset((prev) => {
      const next = Number((prev + delta).toFixed(2));
      return Math.max(-0.4, Math.min(0.65, next));
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;

    if (isCompactViewport) {
      // Let touch devices use native inertial horizontal + vertical scrolling inside the map stage;
      // support click-and-drag scroll when testing mobile widths with a mouse pointer.
      if (e.pointerType !== 'mouse' || !viewportRef.current) return;
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: 0,
        originY: 0,
        scrollLeft: viewportRef.current.scrollLeft,
        scrollTop: viewportRef.current.scrollTop,
        moved: false,
        mode: 'scroll',
      };
      setIsDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (camera.scale <= 1.02) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: manualPan.x,
      originY: manualPan.y,
      scrollLeft: 0,
      scrollTop: 0,
      moved: false,
      mode: 'camera',
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !viewportRef.current) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) >= 6) drag.moved = true;

    if (drag.mode === 'scroll') {
      viewportRef.current.scrollLeft = drag.scrollLeft - dx;
      viewportRef.current.scrollTop = drag.scrollTop - dy;
      return;
    }

    const rect = viewportRef.current.getBoundingClientRect();
    const nextPan = clampKingdomPan(
      {
        x: drag.originX + (dx / rect.width) * 100,
        y: drag.originY + (dy / rect.height) * 100,
      },
      camera.scale
    );
    setManualPan(nextPan);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      setIsDragging(false);
    }
  };

  const continueTarget =
    progressAvailable && summary.hasProgress
      ? summary.lastOpenedLesson || summary.continueLesson || summary.firstLesson
      : summary.firstLesson;

  return (
    <section
      data-testid="knowledge-kingdom-hero"
      data-camera-mode={cameraMode}
      data-active-region={activeRegionKey}
      aria-label="Rara's Knowledge Kingdom — Peta Dunia Belajar"
      className="relative bg-gradient-to-b from-[#F4ECDA] via-[#F7F0E4] to-[#EFE5D2] dark:from-[#0F1824] dark:via-[#14212C] dark:to-[#101C26] pt-4 sm:pt-5 pb-5 sm:pb-6 border-b border-[#D8B995]/55 dark:border-slate-800 transition-colors"
    >
      <div className="w-full md:w-[94%] lg:w-full max-w-[960px] mx-auto px-3 sm:px-4 md:px-0 lg:px-4 space-y-3">
        {/* Compact Storybook Header + Single-Line Quick Region Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5 sm:gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-[#8B654A] dark:text-[#E9B98F] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Rara&apos;s Knowledge Kingdom</span>
              <span aria-hidden="true" className="text-[#C9A47C]">·</span>
              <span>
                {cameraMode === 'overview'
                  ? 'Peta Kerajaan (4 Wilayah)'
                  : `${region.regionName} (${region.languageName})`}
              </span>
            </p>
            <h1
              data-testid="kingdom-main-heading"
              className="text-xl sm:text-2xl lg:text-[26px] font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight leading-tight text-balance"
            >
              {cameraMode === 'overview'
                ? 'Jelajahi Empat Wilayah Pengetahuan Bersama Rara'
                : `${path.title} — ${region.regionName}`}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full lg:shrink-0">
            {/* Compact Quick-Switch Language Strip */}
            <nav
              role="tablist"
              aria-label="Pilih wilayah bahasa"
              data-testid="compact-region-switcher"
              className="inline-flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 rounded-xl bg-[#FAF3E3]/90 dark:bg-slate-900 border border-[#D8B995]/65 dark:border-slate-800 max-w-full overflow-x-auto sm:overflow-visible no-scrollbar"
            >
              {KINGDOM_REGION_ORDER.map((rKey) => {
                const reg = KINGDOM_REGIONS[rKey];
                const isSelected = rKey === activeRegionKey;
                return (
                  <button
                    key={rKey}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    data-testid={`region-tab-${rKey}`}
                    data-active={isSelected ? 'true' : 'false'}
                    onClick={() => onSelectRegion(rKey)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#20B8A6] dark:text-[#111827] shadow-xs'
                        : 'text-[#605043] hover:text-[#263B35] hover:bg-[#EFE4CC]/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{reg.languageName}</span>
                  </button>
                );
              })}
            </nav>

            {cameraMode !== 'overview' && (
              <button
                type="button"
                data-testid="camera-overview-btn"
                onClick={onZoomOverview}
                className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-[#FFFDF8] hover:bg-[#FAF2E2] dark:bg-slate-900 dark:hover:bg-slate-800 text-[#263B35] dark:text-[#F7F0E4] border border-[#D8B995]/75 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition whitespace-nowrap"
              >
                <Globe2 className="w-3.5 h-3.5 shrink-0 text-[#78977A]" />
                <span>Lihat Seluruh Peta</span>
              </button>
            )}

            <button
              type="button"
              data-testid="camera-reset-btn"
              onClick={handleResetView}
              className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-[#FAF4E8] hover:bg-[#EFE4CC] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#605043] dark:text-slate-200 border border-[#D8B995]/60 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{cameraMode === 'overview' ? 'Reset Tampilan' : 'Reset Fokus'}</span>
            </button>
          </div>
        </div>

        {/* COMPACT PROPORTIONAL STORYBOOK MAP STAGE */}
        <div className="relative rounded-2xl sm:rounded-3xl border border-[#C9AD84]/75 dark:border-slate-700/80 bg-[#EFE5CF] dark:bg-[#16232F] shadow-[0_14px_36px_-22px_rgba(62,45,28,0.26)] dark:shadow-none overflow-hidden">
          <div className="relative">
            <div
              ref={viewportRef}
              data-testid="kingdom-map-viewport"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={isCompactViewport ? { height: `${compactStageHeight}px` } : undefined}
              className={`relative w-full md:h-auto md:aspect-[1400/820] ${
                mobileHasVerticalOverflow ? 'overflow-auto' : 'overflow-x-auto overflow-y-hidden'
              } md:overflow-hidden overscroll-auto touch-pan-x touch-pan-y md:touch-pan-y no-scrollbar ${
                isCompactViewport
                  ? isDragging
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : camera.scale > 1.02
                  ? isDragging
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-default'
              }`}
            >
              {/* Camera Transform Container (Desktop GPU Pan/Zoom; Mobile Contained Proportional Canvas) */}
              <div
                data-testid="kingdom-camera-layer"
                data-scale={isCompactViewport ? mobileZoomFactor : camera.scale}
                data-pan-x={isCompactViewport ? 0 : camera.xPercent}
                data-pan-y={isCompactViewport ? 0 : camera.yPercent}
                style={
                  isCompactViewport
                    ? {
                        width: `${mobileCanvasWidth}px`,
                        height: `${mobileCanvasHeight}px`,
                      }
                    : {
                        transform: `translate3d(${camera.xPercent}%, ${camera.yPercent}%, 0) scale(${camera.scale})`,
                        transformOrigin: 'center center',
                        transition: isDragging
                          ? 'none'
                          : prefersReducedMotion
                          ? 'transform 160ms ease'
                          : 'transform 760ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }
                }
                className={
                  isCompactViewport
                    ? 'relative shrink-0'
                    : 'relative w-full h-full will-change-transform'
                }
              >
                {/* Illustrated Fantasy Kingdom SVG World */}
                <KnowledgeKingdomArtwork
                  activeRegionKey={activeRegionKey}
                  cameraMode={cameraMode}
                  activeCheckpoints={checkpoints}
                  selectedCheckpointId={selectedCheckpointId}
                  progressAvailable={progressAvailable}
                  prefersReducedMotion={prefersReducedMotion}
                  cameraPan={isCompactViewport ? { x: 0, y: 0 } : { x: camera.xPercent, y: camera.yPercent }}
                  onSelectRegion={onSelectRegion}
                />

                {/* REGION SIGNPOST OVERLAYS (All 4 in Overview; Active Region Only While Region-Zoomed) */}
                {KINGDOM_REGION_ORDER.map((rKey) => {
                  const reg = KINGDOM_REGIONS[rKey];
                  const isFocused = activeRegionKey === rKey && cameraMode === 'region';
                  const isOtherZoomed =
                    cameraMode === 'checkpoint' ||
                    (cameraMode !== 'overview' && activeRegionKey !== rKey);
                  const leftPct = (reg.signpostCoords.x / KINGDOM_VIEWBOX.width) * 100;
                  const topPct = (reg.signpostCoords.y / KINGDOM_VIEWBOX.height) * 100;

                  return (
                    <button
                      key={rKey}
                      type="button"
                      data-testid={`map-region-signpost-${rKey}`}
                      aria-hidden={isOtherZoomed}
                      tabIndex={isOtherZoomed ? -1 : 0}
                      onClick={() => onSelectRegion(rKey)}
                      aria-label={`Jelajahi ${reg.regionName} (${reg.languageName})`}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                      }}
                      className={`-translate-x-1/2 -translate-y-1/2 absolute z-10 px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-xl border text-left transition-all shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#263B35] flex items-center gap-1 sm:gap-1.5 ${
                        isOtherZoomed
                          ? 'opacity-0 pointer-events-none'
                          : isFocused
                          ? 'bg-[#263B35] text-[#F7F0E4] border-[#263B35] scale-105 cursor-pointer'
                          : 'bg-[#FFFDF8]/95 hover:bg-[#FFFDF8] text-[#263B35] border-[#8B654A]/45 hover:scale-105 cursor-pointer'
                      }`}
                    >
                      <span className="pointer-events-none flex items-center gap-1 sm:gap-1.5">
                        <LanguageIcon stationKey={rKey} className="w-3.5 h-3.5 sm:w-4 sm:h-4 md:w-5 md:h-5 shrink-0" />
                        <span className="leading-tight whitespace-nowrap">
                          <span className="block text-[9px] sm:text-[11px] md:text-xs font-extrabold">
                            {reg.regionName}
                          </span>
                          <span
                            className={`block text-[8px] sm:text-[9px] md:text-[10px] font-semibold ${
                              isFocused ? 'text-[#E9B98F]' : 'text-[#605043]'
                            }`}
                          >
                            {reg.languageName}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}

              {/* TRANSIENT FADING TRAIL FOOTSTEPS BEHIND WALKING RARA */}
              {!prefersReducedMotion &&
                footsteps.map((step) => (
                  <span
                    key={step.id}
                    aria-hidden="true"
                    data-testid="rara-trail-footstep"
                    style={{
                      left: `${(step.x / KINGDOM_VIEWBOX.width) * 100}%`,
                      top: `${(step.y / KINGDOM_VIEWBOX.height) * 100}%`,
                    }}
                    className="absolute z-15 pointer-events-none animate-rara-footstep"
                  >
                    <svg
                      viewBox="0 0 16 12"
                      className="w-3.5 h-3 text-[#5D422E]/85 drop-shadow-[0_1px_1px_rgba(255,253,248,0.85)]"
                      style={{ transform: `rotate(${step.angleDeg}deg)` }}
                      fill="currentColor"
                    >
                      <ellipse cx="7" cy="6" rx="4" ry="2.7" />
                      <circle cx="12.5" cy="4" r="1.2" />
                      <circle cx="13.2" cy="6.2" r="1.2" />
                      <circle cx="12.3" cy="8.3" r="1.1" />
                    </svg>
                  </span>
                ))}

              {/* INTEGRATED LANDMARK CHECKPOINTS ON ACTIVE TRAIL */}
              {checkpoints.map((cp) => {
                const leftPct = (cp.point.x / KINGDOM_VIEWBOX.width) * 100;
                const topPct = (cp.point.y / KINGDOM_VIEWBOX.height) * 100;
                const isSelected = selectedCheckpointId === cp.module.id;
                const isCompleted = progressAvailable && cp.status === 'COMPLETED';
                const isInProgress = progressAvailable && cp.status === 'IN_PROGRESS';
                const showLandmark = cameraMode !== 'overview' || isSelected;
                const tooltipHorizontalClass =
                  cp.point.x < 360 || (cp.point.x > 700 && cp.point.x < 940)
                    ? 'left-0 translate-x-0'
                    : cp.point.x > 1060 || (cp.point.x > 520 && cp.point.x < 700)
                    ? 'right-0 translate-x-0'
                    : 'left-1/2 -translate-x-1/2';
                const tooltipVerticalClass =
                  cp.point.y < 230 || (cp.point.y > 410 && cp.point.y < 540)
                    ? 'top-full mt-1.5'
                    : 'bottom-full mb-1.5';

                return (
                  <button
                    key={cp.module.id}
                    type="button"
                    data-testid={`map-checkpoint-${cp.module.id}`}
                    data-landmark={cp.landmarkKind}
                    data-status={cp.status}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCheckpoint(cp);
                    }}
                    aria-label={`Bab ${cp.chapterCode}: ${cp.module.title}`}
                    title={`${cp.module.title} (${cp.totalLessons} materi)`}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className={`-translate-x-1/2 -translate-y-1/2 absolute group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#263B35] cursor-pointer transition-transform duration-200 ${
                      showLandmark
                        ? 'min-w-[34px] min-h-[38px] md:min-w-[42px] md:min-h-[42px]'
                        : 'min-w-[28px] min-h-[28px] lg:min-w-[42px] lg:min-h-[42px]'
                    } flex flex-col items-center justify-center ${
                      isSelected ? 'scale-115 z-40' : 'z-30 hover:z-40 hover:scale-110'
                    }`}
                  >
                    {(isSelected || isInProgress) && !prefersReducedMotion && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border-2 border-[#263B35]/60 animate-map-beacon pointer-events-none"
                      />
                    )}

                    {/* Storybook Hover / Focus Location Banner (Edge-Aware Alignment) */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute ${tooltipVerticalClass} ${tooltipHorizontalClass} z-50 px-2.5 py-1 rounded-lg bg-[#263B35] text-[#F7F0E4] border border-[#E9B98F]/60 shadow-md whitespace-nowrap text-left`}
                    >
                      <span className="block text-[9px] font-mono font-bold text-[#E9B98F] leading-none mb-0.5 tabular-nums">
                        Bab {cp.chapterCode} · {cp.totalLessons} Materi
                      </span>
                      <span className="block text-[10px] font-bold leading-tight max-w-[165px] truncate">
                        {cp.module.title}
                      </span>
                    </span>

                    {showLandmark ? (
                      <span
                        className={`pointer-events-none relative inline-flex flex-col items-center px-1.5 py-1 rounded-xl border shadow-sm transition-colors ${
                          isSelected
                            ? 'bg-[#263B35] text-[#F7F0E4] border-[#FFFDF8] ring-2 ring-[#E9B98F]'
                            : isCompleted
                            ? 'bg-[#EEF5EE] text-[#263B35] border-[#78977A]'
                            : isInProgress
                            ? 'bg-[#263B35] text-[#F7F0E4] border-[#E9B98F]'
                            : 'bg-[#FFFDF8]/95 text-[#263B35] border-[#8B654A]/65 group-hover:bg-[#FFFDF8]'
                        }`}
                      >
                        <LandmarkMarkerSvg
                          kind={cp.landmarkKind}
                          accentHex={region.accentHex}
                          isSelected={isSelected}
                          isCompleted={isCompleted}
                        />
                        <span className="mt-0.5 inline-flex items-center gap-0.5 font-mono text-[9px] font-extrabold leading-none tabular-nums">
                          {isCompleted && (
                            <CheckCircle2 className="w-2.5 h-2.5 text-[#4B6B4E]" aria-hidden="true" />
                          )}
                          <span>{cp.chapterCode}</span>
                        </span>
                      </span>
                    ) : (
                      <span
                        className={`pointer-events-none relative flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 font-mono font-extrabold text-[9px] tabular-nums shadow-xs transition-colors ${
                          isCompleted
                            ? 'bg-[#78977A] text-[#FFFDF8] border-[#FFFDF8]'
                            : isInProgress
                            ? 'bg-[#263B35] text-[#F7F0E4] border-[#E9B98F]'
                            : 'bg-[#FAF4E6] text-[#263B35] border-[#8B654A]/70 group-hover:bg-[#FFFDF8]'
                        }`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" aria-hidden="true" />
                        ) : (
                          cp.chapterCode
                        )}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* RARA THE CAPYBARA GUIDE LOCKED DIRECTLY ONTO THE SHARED BEZIER TRAIL */}
              <div
                ref={raraGuideRef}
                data-testid="map-rara-guide"
                data-region={liveRaraRef.current.regionKey}
                data-trail-t={liveRaraRef.current.trailT}
                data-rara-x={liveRaraRef.current.point.x}
                data-rara-y={liveRaraRef.current.point.y}
                data-walking={isWalking ? 'true' : 'false'}
                style={{
                  left: `${(liveRaraRef.current.point.x / KINGDOM_VIEWBOX.width) * 100}%`,
                  top: `${(liveRaraRef.current.point.y / KINGDOM_VIEWBOX.height) * 100}%`,
                }}
                className="-translate-x-1/2 -translate-y-[88%] absolute z-20 pointer-events-none scale-75 sm:scale-100 origin-bottom"
              >
                <button
                  ref={raraBtnRef}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    playRaraVoice('greeting');
                    onGreetRara();
                  }}
                  aria-label="Sapa Rara di Peta Kerajaan"
                  style={{
                    transform: `scaleX(${liveRaraRef.current.facingRight ? 1 : -1})`,
                    transition: prefersReducedMotion ? 'none' : 'transform 220ms ease',
                  }}
                  className="pointer-events-auto cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#263B35] rounded-full p-0.5 block"
                >
                  <CapybaraMascot
                    expression={raraState.mascotExpression}
                    animation={
                      prefersReducedMotion
                        ? 'none'
                        : isWalking
                        ? 'walk'
                        : raraState.mascotAnimation
                    }
                    size="sm"
                    interactive={false}
                  />
                </button>
              </div>

              {/* Floating speech bubble synced cleanly above Rara's head (z-[35] above unselected dots, below selected checkpoints) */}
              <div
                ref={raraBubbleWrapRef}
                aria-hidden="true"
                style={{
                  left: `${(liveRaraRef.current.point.x / KINGDOM_VIEWBOX.width) * 100}%`,
                  top: `${(liveRaraRef.current.point.y / KINGDOM_VIEWBOX.height) * 100}%`,
                }}
                className="-translate-x-1/2 -translate-y-[88%] absolute z-[35] pointer-events-none w-[62px] h-[62px] scale-75 sm:scale-100 origin-bottom"
              >
                <motion.div
                  key={raraState.bubbleText}
                  initial={prefersReducedMotion ? false : { opacity: 0.72, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  data-testid="map-rara-bubble"
                  className={`${
                    cameraMode === 'overview' ? 'hidden sm:block' : 'block'
                  } absolute bottom-full mb-1.5 px-2.5 py-1 rounded-xl bg-[#FFFDF8]/95 border border-[#8B654A]/45 shadow-sm pointer-events-none w-max max-w-[185px] sm:max-w-[240px] ${bubbleAlignClass}`}
                >
                  <p className="text-[10px] sm:text-[11px] font-bold text-[#263B35] leading-tight whitespace-normal text-center sm:whitespace-nowrap">
                    {raraState.bubbleText}
                  </p>
                </motion.div>
              </div>
              </div>
            </div>

            {/* TOP-RIGHT ZOOM +/- & VIEW CONTROLS (Pinned Outside Scroll Area, Touch-Friendly) */}
            <div
              className="absolute top-2 right-2 md:top-3 md:right-3 z-30 flex flex-col gap-1.5"
              aria-label="Kontrol zoom peta"
            >
              <button
                type="button"
                data-testid="map-zoom-in-btn"
                onClick={() => handleZoomStep(isCompactViewport ? 0.2 : 0.25)}
                aria-label="Perbesar peta"
                className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-[#FFFDF8]/95 hover:bg-[#FFFDF8] dark:bg-slate-900/95 text-[#263B35] dark:text-[#F7F0E4] border border-[#D8B995]/70 dark:border-slate-700 shadow-sm flex items-center justify-center cursor-pointer transition"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="map-zoom-out-btn"
                onClick={() => {
                  if (isCompactViewport) {
                    if (mobileZoomFactor <= 0.85 && cameraMode !== 'overview') {
                      onZoomOverview();
                    } else {
                      handleZoomStep(-0.2);
                    }
                    return;
                  }
                  if (camera.scale <= 1.15 && cameraMode !== 'overview') {
                    onZoomOverview();
                  } else {
                    handleZoomStep(-0.25);
                  }
                }}
                aria-label="Perkecil peta"
                className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-[#FFFDF8]/95 hover:bg-[#FFFDF8] dark:bg-slate-900/95 text-[#263B35] dark:text-[#F7F0E4] border border-[#D8B995]/70 dark:border-slate-700 shadow-sm flex items-center justify-center cursor-pointer transition"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
            </div>

            {/* BOTTOM-LEFT MOBILE PAN CUE (Mobile Only; Does Not Affect Desktop) */}
            <div className="flex sm:hidden items-center gap-1.5 absolute bottom-2 left-2 z-30 rounded-lg bg-[#FFFDF8]/92 dark:bg-slate-900/90 border border-[#D8B995]/65 dark:border-slate-700 px-2.5 py-1 text-[10px] font-semibold text-[#605043] dark:text-slate-200 shadow-xs pointer-events-none">
              <Compass className="w-3 h-3 shrink-0 text-[#78977A]" aria-hidden="true" />
              <span>Geser peta untuk menjelajah</span>
            </div>

            {/* BOTTOM-LEFT SIMPLE MAP LEGEND (Desktop & Tablet Unchanged) */}
            <div className="hidden sm:flex items-center gap-3 absolute bottom-3 left-3 z-30 rounded-xl bg-[#FFFDF8]/92 dark:bg-slate-900/90 border border-[#D8B995]/65 dark:border-slate-700 px-3 py-1.5 text-[11px] font-medium text-[#263B35] dark:text-slate-200 shadow-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FAF4E6] border border-[#8B654A]" />
                <span>Belum dimulai</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#263B35] border border-[#E9B98F]" />
                <span>Aktif / Dipelajari</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#78977A]" />
                <span>Selesai</span>
              </span>
            </div>
          </div>

          {/* 2. REGION INFORMATION STRIP (Single Authoritative Progress & Language Info Bar) */}
          <div
            data-testid="kingdom-region-info-bar"
            className="bg-[#FFFDF8] dark:bg-slate-900/95 border-t border-[#D8B995]/60 dark:border-slate-800 px-3.5 py-3 sm:px-5 sm:py-3.5"
          >
            {selectedCheckpoint && cameraMode === 'checkpoint' ? (
              <motion.div
                key={`cp-info-${selectedCheckpoint.module.id}`}
                initial={prefersReducedMotion ? false : { opacity: 0.72, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[#8B654A] dark:text-slate-400">
                    <span className={`font-bold ${region.accentTextClass}`}>
                      {region.regionName} · {region.languageName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Bab {selectedCheckpoint.chapterCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {selectedCheckpoint.totalLessons} Materi
                    </span>
                    {progressAvailable && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#263B35] dark:text-[#20B8A6] font-bold">
                          {selectedCheckpoint.status === 'COMPLETED'
                            ? 'Selesai'
                            : selectedCheckpoint.status === 'IN_PROGRESS'
                            ? `Sedang dipelajari (${selectedCheckpoint.completedLessons}/${selectedCheckpoint.totalLessons})`
                            : 'Belum dimulai'}
                        </span>
                      </>
                    )}
                  </div>

                  <h2
                    data-testid="selected-checkpoint-title"
                    className="text-base sm:text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4]"
                  >
                    {selectedCheckpoint.module.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-300 max-w-3xl">
                    {selectedCheckpoint.module.description}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 shrink-0">
                  <button
                    type="button"
                    data-testid="checkpoint-open-chronicle-btn"
                    onClick={() =>
                      onOpenModuleChronicle(
                        selectedCheckpoint.module.id,
                        selectedCheckpoint.module.title
                      )
                    }
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] text-[#F7F0E4] dark:text-[#111827] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span>Buka Bab di Kronik</span>
                  </button>

                  {selectedCheckpoint.module.lessons?.[0] && (
                    <button
                      type="button"
                      data-testid="checkpoint-start-lesson-btn"
                      onClick={() =>
                        onStartOrContinue(selectedCheckpoint.module.lessons[0].id)
                      }
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FAF4E8] hover:bg-[#EFE4CC] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#263B35] dark:text-slate-100 border border-[#D8B995]/70 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                    >
                      <span>Pelajari Materi 01</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}

                  {onOpenQuiz && (
                    <button
                      type="button"
                      onClick={() => onOpenQuiz(selectedCheckpoint.module.id)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-transparent hover:bg-[#FAF4E8] dark:hover:bg-slate-800 text-[#605043] dark:text-slate-300 border border-[#D8B995]/60 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                    >
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Kuis Modul</span>
                    </button>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`region-info-${region.key}-${cameraMode}`}
                initial={prefersReducedMotion ? false : { opacity: 0.72, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3 sm:gap-3.5 min-w-0">
                  <LanguageIcon stationKey={region.key} className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-0.5 text-xs font-semibold text-[#605043] dark:text-slate-400">
                      <span className={`font-bold ${region.accentTextClass}`}>
                        {region.regionName} · {region.languageName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{path.level}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{summary.totalModulesCount} Bab</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{summary.totalLessons} Materi</span>
                      {progressAvailable && summary.hasProgress && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            data-testid="region-single-progress"
                            className="text-[#263B35] dark:text-[#20B8A6] font-bold tabular-nums"
                          >
                            {summary.completedLessons}/{summary.totalLessons} selesai ({summary.percentage}%)
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[#263B35] dark:text-slate-200 max-w-3xl leading-relaxed">
                      {path.description}
                    </p>

                    {progressAvailable && summary.lastOpenedLesson ? (
                      <p className="text-xs text-[#605043] dark:text-slate-400 truncate">
                        Terakhir dibuka:{' '}
                        <span className="font-semibold text-[#263B35] dark:text-slate-100">
                          {summary.lastOpenedLesson.title}
                        </span>
                      </p>
                    ) : !isAuthenticated ? (
                      <p className="text-xs text-[#8B654A] dark:text-slate-400">
                        Klik salah satu lokasi di peta untuk memfokuskan bab atau masuk ke akunmu untuk menyimpan jejak belajar.
                      </p>
                    ) : (
                      <p className="text-xs text-[#8B654A] dark:text-slate-400">
                        Tidak perlu buru-buru. Kita mulai dari awal saja.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 shrink-0">
                  {continueTarget && (
                    <button
                      type="button"
                      data-testid="kingdom-primary-cta"
                      onClick={() => onStartOrContinue(continueTarget.id)}
                      className="min-h-[42px] px-5 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] text-[#F7F0E4] dark:text-[#111827] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition whitespace-nowrap"
                    >
                      <span>
                        {progressAvailable && summary.hasProgress
                          ? 'Lanjutkan Materi'
                          : 'Mulai Belajar'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="kingdom-focus-region-btn"
                    onClick={() =>
                      cameraMode === 'overview'
                        ? onSelectRegion(activeRegionKey)
                        : document
                            .getElementById('royal-chronicle-section')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FAF4E8] hover:bg-[#EFE4CC] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#263B35] dark:text-slate-100 border border-[#D8B995]/70 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[#78977A]" />
                    <span>
                      {cameraMode === 'overview'
                        ? `Jelajahi ${region.regionName}`
                        : 'Buka Royal Chronicle'}
                    </span>
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
