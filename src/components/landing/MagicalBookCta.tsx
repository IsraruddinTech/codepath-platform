import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { MagneticButton } from './MagneticButton';
import {
  ADVENTURE_BOOK_CHAPTERS,
  PageFlipDirection,
  TOTAL_BOOK_CHAPTERS,
  TOTAL_BOOK_PAGES,
  canGoToNextChapter,
  canGoToPreviousChapter,
  clampChapterIndex,
  computeNextBookNavigationState,
  getChapterProgressPercent,
  getSpreadPageNumbers,
  resolveMobileSwipeDirection,
} from './adventure-book-chapters';
import {
  AdventureBookLeftPage,
  AdventureBookMobilePage,
  AdventureBookRightPage,
} from './AdventureBookPages';
import {
  BookViewportKind,
  MagicalBookStage,
  getBookPoseForStage,
  getCameraTransformForStage,
  getNextMagicalBookStage,
  getStageCopy,
  getStageDurationMs,
} from './magical-book-timeline';

interface MagicalBookCtaProps {
  isAuthenticated: boolean;
  onPrimaryCta: () => void;
}

interface ActiveFlipState {
  fromIndex: number;
  toIndex: number;
  direction: PageFlipDirection;
  nonce: number;
}

function detectViewportKind(): BookViewportKind {
  if (typeof window === 'undefined') return 'desktop';
  if (window.innerWidth < 640) return 'mobile';
  if (window.innerWidth < 1024) return 'tablet';
  return 'desktop';
}

export function MagicalBookCta({
  isAuthenticated,
  onPrimaryCta,
}: MagicalBookCtaProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [stage, setStage] = useState<MagicalBookStage>('IDLE_READING');
  const [viewportKind, setViewportKind] = useState<BookViewportKind>(() =>
    detectViewportKind()
  );
  const [chapterIndex, setChapterIndex] = useState(0);
  const [flipState, setFlipState] = useState<ActiveFlipState | null>(null);

  const flipNonceRef = useRef(0);
  const flipFallbackTimerRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const clearFlipTimer = useCallback(() => {
    if (flipFallbackTimerRef.current !== null) {
      window.clearTimeout(flipFallbackTimerRef.current);
      flipFallbackTimerRef.current = null;
    }
  }, []);

  // Track responsive breakpoint cleanly with cleanup
  useEffect(() => {
    const updateViewport = () => setViewportKind(detectViewportKind());
    updateViewport();
    window.addEventListener('resize', updateViewport, { passive: true });
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  // Cleanup any safety timer on unmount
  useEffect(() => () => clearFlipTimer(), [clearFlipTimer]);

  // Orchestrated 7-state cinematic timeline (NEVER auto-closes while in BOOK_INTERACTIVE!)
  useEffect(() => {
    const duration = getStageDurationMs(stage, prefersReducedMotion);
    if (duration === null) return;

    const timer = window.setTimeout(() => {
      setStage((prev) => getNextMagicalBookStage(prev));
    }, duration);

    return () => window.clearTimeout(timer);
  }, [stage, prefersReducedMotion]);

  const commitFlipCompletion = useCallback(
    (expectedNonce: number, targetIndex: number) => {
      clearFlipTimer();
      setFlipState((current) => {
        if (!current || current.nonce !== expectedNonce) return current;
        return null;
      });
      setChapterIndex(clampChapterIndex(targetIndex));
    },
    [clearFlipTimer]
  );

  const triggerChapterFlip = useCallback(
    (direction: PageFlipDirection) => {
      if (stage !== 'BOOK_INTERACTIVE') return;

      const nextNav = computeNextBookNavigationState(
        chapterIndex,
        direction,
        flipState !== null
      );
      if (!nextNav) return;

      // Mobile uses dedicated single-page AnimatePresence 3D card turn
      if (viewportKind === 'mobile' || prefersReducedMotion) {
        setChapterIndex(nextNav.toIndex);
        return;
      }

      flipNonceRef.current += 1;
      const nonce = flipNonceRef.current;

      setFlipState({
        fromIndex: nextNav.fromIndex,
        toIndex: nextNav.toIndex,
        direction: nextNav.direction,
        nonce,
      });

      // Fallback guard so state can never lock if background tab throttles animation frames
      clearFlipTimer();
      flipFallbackTimerRef.current = window.setTimeout(() => {
        commitFlipCompletion(nonce, nextNav.toIndex);
      }, 850);
    },
    [
      chapterIndex,
      clearFlipTimer,
      commitFlipCompletion,
      flipState,
      prefersReducedMotion,
      stage,
      viewportKind,
    ]
  );

  const jumpToChapter = useCallback(
    (targetIndex: number) => {
      if (stage !== 'BOOK_INTERACTIVE' || flipState !== null) return;
      const clamped = clampChapterIndex(targetIndex);
      if (clamped === chapterIndex) return;

      if (viewportKind === 'mobile' || prefersReducedMotion) {
        setChapterIndex(clamped);
        return;
      }

      const direction: PageFlipDirection = clamped > chapterIndex ? 'next' : 'prev';
      flipNonceRef.current += 1;
      const nonce = flipNonceRef.current;

      setFlipState({
        fromIndex: chapterIndex,
        toIndex: clamped,
        direction,
        nonce,
      });

      clearFlipTimer();
      flipFallbackTimerRef.current = window.setTimeout(() => {
        commitFlipCompletion(nonce, clamped);
      }, 850);
    },
    [
      chapterIndex,
      clearFlipTimer,
      commitFlipCompletion,
      flipState,
      prefersReducedMotion,
      stage,
      viewportKind,
    ]
  );

  const handleOpenBook = useCallback(() => {
    clearFlipTimer();
    setFlipState(null);
    setChapterIndex(0);
    setStage('OPEN_BOOK');
  }, [clearFlipTimer]);

  const handleCloseBook = useCallback(() => {
    if (stage !== 'BOOK_INTERACTIVE' && stage !== 'CAMERA_ZOOM_IN') return;
    clearFlipTimer();
    setFlipState(null);
    setStage('CAMERA_ZOOM_OUT');
  }, [clearFlipTimer, stage]);

  // Keyboard navigation while reading (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    if (stage !== 'BOOK_INTERACTIVE') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Never hijack Escape or arrow keys when an overlay dialog (e.g. AuthModal) is open!
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerChapterFlip('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerChapterFlip('prev');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseBook();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, triggerChapterFlip, handleCloseBook]);

  const activeChapter = ADVENTURE_BOOK_CHAPTERS[chapterIndex];
  const pose = getBookPoseForStage(stage);
  const camera = getCameraTransformForStage(
    stage,
    viewportKind,
    prefersReducedMotion
  );
  const stageCopy = getStageCopy(stage);

  const isInteractiveReading = stage === 'BOOK_INTERACTIVE';
  const isZoomed = stage === 'CAMERA_ZOOM_IN' || stage === 'BOOK_INTERACTIVE';
  const isTransitioning =
    stage === 'OPEN_BOOK' ||
    stage === 'CAMERA_ZOOM_IN' ||
    stage === 'CAMERA_ZOOM_OUT' ||
    stage === 'CLOSE_BOOK';
  const isFlipping = flipState !== null;

  const canPrev = canGoToPreviousChapter(chapterIndex);
  const canNext = canGoToNextChapter(chapterIndex);
  const { leftPage, rightPage } = getSpreadPageNumbers(chapterIndex);
  const progressPercent = getChapterProgressPercent(chapterIndex);

  // Underlying static pages during a 3D flip
  const baseLeftChapterIndex =
    flipState && flipState.direction === 'prev'
      ? flipState.toIndex
      : chapterIndex;
  const baseRightChapterIndex =
    flipState && flipState.direction === 'next'
      ? flipState.toIndex
      : chapterIndex;

  // Keep closed book centered in front of Rara; open spread centered across spine
  const bookCenterShiftX = pose.isSpreadRevealed ? '0%' : '-25%';

  // Smooth percentage-anchored paw choreography so paws ALWAYS grip the book top edge
  const leftPawAnimate =
    pose.pawPose === 'opening' || pose.pawPose === 'holding'
      ? { left: '22%', y: -2, rotate: -10, opacity: 1 }
      : pose.pawPose === 'waving'
      ? { left: '58%', y: 10, rotate: 0, opacity: 0 }
      : { left: '57%', y: -2, rotate: -4, opacity: 1 };

  const rightPawAnimate =
    pose.pawPose === 'opening' || pose.pawPose === 'holding'
      ? { left: '70%', y: -2, rotate: 10, opacity: 1 }
      : pose.pawPose === 'waving'
      ? { left: '82%', y: 10, rotate: 0, opacity: 0 }
      : { left: '83%', y: -2, rotate: 4, opacity: 1 };

  // Mobile touch/pointer swipe handlers
  const handleMobilePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMobilePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;

    const swipeDir = resolveMobileSwipeDirection(dx, dy);
    if (swipeDir) {
      triggerChapterFlip(swipeDir);
    }
  };

  return (
    <div
      data-testid="magical-book-cta"
      data-stage={stage}
      data-chapter={activeChapter.chapterNumber}
      data-flipping={isFlipping ? 'true' : 'false'}
      className="relative overflow-hidden rounded-[2rem] bg-[#263B35] dark:bg-[#132220] px-5 pt-8 pb-10 sm:px-8 sm:pt-12 sm:pb-14 lg:px-12 lg:py-14 text-[#F7F0E4] min-h-[560px] sm:min-h-[600px] lg:min-h-[640px] flex flex-col justify-center"
    >
      {/* COZY FOREST ATMOSPHERE (Warm lantern glow, drifting leaves, swaying grass — ZERO sparkles/stars) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 right-[14%] w-80 h-80 rounded-full bg-radial from-[#E9B98F]/20 via-[#E9B98F]/6 to-transparent" />
        <div className="absolute -bottom-24 left-[8%] w-72 h-72 rounded-full bg-radial from-[#78977A]/22 via-transparent to-transparent" />

        <svg
          className="hidden sm:block absolute top-10 left-[44%] w-7 h-7 text-[#78977A]/45 animate-hp-leaf"
          viewBox="0 0 36 36"
          fill="none"
        >
          <path
            d="M7 28C9 15 18 8 29 7C28 19 21 27 8 29L7 28Z"
            fill="currentColor"
          />
        </svg>
        <svg
          className="hidden lg:block absolute top-14 right-[8%] w-6 h-6 text-[#96B898]/35 animate-hp-float-delayed"
          viewBox="0 0 36 36"
          fill="none"
        >
          <path
            d="M29 28C27 15 18 8 7 7C8 19 15 27 28 29L29 28Z"
            fill="currentColor"
          />
        </svg>

        <svg
          className="absolute bottom-0 left-0 w-full h-24 sm:h-28 text-[#1D302B] dark:text-[#0E1A18]"
          viewBox="0 0 1440 112"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 72 C240 42, 510 92, 810 62 C1080 36, 1280 58, 1440 76 L1440 112 L0 112 Z"
            fill="currentColor"
          />
        </svg>
        <svg
          className="absolute bottom-2 left-6 w-20 h-14 text-[#436455]/55 animate-grass-sway-1"
          viewBox="0 0 80 56"
          fill="none"
        >
          <path d="M18 56 Q12 30 6 22 Q16 32 22 54 Z" fill="currentColor" />
          <path d="M30 56 Q31 28 38 18 Q36 36 36 56 Z" fill="currentColor" />
        </svg>
        <svg
          className="absolute bottom-2 right-8 w-20 h-14 text-[#436455]/55 animate-grass-sway-2"
          viewBox="0 0 80 56"
          fill="none"
        >
          <path d="M62 56 Q68 30 74 22 Q64 32 58 54 Z" fill="currentColor" />
          <path d="M48 56 Q47 30 40 20 Q42 36 42 56 Z" fill="currentColor" />
        </svg>
      </div>

      {/* TOP INTERACTIVE READING HEADER (Desktop & Tablet when BOOK_INTERACTIVE) */}
      <AnimatePresence>
        {isInteractiveReading && viewportKind !== 'mobile' && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            data-testid="book-reading-header"
            className="hidden sm:flex absolute top-4 inset-x-6 lg:inset-x-10 z-40 items-center justify-between gap-4"
          >
            {/* Clean unboxed chapter & page indicator */}
            <div className="flex items-center gap-2 text-xs sm:text-sm text-[#F7F0E4]/90 min-w-0">
              <span className="font-bold text-[#E9B98F] whitespace-nowrap">
                Rara&apos;s Adventure Book
              </span>
              <span aria-hidden="true" className="text-[#F7F0E4]/35">
                ·
              </span>
              <span
                data-testid="book-chapter-indicator"
                className="font-semibold truncate"
              >
                {activeChapter.chapterLabel} — {activeChapter.title}
              </span>
              <span aria-hidden="true" className="text-[#F7F0E4]/35">
                ·
              </span>
              <span
                data-testid="book-page-indicator"
                className="text-xs text-[#F7F0E4]/75 tabular-nums whitespace-nowrap"
              >
                Hal. {leftPage}–{rightPage} / {TOTAL_BOOK_PAGES}
              </span>
            </div>

            {/* Interactive chapter step selector + reading progress bar */}
            <div className="flex items-center gap-3 shrink-0">
              <div
                role="tablist"
                aria-label="Pilih bab buku Rara"
                className="flex items-center gap-1"
              >
                {ADVENTURE_BOOK_CHAPTERS.map((ch, idx) => {
                  const isCurrent = idx === chapterIndex;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Buka ${ch.chapterLabel}: ${ch.title}`}
                      disabled={isFlipping}
                      onClick={() => jumpToChapter(idx)}
                      className={`h-7 min-w-[28px] px-1.5 rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F] ${
                        isCurrent
                          ? 'bg-[#E9B98F] text-[#1A2824]'
                          : idx < chapterIndex
                          ? 'bg-[#78977A]/40 text-[#F7F0E4] hover:bg-[#78977A]/60'
                          : 'bg-[#1A2B26]/70 text-[#F7F0E4]/70 hover:bg-[#1A2B26]'
                      }`}
                    >
                      0{ch.chapterNumber}
                    </button>
                  );
                })}
              </div>

              <div className="hidden lg:flex items-center gap-2">
                <div
                  aria-label={`Progres membaca ${progressPercent} persen`}
                  className="w-20 h-1.5 rounded-full bg-[#F7F0E4]/15 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-[#E9B98F] transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <span
                  data-testid="book-progress-percent"
                  className="text-[11px] font-bold text-[#E9B98F] tabular-nums w-8 text-right"
                >
                  {progressPercent}%
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MOBILE DEDICATED SINGLE-PAGE INTERACTIVE READER (< 640px when BOOK_INTERACTIVE) */}
      {isInteractiveReading && viewportKind === 'mobile' ? (
        <div
          data-testid="book-mobile-reader"
          className="relative z-30 w-full space-y-4 py-1"
        >
          {/* Mobile top bar: Chapter indicator + close button */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#E9B98F]">
                Rara&apos;s Adventure Book
              </p>
              <p
                data-testid="book-chapter-indicator"
                className="text-xs font-semibold text-[#F7F0E4] truncate"
              >
                {activeChapter.chapterLabel} dari 0{TOTAL_BOOK_CHAPTERS} ·{' '}
                {activeChapter.title}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseBook}
              data-testid="magical-book-close-btn"
              aria-label="Tutup Buku"
              className="min-h-[40px] px-3 py-2 rounded-xl bg-[#1A2B26]/90 border border-[#F7F0E4]/20 text-[#F7F0E4] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Tutup</span>
            </button>
          </div>

          {/* Reading progress bar */}
          <div className="flex items-center gap-2.5">
            <div className="flex-1 h-1.5 rounded-full bg-[#F7F0E4]/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#E9B98F] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span
              data-testid="book-progress-percent"
              className="text-[11px] font-bold text-[#E9B98F] tabular-nums"
            >
              {progressPercent}%
            </span>
          </div>

          {/* Swipeable 3D single-page card */}
          <div
            onPointerDown={handleMobilePointerDown}
            onPointerUp={handleMobilePointerUp}
            style={{ perspective: '1200px' }}
            className="w-full touch-pan-y"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeChapter.id}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, rotateY: -18, x: 16 }
                }
                animate={{ opacity: 1, rotateY: 0, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, rotateY: 18, x: -16 }
                }
                transition={{
                  duration: prefersReducedMotion ? 0.14 : 0.34,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <AdventureBookMobilePage
                  chapter={activeChapter}
                  chapterIndex={chapterIndex}
                  isAuthenticated={isAuthenticated}
                  onPrimaryCta={onPrimaryCta}
                  prefersReducedMotion={prefersReducedMotion}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Mobile generous >=44px prev/next controls */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => triggerChapterFlip('prev')}
              data-testid="book-nav-prev"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1A2B26]/90 border border-[#F7F0E4]/20 text-[#F7F0E4] font-semibold text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              disabled={!canNext}
              onClick={() => triggerChapterFlip('next')}
              data-testid="book-nav-next"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E9B98F] text-[#1A2824] font-extrabold text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <span>Selanjutnya</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          <p className="text-center text-[11px] text-[#F7F0E4]/65">
            Geser kiri/kanan atau tekan tombol untuk membalik bab
          </p>
        </div>
      ) : (
        /* MAIN CINEMATIC STAGE GRID (Desktop, Tablet & Mobile Closed/Intro/Ready States) */
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
          {/* LEFT COLUMN (5 cols): Editorial Copy & Controls */}
          <motion.div
            animate={{
              opacity: isZoomed ? 0 : 1,
              x: isZoomed ? -24 : 0,
            }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className={`lg:col-span-5 space-y-4 text-center lg:text-left ${
              isZoomed ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            <p className="text-xs sm:text-sm font-semibold text-[#E9B98F]">
              Rara&apos;s Adventure Book · 6 Bab Interaktif
            </p>

            <AnimatePresence mode="wait">
              <motion.div
                key={
                  stage === 'IDLE_READING'
                    ? 'idle-copy'
                    : stage === 'CTA_READY'
                    ? 'ready-copy'
                    : 'transition-copy'
                }
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.28 }}
                className="space-y-3"
              >
                <h2
                  data-testid="magical-book-heading"
                  className="text-balance text-3xl sm:text-4xl lg:text-[2.5rem] font-extrabold tracking-[-0.025em] leading-[1.12] text-[#F7F0E4]"
                >
                  {stageCopy.heading}
                </h2>
                <p
                  data-testid="magical-book-description"
                  className="text-sm sm:text-base text-[#F7F0E4]/85 leading-relaxed max-w-[40ch] mx-auto lg:mx-0"
                >
                  {stageCopy.description}
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Primary CTA (Always clickable) + Open/Replay Book Trigger */}
            <div className="pt-3 flex flex-col sm:flex-row flex-wrap items-center justify-center lg:justify-start gap-3">
              <MagneticButton
                type="button"
                onClick={onPrimaryCta}
                data-testid="final-cta-button"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl bg-[#E9B98F] hover:bg-[#DFAA7B] text-[#1A2824] font-extrabold text-sm sm:text-base cursor-pointer whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7F0E4] focus-visible:ring-offset-2 focus-visible:ring-offset-[#263B35]"
              >
                <span>
                  {isAuthenticated
                    ? 'Lanjut ke Dashboard'
                    : 'Mulai Belajar Bersama Rara'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </MagneticButton>

              <button
                type="button"
                disabled={isTransitioning}
                onClick={handleOpenBook}
                data-testid="magical-book-open-btn"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl border border-[#F7F0E4]/22 bg-[#1D302B]/75 hover:bg-[#1A2B26] text-[#F7F0E4] font-semibold text-sm cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F]"
              >
                {stage === 'CTA_READY' ? (
                  <>
                    <RotateCcw className="w-4 h-4 text-[#E9B98F] shrink-0" />
                    <span>Baca Buku Lagi</span>
                  </>
                ) : (
                  <>
                    <BookOpen className="w-4 h-4 text-[#E9B98F] shrink-0" />
                    <span>Buka Buku Rara</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>

          {/* RIGHT COLUMN (7 cols): RARA + TRUE 3D MULTI-CHAPTER STORYBOOK CAMERA RIG */}
          <div className="lg:col-span-7 relative flex flex-col items-center justify-center">
            <motion.div
              data-testid="magical-book-camera"
              animate={{
                scale: camera.scale,
                x: `${camera.xPercent}%`,
                y: `${camera.yPercent}%`,
              }}
              transition={{
                duration: prefersReducedMotion ? 0.16 : 0.82,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ transformOrigin: '50% 62%' }}
              className="relative w-full max-w-[580px] flex flex-col items-center will-change-transform"
            >
              {/* Rara Speech Bubble (tucked gently out of the way when zoomed into book) */}
              <motion.div
                animate={{
                  opacity: isZoomed ? 0 : 1,
                  y: isZoomed ? -8 : 0,
                }}
                transition={{ duration: 0.25 }}
                className="relative z-20 mb-2 min-h-[44px] flex items-center justify-center"
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={stageCopy.raraBubble}
                    initial={
                      prefersReducedMotion
                        ? false
                        : { opacity: 0, y: 6, scale: 0.96 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? undefined
                        : { opacity: 0, y: -4, scale: 0.97 }
                    }
                    transition={{ duration: 0.22 }}
                    data-testid="magical-book-rara-bubble"
                    className="relative rounded-2xl bg-[#FAF4E6] text-[#263B35] border border-[#D8B995] px-4 py-2 text-xs sm:text-sm font-semibold shadow-sm text-center"
                  >
                    &ldquo;{stageCopy.raraBubble}&rdquo;
                    <div
                      aria-hidden="true"
                      className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#FAF4E6] border-b border-r border-[#D8B995] rotate-45"
                    />
                  </motion.div>
                </AnimatePresence>
              </motion.div>

              {/* RARA CHARACTER (Authentic Mascot Sitting Behind Her Storybook) */}
              <motion.div
                animate={{
                  y: prefersReducedMotion ? 0 : pose.raraLiftY,
                  opacity: isZoomed ? 0.22 : 1,
                }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 -mb-12 sm:-mb-14 pointer-events-none"
              >
                <CapybaraMascot
                  expression={
                    isInteractiveReading
                      ? activeChapter.raraExpression
                      : pose.raraExpression
                  }
                  animation={prefersReducedMotion ? 'none' : pose.raraAnimation}
                  size="xl"
                  interactive={false}
                  equippedAccessories={[]}
                />
              </motion.div>

              {/* TRUE 3D CSS STORYBOOK RIG (Hardcover + Left/Right Interactive Pages + Physical 3D Turning Sheet) */}
              <div
                className="relative z-20 w-[308px] sm:w-[490px] lg:w-[580px] h-[214px] sm:h-[336px] lg:h-[386px] flex items-center justify-center"
                style={{ perspective: '1600px' }}
              >
                {/* Soft reading-desk shadow beneath book */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 w-[82%] h-9 rounded-full bg-[#131F1B]/55 blur-md"
                />

                {/* Book Transform Container */}
                <motion.div
                  data-testid="magical-book-object"
                  animate={{
                    x: bookCenterShiftX,
                    rotateX: prefersReducedMotion ? 0 : pose.bookRotateX,
                  }}
                  transition={{
                    duration: prefersReducedMotion ? 0.16 : 0.85,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{ transformStyle: 'preserve-3d' }}
                  className="relative w-full h-full rounded-2xl"
                >
                  {/* ==========================================================
                      MODE A: INTERACTIVE 2-PAGE SPREAD WITH REAL 3D PAGE FLIP
                      (Active during BOOK_INTERACTIVE on Tablet & Desktop)
                     ========================================================== */}
                  {isInteractiveReading ? (
                    <div
                      data-testid="adventure-book-spread"
                      className="relative w-full h-full"
                      style={{ transformStyle: 'preserve-3d' }}
                    >
                      {/* LEFT HARDCOVER FRAME + CLICKABLE LEFT PAGE (PREVIOUS) */}
                      <div className="absolute top-0 left-0 w-1/2 h-full rounded-l-2xl bg-[#6B4229] p-[5px] pr-0 shadow-[-6px_10px_22px_rgba(12,22,19,0.44)]">
                        <div className="relative w-full h-full rounded-l-xl border border-[#D8C4A0] border-r-0 overflow-hidden shadow-[-3px_0_0_#EAE0CA,-5px_0_0_#D8C8AE]">
                          <button
                            type="button"
                            disabled={!canPrev || isFlipping}
                            onClick={() => triggerChapterFlip('prev')}
                            data-testid="book-page-left-btn"
                            aria-label={
                              canPrev
                                ? `Balik ke halaman sebelumnya (${ADVENTURE_BOOK_CHAPTERS[chapterIndex - 1].chapterLabel})`
                                : 'Halaman pertama buku'
                            }
                            className={`w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E9B98F] ${
                              canPrev && !isFlipping
                                ? 'cursor-pointer'
                                : 'cursor-default'
                            }`}
                          >
                            <AdventureBookLeftPage
                              chapter={
                                ADVENTURE_BOOK_CHAPTERS[baseLeftChapterIndex]
                              }
                              chapterIndex={baseLeftChapterIndex}
                              prefersReducedMotion={prefersReducedMotion}
                              showPageTurnHint
                              canGoPrev={canPrev}
                            />
                          </button>
                        </div>
                      </div>

                      {/* RIGHT HARDCOVER FRAME + CLICKABLE RIGHT PAGE (NEXT) */}
                      <div className="absolute top-0 left-1/2 w-1/2 h-full rounded-r-2xl bg-[#6B4229] p-[5px] pl-0 shadow-[6px_10px_22px_rgba(12,22,19,0.44)]">
                        <div className="relative w-full h-full rounded-r-xl border border-[#D8C4A0] border-l-0 overflow-hidden shadow-[3px_0_0_#EAE0CA,5px_0_0_#D8C8AE]">
                          {canNext &&
                          !ADVENTURE_BOOK_CHAPTERS[baseRightChapterIndex]
                            .hasFinalCta ? (
                            <button
                              type="button"
                              disabled={isFlipping}
                              onClick={() => triggerChapterFlip('next')}
                              data-testid="book-page-right-btn"
                              aria-label={`Balik ke halaman berikutnya (${ADVENTURE_BOOK_CHAPTERS[chapterIndex + 1].chapterLabel})`}
                              className={`w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E9B98F] ${
                                !isFlipping ? 'cursor-pointer' : 'cursor-default'
                              }`}
                            >
                              <AdventureBookRightPage
                                chapter={
                                  ADVENTURE_BOOK_CHAPTERS[baseRightChapterIndex]
                                }
                                chapterIndex={baseRightChapterIndex}
                                isAuthenticated={isAuthenticated}
                                onPrimaryCta={onPrimaryCta}
                                showPageTurnHint
                                canGoNext={canNext}
                              />
                            </button>
                          ) : (
                            /* Chapter 6 has the real interactive CTA button inside — never nest <button> inside <button> */
                            <div
                              data-testid="book-page-right-final"
                              className="w-full h-full"
                            >
                              <AdventureBookRightPage
                                chapter={
                                  ADVENTURE_BOOK_CHAPTERS[baseRightChapterIndex]
                                }
                                chapterIndex={baseRightChapterIndex}
                                isAuthenticated={isAuthenticated}
                                onPrimaryCta={onPrimaryCta}
                                showPageTurnHint
                                canGoNext={false}
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* DYNAMIC SPINE FOLD SHADOW CAST DURING 3D PAGE FLIP */}
                      {flipState && (
                        <motion.div
                          aria-hidden="true"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: [0, 0.34, 0] }}
                          transition={{
                            duration: prefersReducedMotion ? 0.12 : 0.64,
                            ease: 'easeInOut',
                          }}
                          className={`pointer-events-none absolute top-[5px] bottom-[5px] z-20 ${
                            flipState.direction === 'next'
                              ? 'left-1/2 w-[calc(50%-5px)] bg-gradient-to-r from-[#26170E]/55 via-[#26170E]/15 to-transparent'
                              : 'left-[5px] w-[calc(50%-5px)] bg-gradient-to-l from-[#26170E]/55 via-[#26170E]/15 to-transparent'
                          }`}
                        />
                      )}

                      {/* PHYSICAL 3D TURNING PAGE LEAF (Rotates 0deg -> -180deg for Next, -180deg -> 0deg for Prev!) */}
                      {flipState && (
                        <motion.div
                          key={`${flipState.fromIndex}-${flipState.toIndex}-${flipState.direction}-${flipState.nonce}`}
                          data-testid="book-3d-flip-leaf"
                          initial={{
                            rotateY: flipState.direction === 'next' ? 0 : -180,
                            rotateZ: 0,
                          }}
                          animate={{
                            rotateY: flipState.direction === 'next' ? -180 : 0,
                            rotateZ:
                              flipState.direction === 'next'
                                ? [0, -1.1, 0]
                                : [0, 1.1, 0],
                          }}
                          transition={{
                            duration: prefersReducedMotion ? 0.12 : 0.72,
                            ease: [0.32, 0.72, 0.24, 1],
                          }}
                          onAnimationComplete={() =>
                            commitFlipCompletion(
                              flipState.nonce,
                              flipState.toIndex
                            )
                          }
                          style={{
                            transformOrigin: 'left center',
                            transformStyle: 'preserve-3d',
                          }}
                          className="pointer-events-none absolute top-[5px] bottom-[5px] left-1/2 w-[calc(50%-5px)] z-30 will-change-transform"
                        >
                          {/* FRONT FACE OF TURNING SHEET (Right side page) */}
                          <div
                            style={{ backfaceVisibility: 'hidden' }}
                            className="absolute inset-0 rounded-r-xl overflow-hidden border border-[#D8C4A0] border-l-0 shadow-[6px_0_18px_rgba(24,15,8,0.28)]"
                          >
                            <AdventureBookRightPage
                              chapter={
                                ADVENTURE_BOOK_CHAPTERS[
                                  flipState.direction === 'next'
                                    ? flipState.fromIndex
                                    : flipState.toIndex
                                ]
                              }
                              chapterIndex={
                                flipState.direction === 'next'
                                  ? flipState.fromIndex
                                  : flipState.toIndex
                              }
                              isAuthenticated={isAuthenticated}
                              onPrimaryCta={onPrimaryCta}
                            />
                            {/* Soft paper curl shading gradient on front face */}
                            <motion.div
                              aria-hidden="true"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: [0, 0.26, 0.08] }}
                              transition={{ duration: 0.64 }}
                              className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#3D2514]/25 via-transparent to-[#3D2514]/20"
                            />
                          </div>

                          {/* BACK FACE OF TURNING SHEET (Left side page, rotated 180deg) */}
                          <div
                            style={{
                              backfaceVisibility: 'hidden',
                              transform: 'rotateY(180deg)',
                            }}
                            className="absolute inset-0 rounded-l-xl overflow-hidden border border-[#D8C4A0] border-r-0 shadow-[-6px_0_18px_rgba(24,15,8,0.28)]"
                          >
                            <AdventureBookLeftPage
                              chapter={
                                ADVENTURE_BOOK_CHAPTERS[
                                  flipState.direction === 'next'
                                    ? flipState.toIndex
                                    : flipState.fromIndex
                                ]
                              }
                              chapterIndex={
                                flipState.direction === 'next'
                                  ? flipState.toIndex
                                  : flipState.fromIndex
                              }
                              prefersReducedMotion={prefersReducedMotion}
                            />
                            {/* Soft paper curl shading gradient on back face */}
                            <motion.div
                              aria-hidden="true"
                              initial={{ opacity: 0.22 }}
                              animate={{ opacity: [0.22, 0.28, 0] }}
                              transition={{ duration: 0.64 }}
                              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#3D2514]/25 via-transparent to-[#3D2514]/15"
                            />
                          </div>
                        </motion.div>
                      )}
                    </div>
                  ) : (
                    /* ==========================================================
                       MODE B: 3D HARDCOVER OPENING & CLOSING RIG
                       (Active during IDLE_READING, OPEN_BOOK, CAMERA_ZOOM_IN,
                        CAMERA_ZOOM_OUT, CLOSE_BOOK, CTA_READY)
                       ========================================================== */
                    <div
                      role="button"
                      tabIndex={isTransitioning ? -1 : 0}
                      onClick={() => {
                        if (!isTransitioning) handleOpenBook();
                      }}
                      onKeyDown={(e) => {
                        if (
                          !isTransitioning &&
                          (e.key === 'Enter' || e.key === ' ')
                        ) {
                          e.preventDefault();
                          handleOpenBook();
                        }
                      }}
                      aria-label="Buka Rara's Adventure Book untuk membaca 6 bab cerita CodePath"
                      className="relative w-full h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F] rounded-2xl"
                      style={{ transformStyle: 'preserve-3d' }}
                    >
                      {/* BACK HARDCOVER + RIGHT PAGE STACK */}
                      <div
                        className="absolute top-0 left-1/2 w-1/2 h-full rounded-r-2xl bg-[#6B4229] p-[5px] pl-0 shadow-[6px_10px_22px_rgba(12,22,19,0.45)]"
                        style={{ transformStyle: 'preserve-3d' }}
                      >
                        <div className="relative w-full h-full rounded-r-xl border border-[#D8C4A0] border-l-0 overflow-hidden shadow-[3px_0_0_#EAE0CA,5px_0_0_#D8C8AE]">
                          <AdventureBookRightPage
                            chapter={activeChapter}
                            chapterIndex={chapterIndex}
                            isAuthenticated={isAuthenticated}
                            onPrimaryCta={onPrimaryCta}
                          />
                        </div>
                      </div>

                      {/* INNER TURNING PARCHMENT LEAF (Reveals Chapter Left Page on Back!) */}
                      <motion.div
                        aria-hidden={!pose.isSpreadRevealed}
                        animate={{
                          rotateY: pose.turnPageRotateY,
                        }}
                        transition={{
                          duration: prefersReducedMotion ? 0.14 : 0.8,
                          delay:
                            prefersReducedMotion
                              ? 0
                              : stage === 'OPEN_BOOK'
                              ? 0.16
                              : 0,
                          ease: [0.25, 0.85, 0.32, 1],
                        }}
                        style={{
                          transformOrigin: 'left center',
                          transformStyle: 'preserve-3d',
                        }}
                        className="pointer-events-none absolute top-[5px] bottom-[5px] left-1/2 w-[calc(50%-5px)] z-10"
                      >
                        {/* Front parchment sheet */}
                        <div
                          style={{ backfaceVisibility: 'hidden' }}
                          className="absolute inset-0 rounded-r-xl bg-[#F5EAD2] border border-[#DEC9A6] border-l-0 shadow-xs"
                        >
                          <div className="h-full w-full p-5 flex flex-col justify-center gap-2.5 opacity-40">
                            <div className="h-1.5 w-3/4 rounded-full bg-[#C7B08D]" />
                            <div className="h-1.5 w-1/2 rounded-full bg-[#C7B08D]" />
                            <div className="h-1.5 w-2/3 rounded-full bg-[#C7B08D]" />
                          </div>
                        </div>

                        {/* Back face: Left page of the active chapter */}
                        <div
                          style={{
                            backfaceVisibility: 'hidden',
                            transform: 'rotateY(180deg)',
                          }}
                          className="absolute inset-0 rounded-l-xl border border-[#D8C4A0] border-r-0 overflow-hidden shadow-[-3px_0_0_#EAE0CA]"
                        >
                          <AdventureBookLeftPage
                            chapter={activeChapter}
                            chapterIndex={chapterIndex}
                            prefersReducedMotion={prefersReducedMotion}
                          />
                        </div>
                      </motion.div>

                      {/* FRONT HARDCOVER HINGE LEAF */}
                      <motion.div
                        data-testid="magical-book-front-cover"
                        animate={{
                          rotateY: pose.coverRotateY,
                        }}
                        transition={{
                          duration: prefersReducedMotion ? 0.16 : 0.88,
                          delay:
                            prefersReducedMotion
                              ? 0
                              : stage === 'CLOSE_BOOK'
                              ? 0.14
                              : 0,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        style={{
                          transformOrigin: 'left center',
                          transformStyle: 'preserve-3d',
                        }}
                        className="absolute top-0 left-1/2 w-1/2 h-full z-20"
                      >
                        {/* OUTER FRONT HARDCOVER */}
                        <div
                          style={{ backfaceVisibility: 'hidden' }}
                          className="absolute inset-0 rounded-r-2xl bg-gradient-to-br from-[#A56A43] via-[#8F5835] to-[#744427] border border-[#D4A77D]/45 shadow-[4px_8px_20px_rgba(10,18,15,0.45)] overflow-hidden"
                        >
                          {/* Cloth book spine groove */}
                          <div
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-3.5 sm:w-4 bg-[#5E361E]/75 border-r border-[#D8B995]/25"
                          />
                          {/* Stitched cover frame */}
                          <div className="h-full w-full p-3 pl-5 sm:p-4 sm:pl-6 flex flex-col items-center justify-between text-center">
                            <div className="w-full h-full rounded-lg border border-[#E9B98F]/40 px-2.5 py-3.5 sm:py-5 flex flex-col items-center justify-between">
                              <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-[#F5DFC2]/80">
                                CodePath · 6 Bab
                              </span>

                              {/* Botanical sprout medallion */}
                              <svg
                                aria-hidden="true"
                                className="w-12 h-12 sm:w-16 sm:h-16"
                                viewBox="0 0 64 64"
                                fill="none"
                              >
                                <circle
                                  cx="32"
                                  cy="32"
                                  r="24"
                                  fill="#6A3E24"
                                  stroke="#E9B98F"
                                  strokeWidth="1.8"
                                />
                                <circle
                                  cx="32"
                                  cy="32"
                                  r="18"
                                  stroke="#E9B98F"
                                  strokeOpacity="0.45"
                                  strokeDasharray="3 3"
                                />
                                <path
                                  d="M32 42 L32 24"
                                  stroke="#E9B98F"
                                  strokeWidth="2.4"
                                  strokeLinecap="round"
                                />
                                <path
                                  d="M32 27 C23 19 18 24 22 30 C25 33 30 29 32 27 Z"
                                  fill="#8AB07D"
                                  stroke="#301E16"
                                  strokeWidth="1.6"
                                />
                                <path
                                  d="M32 27 C41 19 46 24 42 30 C39 33 34 29 32 27 Z"
                                  fill="#8AB07D"
                                  stroke="#301E16"
                                  strokeWidth="1.6"
                                />
                              </svg>

                              <div className="space-y-0.5">
                                <p className="text-xs sm:text-sm font-extrabold text-[#FAF3E3] leading-tight">
                                  Rara&apos;s Adventure Book
                                </p>
                                <p className="text-[9px] sm:text-[10px] text-[#E9B98F]/85">
                                  Klik untuk Membuka
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* INNER FRONT HARDCOVER BACKING */}
                        <div
                          style={{
                            backfaceVisibility: 'hidden',
                            transform: 'rotateY(180deg)',
                          }}
                          className="absolute inset-0 rounded-l-2xl bg-[#6B4229] p-[5px] pr-0 shadow-[-6px_10px_22px_rgba(12,22,19,0.42)]"
                        >
                          <div className="w-full h-full rounded-l-xl bg-[#EFE4CC] border border-[#D8C4A0] border-r-0" />
                        </div>
                      </motion.div>
                    </div>
                  )}

                  {/* RARA'S PAWS GUIDING THE BOOK COVER OPEN & SHUT */}
                  <motion.div
                    aria-hidden="true"
                    animate={leftPawAnimate}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-none absolute -top-2.5 z-40 w-8 h-6 sm:w-9 sm:h-7 rounded-full bg-[#C68B59] border-[2.4px] border-[#301E16] shadow-xs"
                  />
                  <motion.div
                    aria-hidden="true"
                    animate={rightPawAnimate}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-none absolute -top-2.5 z-40 w-8 h-6 sm:w-9 sm:h-7 rounded-full bg-[#C68B59] border-[2.4px] border-[#301E16] shadow-xs"
                  />
                </motion.div>
              </div>
            </motion.div>
          </div>
        </div>
      )}

      {/* BOTTOM INTERACTIVE CONTROLS BAR (Desktop & Tablet during BOOK_INTERACTIVE) */}
      <AnimatePresence>
        {isInteractiveReading && viewportKind !== 'mobile' && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 10 }}
            transition={{ duration: 0.26 }}
            data-testid="book-reading-footer"
            className="hidden sm:flex absolute bottom-4 inset-x-6 lg:inset-x-10 z-40 items-center justify-between gap-3"
          >
            {/* Previous / Next Navigation Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canPrev || isFlipping}
                onClick={() => triggerChapterFlip('prev')}
                data-testid="book-nav-prev"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#1A2B26]/90 hover:bg-[#14221E] border border-[#F7F0E4]/20 text-[#F7F0E4] font-semibold text-xs sm:text-sm cursor-pointer whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F]"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Sebelumnya</span>
              </button>

              <button
                type="button"
                disabled={!canNext || isFlipping}
                onClick={() => triggerChapterFlip('next')}
                data-testid="book-nav-next"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#E9B98F] hover:bg-[#DFAA7B] text-[#1A2824] font-extrabold text-xs sm:text-sm cursor-pointer whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7F0E4]"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Quiet interaction tip */}
            <p className="hidden lg:block text-xs text-[#F7F0E4]/70">
              Klik langsung halaman kiri atau kanan buku untuk membalik halaman
            </p>

            {/* Clear Close / Finish Reading Control (Book NEVER auto-closes!) */}
            <button
              type="button"
              onClick={handleCloseBook}
              data-testid="magical-book-close-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1A2B26]/90 hover:bg-[#14221E] border border-[#F7F0E4]/22 text-[#F7F0E4] font-semibold text-xs sm:text-sm cursor-pointer whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F]"
            >
              <X className="w-4 h-4 shrink-0 text-[#E9B98F]" />
              <span>
                {chapterIndex === TOTAL_BOOK_CHAPTERS - 1
                  ? 'Selesai Membaca'
                  : 'Tutup Buku'}
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
