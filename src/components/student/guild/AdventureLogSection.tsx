import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Feather,
  HelpCircle,
  Terminal,
} from 'lucide-react';
import {
  formatGuildRelativeDate,
  type AdventureLogEntry,
  type AdventureLogKind,
} from '../guild-hall-utils';

interface AdventureLogSectionProps {
  entries: AdventureLogEntry[];
  onOpenLesson: (lessonId: string) => void;
  onOpenQuiz: (moduleId: string) => void;
  onNavigate: (view: string) => void;
}

function EntryIcon({ kind }: { kind: AdventureLogKind }) {
  switch (kind) {
    case 'lesson_completed':
      return <CheckCircle2 className="w-4 h-4 text-[#597C5C] dark:text-[#20B8A6]" aria-hidden="true" />;
    case 'lesson_opened':
      return <BookOpen className="w-4 h-4 text-[#8B654A] dark:text-[#E9B98F]" aria-hidden="true" />;
    case 'quiz_passed':
    case 'quiz_attempted':
      return <HelpCircle className="w-4 h-4 text-[#C98A1E] dark:text-[#F4CA54]" aria-hidden="true" />;
    case 'playground_completed':
    case 'challenge_accepted':
    case 'challenge_retry':
    default:
      return <Terminal className="w-4 h-4 text-[#597C5C] dark:text-[#20B8A6]" aria-hidden="true" />;
  }
}

/**
 * SECTION 05 — ADVENTURE LOG
 * Travel journal displaying up to 5 real chronological learning/challenge/playground activities
 * or a concise horizontal parchment empty state (never a tall blank container or duplicate mascot).
 */
export function AdventureLogSection({
  entries,
  onOpenLesson,
  onOpenQuiz,
  onNavigate,
}: AdventureLogSectionProps) {
  const prefersReducedMotion = useReducedMotion();

  const handleEntryClick = (entry: AdventureLogEntry) => {
    if (entry.actionTarget.type === 'lesson') {
      onOpenLesson(entry.actionTarget.lessonId);
    } else if (entry.actionTarget.type === 'quiz') {
      onOpenQuiz(entry.actionTarget.moduleId);
    } else {
      onNavigate('playground');
    }
  };

  return (
    <motion.section
      aria-label="Adventure Log"
      data-testid="adventure-log-section"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: 0.17, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-[24px] border border-[#C9AD84]/70 dark:border-slate-800 bg-[#FCF6E8] dark:bg-slate-900 shadow-[0_10px_28px_-22px_rgba(78,56,34,0.22)] dark:shadow-none overflow-hidden"
    >
      <div className="px-5 py-4 sm:px-7 border-b border-[#D8BE98]/65 dark:border-slate-800 flex flex-wrap items-baseline justify-between gap-2 bg-[#FAF2E1]/80 dark:bg-slate-900">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-2">
            <Feather className="w-4 h-4 text-[#8B654A] dark:text-[#E9B98F] shrink-0" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight">
              Adventure Log
            </h2>
          </span>
          <span aria-hidden="true" className="text-[#C9A47C] dark:text-slate-600">
            ·
          </span>
          <span className="text-xs text-[#605043] dark:text-slate-400">
            Jurnal aktivitas terakhirmu
          </span>
        </div>

        {entries.length > 0 && (
          <span className="text-xs text-[#8B654A] dark:text-slate-400 tabular-nums">
            {entries.length} catatan terbaru
          </span>
        )}
      </div>

      {entries.length === 0 ? (
        <div
          data-testid="adventure-log-empty"
          className="px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <p className="text-xs sm:text-sm text-[#5C4B3E] dark:text-slate-300 leading-relaxed">
            Jurnalmu masih kosong. Mulai belajar atau coba eksperimen pertamamu!
          </p>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('learning-paths')}
              className="guild-tactile-btn whitespace-nowrap min-h-[38px] px-4 py-1.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold cursor-pointer"
            >
              Jelajahi Jalur Belajar
            </button>
            <button
              type="button"
              onClick={() => onNavigate('playground')}
              className="guild-tactile-btn whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFFDF8] hover:bg-[#EFE4CC] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#C9AD84]/70 dark:border-slate-700 text-xs font-semibold text-[#263B35] dark:text-slate-200 cursor-pointer"
            >
              Buka Playground
            </button>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#DFC9A4]/60 dark:divide-slate-800">
          {entries.map((entry, idx) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`adventure-log-entry-${idx}`}
              onClick={() => handleEntryClick(entry)}
              style={{ '--guild-idx': idx } as React.CSSProperties}
              className="guild-log-item w-full text-left px-5 py-3.5 sm:px-7 hover:bg-[#F5EAD3]/65 dark:hover:bg-slate-800/60 transition flex items-center justify-between gap-4 cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#78977A]"
            >
              <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-lg bg-[#FFFDF8] dark:bg-slate-800 border border-[#D8B995]/65 dark:border-slate-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                  <EntryIcon kind={entry.kind} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold text-[#263B35] dark:text-slate-100 group-hover:text-[#597C5C] dark:group-hover:text-[#20B8A6] transition-colors line-clamp-2 sm:truncate">
                    {entry.title}
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#605043] dark:text-slate-400 truncate">
                    {entry.subtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div
                    className={`text-xs font-bold tabular-nums ${
                      entry.isPositive
                        ? 'text-[#597C5C] dark:text-[#20B8A6]'
                        : 'text-[#C66D51] dark:text-rose-400'
                    }`}
                  >
                    {entry.statusLabel}
                  </div>
                  <div className="text-[11px] text-[#8B654A] dark:text-slate-500 tabular-nums">
                    {formatGuildRelativeDate(entry.timestamp)}
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-[#9E7E56] group-hover:translate-x-0.5 transition-transform shrink-0"
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      )}
    </motion.section>
  );
}
