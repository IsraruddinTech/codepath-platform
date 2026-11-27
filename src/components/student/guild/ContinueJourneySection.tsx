import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Clock, Compass } from 'lucide-react';
import { LanguageIcon } from '../LanguageIcon';
import type { ContinueJourneySummary } from '../guild-hall-utils';

interface ContinueJourneySectionProps {
  summary: ContinueJourneySummary;
  onOpenLesson: (lessonId: string) => void;
  onOpenPaths: () => void;
}

/**
 * SECTION 03 — CONTINUE YOUR JOURNEY
 * Replaces the redundant full syllabus grid with at most 1–2 relevant active lessons
 * or a clean empty state pointing to Jalur Belajar.
 */
export function ContinueJourneySection({
  summary,
  onOpenLesson,
  onOpenPaths,
}: ContinueJourneySectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const items = [summary.primaryItem, summary.secondaryItem].filter(
    (item): item is NonNullable<typeof item> => Boolean(item)
  );

  return (
    <motion.section
      aria-label="Continue Your Journey"
      data-testid="continue-journey-section"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-3.5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight">
            Continue Your Journey
          </h2>
          <span aria-hidden="true" className="text-[#C9A47C] dark:text-slate-600">
            ·
          </span>
          <span className="text-xs text-[#605043] dark:text-slate-400">
            Materi terakhirmu di Knowledge Kingdom
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenPaths}
          className="text-xs font-semibold text-[#8B654A] dark:text-[#20B8A6] hover:underline inline-flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] rounded"
        >
          <span>Lihat Jalur Belajar</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {!summary.hasProgress || items.length === 0 ? (
        <div
          data-testid="continue-journey-empty"
          className="rounded-2xl border border-[#C9AD84]/70 dark:border-slate-800 bg-[#FAF3E3] dark:bg-slate-900 px-5 py-6 sm:px-7 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFE2C6] dark:bg-slate-800 border border-[#C9AD84]/60 dark:border-slate-700 flex items-center justify-center shrink-0 text-[#597C5C] dark:text-[#20B8A6]">
              <Compass className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm sm:text-base font-bold text-[#263B35] dark:text-[#F7F0E4]">
                Belum mulai belajar? Pilih bahasa yang ingin kamu pelajari, yuk!
              </p>
              <p className="text-xs text-[#605043] dark:text-slate-400">
                Tersedia jalur JavaScript, HTML, CSS, dan Python yang siap kamu jelajahi satu per satu.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="continue-journey-explore-btn"
            onClick={onOpenPaths}
            className="guild-tactile-btn whitespace-nowrap shrink-0 min-h-[42px] px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Jelajahi Jalur Belajar</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 ${
            items.length > 1 ? 'lg:grid-cols-2' : ''
          } gap-4`}
        >
          {items.map((item, idx) => (
            <article
              key={item.path.id}
              data-testid={`continue-journey-card-${idx}`}
              className="rounded-2xl border border-[#C9AD84]/75 dark:border-slate-800 bg-[#FFFDF8] dark:bg-slate-900 p-5 sm:p-6 shadow-[0_10px_28px_-22px_rgba(78,56,34,0.24)] dark:shadow-none flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#FAF2E1] dark:bg-slate-800 border border-[#D8B995]/65 dark:border-slate-700 flex items-center justify-center shrink-0">
                  <LanguageIcon stationKey={item.languageKey} className="w-8 h-8" />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#8B654A] dark:text-[#E9B98F]">
                    <span>{item.path.language}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{item.module.title}</span>
                  </div>

                  <h3 className="text-base sm:text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4] leading-snug">
                    {item.lesson.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#605043] dark:text-slate-400 tabular-nums pt-0.5">
                    <span>
                      Progres {item.path.language}: {item.completedInPath}/{item.totalInPath} materi ({item.pathPercentage}%)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {item.lesson.estimatedMinutes} menit
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="w-full h-2 rounded-full bg-[#EFE4CC] dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#78977A] dark:bg-[#20B8A6] transition-all duration-500 ease-out"
                    style={{ width: `${item.pathPercentage}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#605043] dark:text-slate-400 tabular-nums">
                    Bab ini: {item.completedInModule}/{item.totalInModule} selesai
                  </span>

                  <button
                    type="button"
                    data-testid={`continue-lesson-btn-${item.lesson.id}`}
                    onClick={() => onOpenLesson(item.lesson.id)}
                    className="guild-tactile-btn whitespace-nowrap shrink-0 min-h-[40px] px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Lanjutkan Belajar</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </motion.section>
  );
}
