import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Volume2 } from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { playRaraVoice, useRaraVoice } from '../../lib/rara-voice';
import { KingdomBackdropScene } from './KingdomBackdropScene';
import { GrandGateStage } from './GrandGateStage';
import {
  GATEWAY_STORAGE_KEY,
  GATEWAY_TIMING,
  type GatewayStage,
  getInitialGatewayStage,
  isStageAtLeast,
  shouldShowGateway,
} from './gateway-logic';

interface RarasAdventureGatewayProps {
  /** Optional callback fired once the gateway completes and unmounts */
  onComplete?: () => void;
  /** Optional override for deterministic previews */
  forcePlay?: boolean;
}

/**
 * RARA'S ADVENTURE GATEWAY
 * Cinematic Website Entry Experience / Welcome Intro for CodePath.
 *
 * Sequential narrative stages:
 * KINGDOM_REVEAL -> CAMERA_APPROACH -> GATE_OPEN -> RARA_APPEARS
 * -> WELCOME_MESSAGE -> ENTER_CODEPATH -> EXISTING_HOMEPAGE
 *
 * Strictly layered above the untouched CodePath homepage; never alters
 * homepage design, navigation, backend, or internal route access.
 */
export function RarasAdventureGateway({
  onComplete,
  forcePlay = false,
}: RarasAdventureGatewayProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [isVisible, setIsVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(GATEWAY_STORAGE_KEY);
    } catch {
      stored = null;
    }

    return shouldShowGateway({
      pathname: window.location.pathname,
      search: window.location.search,
      storedValue: stored,
      forcePlay,
    });
  });

  const [stage, setStage] = useState<GatewayStage>(() =>
    getInitialGatewayStage(prefersReducedMotion)
  );
  const [isEnteringHomepage, setIsEnteringHomepage] = useState(false);
  const [playNonce, setPlayNonce] = useState(0);
  const { isPlaying: isVoicePlaying, activeKey: activeVoiceKey } = useRaraVoice();

  // Refs for GSAP cinematic camera, 3D gate doors, lighting, and exit fly-through
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const cameraWorldRef = useRef<HTMLDivElement | null>(null);
  const kingdomLayerRef = useRef<HTMLDivElement | null>(null);
  const sunGlowRef = useRef<HTMLDivElement | null>(null);
  const mistRef = useRef<HTMLDivElement | null>(null);
  const gateLayerRef = useRef<HTMLDivElement | null>(null);
  const leftDoorRef = useRef<HTMLDivElement | null>(null);
  const rightDoorRef = useRef<HTMLDivElement | null>(null);
  const courtyardGlowRef = useRef<HTMLDivElement | null>(null);
  const raraWrapRef = useRef<HTMLDivElement | null>(null);
  const lightVeilRef = useRef<HTMLDivElement | null>(null);
  const enterBtnRef = useRef<HTMLButtonElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const persistSeen = useCallback(() => {
    try {
      window.sessionStorage.setItem(GATEWAY_STORAGE_KEY, '1');
    } catch {
      // Ignore strict private browsing storage errors
    }
  }, []);

  const completeGateway = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (timelineRef.current) {
      timelineRef.current.kill();
      timelineRef.current = null;
    }
    persistSeen();
    setStage('EXISTING_HOMEPAGE');
    setIsVisible(false);
    setIsEnteringHomepage(false);
    if (onComplete) onComplete();
  }, [onComplete, persistSeen]);

  const handleSkipIntro = useCallback(() => {
    if (isEnteringHomepage) return;
    completeGateway();
  }, [completeGateway, isEnteringHomepage]);

  const handleEnterCodePath = useCallback(() => {
    if (isEnteringHomepage) return;
    playRaraVoice('welcome');
    setIsEnteringHomepage(true);
    persistSeen();

    if (timelineRef.current) {
      timelineRef.current.kill();
      timelineRef.current = null;
    }

    // Accessible simple fade transition when reduced motion is enabled
    if (prefersReducedMotion) {
      exitTimerRef.current = window.setTimeout(
        completeGateway,
        Math.round(GATEWAY_TIMING.reducedMotionExitDuration * 1000) + 120
      );
      gsap.to(overlayRef.current, {
        opacity: 0,
        duration: GATEWAY_TIMING.reducedMotionExitDuration,
        ease: 'power1.out',
        onComplete: completeGateway,
      });
      return;
    }

    // Safety guard guarantees exit completes cleanly even under CPU throttling
    exitTimerRef.current = window.setTimeout(completeGateway, 1300);

    // Cinematic exit: Rara waves -> camera glides through open gate -> warm ivory reveal -> homepage
    const exitTl = gsap.timeline({
      onComplete: completeGateway,
    });
    timelineRef.current = exitTl;

    exitTl
      .to(
        cameraWorldRef.current,
        {
          scale: 1.58,
          y: -22,
          force3D: true,
          duration: 0.78,
          ease: 'power2.inOut',
        },
        0.14
      )
      .to(
        lightVeilRef.current,
        {
          opacity: 1,
          duration: 0.42,
          ease: 'power2.in',
        },
        0.38
      )
      .to(
        overlayRef.current,
        {
          opacity: 0,
          duration: 0.3,
          ease: 'power2.out',
        },
        0.72
      );
  }, [completeGateway, isEnteringHomepage, persistSeen, prefersReducedMotion]);

  // Clear pending exit timer on unmount
  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  // Listen to live OS reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Lock body scroll cleanly while the fullscreen gateway is active (zero layout shift)
  useEffect(() => {
    if (!isVisible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isVisible]);

  // Keyboard accessibility: Escape skips intro anytime
  useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkipIntro();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, handleSkipIntro]);

  // Optional replay event hook
  useEffect(() => {
    const handleReplay = () => {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      setPrefersReducedMotion(Boolean(reduced));
      setStage(getInitialGatewayStage(Boolean(reduced)));
      setIsEnteringHomepage(false);
      setIsVisible(true);
      setPlayNonce((n) => n + 1);
    };
    window.addEventListener('codepath:replay-intro', handleReplay);
    return () => window.removeEventListener('codepath:replay-intro', handleReplay);
  }, []);

  // Main GSAP Sequential Cinematic Timeline
  useEffect(() => {
    if (!isVisible) return;

    if (prefersReducedMotion) {
      setStage('ENTER_CODEPATH');
      return;
    }

    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      // Establish initial starting transforms cleanly before frame 1
      gsap.set(cameraWorldRef.current, { scale: 1, y: 0, transformOrigin: '50% 52%' });
      gsap.set(kingdomLayerRef.current, { scale: 1.0, y: 0 });
      gsap.set(sunGlowRef.current, { opacity: 0.14, scale: 0.92 });
      gsap.set(gateLayerRef.current, { opacity: 0, scale: 0.84, y: 80 });
      gsap.set(leftDoorRef.current, { rotationY: 0, transformPerspective: 1100 });
      gsap.set(rightDoorRef.current, { rotationY: 0, transformPerspective: 1100 });
      gsap.set(courtyardGlowRef.current, { opacity: 0.1 });
      gsap.set(raraWrapRef.current, { opacity: 0, scale: 0.84, y: 18 });
      gsap.set(lightVeilRef.current, { opacity: 0 });

      const tl = gsap.timeline();
      timelineRef.current = tl;

      // STAGE 1: KINGDOM_REVEAL (0.00s -> 1.35s)
      tl.call(() => setStage('KINGDOM_REVEAL'), [], GATEWAY_TIMING.kingdomRevealStart)
        .to(
          kingdomLayerRef.current,
          {
            scale: 1.09,
            duration: GATEWAY_TIMING.kingdomRevealDuration,
            ease: 'power1.inOut',
          },
          GATEWAY_TIMING.kingdomRevealStart
        )
        .to(
          sunGlowRef.current,
          {
            opacity: 0.78,
            scale: 1.08,
            duration: GATEWAY_TIMING.kingdomRevealDuration,
            ease: 'power2.out',
          },
          GATEWAY_TIMING.kingdomRevealStart
        );

      // STAGE 2: CAMERA_APPROACH (1.35s -> 2.80s)
      tl.call(() => setStage('CAMERA_APPROACH'), [], GATEWAY_TIMING.cameraApproachStart)
        .to(
          kingdomLayerRef.current,
          {
            scale: 1.22,
            y: -24,
            duration: GATEWAY_TIMING.cameraApproachDuration,
            ease: 'power2.inOut',
          },
          GATEWAY_TIMING.cameraApproachStart
        )
        .to(
          gateLayerRef.current,
          {
            opacity: 1,
            duration: 0.45,
            ease: 'power2.out',
          },
          GATEWAY_TIMING.cameraApproachStart
        )
        .to(
          gateLayerRef.current,
          {
            scale: 1,
            y: 0,
            duration: GATEWAY_TIMING.cameraApproachDuration,
            ease: 'power2.inOut',
          },
          GATEWAY_TIMING.cameraApproachStart
        );

      // STAGE 3: GATE_OPEN (2.80s -> 4.05s) — Real 3D Double Door Opening
      tl.call(() => setStage('GATE_OPEN'), [], GATEWAY_TIMING.gateOpenStart)
        .to(
          leftDoorRef.current,
          {
            rotationY: -76,
            duration: GATEWAY_TIMING.gateOpenDuration,
            ease: 'power3.inOut',
          },
          GATEWAY_TIMING.gateOpenStart
        )
        .to(
          rightDoorRef.current,
          {
            rotationY: 76,
            duration: GATEWAY_TIMING.gateOpenDuration,
            ease: 'power3.inOut',
          },
          GATEWAY_TIMING.gateOpenStart
        )
        .to(
          courtyardGlowRef.current,
          {
            opacity: 0.72,
            duration: GATEWAY_TIMING.gateOpenDuration,
            ease: 'power2.out',
          },
          GATEWAY_TIMING.gateOpenStart + 0.15
        );

      // STAGE 4: RARA_APPEARS (4.05s -> 4.70s)
      tl.call(() => setStage('RARA_APPEARS'), [], GATEWAY_TIMING.raraAppearStart)
        .to(
          raraWrapRef.current,
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: GATEWAY_TIMING.raraAppearDuration,
            ease: 'back.out(1.25)',
          },
          GATEWAY_TIMING.raraAppearStart
        );

      // STAGE 5: WELCOME_MESSAGE (4.70s -> 5.25s)
      tl.call(() => setStage('WELCOME_MESSAGE'), [], GATEWAY_TIMING.welcomeMessageStart);

      // STAGE 6: ENTER_CODEPATH (5.25s+)
      tl.call(() => setStage('ENTER_CODEPATH'), [], GATEWAY_TIMING.enterCodepathStart);
    }, overlayRef);

    return () => {
      ctx.revert();
      timelineRef.current = null;
      gsap.ticker.lagSmoothing(500, 33);
    };
  }, [isVisible, prefersReducedMotion, playNonce]);

  if (!isVisible || stage === 'EXISTING_HOMEPAGE') {
    return null;
  }

  const showSpeechBubble = isStageAtLeast(stage, 'WELCOME_MESSAGE');
  const showEnterPanel = isStageAtLeast(stage, 'ENTER_CODEPATH');

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Rara's Adventure Gateway — Selamat Datang di CodePath"
      data-testid="rara-adventure-gateway"
      data-gateway-stage={stage}
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      className="fixed inset-0 z-[9999] overflow-hidden bg-[#F7F0E4] text-[#263B35] select-none"
    >
      {/* ================================================================= */}
      {/* CINEMATIC CAMERA WORLD CONTAINER                                  */}
      {/* ================================================================= */}
      <div
        ref={cameraWorldRef}
        className="relative w-full h-full overflow-hidden"
      >
        {/* SCENE 01 — THE KINGDOM AWAKENS */}
        <div
          ref={kingdomLayerRef}
          data-testid="gateway-kingdom-scene"
          className="absolute inset-0"
        >
          <KingdomBackdropScene
            sunGlowRef={sunGlowRef}
            mistRef={mistRef}
            reducedMotion={prefersReducedMotion}
          />
        </div>

        {/* SCENE 02 & 03 — THE GRAND GATE + RARA WELCOMES YOU */}
        <div
          ref={gateLayerRef}
          data-testid="gateway-grand-gate"
          className="absolute inset-0 z-10"
          style={{
            opacity: prefersReducedMotion ? 1 : undefined,
          }}
        >
          <GrandGateStage
            leftDoorRef={leftDoorRef}
            rightDoorRef={rightDoorRef}
            courtyardGlowRef={courtyardGlowRef}
            reducedMotion={prefersReducedMotion}
          >
            {/* SCENE 03 — CANONICAL RARA AT THE OPEN GATE THRESHOLD (STRICT CHARACTER LOCK) */}
            <div
              ref={raraWrapRef}
              data-testid="gateway-rara-stage"
              className="relative flex flex-col items-center will-change-transform"
              style={{
                opacity: prefersReducedMotion ? 1 : undefined,
              }}
            >
              {/* Speech Bubble */}
              <div className="min-h-[50px] sm:min-h-[66px] flex items-end justify-center mb-1 sm:mb-2 px-2">
                <AnimatePresence>
                  {showSpeechBubble && (
                    <motion.div
                      key="gateway-speech-bubble"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 1, y: 0, scale: 1 }
                          : { opacity: 0, y: 10, scale: 0.92 }
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.38,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      data-testid="gateway-speech-bubble"
                      className="relative max-w-[268px] sm:max-w-[374px] rounded-2xl bg-[#FFFDF9] border border-[#D8B995] px-3.5 py-2 sm:px-5 sm:py-3 text-center shadow-[0_10px_28px_rgba(38,59,53,0.18)]"
                    >
                      <div className="flex items-center justify-center gap-2">
                        <p className="text-balance text-xs sm:text-sm font-bold text-[#263B35] leading-snug">
                          &ldquo;Hai! Akhirnya kamu datang. Yuk, masuk!&rdquo;
                        </p>
                        <button
                          type="button"
                          onClick={() => playRaraVoice('welcome')}
                          aria-label="Putar suara sambutan Rara"
                          title="Dengarkan sapaan Rara"
                          className={`shrink-0 w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                            isVoicePlaying && activeVoiceKey === 'welcome'
                              ? 'bg-[#78977A]/15 border-[#78977A] text-[#263B35]'
                              : 'bg-[#F7F0E4]/80 border-[#D8B995]/70 text-[#5D7A5F] hover:bg-[#78977A]/15 hover:border-[#78977A] hover:text-[#263B35]'
                          }`}
                        >
                          <Volume2
                            className={`w-3.5 h-3.5 ${
                              isVoicePlaying && activeVoiceKey === 'welcome' ? 'animate-pulse' : ''
                            }`}
                          />
                        </button>
                      </div>
                      <div
                        aria-hidden="true"
                        className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-[#FFFDF9] border-b border-r border-[#D8B995] rotate-45"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Original Canonical Rara — Zero Custom Costumes, Exact Proportions & Colors */}
              <div
                className={`relative ${
                  prefersReducedMotion ? '' : 'animate-gw-rara-head'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[72%] h-4 rounded-full bg-[#263B35]/28"
                />
                <div className="block sm:hidden">
                  <CapybaraMascot
                    expression={isEnteringHomepage ? 'celebrating' : 'greeting'}
                    animation={
                      prefersReducedMotion
                        ? 'none'
                        : isEnteringHomepage
                        ? 'celebrate'
                        : 'breathing'
                    }
                    size="md"
                    interactive={false}
                    profile={null}
                    equippedAccessories={[]}
                    activeSkin="default"
                  />
                </div>
                <div className="hidden sm:block lg:hidden">
                  <CapybaraMascot
                    expression={isEnteringHomepage ? 'celebrating' : 'greeting'}
                    animation={
                      prefersReducedMotion
                        ? 'none'
                        : isEnteringHomepage
                        ? 'celebrate'
                        : 'breathing'
                    }
                    size="lg"
                    interactive={false}
                    profile={null}
                    equippedAccessories={[]}
                    activeSkin="default"
                  />
                </div>
                <div className="hidden lg:block">
                  <CapybaraMascot
                    expression={isEnteringHomepage ? 'celebrating' : 'greeting'}
                    animation={
                      prefersReducedMotion
                        ? 'none'
                        : isEnteringHomepage
                        ? 'celebrate'
                        : 'breathing'
                    }
                    size="xl"
                    interactive={false}
                    profile={null}
                    equippedAccessories={[]}
                    activeSkin="default"
                  />
                </div>
              </div>
            </div>
          </GrandGateStage>
        </div>

        {/* Warm Morning Ivory Transition Veil (Blooms softly when entering CodePath) */}
        <div
          ref={lightVeilRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, #FFFDF7 0%, #F7F0E4 60%, #E9B98F 100%)',
            opacity: 0,
          }}
        />
      </div>

      {/* ================================================================= */}
      {/* ALWAYS-ACCESSIBLE SKIP INTRO CONTROL (Top-Right during scenes 1-3)*/}
      {/* ================================================================= */}
      {!showEnterPanel && !isEnteringHomepage && (
        <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-50">
          <button
            type="button"
            onClick={handleSkipIntro}
            data-testid="gateway-skip-top"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#263B35]/94 hover:bg-[#1A2824] text-[#F7F0E4] border border-[#E9B98F]/50 text-xs sm:text-sm font-semibold shadow-md transition-colors duration-150 cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#263B35]"
          >
            Lewati Intro
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SCENE 04 — ENTER CODEPATH IDENTITY & ACTIONS                      */}
      {/* ================================================================= */}
      <AnimatePresence>
        {showEnterPanel && !isEnteringHomepage && (
          <motion.div
            key="gateway-enter-panel"
            initial={
              prefersReducedMotion
                ? { opacity: 1, y: 0 }
                : { opacity: 0, y: 20 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.5,
              ease: [0.16, 1, 0.3, 1],
            }}
            data-testid="gateway-enter-panel"
            className="fixed inset-x-0 bottom-0 z-40 px-4 pb-5 pt-8 sm:pb-6 sm:pt-10 flex justify-center bg-gradient-to-t from-[#1F312B]/85 via-[#263B35]/35 to-transparent"
          >
            <div className="w-full max-w-lg rounded-3xl bg-[#F7F0E4] border border-[#D8B995] px-5 py-4 sm:px-8 sm:py-5 text-center shadow-[0_18px_44px_rgba(26,40,36,0.34)]">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#263B35] leading-tight">
                Code<span className="text-[#5D7A5F]">Path</span>
              </h1>
              <p className="mt-1 text-sm sm:text-base font-medium text-[#4E4237] leading-relaxed">
                Tempat belajar coding dari dasar bareng Rara.
              </p>

              <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  ref={enterBtnRef}
                  type="button"
                  onClick={handleEnterCodePath}
                  data-testid="gateway-enter-btn"
                  className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-2xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] font-bold text-sm sm:text-base shadow-md shadow-[#263B35]/20 transition-all duration-150 cursor-pointer whitespace-nowrap active:scale-[0.985] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F0E4]"
                >
                  <span>Masuk ke CodePath</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleSkipIntro}
                  data-testid="gateway-skip-secondary"
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-2xl border border-[#263B35]/20 bg-white hover:bg-[#FAF6EE] text-[#263B35] font-semibold text-sm transition-colors duration-150 cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F0E4]"
                >
                  Lewati Intro
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
