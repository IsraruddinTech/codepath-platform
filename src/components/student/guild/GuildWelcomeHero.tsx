import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Heart,
  ScrollText,
  Terminal,
} from 'lucide-react';
import { CapybaraMascot } from '../../common/CapybaraMascot';
import { playRaraVoice } from '../../../lib/rara-voice';
import type { CompanionFullData } from '../../../types';
import type {
  GuildWelcomeQuestSummary,
  RaraGuildPoseId,
  RaraGuildStateResult,
} from '../guild-hall-utils';

interface GuildWelcomeHeroProps {
  userName: string;
  isAuthenticated: boolean;
  raraState: RaraGuildStateResult;
  onSelectPose: (pose: RaraGuildPoseId) => void;
  quest: GuildWelcomeQuestSummary;
  companionData: CompanionFullData | null;
  hasProgress: boolean;
  onPrimaryAction: () => void;
  onNavigate: (view: string) => void;
}

const POSE_BUTTONS: { id: RaraGuildPoseId; label: string }[] = [
  { id: 'greet', label: 'Sapa' },
  { id: 'point', label: 'Misi' },
  { id: 'read', label: 'Jurnal' },
  { id: 'encourage', label: 'Semangat' },
  { id: 'rest', label: 'Istirahat' },
];

/**
 * SECTION 01 — GUILD WELCOME
 * Personal Royal Guild Hall headquarters blending greeting, Rara, quest parchment, and quick actions
 * without repeating Rara or greeting copy across multiple cards.
 */
export function GuildWelcomeHero({
  userName,
  isAuthenticated,
  raraState,
  onSelectPose,
  quest,
  companionData,
  hasProgress,
  onPrimaryAction,
  onNavigate,
}: GuildWelcomeHeroProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.section
      aria-label="Guild Welcome"
      data-testid="guild-welcome-section"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-[28px] border border-[#C8AA7E]/75 dark:border-slate-800 bg-gradient-to-br from-[#FAF3E3] via-[#F7EEDB] to-[#EFE2C6] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 shadow-[0_18px_42px_-26px_rgba(78,56,34,0.28)] dark:shadow-none"
    >
      {/* Top Carved Timber Cornice */}
      <div
        aria-hidden="true"
        className="h-2.5 w-full bg-gradient-to-r from-[#7A563C] via-[#9B7050] to-[#7A563C] dark:from-slate-800 dark:via-slate-700 dark:to-slate-800"
      />

      {/* Storybook Guild Hall Architectural Backdrop SVG */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 380"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-50 dark:opacity-20"
        fill="none"
      >
        <defs>
          <radialGradient id="guild-lantern-glow" cx="50%" cy="40%" r="50%">
            <stop offset="0%" stopColor="#F5C96B" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F5C96B" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Stone Wall Pilasters */}
        <rect x="0" y="0" width="28" height="380" fill="#DFC9A4" fillOpacity="0.45" />
        <rect x="1172" y="0" width="28" height="380" fill="#DFC9A4" fillOpacity="0.45" />
        <line x1="28" y1="0" x2="28" y2="380" stroke="#B6966C" strokeOpacity="0.35" />
        <line x1="1172" y1="0" x2="1172" y2="380" stroke="#B6966C" strokeOpacity="0.35" />

        {/* Subtle Stone Masonry Lines */}
        <path
          d="M40 86 H260 M920 74 H1160 M60 280 H210 M960 296 H1150"
          stroke="#C2A57D"
          strokeOpacity="0.28"
          strokeWidth="1.2"
        />

        {/* Arched Castle Window Overlooking Knowledge Kingdom (Center-Right background) */}
        <g transform="translate(650, 34)">
          <path
            d="M14 230 V106 C14 44 64 12 110 12 C156 12 206 44 206 106 V230 Z"
            fill="#E7EFE6"
            stroke="#9E7E56"
            strokeWidth="3"
          />
          <path
            d="M24 226 V108 C24 54 68 24 110 24 C152 24 196 54 196 108 V226 Z"
            fill="#DCEAD9"
          />
          {/* Distant Kingdom Hills & Spire */}
          <path
            d="M24 185 Q72 152 120 174 Q162 152 196 180 V226 H24 Z"
            fill="#9BB89D"
            fillOpacity="0.55"
          />
          <path
            d="M96 164 V116 L110 92 L124 116 V164 Z"
            fill="#78977A"
            fillOpacity="0.55"
          />
          {/* Window Mullions */}
          <line x1="110" y1="24" x2="110" y2="226" stroke="#9E7E56" strokeWidth="2.4" />
          <line x1="24" y1="138" x2="196" y2="138" stroke="#9E7E56" strokeWidth="2.4" />
        </g>

        {/* Hanging Warm Brass Lantern */}
        <g transform="translate(565, 0)" className={prefersReducedMotion ? '' : 'animate-guild-lantern'}>
          <line x1="25" y1="0" x2="25" y2="42" stroke="#6F5139" strokeWidth="2.5" />
          <circle cx="25" cy="70" r="54" fill="url(#guild-lantern-glow)" />
          <path
            d="M16 44 H34 L38 52 L34 86 H16 L12 52 Z"
            fill="#FFF3C8"
            stroke="#7A563C"
            strokeWidth="2"
          />
          <path d="M12 52 H38 M15 86 H35" stroke="#7A563C" strokeWidth="2.2" />
        </g>

        {/* Hanging Royal Guild Crest Banner on Left Stone Pillar */}
        <g transform="translate(1070, 26)">
          <rect x="0" y="0" width="64" height="6" rx="3" fill="#8B654A" />
          <path d="M8 6 H56 V88 L32 72 L8 88 Z" fill="#263B35" fillOpacity="0.82" />
          <circle cx="32" cy="40" r="13" stroke="#E9B98F" strokeWidth="2" />
          <path
            d="M27 40 L31 44 L38 35"
            stroke="#E9B98F"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>

      <div className="relative z-10 px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-center">
          {/* LEFT ZONE (7 cols): Single Personal Greeting + Quest Parchment + Primary CTA + Quick Actions */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#8B654A] dark:text-[#E9B98F]">
                <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Rara&apos;s Royal Guild Hall</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#597C5C] dark:text-[#9BB89D]">
                  Markas Pribadi Knowledge Kingdom
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight leading-[1.18] [text-wrap:balance]">
                Halo, {userName}!
              </h1>

              <p className="text-sm sm:text-[15px] text-[#5C4B3E] dark:text-slate-300 max-w-xl leading-relaxed">
                {!isAuthenticated
                  ? 'Selamat datang di Royal Guild Hall. Masuk untuk mencatat perjalanan belajarmu, atau jelajahi jalurnya langsung.'
                  : hasProgress
                  ? 'Selamat datang kembali. Mau melanjutkan belajar atau mencoba sesuatu yang baru?'
                  : 'Selamat datang di markasmu. Yuk pilih bahasa pertamamu dan mulai langkah awal bersama Rara.'}
              </p>
            </div>

            {/* Pinned Wooden & Parchment Quest Note (Strictly real next step, zero fake daily rewards) */}
            <div
              data-testid="guild-quest-board"
              className={`relative rounded-2xl bg-[#FFFDF8]/95 dark:bg-slate-950/85 border border-[#C9AD84]/75 dark:border-slate-700 px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_8px_22px_-16px_rgba(78,56,34,0.3)] dark:shadow-none ${
                prefersReducedMotion ? '' : 'animate-guild-parchment'
              }`}
            >
              {/* Brass Corner Pin */}
              <span
                aria-hidden="true"
                className="absolute top-3 right-3.5 w-2.5 h-2.5 rounded-full bg-[#B98C4B] ring-2 ring-[#E9B98F]/45"
              />

              <div className="flex items-start gap-3 pr-5">
                <div className="w-9 h-9 rounded-xl bg-[#EFE2C6] dark:bg-slate-800 border border-[#C9AD84]/60 dark:border-slate-700 flex items-center justify-center shrink-0 mt-0.5 text-[#8B654A] dark:text-[#E9B98F]">
                  <ScrollText className="w-4.5 h-4.5" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[11px] font-bold tracking-wide text-[#8B654A] dark:text-[#E9B98F]">
                    {quest.kicker}
                  </div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#263B35] dark:text-[#F7F0E4] leading-snug line-clamp-2 sm:truncate">
                    {quest.title}
                  </h2>
                  <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
                    {quest.subtitle}
                  </p>
                </div>
              </div>
            </div>

            {/* Single Primary CTA + Compact Quick Actions */}
            <div className="space-y-3 pt-0.5">
              <div>
                <button
                  type="button"
                  data-testid="guild-primary-cta"
                  onClick={onPrimaryAction}
                  className="guild-tactile-btn whitespace-nowrap shrink-0 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
                >
                  <span>{quest.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="quick-action-playground"
                  onClick={() => onNavigate('playground')}
                  className="guild-tactile-btn whitespace-nowrap shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFFDF8]/90 hover:bg-[#EFE4CC] dark:bg-slate-800/90 dark:hover:bg-slate-800 border border-[#C9AD84]/70 dark:border-slate-700 text-[#263B35] dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
                >
                  <Terminal className="w-3.5 h-3.5 text-[#597C5C] dark:text-[#20B8A6] shrink-0" aria-hidden="true" />
                  <span>Buka Playground</span>
                </button>

                <button
                  type="button"
                  data-testid="quick-action-paths"
                  onClick={() => onNavigate('learning-paths')}
                  className="guild-tactile-btn whitespace-nowrap shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFFDF8]/90 hover:bg-[#EFE4CC] dark:bg-slate-800/90 dark:hover:bg-slate-800 border border-[#C9AD84]/70 dark:border-slate-700 text-[#263B35] dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#8B654A] dark:text-[#E9B98F] shrink-0" aria-hidden="true" />
                  <span>Lihat Jalur Belajar</span>
                </button>

                {isAuthenticated && companionData && (
                  <button
                    type="button"
                    data-testid="quick-action-companion"
                    onClick={() => onNavigate('companion')}
                    className="guild-tactile-btn whitespace-nowrap shrink-0 min-h-[38px] px-2.5 py-1.5 rounded-xl text-[#605043] hover:text-[#263B35] hover:bg-[#EFE4CC]/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
                  >
                    <Heart className="w-3.5 h-3.5 text-[#C66D51] dark:text-[#E9B98F] shrink-0" aria-hidden="true" />
                    <span>Ruang {companionData.profile.name || 'Rara'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT ZONE (5 cols): Authentic Rara Guide + Adjacent Speech Bubble + Pose Controls */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-end">
            <div className="w-full max-w-md rounded-2xl bg-[#FFFDF8]/85 dark:bg-slate-900/80 border border-[#C9AD84]/65 dark:border-slate-700/80 px-4 py-4 sm:px-5 sm:py-5 backdrop-blur-[2px]">
              {/* Rara Speech + Mascot Split */}
              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
                {/* Fixed Anchor Mascot Box — prevents layout shift or clipping on interaction */}
                <button
                  type="button"
                  data-testid="guild-rara-avatar"
                  onClick={() => {
                    const nextPose = raraState.poseId === 'greet' ? 'encourage' : 'greet';
                    playRaraVoice('welcome_back');
                    onSelectPose(nextPose);
                  }}
                  aria-label="Sapa Rara di Royal Guild Hall"
                  className="relative shrink-0 w-[132px] h-[132px] flex items-end justify-center rounded-2xl bg-[#F7EEDB]/80 dark:bg-slate-800/70 border border-[#D8B995]/55 dark:border-slate-700 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] group"
                >
                  <motion.div
                    key={raraState.poseId}
                    initial={prefersReducedMotion ? false : { y: -3, scale: 0.98 }}
                    animate={{ y: 0, scale: 1 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="origin-bottom"
                  >
                    <CapybaraMascot
                      expression={raraState.expression}
                      animation={prefersReducedMotion ? 'none' : raraState.animation}
                      size="lg"
                      interactive={false}
                      profile={companionData?.profile}
                      equippedAccessories={companionData?.equipped}
                      voiceKey="welcome_back"
                    />
                  </motion.div>
                </button>

                {/* Speech Scroll & Pose Label */}
                <div className="flex-1 min-w-0 text-center sm:text-left lg:text-center xl:text-left space-y-2">
                  <div className="flex items-center justify-center sm:justify-start lg:justify-center xl:justify-start gap-2 text-[11px] font-bold text-[#8B654A] dark:text-[#E9B98F]">
                    <span>{companionData?.profile?.name || 'Rara'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#597C5C] dark:text-[#9BB89D]">{raraState.poseLabel}</span>
                  </div>

                  <p
                    data-testid="guild-rara-speech"
                    className="min-h-[44px] text-xs sm:text-[13px] font-semibold text-[#263B35] dark:text-[#F7F0E4] leading-relaxed"
                  >
                    &ldquo;{raraState.speechText}&rdquo;
                  </p>
                </div>
              </div>

              {/* Compact Interactive Pose Switcher */}
              <div
                role="group"
                aria-label="Interaksi dengan Rara"
                className="mt-3.5 pt-3 border-t border-[#D8B995]/45 dark:border-slate-800 flex flex-wrap items-center justify-center sm:justify-start gap-1.5"
              >
                {POSE_BUTTONS.map((btn) => {
                  const active = raraState.poseId === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      data-testid={`rara-pose-${btn.id}`}
                      aria-pressed={active}
                      onClick={() => onSelectPose(btn.id)}
                      className={`whitespace-nowrap shrink-0 min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                        active
                          ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#20B8A6] dark:text-[#111827]'
                          : 'bg-[#F5EAD3]/80 text-[#605043] hover:text-[#263B35] hover:bg-[#EBD9B7] dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
