import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowRight, Compass } from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { MagneticButton } from './MagneticButton';
import {
  HERO_RARA_GREETINGS,
  getNextHeroGreetingIndex,
} from './homepage-data';
import { playRaraVoice } from '../../lib/rara-voice';

interface HeroSectionProps {
  isAuthenticated: boolean;
  onStartLearning: () => void;
  onExploreCodePath: () => void;
}

export function HeroSection({
  isAuthenticated,
  onStartLearning,
  onExploreCodePath,
}: HeroSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [isHopping, setIsHopping] = useState(false);

  // Subtle pointer micro-parallax for floating botanical leaves (fine-pointer only)
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothPtrX = useSpring(pointerX, { stiffness: 90, damping: 20 });
  const smoothPtrY = useSpring(pointerY, { stiffness: 90, damping: 20 });
  const inversePtrX = useTransform(smoothPtrX, (v) => -v * 0.65);
  const inversePtrY = useTransform(smoothPtrY, (v) => -v * 0.65);

  useEffect(() => {
    if (prefersReducedMotion) return;
    if (
      typeof window === 'undefined' ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }

    const handlePointerMove = (e: PointerEvent) => {
      const rect = sectionRef.current?.getBoundingClientRect();
      if (!rect) return;
      const relX = (e.clientX - rect.left) / rect.width - 0.5;
      const relY = (e.clientY - rect.top) / rect.height - 0.5;
      pointerX.set(relX * 20);
      pointerY.set(relY * 12);
    };

    const el = sectionRef.current;
    if (!el) return;
    el.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      el.removeEventListener('pointermove', handlePointerMove);
    };
  }, [prefersReducedMotion, pointerX, pointerY]);

  // 4-depth Layered Scroll Parallax (Background -> Midground -> Rara -> Foreground)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  const skyBackY = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [0, 52]
  );
  const hillsMidY = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [0, 28]
  );
  const raraLayerY = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [0, -18]
  );

  const activeGreeting = HERO_RARA_GREETINGS[greetingIndex];

  const heroVoiceKey = isAuthenticated ? 'welcome_back' : 'intro';

  const handleRaraTap = () => {
    playRaraVoice(heroVoiceKey);
    setGreetingIndex((prev) => getNextHeroGreetingIndex(prev));
    if (!prefersReducedMotion) {
      setIsHopping(true);
      window.setTimeout(() => setIsHopping(false), 1050);
    }
  };

  return (
    <section
      id="hero-section"
      ref={sectionRef}
      className="relative overflow-hidden bg-gradient-to-b from-[#F5ECDC] via-[#FAF3E6] to-[#EDE5D2] dark:from-[#0F1824] dark:via-[#14222D] dark:to-[#132029]"
    >
      {/* LAYER 1 — BACKGROUND (Slowest Parallax): Soft Morning Sun, Distant Ridge & Moving Clouds */}
      <motion.div
        aria-hidden="true"
        style={{ y: skyBackY }}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 right-[10%] w-[440px] h-[440px] rounded-full bg-radial from-[#E9B98F]/25 sm:from-[#E9B98F]/40 via-[#E9B98F]/10 to-transparent dark:from-[#E9B98F]/14 dark:via-transparent" />
        <div className="hidden sm:block absolute top-12 right-[18%] w-20 h-20 rounded-full bg-[#F6D5A9]/75 dark:bg-[#E9B98F]/18" />

        {/* Cloud Left */}
        <svg
          className="hidden sm:block absolute top-3 left-[4%] w-40 sm:w-48 text-white/70 dark:text-slate-700/35 animate-hp-cloud"
          viewBox="0 0 220 80"
          fill="none"
        >
          <path
            d="M36 66H184C199 66 210 55 210 41C210 28 200 18 187 17C182 7 170 2 157 4C147 5 139 11 134 19C127 12 117 8 106 8C87 8 71 21 67 39C62 36 56 35 50 36C35 37 24 49 24 62C24 64 29 66 36 66Z"
            fill="currentColor"
          />
        </svg>

        {/* Cloud Right */}
        <svg
          className="hidden sm:block absolute top-14 right-[4%] w-44 text-white/80 dark:text-slate-700/35 animate-hp-cloud-reverse"
          viewBox="0 0 200 72"
          fill="none"
        >
          <path
            d="M28 60H170C183 60 193 50 193 38C193 26 184 17 172 16C166 7 155 2 143 4C133 5 125 11 120 19C113 13 103 9 93 10C76 11 63 23 60 39C54 36 47 36 41 38C30 41 22 50 22 58C22 59 24 60 28 60Z"
            fill="currentColor"
          />
        </svg>

        {/* Distant Misty Hill Silhouette */}
        <svg
          className="absolute bottom-24 left-0 w-full h-44 sm:h-56 text-[#D8E2D4]/75 dark:text-[#1D3036]/70"
          viewBox="0 0 1440 240"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 190 Q180 110 380 165 T820 135 Q1020 72 1210 130 T1440 120 L1440 240 L0 240 Z"
            fill="currentColor"
          />
        </svg>
      </motion.div>

      {/* LAYER 2 — MIDGROUND (Medium Parallax): Rolling Meadow Hills & Pine Grove */}
      <motion.div
        aria-hidden="true"
        style={{ y: hillsMidY }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 sm:h-64 overflow-hidden"
      >
        <svg
          className="w-full h-full"
          viewBox="0 0 1440 260"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 155 C260 85, 490 190, 760 132 C985 84, 1215 95, 1440 148 L1440 260 L0 260 Z"
            className="fill-[#C8D9C5]/80 dark:fill-[#1B3332]/85"
          />
          <g className="fill-[#6D8B70]/65 dark:fill-[#254944]">
            <polygon points="1225,132 1244,82 1263,132" />
            <polygon points="1256,138 1272,98 1288,138" />
            <polygon points="1282,142 1296,106 1310,142" />
            <polygon points="150,152 164,116 178,152" />
            <polygon points="174,158 186,128 198,158" />
          </g>
          <path
            d="M0 205 C320 168, 650 180, 960 145 C1150 124, 1320 152, 1440 182 L1440 260 L0 260 Z"
            className="fill-[#B7CEB5]/75 dark:fill-[#16292B]"
          />
        </svg>
      </motion.div>

      {/* MAIN HERO CONTENT — Asymmetric 7:5 Editorial Composition */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-24 sm:pt-14 sm:pb-28 lg:pt-18 lg:pb-32">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          {/* LEFT COLUMN (7 cols): Human Editorial Copy & Primary CTA */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="text-sm font-semibold text-[#5D7A5F] dark:text-[#20B8A6]"
            >
              Belajar coding bareng Rara
            </motion.p>

            <motion.h1
              initial={
                prefersReducedMotion
                  ? false
                  : { opacity: 0, y: 18, filter: 'blur(5px)' }
              }
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{
                duration: 0.6,
                delay: prefersReducedMotion ? 0 : 0.08,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="text-balance text-4xl sm:text-5xl lg:text-[3.65rem] font-extrabold tracking-[-0.025em] leading-[1.08] text-[#263B35] dark:text-[#F5EBDD] max-w-[16ch] mx-auto lg:mx-0"
            >
              Belajar Coding dengan{' '}
              <span className="relative inline-block text-[#5D7A5F] dark:text-[#20B8A6]">
                Tenang
                <svg
                  aria-hidden="true"
                  className="absolute -bottom-1.5 left-0 w-full h-3 text-[#E9B98F]"
                  viewBox="0 0 180 12"
                  fill="none"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M3 8.5C46 2.5 128 2 177 8"
                    stroke="currentColor"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>{' '}
              &amp; Terarah
            </motion.h1>

            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.55,
                delay: prefersReducedMotion ? 0 : 0.16,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="text-base sm:text-lg text-[#56473B] dark:text-slate-300 leading-relaxed max-w-[44ch] mx-auto lg:mx-0"
            >
              Belum pernah coding? Tidak masalah. Kita mulai dari dasar,
              pelan-pelan, ditemani Rara.
            </motion.p>

            {/* Two Clear Functional CTAs */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.55,
                delay: prefersReducedMotion ? 0 : 0.24,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2"
            >
              <MagneticButton
                onClick={onStartLearning}
                data-testid="hero-primary-cta"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#263B35] hover:bg-[#1A2824] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] text-[#F7F0E4] dark:text-[#0F172A] font-bold text-sm sm:text-base shadow-md shadow-[#263B35]/15 cursor-pointer whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F0E4] dark:focus-visible:ring-offset-[#111827]"
              >
                <span>
                  {isAuthenticated
                    ? 'Lanjutkan ke Dashboard'
                    : 'Mulai Belajar Gratis'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </MagneticButton>

              <MagneticButton
                onClick={onExploreCodePath}
                data-testid="hero-secondary-cta"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl border border-[#263B35]/18 dark:border-slate-700 bg-white/75 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-800 text-[#263B35] dark:text-[#F5EBDD] font-semibold text-sm sm:text-base cursor-pointer whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
              >
                <Compass className="w-4 h-4 text-[#5D7A5F] dark:text-[#20B8A6] shrink-0" />
                <span>Lihat Peta Belajar</span>
              </MagneticButton>
            </motion.div>

            {/* Quiet Unboxed Key Info */}
            <motion.p
              initial={prefersReducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: prefersReducedMotion ? 0 : 0.34 }}
              className="pt-2 text-xs sm:text-sm text-[#5F5043] dark:text-slate-300"
            >
              Cocok untuk pemula · 4 bahasa dasar · Peta belajar interaktif
            </motion.p>
          </div>

          {/* RIGHT COLUMN (5 cols): Open-Air Seamless Meadow Scene for Rara */}
          <motion.div
            style={{ y: raraLayerY }}
            initial={
              prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 16 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 relative flex flex-col items-center justify-center py-2"
          >
            {/* Pointer-reactive floating botanical leaves (Zero stars/sparkles) */}
            <motion.svg
              aria-hidden="true"
              style={
                prefersReducedMotion
                  ? undefined
                  : { x: smoothPtrX, y: smoothPtrY }
              }
              className="pointer-events-none absolute top-14 left-2 sm:left-4 w-8 h-8 text-[#78977A]/75 dark:text-[#20B8A6]/55 animate-hp-leaf"
              viewBox="0 0 36 36"
              fill="none"
            >
              <path
                d="M7 28C9 15 18 8 29 7C28 19 21 27 8 29L7 28Z"
                fill="currentColor"
              />
              <path
                d="M8 28C14 21 20 15 27 9"
                stroke="#263B35"
                strokeOpacity="0.28"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </motion.svg>

            <motion.svg
              aria-hidden="true"
              style={
                prefersReducedMotion
                  ? undefined
                  : { x: inversePtrX, y: inversePtrY }
              }
              className="pointer-events-none absolute bottom-18 right-2 sm:right-6 w-7 h-7 text-[#78977A]/65 animate-hp-float-delayed"
              viewBox="0 0 36 36"
              fill="none"
            >
              <path
                d="M29 28C27 15 18 8 7 7C8 19 15 27 28 29L29 28Z"
                fill="currentColor"
              />
            </motion.svg>

            {/* Conversational Speech Bubble */}
            <div className="relative z-20 w-full max-w-xs sm:max-w-sm min-h-[72px] flex items-center justify-center mb-1">
              <AnimatePresence mode="wait">
                <motion.div
                  key={greetingIndex}
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0, y: 6, scale: 0.97 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? undefined
                      : { opacity: 0, y: -5, scale: 0.97 }
                  }
                  transition={{ duration: 0.22 }}
                  data-testid="hero-rara-bubble"
                  className="relative w-full rounded-2xl bg-[#FFFDF9]/95 dark:bg-slate-900/95 border border-[#D8B995]/65 dark:border-slate-700 px-4 py-3 text-center shadow-sm"
                >
                  <p className="text-[11px] font-semibold text-[#5D7A5F] dark:text-[#20B8A6] mb-0.5">
                    Rara
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-[#263B35] dark:text-[#F5EBDD] leading-snug">
                    &ldquo;{activeGreeting}&rdquo;
                  </p>
                  <div
                    aria-hidden="true"
                    className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-[#FFFDF9] dark:bg-slate-900 border-b border-r border-[#D8B995]/65 dark:border-slate-700 rotate-45"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Rara Standing Directly in the Meadow */}
            <div className="relative flex flex-col items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 sm:w-76 sm:h-76 rounded-full bg-radial from-[#FFFDF7]/85 via-[#F4DFC1]/38 to-transparent dark:from-[#20B8A6]/15 dark:via-transparent"
              />

              <button
                type="button"
                onClick={handleRaraTap}
                data-testid="hero-rara-mascot"
                aria-label="Sapa Rara di beranda"
                className="relative z-10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] rounded-full p-2"
              >
                <CapybaraMascot
                  expression={isHopping ? 'celebrating' : 'greeting'}
                  animation={isHopping ? 'jump' : 'breathing'}
                  size="hero"
                  interactive={false}
                  voiceKey={heroVoiceKey}
                />
              </button>

              {/* Soft botanical ground tufts right under Rara's feet */}
              <svg
                aria-hidden="true"
                className="pointer-events-none -mt-7 w-72 sm:w-80 h-14 relative z-0"
                viewBox="0 0 320 56"
                fill="none"
              >
                <ellipse
                  cx="160"
                  cy="36"
                  rx="124"
                  ry="15"
                  className="fill-[#78977A]/28 dark:fill-[#20B8A6]/18"
                />
                <g className="animate-grass-sway-1">
                  <path
                    d="M54 36 Q48 18 40 14 Q50 20 58 34"
                    className="fill-[#6B8E6D] dark:fill-[#2D6E64]"
                  />
                  <path
                    d="M64 38 Q64 18 70 12 Q69 24 70 38"
                    className="fill-[#7FA181] dark:fill-[#38867A]"
                  />
                </g>
                <g className="animate-grass-sway-2">
                  <path
                    d="M256 36 Q264 18 272 14 Q262 22 252 36"
                    className="fill-[#6B8E6D] dark:fill-[#2D6E64]"
                  />
                  <path
                    d="M244 38 Q244 20 238 15 Q240 26 239 38"
                    className="fill-[#7FA181] dark:fill-[#38867A]"
                  />
                </g>
                {/* Tiny trail footprint accents */}
                <ellipse cx="90" cy="40" rx="3.5" ry="2.2" className="fill-[#8B654A]/35" />
                <ellipse cx="102" cy="43" rx="3" ry="2" className="fill-[#8B654A]/30" />
              </svg>

              <p className="relative z-10 mt-1 text-xs text-[#56473B] dark:text-slate-300">
                Klik Rara buat ganti sapaan
              </p>
            </div>
          </motion.div>
        </div>
      </div>

      {/* LAYER 4 — ANCHORED FOREGROUND WAVE: Seamless Meadow Edge into Section 2 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px inset-x-0 z-20"
      >
        <svg
          className="w-full h-14 sm:h-20 block"
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 44 C260 4, 520 72, 820 38 C1080 10, 1280 54, 1440 28 L1440 80 L0 80 Z"
            className="fill-[#FAF6EE] dark:fill-[#151E2E]"
          />
        </svg>
      </div>
    </section>
  );
}
