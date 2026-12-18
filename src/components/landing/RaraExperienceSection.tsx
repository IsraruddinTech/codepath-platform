import React, { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { playRaraVoice } from '../../lib/rara-voice';
import {
  CozyCornerActionId,
  RARA_COZY_ACTIONS,
  RARA_COZY_MODES,
  RARA_REST_STOP_INITIAL_DIALOG,
  getNextCozyActionId,
} from './homepage-data';

const REST_STOP_ACCESSORIES = ['hat_explorer', 'bag_backpack'];

export function RaraExperienceSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [activeActionId, setActiveActionId] =
    useState<CozyCornerActionId | null>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const skyParallaxY = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [-18, 22]
  );
  const foliageParallaxY = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [18, -18]
  );

  const activeMode = activeActionId ? RARA_COZY_MODES[activeActionId] : null;
  const activeDialog = activeMode
    ? activeMode.dialog
    : RARA_REST_STOP_INITIAL_DIALOG;
  const activeExpression = activeMode ? activeMode.expression : 'idle';
  const activeAnimation = activeMode ? activeMode.animation : 'breathing';

  const handleTapRara = () => {
    setActiveActionId((prev) => getNextCozyActionId(prev));
  };

  // Subtle posture micro-shift so each state feels physically grounded on the bench
  const postureAnimate = prefersReducedMotion
    ? undefined
    : activeActionId === 'sapa'
    ? { y: -3, rotate: 0 }
    : activeActionId === 'ngobrol'
    ? { y: 0, rotate: -1.5 }
    : activeActionId === 'istirahat'
    ? { y: 4, rotate: 1 }
    : { y: 0, rotate: 0 };

  return (
    <section
      id="tentang-codepath"
      ref={sectionRef}
      aria-labelledby="rara-rest-stop-heading"
      className="relative overflow-hidden bg-gradient-to-b from-[#F6EFE2] via-[#EFF2E5] to-[#E3EDE0] dark:from-[#151E2E] dark:via-[#142228] dark:to-[#132024] pt-10 pb-20 sm:pt-14 sm:pb-28 scroll-mt-20"
    >
      {/* LAYER 1 — FULL-BLEED SKY, SOFT SUNLIGHT, CLOUDS & ROLLING MEADOW HILLS (Gentle Parallax) */}
      <motion.div
        aria-hidden="true"
        style={{ y: skyParallaxY }}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Warm diffused sunlight wash filtering from upper right */}
        <div className="absolute -top-20 right-[10%] w-[460px] h-[460px] rounded-full bg-radial from-[#F4CFA0]/40 via-[#F4CFA0]/12 to-transparent dark:from-[#E9B98F]/12 dark:via-transparent" />
        <div className="hidden sm:block absolute top-14 right-[18%] w-16 h-16 rounded-full bg-[#F7DCB4]/70 dark:bg-[#E9B98F]/16" />

        {/* Slow drifting clouds (staggered directions) */}
        <svg
          className="hidden sm:block absolute top-10 left-[6%] w-40 lg:w-52 text-white/75 dark:text-slate-700/30 animate-hp-cloud"
          viewBox="0 0 220 78"
          fill="none"
        >
          <path
            d="M34 64H184C198 64 208 54 208 41C208 29 199 20 186 19C181 9 169 4 157 6C147 7 139 13 134 21C127 14 117 10 106 10C87 10 71 23 67 40C62 37 56 36 50 37C35 38 24 49 24 61C24 63 29 64 34 64Z"
            fill="currentColor"
          />
        </svg>

        <svg
          className="hidden md:block absolute top-18 right-[5%] w-36 lg:w-44 text-white/70 dark:text-slate-700/25 animate-hp-cloud-reverse"
          viewBox="0 0 200 72"
          fill="none"
        >
          <path
            d="M28 58H168C181 58 190 49 190 37C190 26 181 17 169 16C163 7 152 3 141 5C131 6 123 12 118 20C111 14 102 10 92 11C76 12 63 24 60 39C54 36 47 36 41 38C30 41 22 49 22 56C22 57 24 58 28 58Z"
            fill="currentColor"
          />
        </svg>
      </motion.div>

      {/* LAYER 2 — ANCHORED FULL-BLEED MEADOW HILLS & CONTINUOUS FOOTPATH FROM TREASURE MAP */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Seamless meadow landscape filling smoothly all the way to the bottom wave */}
        <svg
          className="absolute bottom-0 left-0 w-full h-[68%] sm:h-[72%] lg:h-[78%]"
          viewBox="0 0 1440 420"
          preserveAspectRatio="none"
          fill="none"
        >
          {/* Far gentle sunlit slope curving up toward the Treasure Map seam on the right */}
          <path
            d="M0 198 C240 148, 490 192, 740 156 C960 124, 1180 62, 1440 108 L1440 420 L0 420 Z"
            className="fill-[#DFEADA]/90 dark:fill-[#1A2E31]/85"
          />
          {/* Mid meadow ground slope */}
          <path
            d="M0 248 C310 206, 610 258, 930 218 C1150 190, 1310 208, 1440 226 L1440 420 L0 420 Z"
            className="fill-[#D0E2CB]/95 dark:fill-[#172B2D]"
          />
          {/* Foreground deep meadow floor */}
          <path
            d="M0 318 C360 294, 760 330, 1140 302 C1280 292, 1370 298, 1440 306 L1440 420 L0 420 Z"
            className="fill-[#C5D9BF] dark:fill-[#142528]"
          />
        </svg>

        {/* Desktop-only gentle dirt trail & paw-prints descending down the sunlit hillside from Treasure Map */}
        <svg
          className="hidden lg:block absolute top-0 left-0 w-full h-full"
          viewBox="0 0 1440 600"
          preserveAspectRatio="none"
          fill="none"
        >
          {/* Natural hillside terrace leading down from the Treasure Map seam */}
          <path
            d="M680 0 C740 42, 860 72, 1020 96 C1160 116, 1300 94, 1440 122 L1440 240 L680 240 Z"
            className="fill-[#E7EFE1]/55 dark:fill-[#182B2E]/50"
          />
          {/* Single continuous sandy footpath curving smoothly from the Treasure Map seam into the campsite clearing */}
          <path
            d="M780 -4 C774 44, 792 86, 832 126 C876 170, 898 228, 886 308 C876 376, 926 426, 995 448"
            stroke="#E5D0AA"
            strokeWidth="36"
            strokeLinecap="round"
            className="dark:stroke-[#2A3D3F]"
          />
          <path
            d="M780 -4 C774 44, 792 86, 832 126 C876 170, 898 228, 886 308 C876 376, 926 426, 995 448"
            stroke="#C9A77B"
            strokeWidth="2"
            strokeDasharray="6 10"
            strokeLinecap="round"
            strokeOpacity="0.58"
            className="dark:stroke-[#466361]"
          />
          {/* Subtle paw-print trail stepping along the footpath */}
          <g fill="#8B654A" fillOpacity="0.35" className="dark:fill-[#8FB4A5]/35">
            <ellipse cx="779" cy="22" rx="4.5" ry="2.6" transform="rotate(86 779 22)" />
            <ellipse cx="786" cy="54" rx="4.5" ry="2.6" transform="rotate(72 786 54)" />
            <ellipse cx="806" cy="92" rx="4.5" ry="2.6" transform="rotate(52 806 92)" />
            <ellipse cx="840" cy="134" rx="4.5" ry="2.6" transform="rotate(44 840 134)" />
            <ellipse cx="872" cy="182" rx="4.5" ry="2.6" transform="rotate(64 872 182)" />
            <ellipse cx="889" cy="236" rx="4.5" ry="2.6" transform="rotate(84 889 236)" />
          </g>
          {/* Small pine saplings & grass tufts hugging the trailside hill */}
          <g className="fill-[#6F9071]/70 dark:fill-[#2B5A53]">
            <polygon points="736,88 746,60 756,88" />
            <polygon points="722,94 730,72 738,94" />
            <path d="M830 78 Q836 66 842 64 Q833 70 828 78 Z" />
          </g>
        </svg>
      </div>

      {/* LAYER 3 — GENTLE DRIFTING & FALLING BOTANICAL LEAVES (Staggered, Zero Stars) */}
      <motion.div
        aria-hidden="true"
        style={{ y: foliageParallaxY }}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <svg
          className="hidden sm:block absolute top-16 left-[34%] w-7 h-7 text-[#6E9271]/70 dark:text-[#20B8A6]/45 animate-hp-leaf-fall"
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
            strokeOpacity="0.25"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
        <svg
          style={{ animationDelay: '3.2s' }}
          className="hidden lg:block absolute top-24 right-[12%] w-6 h-6 text-[#89A97E]/75 dark:text-[#34D399]/35 animate-hp-leaf-fall"
          viewBox="0 0 36 36"
          fill="none"
        >
          <path
            d="M29 28C27 15 18 8 7 7C8 19 15 27 28 29L29 28Z"
            fill="currentColor"
          />
        </svg>
        <svg
          className="hidden md:block absolute bottom-24 left-[6%] w-8 h-8 text-[#78977A]/55 dark:text-[#20B8A6]/35 animate-hp-leaf"
          viewBox="0 0 36 36"
          fill="none"
        >
          <path
            d="M7 28C9 15 18 8 29 7C28 19 21 27 8 29L7 28Z"
            fill="currentColor"
          />
        </svg>
      </motion.div>

      {/* LAYER 4 — ASYMMETRIC EDITORIAL REST STOP LAYOUT */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-end">
          {/* LEFT EDITORIAL COLUMN (5 cols): Calm Storytelling Copy & Compact Grounded Controls */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 lg:pb-16 space-y-5 text-left"
          >
            <p className="text-sm font-semibold text-[#5D7A5F] dark:text-[#20B8A6]">
              Persinggahan Rara
            </p>

            <h2
              id="rara-rest-stop-heading"
              className="text-balance text-3xl sm:text-4xl lg:text-[2.85rem] font-extrabold tracking-[-0.025em] leading-[1.1] text-[#263B35] dark:text-[#F5EBDD]"
            >
              Mampir sebentar, yuk!
            </h2>

            <p className="text-base sm:text-lg text-[#56473B] dark:text-slate-300 leading-relaxed max-w-[34ch]">
              Jauh-jauh menjelajah peta, Rara juga perlu istirahat.
            </p>

            {/* Subtle, compact, naturally integrated controls (NOT bulky full-width buttons) */}
            <div className="pt-2 space-y-2.5">
              <div
                role="group"
                aria-label="Interaksi bersama Rara"
                className="flex flex-wrap items-center gap-2"
              >
                {RARA_COZY_ACTIONS.map((actionId) => {
                  const mode = RARA_COZY_MODES[actionId];
                  const isActive = activeActionId === actionId;

                  return (
                    <motion.button
                      key={actionId}
                      type="button"
                      whileTap={
                        prefersReducedMotion ? undefined : { scale: 0.97 }
                      }
                      onClick={() => setActiveActionId(actionId)}
                      aria-pressed={isActive}
                      data-testid={`rara-action-${actionId}`}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                        isActive
                          ? 'bg-[#263B35] dark:bg-[#20B8A6] text-[#FAF6EE] dark:text-[#0F172A] shadow-xs'
                          : 'bg-[#FFFDF8]/90 dark:bg-slate-900/80 text-[#263B35] dark:text-[#F5EBDD] border border-[#C9B596]/70 dark:border-slate-700 hover:bg-[#FFFDF8] dark:hover:bg-slate-800'
                      }`}
                    >
                      {mode.label}
                    </motion.button>
                  );
                })}
              </div>

              <p className="text-xs text-[#6B5B4E] dark:text-slate-400">
                Pilih obrolan atau klik langsung Rara di bangku kayunya.
              </p>
            </div>
          </motion.div>

          {/* RIGHT SCENE COLUMN (7 cols): Full Open-Air Illustrated Rest Stop Environment */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.18 }}
            transition={{
              duration: 0.65,
              delay: prefersReducedMotion ? 0 : 0.08,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="lg:col-span-7 relative w-full"
          >
            {/* Mobile Speech Bubble (cleanly placed above scene on <sm so nothing overlaps Rara's hat) */}
            <div className="sm:hidden mb-3 flex justify-end pr-2">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`mobile-${activeActionId ?? 'initial'}`}
                  initial={
                    prefersReducedMotion
                      ? false
                      : { opacity: 0, y: 6, scale: 0.97 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? undefined
                      : { opacity: 0, y: -4, scale: 0.97 }
                  }
                  transition={{ duration: 0.2 }}
                  className="relative max-w-[300px] rounded-2xl bg-[#FFFDF9]/95 dark:bg-slate-900/95 border border-[#D4BC97]/80 dark:border-slate-700 px-4 py-3 shadow-xs"
                >
                  <p className="text-sm font-semibold text-[#263B35] dark:text-[#F5EBDD] leading-snug">
                    &ldquo;{activeDialog}&rdquo;
                  </p>
                  <div
                    aria-hidden="true"
                    className="absolute -bottom-2 right-12 w-3.5 h-3.5 bg-[#FFFDF9] dark:bg-slate-900 border-b border-r border-[#D4BC97]/80 dark:border-slate-700 rotate-45"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Proportional Illustrated Campsite Stage (Keeps Rara locked onto the wooden bench at every viewport!) */}
            <div className="relative w-full aspect-[760/440] select-none">
              {/* Desktop & Tablet Speech Bubble — Floating organically above-left of Rara inside the clearing */}
              <div className="hidden sm:flex absolute top-[1%] right-[10%] md:right-[12%] z-30 max-w-[300px] justify-end pointer-events-none">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeActionId ?? 'initial'}
                    initial={
                      prefersReducedMotion
                        ? false
                        : { opacity: 0, y: 8, scale: 0.96 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? undefined
                        : { opacity: 0, y: -6, scale: 0.97 }
                    }
                    transition={{ duration: 0.22 }}
                    data-testid="rara-speech-bubble"
                    aria-live="polite"
                    className="relative rounded-2xl bg-[#FFFDF9]/95 dark:bg-slate-900/95 border border-[#D4BC97]/80 dark:border-slate-700 px-4 py-3 shadow-sm"
                  >
                    <p className="text-sm font-semibold text-[#263B35] dark:text-[#F5EBDD] leading-snug">
                      &ldquo;{activeDialog}&rdquo;
                    </p>
                    <div
                      aria-hidden="true"
                      className="absolute -bottom-2 right-16 w-3.5 h-3.5 bg-[#FFFDF9] dark:bg-slate-900 border-b border-r border-[#D4BC97]/80 dark:border-slate-700 rotate-45"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* BACK & MIDGROUND ENVIRONMENT SVG: Meadow clearing, trees, tent, adventure pack, ground path, wooden bench, unfolded map & compass */}
              <svg
                aria-hidden="true"
                viewBox="0 0 760 440"
                className="pointer-events-none absolute inset-0 w-full h-full z-0"
                fill="none"
              >
                {/* Sunlit grass clearing organically grounded without any card border */}
                <ellipse
                  cx="385"
                  cy="362"
                  rx="360"
                  ry="68"
                  className="fill-[#C5DABF] dark:fill-[#1B3432]"
                />
                <ellipse
                  cx="420"
                  cy="354"
                  rx="275"
                  ry="48"
                  className="fill-[#B9D1B2] dark:fill-[#203D3A]"
                />

                {/* Ground-level sandy trail arrival pad connecting seamlessly to the meadow footpath (strictly on the ground plane, never in sky) */}
                <path
                  d="M278 312 C328 320, 390 344, 488 352"
                  stroke="#E5D0AA"
                  strokeWidth="26"
                  strokeLinecap="round"
                  className="dark:stroke-[#2A3D3F]"
                />
                <g fill="#8B654A" fillOpacity="0.34" className="dark:fill-[#8FB4A5]/35">
                  <ellipse cx="300" cy="316" rx="4.2" ry="2.4" transform="rotate(14 300 316)" />
                  <ellipse cx="332" cy="324" rx="4" ry="2.3" transform="rotate(18 332 324)" />
                  <ellipse cx="424" cy="346" rx="4.2" ry="2.4" transform="rotate(8 424 346)" />
                </g>

                {/* BACK TREES — Left Pine & Leafy Canopy */}
                <g className="animate-map-tree">
                  {/* Soft oak tree behind tent */}
                  <rect x="86" y="218" width="14" height="82" rx="5" fill="#7D5A40" />
                  <circle cx="93" cy="186" r="46" fill="#6D8E6F" />
                  <circle cx="64" cy="204" r="32" fill="#7B9D7D" />
                  <circle cx="122" cy="202" r="30" fill="#5D7D60" />
                </g>
                <g>
                  {/* Second smaller pine left */}
                  <rect x="148" y="246" width="10" height="44" rx="4" fill="#6F4F38" />
                  <polygon points="153,164 118,242 188,242" fill="#557559" />
                  <polygon points="153,196 124,256 182,256" fill="#648668" />
                </g>

                {/* BACK TREES — Far Right Woodland Enclosure */}
                <g style={{ animationDelay: '1.6s' }} className="animate-map-tree">
                  <rect x="656" y="232" width="13" height="78" rx="5" fill="#73523A" />
                  <polygon points="662,124 622,222 702,222" fill="#4F6E54" />
                  <polygon points="662,166 616,256 708,256" fill="#5E8063" />
                  <polygon points="662,208 622,282 702,282" fill="#6E9172" />
                </g>
                <g>
                  <circle cx="712" cy="298" r="24" fill="#769879" />
                  <circle cx="688" cy="306" r="19" fill="#668769" />
                </g>

                {/* COZY SMALL EXPLORER A-FRAME TENT (Left-Center of Clearing) */}
                <g transform="translate(120, 198)">
                  {/* Tent ground shadow */}
                  <ellipse cx="95" cy="136" rx="102" ry="16" fill="#3B4D3E" fillOpacity="0.16" />
                  {/* Back canvas side wall */}
                  <path
                    d="M84 18 L186 128 L128 134 L62 42 Z"
                    fill="#C98A54"
                    stroke="#3E2B1E"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  {/* Front A-frame triangle */}
                  <path
                    d="M84 18 L14 132 L144 132 Z"
                    fill="#E3B182"
                    stroke="#3E2B1E"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                  {/* Cozy dark interior opening */}
                  <path
                    d="M82 54 L46 132 L114 132 Z"
                    fill="#344B42"
                    stroke="#3E2B1E"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  {/* Rolled open cream canvas flap */}
                  <path
                    d="M82 54 Q68 92 44 132 L64 132 Q76 96 82 64 Z"
                    fill="#FAF3E3"
                    stroke="#3E2B1E"
                    strokeWidth="2"
                  />
                  {/* Warm rolled sleeping mat peeking inside */}
                  <ellipse cx="86" cy="126" rx="16" ry="5" fill="#78977A" />
                  {/* Wooden ridge pole & subtle waving camp pennant */}
                  <line x1="84" y1="6" x2="84" y2="22" stroke="#5A3F2B" strokeWidth="3.2" strokeLinecap="round" />
                  <path
                    d="M85 8 L112 13 L85 20 Z"
                    fill="#5D7A5F"
                    stroke="#263B35"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                    className="animate-map-flag"
                  />
                  {/* Tent pegs */}
                  <line x1="8" y1="132" x2="18" y2="128" stroke="#5A3F2B" strokeWidth="2.4" strokeLinecap="round" />
                  <line x1="184" y1="128" x2="194" y2="132" stroke="#5A3F2B" strokeWidth="2.4" strokeLinecap="round" />
                </g>

                {/* RARA'S ADVENTURE TRAVEL SATCHEL LEANING BY THE TENT */}
                <g transform="translate(274, 294)">
                  <ellipse cx="22" cy="40" rx="22" ry="6" fill="#3B4D3E" fillOpacity="0.18" />
                  <rect
                    x="4"
                    y="10"
                    width="36"
                    height="28"
                    rx="8"
                    fill="#8C6245"
                    stroke="#301E16"
                    strokeWidth="2.2"
                  />
                  {/* Flap & brass buckle */}
                  <path
                    d="M4 17 Q22 25 40 17 L40 13 Q40 8 34 8 L10 8 Q4 8 4 13 Z"
                    fill="#A67855"
                    stroke="#301E16"
                    strokeWidth="2"
                  />
                  <rect x="18" y="18" width="8" height="7" rx="2" fill="#E9B98F" stroke="#301E16" strokeWidth="1.6" />
                </g>

                {/* LOW WOODEN STUMP WITH UNFOLDED MAP, BRASS COMPASS & WARM MUG */}
                <g transform="translate(318, 306)">
                  <ellipse cx="64" cy="64" rx="64" ry="12" fill="#3B4D3E" fillOpacity="0.16" />
                  {/* Flat mossy stump base */}
                  <path
                    d="M22 32 L16 62 Q64 70 112 62 L106 32 Z"
                    fill="#8A6549"
                    stroke="#301E16"
                    strokeWidth="2.2"
                  />
                  <ellipse
                    cx="64"
                    cy="32"
                    rx="46"
                    ry="14"
                    fill="#D5B084"
                    stroke="#301E16"
                    strokeWidth="2.2"
                  />

                  {/* Unfolded parchment adventure map */}
                  <path
                    d="M26 28 L52 21 L76 26 L98 20 L102 40 L76 46 L52 40 L24 45 Z"
                    fill="#FBF4E2"
                    stroke="#6B4D37"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  {/* Fold creases */}
                  <line x1="52" y1="21" x2="52" y2="40" stroke="#D8C29E" strokeWidth="1.2" />
                  <line x1="76" y1="26" x2="76" y2="46" stroke="#D8C29E" strokeWidth="1.2" />
                  {/* Tiny adventure trail + X on map */}
                  <path
                    d="M34 36 Q52 29 66 35 T88 31"
                    stroke="#B87A44"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    fill="none"
                  />
                  <path d="M86 28 L92 34 M92 28 L86 34" stroke="#B6543D" strokeWidth="1.7" strokeLinecap="round" />

                  {/* Brass Compass sitting on right edge of map */}
                  <g transform="translate(88, 28)">
                    <circle cx="9" cy="9" r="8.5" fill="#E9B98F" stroke="#301E16" strokeWidth="1.7" />
                    <circle cx="9" cy="9" r="5.8" fill="#FFFDF8" />
                    <polygon points="9,4.5 11,9 9,13.5 7,9" fill="#B6543D" />
                  </g>

                  {/* Small warm camp tea mug next to stump */}
                  <g transform="translate(-4, 34)">
                    <rect x="0" y="6" width="16" height="16" rx="4" fill="#FAF6EE" stroke="#263B35" strokeWidth="1.8" />
                    <path d="M16 10 C21 10 21 18 16 18" stroke="#263B35" strokeWidth="1.8" fill="none" />
                    <path
                      d="M5 2 Q4 -2 6 -5"
                      stroke="#78977A"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      className="animate-hp-float-slow"
                    />
                    <path
                      d="M11 3 Q12 -1 10 -4"
                      stroke="#78977A"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      className="animate-hp-float-delayed"
                    />
                  </g>
                </g>

                {/* RUSTIC WOODEN BENCH WHERE RARA SITS (Right-Center Focal Anchor) */}
                <g transform="translate(446, 286)">
                  {/* Bench ground shadow */}
                  <ellipse cx="96" cy="76" rx="108" ry="15" fill="#3B4D3E" fillOpacity="0.2" />
                  {/* Bench wooden legs */}
                  <rect x="24" y="42" width="15" height="34" rx="4" fill="#6F4F38" stroke="#301E16" strokeWidth="2.2" />
                  <rect x="154" y="42" width="15" height="34" rx="4" fill="#6F4F38" stroke="#301E16" strokeWidth="2.2" />
                  {/* Bench backrest slats (visible behind Rara) */}
                  <rect x="26" y="4" width="12" height="40" rx="4" fill="#7D5A40" stroke="#301E16" strokeWidth="2" />
                  <rect x="156" y="4" width="12" height="40" rx="4" fill="#7D5A40" stroke="#301E16" strokeWidth="2" />
                  <rect x="16" y="8" width="162" height="16" rx="6" fill="#A67A57" stroke="#301E16" strokeWidth="2.2" />
                  {/* Main wooden seat plank */}
                  <rect x="6" y="34" width="182" height="20" rx="8" fill="#B98A63" stroke="#301E16" strokeWidth="2.4" />
                  {/* Wood grain highlight lines */}
                  <line x1="22" y1="42" x2="88" y2="42" stroke="#D5AF86" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.65" />
                  <line x1="112" y1="45" x2="170" y2="45" stroke="#8C6245" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.55" />
                </g>
              </svg>

              {/* RARA SEATED DIRECTLY ON THE WOODEN BENCH (Single Capybara, Authentic Design + Explorer Accessories) */}
              <motion.div
                animate={postureAnimate}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="absolute left-[71.2%] bottom-[21%] -translate-x-1/2 z-10 origin-bottom scale-[0.55] sm:scale-[0.78] md:scale-[0.88] lg:scale-[0.94]"
              >
                <button
                  type="button"
                  onClick={() => {
                    playRaraVoice('greeting');
                    handleTapRara();
                  }}
                  data-testid="rara-companion-mascot"
                  aria-label="Berinteraksi dengan Rara yang sedang beristirahat di bangku kayu"
                  className="relative cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
                >
                  <CapybaraMascot
                    expression={activeExpression}
                    animation={activeAnimation}
                    size="2xl"
                    interactive={false}
                    equippedAccessories={[]}
                    overrideItemRefs={REST_STOP_ACCESSORIES}
                  />
                </button>
              </motion.div>

              {/* FOREGROUND SWAYING GRASS TUFTS & PEBBLES (Overlaps bench legs so Rara is nestled INSIDE the world) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 760 440"
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
                fill="none"
              >
                {/* Left foreground grass cluster */}
                <g className="animate-grass-sway-1">
                  <path
                    d="M92 374 Q84 352 76 344 Q88 354 96 372 Z"
                    className="fill-[#648767] dark:fill-[#2B685F]"
                  />
                  <path
                    d="M104 376 Q105 352 112 342 Q110 358 110 376 Z"
                    className="fill-[#7AA07D] dark:fill-[#38867A]"
                  />
                </g>

                {/* Center grass near stump & map */}
                <g className="animate-grass-sway-2">
                  <path
                    d="M294 378 Q288 360 282 354 Q292 362 298 378 Z"
                    className="fill-[#6D8F70] dark:fill-[#2B685F]"
                  />
                  <path
                    d="M306 380 Q309 362 316 356 Q313 368 312 380 Z"
                    className="fill-[#7FA482] dark:fill-[#38867A]"
                  />
                </g>

                {/* Grass hugging wooden bench legs */}
                <g className="animate-grass-sway-1">
                  <path
                    d="M466 364 Q460 348 454 342 Q464 350 470 364 Z"
                    className="fill-[#648767] dark:fill-[#2B685F]"
                  />
                  <path
                    d="M476 366 Q478 350 484 344 Q482 356 481 366 Z"
                    className="fill-[#7CA27F] dark:fill-[#38867A]"
                  />
                </g>
                <g className="animate-grass-sway-2">
                  <path
                    d="M622 366 Q628 346 636 338 Q626 350 618 366 Z"
                    className="fill-[#648767] dark:fill-[#2B685F]"
                  />
                  <path
                    d="M610 368 Q609 352 602 346 Q606 358 606 368 Z"
                    className="fill-[#7AA07D] dark:fill-[#38867A]"
                  />
                </g>

                {/* Natural warm meadow pebbles & tiny wildflowers (NO stars) */}
                <ellipse cx="222" cy="374" rx="8" ry="4" fill="#B5A48B" fillOpacity="0.6" />
                <ellipse cx="236" cy="378" rx="5" ry="2.8" fill="#A08E74" fillOpacity="0.55" />
                <circle cx="146" cy="368" r="3" fill="#F8E2B4" />
                <circle cx="562" cy="378" r="3" fill="#F8E2B4" />
                <circle cx="576" cy="374" r="2.4" fill="#E9B98F" />
              </svg>
            </div>
          </motion.div>
        </div>
      </div>

      {/* ANCHORED BOTTOM WAVE TRANSITION INTO FAQ & CTA (#FAF6EE) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px inset-x-0 z-20"
      >
        <svg
          className="w-full h-10 sm:h-14 block"
          viewBox="0 0 1440 64"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 32 C320 6, 680 56, 1040 28 C1240 12, 1360 24, 1440 34 L1440 64 L0 64 Z"
            className="fill-[#FAF6EE] dark:fill-[#151E2E]"
          />
        </svg>
      </div>
    </section>
  );
}
