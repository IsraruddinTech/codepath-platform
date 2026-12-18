import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Compass, Feather } from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { playRaraVoice } from '../../lib/rara-voice';
import type {
  KingdomRegionConfig,
  RaraKingdomEvent,
  RaraKingdomMessageResult,
} from './knowledge-kingdom-data';

interface RarasAdventureJournalProps {
  region: KingdomRegionConfig;
  raraState: RaraKingdomMessageResult;
  activeEvent: RaraKingdomEvent;
  selectedModuleTitle?: string;
  onSelectAction: (action: 'greet' | 'point_map' | 'note' | 'rest') => void;
}

const FIELD_NOTE_ACTIONS: {
  id: 'greet' | 'point_map' | 'note' | 'rest';
  label: string;
}[] = [
  { id: 'greet', label: 'Sapa Rara' },
  { id: 'point_map', label: 'Tunjuk peta' },
  { id: 'note', label: 'Baca catatan' },
  { id: 'rest', label: 'Istirahat sebentar' },
];

/**
 * EXPLORER'S FIELD NOTES
 * Open two-page illustrated sketchbook spread bound by a stitched leather center spine:
 * - Left Page: Hand-sketched nature vignette, compass, scroll, & Beranda-consistent Rara
 * - Right Page: Aged ruled parchment notes with active location context & Rara interactions
 * Note: Never duplicates map progress bars or totals.
 */
export function RarasAdventureJournal({
  region,
  raraState,
  activeEvent,
  selectedModuleTitle,
  onSelectAction,
}: RarasAdventureJournalProps) {
  const framerReducedMotion = useReducedMotion();
  const [mqReducedMotion, setMqReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setMqReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const prefersReducedMotion = Boolean(framerReducedMotion || mqReducedMotion);

  const outerMotion = prefersReducedMotion
    ? undefined
    : raraState.reactionMood === 'greeting' || raraState.reactionMood === 'celebrating'
    ? { y: [0, -6, 1, 0], rotate: [0, -1.5, 1.5, 0] }
    : raraState.reactionMood === 'reading' ||
      raraState.reactionMood === 'pointing' ||
      raraState.reactionMood === 'thinking'
    ? { y: [0, -2, 0], rotate: [-1.2, 1.2, 0] }
    : raraState.reactionMood === 'rest'
    ? { y: 2, scale: 0.985, opacity: 0.96 }
    : { y: 0, rotate: 0, scale: 1, opacity: 1 };

  return (
    <motion.aside
      aria-label="Explorer's Field Notes"
      data-testid="raras-adventure-journal"
      data-mood={raraState.reactionMood}
      initial={prefersReducedMotion ? false : { opacity: 0.92, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
      className="relative"
    >
      {/* Two-Page Open Sketchbook Cover & Binding Shadow */}
      <div
        data-testid="explorers-field-notes"
        className="relative rounded-[28px] bg-[#D9C09A] dark:bg-slate-800/80 p-1.5 sm:p-2 shadow-[0_18px_36px_-22px_rgba(78,56,34,0.34)] dark:shadow-none border border-[#B9966B]/70 dark:border-slate-700"
      >
        <div className="relative grid grid-cols-1 md:grid-cols-12 rounded-[22px] bg-[#FAF2E1] dark:bg-slate-900 overflow-hidden border border-[#C9AD84]/70 dark:border-slate-800">
          {/* Center Bound Spine Shadow + Stitched Leather Tabs on Desktop */}
          <div
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute inset-y-0 left-[41.666%] -translate-x-1/2 w-8 z-20"
            style={{
              background:
                'linear-gradient(to right, rgba(139,101,74,0) 0%, rgba(139,101,74,0.14) 46%, rgba(92,68,48,0.28) 50%, rgba(139,101,74,0.12) 54%, rgba(139,101,74,0) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="hidden md:flex flex-col justify-evenly items-center pointer-events-none absolute inset-y-6 left-[41.666%] -translate-x-1/2 z-30"
          >
            {[0, 1, 2, 3, 4].map((stitch) => (
              <span
                key={stitch}
                className="w-3.5 h-1.5 rounded-full bg-[#7A563C]/60 dark:bg-slate-600 shadow-2xs"
              />
            ))}
          </div>

          {/* LEFT SKETCHBOOK PAGE (5 cols): Hand-Sketched Field Illustration + Rara */}
          <div className="md:col-span-5 relative px-4 py-5 sm:px-7 sm:py-7 bg-gradient-to-br from-[#F7EEDB] via-[#FAF2E1] to-[#F3E7CE] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 border-b md:border-b-0 md:border-r border-[#C9AD84]/50 dark:border-slate-800 flex flex-col items-center justify-between gap-3">
            {/* Subtle Botanical Sketch Margin Header */}
            <div className="w-full flex items-center justify-between gap-2 text-[11px] font-semibold text-[#8B654A] dark:text-[#E9B98F]">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Sketsa Lapangan</span>
              </span>
              <span className="font-mono tabular-nums text-[10px] opacity-80 text-right">
                {region.regionName}
              </span>
            </div>

            {/* Speech Bubble Anchored Above Rara */}
            <div className="min-h-[38px] max-w-full flex items-center justify-center">
              <motion.div
                key={`${raraState.reactionMood}-${activeEvent}-${raraState.bubbleText}`}
                initial={prefersReducedMotion ? false : { opacity: 0.72, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                data-testid="adventure-journal-bubble"
                className="relative max-w-full rounded-2xl bg-[#FFFDF9] dark:bg-slate-800 border border-[#D8B995]/80 dark:border-slate-700 px-3.5 py-1.5 shadow-xs"
              >
                <p className="text-xs font-semibold text-[#263B35] dark:text-[#F5EBDD] whitespace-normal text-center sm:whitespace-nowrap">
                  &ldquo;{raraState.bubbleText}&rdquo;
                </p>
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 bg-[#FFFDF9] dark:bg-slate-800 border-b border-r border-[#D8B995]/80 dark:border-slate-700 rotate-45"
                />
              </motion.div>
            </div>

            {/* Nature Knoll + Sketch Vignette + Beranda-Consistent Rara */}
            <div className="relative flex flex-col items-center justify-end pt-1">
              <div className="relative flex items-end justify-center">
                {/* Soft Sunlit Meadow Halo */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-36 h-36 rounded-full bg-[#EFE0C6]/75 dark:bg-[#20B8A6]/10"
                />

                {/* Rolled Parchment Scroll & Botanical Sketch */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 42 32"
                  className="w-9 h-7 -mr-2 mb-0.5 shrink-0 relative z-10"
                  fill="none"
                >
                  <rect
                    x="6"
                    y="15"
                    width="28"
                    height="12"
                    rx="4"
                    fill="#FAF2DF"
                    stroke="#8B654A"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="9"
                    cy="21"
                    r="3"
                    fill="#E9B98F"
                    stroke="#6B5341"
                    strokeWidth="1.3"
                  />
                  <path d="M18 15 V27" stroke="#C66D51" strokeWidth="2.5" />
                </svg>

                <motion.button
                  type="button"
                  onClick={() => {
                    playRaraVoice('greeting');
                    onSelectAction('greet');
                  }}
                  aria-label="Sapa Rara di Explorer's Field Notes"
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  className="relative z-10 flex items-end justify-center cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] rounded-2xl p-1"
                >
                  <motion.div
                    key={`${region.key}-${raraState.mascotExpression}`}
                    initial={prefersReducedMotion ? false : { opacity: 0.85, scale: 0.98 }}
                    animate={outerMotion || { opacity: 1, scale: 1 }}
                    transition={{ duration: 0.16 }}
                    data-testid="adventure-journal-rara"
                  >
                    <CapybaraMascot
                      expression={raraState.mascotExpression}
                      animation={prefersReducedMotion ? 'none' : raraState.mascotAnimation}
                      size="lg"
                      interactive={false}
                    />
                  </motion.div>
                </motion.button>

                {/* Swaying Field Grass */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className={`w-5 h-5 -ml-2 mb-0.5 shrink-0 relative z-10 text-[#6D8B62] ${
                    prefersReducedMotion ? '' : 'animate-grass-sway-1'
                  }`}
                  fill="none"
                >
                  <path
                    d="M8 22 Q5 13 2 10 M11 22 Q12 11 16 7 M14 22 Q18 15 21 12"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div
                aria-hidden="true"
                className="relative z-10 w-44 sm:w-48 h-3 rounded-full bg-gradient-to-r from-[#8BA780] via-[#78977A] to-[#8BA780] dark:from-[#263B35] dark:via-[#345047] dark:to-[#263B35] border border-[#263B35]/30"
              />
            </div>

            <p className="text-[11px] text-center text-[#605043] dark:text-slate-400 leading-snug max-w-xs">
              {region.environmentSummary}
            </p>
          </div>

          {/* RIGHT PARCHMENT PAGE (7 cols): Aged Ruled Field Notes */}
          <div
            className="md:col-span-7 relative px-4 py-5 sm:px-9 sm:py-7 bg-[#FCF6E8] dark:bg-slate-900/95 flex flex-col justify-between gap-4 sm:gap-5"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, rgba(186, 152, 110, 0.14) 31px, rgba(186, 152, 110, 0.14) 32px)',
            }}
          >
            {/* Margin Ink Rule */}
            <div
              aria-hidden="true"
              className="hidden sm:block absolute inset-y-0 left-9 w-px bg-[#DFAA7D]/45 dark:bg-slate-800"
            />

            {/* Woven Ribbon Bookmark */}
            <div
              aria-hidden="true"
              className={`absolute top-0 right-4 sm:right-7 w-5 h-11 rounded-b-sm opacity-90 transition-colors duration-300 ${
                prefersReducedMotion ? '' : 'animate-chronicle-bookmark'
              }`}
              style={{ backgroundColor: region.accentHex }}
            />

            {/* Subtle Field Compass Watermark */}
            <svg
              aria-hidden="true"
              viewBox="0 0 48 48"
              className="hidden sm:block absolute bottom-3 right-4 w-11 h-11 opacity-20 text-[#8B654A] pointer-events-none"
              fill="none"
            >
              <circle
                cx="24"
                cy="24"
                r="18"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <polygon points="24,8 27,21 24,18 21,21" fill="currentColor" />
              <polygon points="24,40 27,27 24,30 21,27" fill="currentColor" />
              <polygon points="8,24 21,21 18,24 21,27" fill="currentColor" />
              <polygon points="40,24 27,21 30,24 27,27" fill="currentColor" />
            </svg>

            <div className="relative sm:pl-6 space-y-4">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 border-b border-[#D8B995]/60 dark:border-slate-800 pb-3 pr-9">
                <span className="inline-flex items-center gap-1.5 text-base sm:text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight">
                  <Feather className="w-4 h-4 text-[#8B654A] shrink-0" aria-hidden="true" />
                  <h2>Explorer&apos;s Field Notes</h2>
                </span>
                <span aria-hidden="true" className="text-[#C9A47C] dark:text-slate-600">
                  ·
                </span>
                <span className={`text-xs font-bold ${region.accentTextClass}`}>
                  {raraState.headline}
                </span>
              </div>

              {/* Contextual Active Location Callout (Plain Typography, Zero Pills) */}
              <div className="text-xs text-[#605043] dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-[#263B35] dark:text-slate-200">
                  {region.languageName} ({region.regionName})
                </span>
                {selectedModuleTitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-md">{selectedModuleTitle}</span>
                  </>
                )}
              </div>

              <div className="py-1 min-h-[60px]">
                <motion.div
                  key={raraState.message}
                  initial={prefersReducedMotion ? false : { opacity: 0.72, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                >
                  <p
                    data-testid="adventure-journal-message"
                    className="text-sm sm:text-[15.5px] font-medium text-[#263B35] dark:text-slate-100 leading-relaxed max-w-2xl"
                  >
                    &ldquo;{raraState.message}&rdquo;
                  </p>
                </motion.div>
              </div>
            </div>

            <nav
              aria-label="Interaksi dengan Rara di Explorer's Field Notes"
              className="relative sm:pl-6 flex flex-wrap items-center gap-x-4 gap-y-1 sm:gap-x-5 sm:gap-y-2 text-xs sm:text-[13px] pt-2 border-t border-[#D8B995]/45 dark:border-slate-800"
            >
              {FIELD_NOTE_ACTIONS.map((item) => {
                const isSelected = activeEvent === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`adventure-action-${item.id}`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectAction(item.id)}
                    className={`min-h-[40px] cursor-pointer pb-1 border-b-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] whitespace-nowrap ${
                      isSelected
                        ? 'font-bold text-[#263B35] dark:text-[#20B8A6] border-[#263B35] dark:border-[#20B8A6]'
                        : 'font-medium text-[#605043] dark:text-slate-400 border-transparent hover:text-[#263B35] dark:hover:text-slate-200 hover:border-[#D8B995]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>
    </motion.aside>
  );
}
