import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Maximize2,
} from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { MagneticButton } from './MagneticButton';
import { TreasureMapArtwork } from './TreasureMapArtwork';
import {
  EXPLORER_RARA_BASE_ACCESSORIES,
  MAP_VIEWBOX,
  TREASURE_CHECKPOINTS,
  TreasureCheckpoint,
  TreasureCheckpointId,
  clampPanPercent,
  computeCameraTransform,
  getAdjacentCheckpointId,
  sampleTrailPoint,
} from './treasure-map-data';
import {
  RARA_CUSTOMIZE_OPTIONS,
  togglePreviewAccessory,
} from './homepage-data';

interface TreasureMapSectionProps {
  isAuthenticated: boolean;
  onStartLearning: () => void;
  onOpenLearningPaths: () => void;
  onOpenPlayground: () => void;
  onExploreCompanion: () => void;
}

const WALK_DURATION_MS = 920;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function TreasureMapSection({
  isAuthenticated,
  onStartLearning,
  onOpenLearningPaths,
  onOpenPlayground,
  onExploreCompanion,
}: TreasureMapSectionProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [activeCheckpointId, setActiveCheckpointId] =
    useState<TreasureCheckpointId | null>(null);
  const [raraTrailT, setRaraTrailT] = useState<number>(
    TREASURE_CHECKPOINTS[0].trailFraction
  );
  const [isWalking, setIsWalking] = useState<boolean>(false);
  const [facingLeft, setFacingLeft] = useState<boolean>(false);
  const [manualPan, setManualPan] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(false);

  // Client-side-only preview accessories for Treasure Island customization demo
  const [islandAccessories, setIslandAccessories] = useState<string[]>([
    'hat_explorer',
    'bag_backpack',
  ]);

  const currentTrailRef = useRef<number>(TREASURE_CHECKPOINTS[0].trailFraction);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const updateViewportSize = () => {
      setIsCompactViewport(window.innerWidth < 768);
    };
    updateViewportSize();
    window.addEventListener('resize', updateViewportSize);
    return () => window.removeEventListener('resize', updateViewportSize);
  }, []);

  // Animate Explorer Rara smoothly along the winding trail when switching checkpoints
  useEffect(() => {
    if (!activeCheckpointId) {
      setIsWalking(false);
      return;
    }

    const targetCheckpoint = TREASURE_CHECKPOINTS.find(
      (cp) => cp.id === activeCheckpointId
    );
    if (!targetCheckpoint) return;

    const startT = currentTrailRef.current;
    const endT = targetCheckpoint.trailFraction;

    if (Math.abs(endT - startT) < 0.005 || prefersReducedMotion) {
      currentTrailRef.current = endT;
      setRaraTrailT(endT);
      setIsWalking(false);
      return;
    }

    setFacingLeft(endT < startT);
    setIsWalking(true);

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / WALK_DURATION_MS);
      const eased = easeInOutCubic(progress);
      const nextT = startT + (endT - startT) * eased;

      currentTrailRef.current = nextT;
      setRaraTrailT(nextT);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setIsWalking(false);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeCheckpointId, prefersReducedMotion]);

  const activeCheckpoint: TreasureCheckpoint | null = activeCheckpointId
    ? TREASURE_CHECKPOINTS.find((cp) => cp.id === activeCheckpointId) ?? null
    : null;

  const camera = computeCameraTransform(
    activeCheckpointId,
    manualPan,
    isCompactViewport
  );

  const raraPoint = sampleTrailPoint(raraTrailT);
  const raraLeftPercent = (raraPoint.x / MAP_VIEWBOX.width) * 100;
  const raraTopPercent = (raraPoint.y / MAP_VIEWBOX.height) * 100;

  const isOnTreasureIsland = activeCheckpointId === 'treasure-island';
  const mapRaraAccessories = isOnTreasureIsland
    ? Array.from(new Set([...islandAccessories, 'item_compass']))
    : [...EXPLORER_RARA_BASE_ACCESSORIES];

  const handleSelectCheckpoint = (id: TreasureCheckpointId) => {
    setManualPan({ x: 0, y: 0 });
    setActiveCheckpointId(id);
  };

  const handleResetOverview = () => {
    setManualPan({ x: 0, y: 0 });
    setActiveCheckpointId(null);
  };

  const handleStepCheckpoint = (direction: 'prev' | 'next') => {
    const targetId = getAdjacentCheckpointId(activeCheckpointId, direction);
    handleSelectCheckpoint(targetId);
  };

  const handleToggleIslandAccessory = (assetRef: string) => {
    setIslandAccessories((prev) => togglePreviewAccessory(prev, assetRef));
  };

  const handleTriggerCheckpointCta = (checkpoint: TreasureCheckpoint) => {
    switch (checkpoint.ctaAction) {
      case 'learning-paths':
        onOpenLearningPaths();
        return;
      case 'playground':
        onOpenPlayground();
        return;
      case 'companion':
        onExploreCompanion();
        return;
      case 'start-learning':
      default:
        onStartLearning();
    }
  };

  // Smooth drag-to-pan only when zoomed into a checkpoint so overview never hijacks page scroll
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeCheckpointId) return;
    if ((e.target as HTMLElement).closest('button, [role="button"]')) return;

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: manualPan.x,
      originPanY: manualPan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !viewportRef.current || !activeCheckpointId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) {
      drag.moved = true;
    }

    const rect = viewportRef.current.getBoundingClientRect();
    const deltaXPercent = (dx / Math.max(rect.width, 1)) * 100;
    const deltaYPercent = (dy / Math.max(rect.height, 1)) * 100;

    setManualPan(
      clampPanPercent(
        {
          x: drag.originPanX + deltaXPercent,
          y: drag.originPanY + deltaYPercent,
        },
        camera.scale
      )
    );
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(drag.pointerId)) {
      e.currentTarget.releasePointerCapture(drag.pointerId);
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  return (
    <section
      id="treasure-map"
      className="relative overflow-hidden bg-gradient-to-b from-[#EAF1E8] via-[#E5EFE3] to-[#EFE8DA] dark:from-[#121F24] dark:via-[#142329] dark:to-[#15202D] pt-18 pb-20 sm:pt-24 sm:pb-28 scroll-mt-16"
    >
      {/* Seamless Organic Top Wave Transition from Jalur Belajar */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        className="pointer-events-none absolute top-0 left-0 w-full h-10 sm:h-14 text-[#FAF6EE] dark:text-[#151E2E]"
      >
        <path
          d="M0 0H1440V22C1220 66 960 64 720 34C480 4 220 12 0 46V0Z"
          fill="currentColor"
        />
      </svg>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
        {/* Clean Expedition Header */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8 sm:mb-10"
        >
          <div className="max-w-2xl space-y-2">
            <p className="text-sm font-semibold text-[#5D7A5F] dark:text-[#20B8A6]">
              Peta Belajar
            </p>
            <h2 className="text-balance text-3xl sm:text-4xl lg:text-[2.55rem] font-extrabold tracking-[-0.025em] leading-[1.1] text-[#263B35] dark:text-[#F5EBDD]">
              Jelajahi Peta Petualangan Bersama Rara
            </h2>
            <p className="text-sm sm:text-base text-[#52463A] dark:text-slate-300 leading-relaxed max-w-[52ch]">
              Klik titik 01 sampai 05 di peta. Rara bakal jalan menyusuri jalur
              dari desa awal sampai ke pulau harta karun.
            </p>
          </div>

          {!isAuthenticated && (
            <p
              data-testid="treasure-map-demo-notice"
              className="text-xs text-[#5D7A5F] dark:text-[#20B8A6] self-start lg:self-end"
            >
              Mode pratinjau visual · Masuk akun untuk menyimpan progres aslimu
            </p>
          )}
        </motion.div>

        {/* INTERACTIVE TREASURE MAP VIEWPORT */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-4"
        >
          <div
            ref={viewportRef}
            data-testid="treasure-map-viewport"
            data-zoomed={activeCheckpointId ? 'true' : 'false'}
            data-active-checkpoint={activeCheckpointId ?? 'overview'}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            className={`relative w-full max-w-[1000px] mx-auto aspect-[1200/680] rounded-[2rem] overflow-hidden border border-[#C7B393]/80 dark:border-slate-700/80 bg-[#CBE1DA] dark:bg-[#13262C] shadow-xl shadow-[#263B35]/10 select-none ${
              activeCheckpointId
                ? isDragging
                  ? 'cursor-grabbing touch-none'
                  : 'cursor-grab touch-none'
                : 'cursor-default'
            }`}
          >
            {/* Floating Map HUD */}
            <div className="pointer-events-none absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-20 flex items-center justify-between gap-2">
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl bg-[#FAF6EE]/95 dark:bg-slate-900/90 backdrop-blur-sm border border-[#C7B393]/65 dark:border-slate-700 px-3 py-1.5 shadow-xs">
                <Compass className="w-4 h-4 text-[#5D7A5F] dark:text-[#20B8A6] shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-[#263B35] dark:text-[#F5EBDD] whitespace-nowrap">
                  {activeCheckpoint ? (
                    `${activeCheckpoint.code} · ${activeCheckpoint.name}`
                  ) : (
                    <>
                      <span className="sm:hidden">Peta · 5 Titik</span>
                      <span className="hidden sm:inline">
                        Peta Keseluruhan · 5 Titik
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                {activeCheckpointId ? (
                  <button
                    type="button"
                    onClick={handleResetOverview}
                    data-testid="map-reset-overview"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#263B35] hover:bg-[#1E302B] dark:bg-[#20B8A6] dark:hover:bg-[#199D8E] text-[#FAF6EE] dark:text-[#0F172A] px-3.5 py-1.5 text-xs font-bold shadow-sm cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F]"
                  >
                    <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Lihat Peta Penuh</span>
                  </button>
                ) : (
                  <span className="hidden sm:inline-block rounded-xl bg-[#FAF6EE]/90 dark:bg-slate-900/85 backdrop-blur-sm border border-[#C7B393]/55 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-[#52463A] dark:text-slate-300">
                    Klik titik 01–05 di peta
                  </span>
                )}
              </div>
            </div>

            {/* Panning & Zooming Map Camera Stage */}
            <motion.div
              animate={{
                scale: camera.scale,
                x: `${camera.xPercent}%`,
                y: `${camera.yPercent}%`,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : isDragging
                    ? { duration: 0.04 }
                    : { type: 'spring', stiffness: 115, damping: 22, mass: 0.9 }
              }
              className="relative w-full h-full will-change-transform origin-center"
            >
              <TreasureMapArtwork
                activeCheckpointId={activeCheckpointId}
                trailProgress={raraTrailT}
                prefersReducedMotion={prefersReducedMotion}
                onSelectCheckpoint={handleSelectCheckpoint}
              />

              {/* ADVENTURER RARA WALKING ALONG THE TRAIL */}
              <div
                data-testid="explorer-rara-marker"
                data-walking={isWalking ? 'true' : 'false'}
                style={{
                  left: `${raraLeftPercent}%`,
                  top: `${raraTopPercent}%`,
                }}
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[84%] flex flex-col items-center"
              >
                {/* Compact arrival speech micro-bubble above Rara (Zero stars/sparkles) */}
                {activeCheckpoint && !isWalking && (
                  <motion.div
                    key={activeCheckpoint.id}
                    initial={
                      prefersReducedMotion
                        ? false
                        : { opacity: 0, y: 6, scale: 0.94 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.24 }}
                    className="hidden md:block mb-1 w-max max-w-[235px] rounded-xl bg-[#FFFDF9]/95 dark:bg-slate-900/95 border border-[#C7B393] dark:border-slate-700 px-3 py-1.5 text-[10px] font-bold text-[#263B35] dark:text-[#F5EBDD] shadow-sm text-center leading-snug"
                  >
                    <span>{activeCheckpoint.raraReactionText}</span>
                  </motion.div>
                )}

                {/* Explorer Rara Sprite (Hat + Backpack + Golden Compass) */}
                <div
                  className="relative flex flex-col items-center"
                  style={{
                    transform: facingLeft ? 'scaleX(-1)' : 'scaleX(1)',
                  }}
                >
                  <div className="w-[54px] h-[54px] sm:w-[68px] sm:h-[68px] lg:w-[82px] lg:h-[82px] flex items-center justify-center drop-shadow-md">
                    <div className="scale-[0.44] sm:scale-[0.55] lg:scale-[0.65] origin-center">
                      <CapybaraMascot
                        expression={
                          isWalking
                            ? 'happy'
                            : activeCheckpoint?.arrivalExpression ?? 'greeting'
                        }
                        animation={
                          isWalking
                            ? 'walk'
                            : activeCheckpoint?.arrivalAnimation ?? 'breathing'
                        }
                        size="md"
                        interactive={false}
                        equippedAccessories={[]}
                        overrideItemRefs={mapRaraAccessories}
                      />
                    </div>
                  </div>
                  <div
                    aria-hidden="true"
                    className="w-8 sm:w-10 h-2 -mt-2 rounded-full bg-[#263B35]/22 blur-[2px]"
                  />
                </div>
              </div>
            </motion.div>
          </div>

          {/* CHECKPOINT NAVIGATION STRIP */}
          <div className="max-w-[1000px] mx-auto flex flex-wrap items-center justify-between gap-3 pt-1">
            <div
              role="tablist"
              aria-label="Daftar checkpoint peta CodePath"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            >
              {TREASURE_CHECKPOINTS.map((cp) => {
                const isActive = activeCheckpointId === cp.id;
                return (
                  <button
                    key={cp.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-testid={`map-nav-${cp.id}`}
                    onClick={() => handleSelectCheckpoint(cp.id)}
                    className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                      isActive
                        ? 'bg-[#263B35] dark:bg-[#20B8A6] text-[#FAF6EE] dark:text-[#0F172A]'
                        : 'bg-[#FFFDF9]/80 dark:bg-slate-900/70 text-[#263B35] dark:text-[#F5EBDD] hover:bg-white dark:hover:bg-slate-800 border border-[#C7B393]/50 dark:border-slate-700/80'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive
                          ? 'text-[#E9B98F] dark:text-[#0F172A]/80'
                          : 'text-[#6B846D] dark:text-[#20B8A6]'
                      }`}
                    >
                      {cp.code}
                    </span>
                    <span>{cp.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleStepCheckpoint('prev')}
                data-testid="map-prev-btn"
                aria-label="Checkpoint sebelumnya"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#FFFDF9]/85 dark:bg-slate-900/75 border border-[#C7B393]/55 dark:border-slate-700 text-[#263B35] dark:text-[#F5EBDD] hover:bg-white dark:hover:bg-slate-800 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleStepCheckpoint('next')}
                data-testid="map-next-btn"
                aria-label="Checkpoint berikutnya"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#FFFDF9]/85 dark:bg-slate-900/75 border border-[#C7B393]/55 dark:border-slate-700 text-[#263B35] dark:text-[#F5EBDD] hover:bg-white dark:hover:bg-slate-800 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* CONTEXTUAL STORY PANEL (Single clean surface, zero nested cards, zero thick left bar) */}
          <div className="max-w-[1000px] mx-auto pt-1">
            <AnimatePresence mode="wait">
              {activeCheckpoint ? (
                <motion.div
                  key={activeCheckpoint.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  data-testid="treasure-map-info-card"
                  className="rounded-3xl bg-[#FFFDF9] dark:bg-[#1A2436] border border-[#D8B995]/60 dark:border-slate-700/80 p-6 sm:p-8"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                    {/* Story Content Column */}
                    <div
                      className={`${
                        isOnTreasureIsland ? 'lg:col-span-7' : 'lg:col-span-8'
                      } space-y-3.5`}
                    >
                      <p className="text-xs font-semibold text-[#5D7A5F] dark:text-[#20B8A6]">
                        {activeCheckpoint.code} · {activeCheckpoint.subtitle} ·{' '}
                        <span className="font-normal text-[#8B654A] dark:text-[#E9B98F]">
                          {activeCheckpoint.demoCaption}
                        </span>
                      </p>

                      <h3
                        data-testid="map-active-title"
                        className="text-2xl sm:text-3xl font-extrabold tracking-[-0.02em] text-[#263B35] dark:text-[#F5EBDD]"
                      >
                        {activeCheckpoint.name}
                      </h3>

                      <p className="text-sm sm:text-base text-[#52463A] dark:text-slate-300 leading-relaxed max-w-[54ch]">
                        {activeCheckpoint.description}
                      </p>

                      <p
                        data-testid="map-rara-quote"
                        className="text-sm text-[#263B35] dark:text-[#F5EBDD] italic"
                      >
                        &ldquo;{activeCheckpoint.raraReactionText}&rdquo; — Rara
                      </p>

                      <p className="text-xs text-[#6B5A4D] dark:text-slate-400">
                        {activeCheckpoint.highlights.join(' · ')}
                      </p>

                      <div className="pt-2 flex flex-wrap items-center gap-4">
                        <MagneticButton
                          type="button"
                          onClick={() =>
                            handleTriggerCheckpointCta(activeCheckpoint)
                          }
                          data-testid="map-active-cta"
                          className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl bg-[#263B35] hover:bg-[#1E302B] dark:bg-[#20B8A6] dark:hover:bg-[#199D8E] text-[#FAF6EE] dark:text-[#0F172A] font-bold text-sm cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
                        >
                          <span>{activeCheckpoint.ctaLabel}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </MagneticButton>

                        <button
                          type="button"
                          onClick={handleResetOverview}
                          className="text-xs sm:text-sm font-semibold text-[#5D7A5F] dark:text-[#20B8A6] hover:underline cursor-pointer"
                        >
                          Kembali ke peta penuh
                        </button>
                      </div>
                    </div>

                    {/* Right Column separated by hairline (Zero card-in-card nesting) */}
                    {isOnTreasureIsland ? (
                      <div
                        data-testid="treasure-island-customize-panel"
                        className="lg:col-span-5 pt-5 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[#D8B995]/50 dark:border-slate-700/80 lg:pl-8 flex flex-col items-center text-center space-y-3.5"
                      >
                        <p className="text-xs font-semibold text-[#8B654A] dark:text-[#E9B98F]">
                          Coba aksesori Rara (pratinjau)
                        </p>

                        <div className="relative py-1">
                          <CapybaraMascot
                            expression="celebrating"
                            animation="celebrate"
                            size="lg"
                            interactive={false}
                            equippedAccessories={[]}
                            overrideItemRefs={islandAccessories}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 w-full">
                          {RARA_CUSTOMIZE_OPTIONS.map((option) => {
                            const equipped = islandAccessories.includes(
                              option.assetRef
                            );
                            return (
                              <button
                                key={option.id}
                                type="button"
                                aria-pressed={equipped}
                                data-testid={`island-accessory-${option.id}`}
                                onClick={() =>
                                  handleToggleIslandAccessory(option.assetRef)
                                }
                                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                                  equipped
                                    ? 'bg-[#263B35] dark:bg-[#20B8A6] text-[#FAF6EE] dark:text-[#0F172A] border-[#263B35] dark:border-[#20B8A6]'
                                    : 'bg-[#FAF6EE] dark:bg-slate-800 text-[#263B35] dark:text-[#F5EBDD] border-[#D8B995]/65 dark:border-slate-700 hover:bg-[#F3E9D8] dark:hover:bg-slate-700'
                                }`}
                              >
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="lg:col-span-4 pt-5 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[#D8B995]/50 dark:border-slate-700/80 lg:pl-8 space-y-2.5">
                        <p className="text-xs font-semibold text-[#5D7A5F] dark:text-[#20B8A6]">
                          Titik berikutnya
                        </p>
                        <p className="text-sm text-[#52463A] dark:text-slate-300 leading-relaxed">
                          Lihat ke mana Rara berjalan selanjutnya di peta ini.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleStepCheckpoint('next')}
                          className="inline-flex items-center gap-2 text-sm font-bold text-[#263B35] dark:text-[#F5EBDD] hover:text-[#5D7A5F] dark:hover:text-[#20B8A6] cursor-pointer transition-colors"
                        >
                          <span>
                            Lanjut ke{' '}
                            {
                              TREASURE_CHECKPOINTS.find(
                                (c) =>
                                  c.id ===
                                  getAdjacentCheckpointId(
                                    activeCheckpoint.id,
                                    'next'
                                  )
                              )?.name
                            }
                          </span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="overview"
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.22 }}
                  data-testid="treasure-map-overview-card"
                  className="pt-3 border-t border-[#78977A]/25 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <p className="text-sm sm:text-base text-[#3D4B43] dark:text-slate-300">
                    Klik titik mana saja di peta, atau mulai dari{' '}
                    <strong className="font-bold text-[#263B35] dark:text-[#F5EBDD]">
                      Starting Village
                    </strong>{' '}
                    bersama Rara.
                  </p>

                  <MagneticButton
                    type="button"
                    onClick={() => handleSelectCheckpoint('starting-village')}
                    data-testid="map-start-tour-btn"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#263B35] hover:bg-[#1E302B] dark:bg-[#20B8A6] dark:hover:bg-[#199D8E] text-[#FAF6EE] dark:text-[#0F172A] font-bold text-sm cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
                  >
                    <span>Mulai dari Starting Village</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </MagneticButton>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      {/* Seamless Organic Bottom Wave Transition into Rara's Cozy Corner */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 left-0 w-full h-10 sm:h-14 text-[#F6EFE2] dark:text-[#151E2E]"
      >
        <path
          d="M0 36C260 4 520 68 780 42C1040 16 1260 22 1440 50V72H0V36Z"
          fill="currentColor"
        />
      </svg>
    </section>
  );
}
