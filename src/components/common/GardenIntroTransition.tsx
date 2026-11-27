import React, { useState, useEffect, useRef } from 'react';
import { CapybaraMascot } from './CapybaraMascot';
import { shouldPlayGardenIntro, INTRO_STORAGE_KEY } from './intro-utils';

interface GardenIntroTransitionProps {
  /** Optional callback fired when intro finishes and is removed from DOM */
  onComplete?: () => void;
  /** Force play override for previews/manual replay */
  forcePlay?: boolean;
}

export function GardenIntroTransition({
  onComplete,
  forcePlay = false,
}: GardenIntroTransitionProps) {
  // Check initial visibility condition
  const [isVisible, setIsVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;

    // Check query params for forced replay: ?intro=1 or ?intro=true
    const urlParams = new URLSearchParams(window.location.search);
    const hasForceParam =
      forcePlay ||
      urlParams.get('intro') === '1' ||
      urlParams.get('intro') === 'true';

    const prefersReduced =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const stored = window.sessionStorage.getItem(INTRO_STORAGE_KEY);

    return shouldPlayGardenIntro({
      storedValue: stored,
      prefersReducedMotion: prefersReduced,
      forceParam: hasForceParam,
    });
  });

  // Track play cycle to cleanly re-trigger timers on manual replay
  const [playKey, setPlayKey] = useState<number>(0);

  // Animation timeline phases:
  // 1. 'entering' (0ms - 220ms): Curtains slide from edges inward to close
  // 2. 'greeting' (220ms - 720ms): Center clearing displays Capybara waving & blinking
  // 3. 'parting'  (720ms - 1280ms): Curtains part outward left and right, revealing page
  // 4. 'fading'   (1280ms - 1440ms): Capybara and overlay fade out seamlessly
  // 5. 'done'     (1440ms+): Fully unmounted from DOM
  const [phase, setPhase] = useState<'entering' | 'greeting' | 'parting' | 'fading' | 'done'>('entering');

  const timerRefs = useRef<number[]>([]);

  const handleDismiss = () => {
    timerRefs.current.forEach((t) => window.clearTimeout(t));
    timerRefs.current = [];

    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore sessionStorage exceptions in strict private modes
    }

    setPhase('done');
    setIsVisible(false);
    if (onComplete) onComplete();
  };

  useEffect(() => {
    if (!isVisible) return;

    // Support keyboard escape for immediate skip
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // Sequence timing (target ~1.4s total):
    // 0ms: 'entering'
    const t1 = window.setTimeout(() => {
      setPhase('greeting');
    }, 200);

    const t2 = window.setTimeout(() => {
      setPhase('parting');
    }, 720);

    const t3 = window.setTimeout(() => {
      setPhase('fading');
    }, 1280);

    const t4 = window.setTimeout(() => {
      handleDismiss();
    }, 1440);

    timerRefs.current = [t1, t2, t3, t4];

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      timerRefs.current.forEach((t) => window.clearTimeout(t));
      timerRefs.current = [];
    };
  }, [isVisible, playKey]);

  // Global listener for manual replay event (e.g. from footer button or test suite)
  useEffect(() => {
    const handleReplayEvent = () => {
      setPhase('entering');
      setIsVisible(true);
      setPlayKey((k) => k + 1);
    };
    window.addEventListener('codepath:replay-intro', handleReplayEvent);
    return () => {
      window.removeEventListener('codepath:replay-intro', handleReplayEvent);
    };
  }, []);

  if (!isVisible || phase === 'done') {
    return null;
  }

  const isEntering = phase === 'entering';
  const isMeeting = phase === 'greeting';
  const isParting = phase === 'parting';
  const isFading = phase === 'fading';

  return (
    <div
      role="dialog"
      aria-label="Animasi Pembuka Capybara Garden"
      aria-modal="true"
      className={`fixed inset-0 z-[9999] overflow-hidden pointer-events-auto select-none transition-opacity duration-200 ease-out ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Dim backdrop / vignette */}
      <div className="absolute inset-0 bg-[#1A2824]/65 backdrop-blur-[2px]" />

      {/* =================================================================== */}
      {/* LEFT CURTAIN (Lush Botanical Forest & Cascading Grass Blades)       */}
      {/* =================================================================== */}
      <div
        className="absolute top-0 bottom-0 left-0 w-[57%] z-10 will-change-transform"
        style={{
          transform:
            isEntering
              ? 'translateX(0)'
              : isMeeting
              ? 'translateX(0)'
              : isParting || isFading
              ? 'translateX(-108%)'
              : 'translateX(-100%)',
          transition:
            isParting || isFading
              ? 'transform 580ms cubic-bezier(0.76, 0, 0.24, 1)'
              : 'transform 200ms cubic-bezier(0.2, 0.85, 0.3, 1)',
        }}
      >
        <div className="relative w-full h-full bg-gradient-to-r from-[#141F1C] via-[#1E312B] to-[#2B453D] shadow-2xl overflow-hidden border-r border-[#78977A]/30">
          {/* Subtle Warm Amber Morning Sunbeam */}
          <div className="absolute -top-32 -left-32 w-[420px] h-[420px] rounded-full bg-radial from-[#D8B995]/20 via-[#78977A]/10 to-transparent blur-3xl pointer-events-none" />

          {/* Top Hanging Vines & Ivy Leaves */}
          <svg
            className="absolute top-0 left-0 w-full h-36 text-[#5D7A5F] opacity-75 pointer-events-none"
            viewBox="0 0 500 150"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path d="M0 0 C60 50 120 70 180 30 C240 80 300 40 360 70 C420 30 460 60 500 20 L500 0 Z" />
            <path d="M30 0 C50 60 80 110 70 130 C60 110 40 60 30 0 Z" fill="#78977A" />
            <path d="M140 0 C160 50 190 90 180 110 C170 90 150 50 140 0 Z" fill="#84B06A" />
            <path d="M280 0 C300 70 330 120 320 140 C310 120 290 70 280 0 Z" fill="#78977A" />
            <path d="M410 0 C430 55 450 95 440 115 C430 95 415 55 410 0 Z" fill="#84B06A" />
          </svg>

          {/* Layer 1: Background Grass Blades (Deep Rich Forest Silhouettes) */}
          <svg
            className="absolute bottom-0 right-0 h-full w-[150%] max-w-none text-[#121B18] opacity-85 pointer-events-none"
            viewBox="0 0 500 800"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path d="M100 800 C130 650 160 420 170 190 C172 160 168 140 164 130 C160 160 145 400 115 800 Z" />
            <path d="M210 800 C235 620 270 380 300 150 C302 120 297 100 292 90 C290 120 260 370 220 800 Z" />
            <path d="M330 800 C360 590 400 340 435 70 C437 40 431 30 425 20 C423 50 385 330 340 800 Z" />
            <path d="M420 800 C450 630 480 410 495 210 C497 180 492 170 488 160 C485 190 460 400 425 800 Z" />
          </svg>

          {/* Layer 2: Midground Grass & Broad Sprout Leaves (Sage & Spring Green) */}
          <svg
            className="absolute bottom-0 right-0 h-full w-[135%] max-w-none text-[#4D6E61] opacity-90 pointer-events-none"
            viewBox="0 0 500 800"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path
              d="M160 800 C190 620 240 370 260 170 C262 140 256 120 250 110 C248 140 215 360 170 800 Z"
              className="origin-bottom animate-grass-sway-1"
            />
            <path
              d="M270 800 C300 580 355 310 385 100 C388 70 382 60 375 50 C373 80 335 300 280 800 Z"
              className="origin-bottom animate-grass-sway-2"
            />
            <path
              d="M340 800 C365 670 400 500 440 330 C455 270 470 220 475 200 C470 230 435 470 355 800 Z"
              fill="#5B7E70"
            />
            <path
              d="M430 370 C465 340 490 355 480 380 C470 405 440 395 430 370 Z"
              fill="#78977A"
            />
            <path
              d="M405 450 C445 425 470 440 460 465 C450 490 420 475 405 450 Z"
              fill="#84B06A"
            />
          </svg>

          {/* Layer 3: Organic Overlapping Edge Fringe (Warm Sage, Lime, Sand) */}
          <svg
            className="absolute -right-8 bottom-0 h-full w-56 text-[#78977A] drop-shadow-[6px_0_16px_rgba(0,0,0,0.45)] pointer-events-none"
            viewBox="0 0 160 800"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0 0 L85 0 C108 90 138 160 120 240 C105 320 148 400 130 480 C115 560 152 640 128 720 C115 770 95 800 85 800 L0 800 Z"
              fill="#21352F"
            />
            <path
              d="M95 180 C135 150 158 175 142 205 C126 235 102 205 95 180 Z"
              fill="#78977A"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
            <path
              d="M110 320 C148 298 168 328 146 354 C124 380 114 345 110 320 Z"
              fill="#84B06A"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
            <path
              d="M105 490 C142 468 165 498 146 526 C127 554 110 520 105 490 Z"
              fill="#78977A"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
            <path
              d="M106 650 C144 628 166 658 143 684 C120 710 111 675 106 650 Z"
              fill="#D8B995"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
          </svg>

          {/* Floating dew/pollen specks */}
          <div className="absolute top-1/4 right-14 w-2 h-2 rounded-full bg-[#F7F1E5]/75 blur-[0.5px] animate-pulse" />
          <div className="absolute top-1/2 right-24 w-1.5 h-1.5 rounded-full bg-[#D8B995]/80 animate-ping" />
          <div className="absolute bottom-1/3 right-10 w-2 h-2 rounded-full bg-[#84B06A]/75" />
        </div>
      </div>

      {/* =================================================================== */}
      {/* RIGHT CURTAIN (Matching Symmetrical Botanical Forest Panel)         */}
      {/* =================================================================== */}
      <div
        className="absolute top-0 bottom-0 right-0 w-[57%] z-10 will-change-transform"
        style={{
          transform:
            isEntering
              ? 'translateX(0)'
              : isMeeting
              ? 'translateX(0)'
              : isParting || isFading
              ? 'translateX(108%)'
              : 'translateX(100%)',
          transition:
            isParting || isFading
              ? 'transform 580ms cubic-bezier(0.76, 0, 0.24, 1)'
              : 'transform 200ms cubic-bezier(0.2, 0.85, 0.3, 1)',
        }}
      >
        <div className="relative w-full h-full bg-gradient-to-l from-[#141F1C] via-[#1E312B] to-[#2B453D] shadow-2xl overflow-hidden border-l border-[#78977A]/30">
          {/* Subtle Warm Amber Morning Sunbeam */}
          <div className="absolute -top-32 -right-32 w-[420px] h-[420px] rounded-full bg-radial from-[#D8B995]/20 via-[#78977A]/10 to-transparent blur-3xl pointer-events-none" />

          {/* Top Hanging Vines & Ivy Leaves */}
          <svg
            className="absolute top-0 right-0 w-full h-36 text-[#5D7A5F] opacity-75 pointer-events-none"
            viewBox="0 0 500 150"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path d="M500 0 C440 50 380 70 320 30 C260 80 200 40 140 70 C80 30 40 60 0 20 L0 0 Z" />
            <path d="M470 0 C450 60 420 110 430 130 C440 110 460 60 470 0 Z" fill="#78977A" />
            <path d="M360 0 C340 50 310 90 320 110 C330 90 350 50 360 0 Z" fill="#84B06A" />
            <path d="M220 0 C200 70 170 120 180 140 C190 120 210 70 220 0 Z" fill="#78977A" />
            <path d="M90 0 C70 55 50 95 60 115 C70 95 85 55 90 0 Z" fill="#84B06A" />
          </svg>

          {/* Layer 1: Background Grass Blades (Deep Forest Silhouettes) */}
          <svg
            className="absolute bottom-0 left-0 h-full w-[150%] max-w-none text-[#121B18] opacity-85 pointer-events-none"
            viewBox="0 0 500 800"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path d="M400 800 C370 650 340 420 330 190 C328 160 332 140 336 130 C340 160 355 400 385 800 Z" />
            <path d="M290 800 C265 620 230 380 200 150 C198 120 203 100 208 90 C210 120 240 370 280 800 Z" />
            <path d="M170 800 C140 590 100 340 65 70 C63 40 69 30 75 20 C77 50 115 330 160 800 Z" />
            <path d="M80 800 C50 630 20 410 5 210 C3 180 8 170 12 160 C15 190 40 400 75 800 Z" />
          </svg>

          {/* Layer 2: Midground Grass & Broad Sprout Leaves (Sage & Spring Green) */}
          <svg
            className="absolute bottom-0 left-0 h-full w-[135%] max-w-none text-[#4D6E61] opacity-90 pointer-events-none"
            viewBox="0 0 500 800"
            preserveAspectRatio="none"
            fill="currentColor"
          >
            <path
              d="M340 800 C310 620 260 370 240 170 C238 140 244 120 250 110 C252 140 285 360 330 800 Z"
              className="origin-bottom animate-grass-sway-2"
            />
            <path
              d="M230 800 C200 580 145 310 115 100 C112 70 118 60 125 50 C127 80 165 300 220 800 Z"
              className="origin-bottom animate-grass-sway-1"
            />
            <path
              d="M160 800 C135 670 100 500 60 330 C45 270 30 220 25 200 C30 230 65 470 145 800 Z"
              fill="#5B7E70"
            />
            <path
              d="M70 370 C35 340 10 355 20 380 C30 405 60 395 70 370 Z"
              fill="#78977A"
            />
            <path
              d="M95 450 C55 425 30 440 40 465 C50 490 80 475 95 450 Z"
              fill="#84B06A"
            />
          </svg>

          {/* Layer 3: Organic Overlapping Edge Fringe (Warm Sage, Lime, Sand) */}
          <svg
            className="absolute -left-8 bottom-0 h-full w-56 text-[#78977A] drop-shadow-[-6px_0_16px_rgba(0,0,0,0.45)] pointer-events-none"
            viewBox="0 0 160 800"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M160 0 L75 0 C52 90 22 160 40 240 C55 320 12 400 30 480 C45 560 8 640 32 720 C45 770 65 800 75 800 L160 800 Z"
              fill="#21352F"
            />
            <path
              d="M65 180 C25 150 2 175 18 205 C34 235 58 205 65 180 Z"
              fill="#78977A"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
            <path
              d="M50 320 C12 298 -8 328 14 354 C36 380 46 345 50 320 Z"
              fill="#84B06A"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
            <path
              d="M55 490 C18 468 -5 498 14 526 C33 554 50 520 55 490 Z"
              fill="#78977A"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
            <path
              d="M54 650 C16 628 -6 658 17 684 C40 710 49 675 54 650 Z"
              fill="#D8B995"
              stroke="#1A2824"
              strokeWidth="1.5"
            />
          </svg>

          {/* Floating dew/pollen specks */}
          <div className="absolute top-1/3 left-16 w-2 h-2 rounded-full bg-[#F7F1E5]/75 blur-[0.5px] animate-pulse" />
          <div className="absolute top-2/3 left-20 w-1.5 h-1.5 rounded-full bg-[#D8B995]/80 animate-ping" />
        </div>
      </div>

      {/* =================================================================== */}
      {/* CENTER GARDEN CLEARING & CAPYBARA MASCOT (Z-20 IN FRONT OF CURTAINS) */}
      {/* =================================================================== */}
      <div
        className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none will-change-transform"
        style={{
          opacity: isEntering ? 0 : isMeeting ? 1 : isParting ? 1 : 0,
          transform: isMeeting
            ? 'scale(1) translateY(0)'
            : isParting
            ? 'scale(1.04) translateY(-6px)'
            : isFading
            ? 'scale(0.96) translateY(-12px)'
            : 'scale(0.88) translateY(12px)',
          transition: isParting
            ? 'transform 500ms cubic-bezier(0.2, 0.9, 0.3, 1), opacity 500ms ease-out'
            : isFading
            ? 'transform 200ms ease-in, opacity 200ms ease-in'
            : 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 200ms ease-out',
        }}
      >
        <div className="relative flex flex-col items-center px-4 max-w-sm sm:max-w-md text-center">
          {/* Warm sunlight halo behind Capybara */}
          <div className="absolute -inset-10 sm:-inset-16 rounded-full bg-radial from-[#F7F1E5]/95 via-[#D8B995]/50 to-transparent blur-xl pointer-events-none" />

          {/* Floating cozy developer brackets */}
          <div className="hidden sm:block absolute -top-8 -left-16 px-2.5 py-1 rounded-lg bg-[#263B35]/90 text-[#D8B995] text-[11px] font-mono border border-[#78977A]/40 shadow-sm animate-capy-float">
            &lt;CodePath /&gt;
          </div>
          <div
            className="hidden sm:block absolute -bottom-2 -right-16 px-2.5 py-1 rounded-lg bg-[#263B35]/90 text-[#84B06A] text-[11px] font-mono border border-[#78977A]/40 shadow-sm animate-capy-float"
            style={{ animationDelay: '0.4s' }}
          >
            &#123; santai: true &#125;
          </div>

          {/* Capybara Mascot (Waving paw, natural blink, gentle head sprout) */}
          <div className="relative z-10 filter drop-shadow-[0_12px_24px_rgba(26,40,36,0.4)]">
            <CapybaraMascot
              expression="greeting"
              size="xl"
              animation="auto"
              interactive={false}
              bubblePosition="top"
              speechBubble="Halo! Selamat Datang di CodePath ~"
            />
          </div>

          {/* Brand Welcome Pill Badge */}
          <div className="relative z-10 mt-3 flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#F7F1E5] dark:bg-[#1A2824] border border-[#D8B995] dark:border-[#78977A]/60 text-[#263B35] dark:text-[#F7F1E5] shadow-lg animate-fade-in">
            <span className="w-2 h-2 rounded-full bg-[#78977A] animate-ping" />
            <span className="text-xs font-mono font-bold tracking-wide">
              Capybara Garden Entrance
            </span>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* QUICK DISMISS BUTTON (Accessible, Non-blocking)                     */}
      {/* =================================================================== */}
      <button
        type="button"
        onClick={handleDismiss}
        title="Lewati animasi (Esc)"
        className="absolute top-5 right-5 z-[10001] px-3.5 py-1.5 rounded-full text-xs font-mono font-medium text-[#F7F1E5] bg-[#263B35]/85 hover:bg-[#263B35] border border-[#D8B995]/50 backdrop-blur-md transition-all duration-150 shadow-md cursor-pointer flex items-center gap-1.5 active:scale-95"
      >
        <span>Lewati</span>
        <kbd className="text-[10px] bg-[#1A2824] px-1 py-0.5 rounded text-[#D8B995]">Esc</kbd>
      </button>
    </div>
  );
}
