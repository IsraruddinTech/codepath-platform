import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  HelpCircle,
  Search,
  X,
} from 'lucide-react';
import type { LessonProgressStatus } from '../../types';
import type {
  CampStationConfig,
  FilteredJournalModule,
  LessonStatusFilter,
} from './learning-camp-utils';

interface TheRoyalChronicleProps {
  station: CampStationConfig;
  regionName: string;
  highlightedModuleId?: string | null;
  modules: FilteredJournalModule[];
  totalModulesCount: number;
  expandedModuleId: string | null;
  onToggleModule: (moduleId: string, moduleTitle: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: LessonStatusFilter;
  onStatusFilterChange: (status: LessonStatusFilter) => void;
  progressAvailable: boolean;
  progressMap: Record<string, LessonProgressStatus>;
  onOpenLesson: (lessonId: string) => void;
  onOpenQuiz?: (moduleId: string) => void;
}

const STATUS_FILTER_OPTIONS: { value: LessonStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'NOT_STARTED', label: 'Belum dimulai' },
  { value: 'IN_PROGRESS', label: 'Sedang dipelajari' },
  { value: 'COMPLETED', label: 'Selesai' },
];

/**
 * THE ROYAL CHRONICLE — The Book of Knowledge
 * Bound parchment storybook presenting all real curriculum modules as sequential chapters
 * inside one cohesive leather-spined folio, eliminating stacked identical dashboard cards.
 */
export function TheRoyalChronicle({
  station,
  regionName,
  highlightedModuleId = null,
  modules,
  totalModulesCount,
  expandedModuleId,
  onToggleModule,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  progressAvailable,
  progressMap,
  onOpenLesson,
  onOpenQuiz,
}: TheRoyalChronicleProps) {
  const prefersReducedMotion = useReducedMotion();
  const totalVisibleLessons = modules.reduce((acc, m) => acc + m.lessons.length, 0);
  const isFiltering = searchQuery.trim().length > 0 || (progressAvailable && statusFilter !== 'ALL');

  return (
    <motion.section
      id="royal-chronicle-section"
      aria-label="The Royal Chronicle — The Book of Knowledge"
      data-testid="royal-chronicle-section"
      initial={prefersReducedMotion ? false : { opacity: 0.94, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
      className="scroll-mt-24"
    >
      {/* BOUND ROYAL BOOK FOLIO WITH LEATHER LEFT SPINE & BRASS CLASPS */}
      <div className="relative rounded-[24px] sm:rounded-[28px] bg-[#FAF3E3] dark:bg-slate-900 border border-[#C9AD84]/80 dark:border-slate-800 shadow-[0_18px_46px_-26px_rgba(78,56,34,0.3)] dark:shadow-none px-4 py-6 sm:pl-12 sm:pr-9 sm:py-9 lg:pl-14 lg:pr-12 lg:py-10 overflow-hidden">
        {/* Left Stitched Leather Book Spine */}
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col justify-between items-center absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#6B4D36] via-[#8B654A] to-[#74543B] dark:from-slate-950 dark:via-slate-800 dark:to-slate-900 border-r border-[#4E3624]/50 dark:border-slate-700 py-8"
        >
          {[0, 1, 2, 3].map((rib) => (
            <span
              key={rib}
              className="w-full h-1.5 bg-[#D4AE74]/45 dark:bg-slate-700 border-y border-[#4E3624]/30"
            />
          ))}
        </div>

        {/* Subtle Brass Corner Clasps */}
        <span
          aria-hidden="true"
          className="hidden sm:block pointer-events-none absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-[#B98C4B]/70 rounded-tr-lg"
        />
        <span
          aria-hidden="true"
          className="hidden sm:block pointer-events-none absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-[#B98C4B]/70 rounded-br-lg"
        />

        {/* Inner Manuscript Folio Double Rule */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-3 right-3 left-3 sm:left-10 rounded-[18px] border border-[#D8BE98]/60 dark:border-slate-800/80"
        />

        <div className="relative space-y-7">
          {/* CHRONICLE BOOK HEADER + SEARCH */}
          <header className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#C9AD84]/60 dark:border-slate-800">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#8B654A] dark:text-[#E9B98F]">
                <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>The Book of Knowledge</span>
                <span aria-hidden="true">·</span>
                <span>{regionName} ({station.languageName})</span>
              </div>
              <h2 className="text-2xl sm:text-[28px] font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight leading-tight">
                The Royal Chronicle
              </h2>
              <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-400 max-w-xl leading-relaxed">
                Setiap bab tersusun berurutan sebagai lembaran buku pengetahuan. Pilih lokasi di peta atau buka bab di bawah untuk mempelajari materinya.
              </p>
            </div>

            <div className="w-full md:w-80 lg:w-96 shrink-0 space-y-1.5">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[#8B654A] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  data-testid="chronicle-search-input"
                  aria-label="Cari bab atau materi"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Cari bab atau materi..."
                  className={`w-full min-h-[42px] bg-[#FFFDF8] dark:bg-slate-950 border border-[#C9AD84]/75 dark:border-slate-700 rounded-xl pl-10 pr-10 py-2.5 text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/70 dark:placeholder-slate-500 focus:outline-none focus:ring-2 ${station.accentRingClass} focus:border-[#78977A] transition`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    data-testid="chronicle-search-clear"
                    aria-label="Hapus pencarian"
                    onClick={() => onSearchChange('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-[#8B654A] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-white cursor-pointer transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {isFiltering && (
                <p
                  data-testid="chronicle-filter-feedback"
                  className="text-[11px] text-[#605043] dark:text-slate-400 px-1 tabular-nums"
                >
                  Menampilkan {modules.length} dari {totalModulesCount} bab · {totalVisibleLessons} materi
                </p>
              )}
            </div>
          </header>

          {/* Status Filters: ONLY shown when real user progress data is available */}
          {progressAvailable && (
            <div
              role="group"
              aria-label="Filter status bab dan materi"
              data-testid="chronicle-status-filters"
              className="inline-flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE5CE]/80 dark:bg-slate-950 border border-[#C9AD84]/45 dark:border-slate-800 max-w-full overflow-x-auto sm:overflow-visible no-scrollbar"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`status-filter-${opt.value.toLowerCase()}`}
                    aria-pressed={active}
                    onClick={() => onStatusFilterChange(opt.value)}
                    className={`whitespace-nowrap shrink-0 min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#20B8A6] dark:text-[#111827] shadow-xs'
                        : 'bg-transparent text-[#605043] dark:text-slate-300 hover:text-[#263B35] dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* EMPTY FILTER / SEARCH STATE */}
          {modules.length === 0 ? (
            <div
              data-testid="chronicle-empty-results"
              className="py-12 px-4 text-center space-y-2.5 border-t border-b border-[#D8BE98]/50 dark:border-slate-800"
            >
              <Search className="w-7 h-7 text-[#8B654A] dark:text-slate-500 mx-auto" />
              <h3 className="text-base font-bold text-[#263B35] dark:text-slate-200">
                Bab atau materinya belum ditemukan di kronik.
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400 max-w-md mx-auto">
                {searchQuery.trim()
                  ? `Tidak ada bab atau materi yang cocok dengan "${searchQuery.trim()}".`
                  : 'Belum ada materi yang sesuai dengan filter status yang dipilih.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onStatusFilterChange('ALL');
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-[#FFFDF8] hover:bg-[#EFE4CC] dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-[#263B35] dark:text-slate-200 border border-[#C9AD84]/60 dark:border-slate-700 transition cursor-pointer"
              >
                Reset Pencarian &amp; Filter
              </button>
            </div>
          ) : (
            /* SEQUENTIAL CHAPTERS INSIDE THE BOUND BOOK */
            <div className="divide-y divide-[#D8BE98]/60 dark:divide-slate-800">
              {modules.map(
                (
                  {
                    module: mod,
                    lessons,
                    totalModuleLessons,
                    completedModuleLessons,
                    inProgressModuleLessons,
                  },
                  index
                ) => {
                  const isOpen = expandedModuleId === mod.id;
                  const isHighlighted = highlightedModuleId === mod.id;
                  const panelId = `chronicle-chapter-panel-${mod.id}`;
                  const chapterCode = String(mod.orderIndex).padStart(2, '0');

                  const chapterState: 'completed' | 'in_progress' | 'not_started' =
                    !progressAvailable
                      ? 'not_started'
                      : totalModuleLessons > 0 && completedModuleLessons === totalModuleLessons
                      ? 'completed'
                      : completedModuleLessons > 0 || inProgressModuleLessons > 0
                      ? 'in_progress'
                      : 'not_started';

                  return (
                    <article
                      key={mod.id}
                      data-testid={`chronicle-chapter-${mod.id}`}
                      data-open={isOpen ? 'true' : 'false'}
                      data-status={chapterState}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      className={`py-5 sm:py-6 first:pt-2 last:pb-2 transition-colors ${
                        isHighlighted
                          ? 'bg-[#FFFDF8]/75 dark:bg-slate-800/35 -mx-3 sm:-mx-5 px-3 sm:px-5 rounded-2xl'
                          : ''
                      }`}
                    >
                      {/* CHAPTER HEADING & MEDALLION ROW */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                        <button
                          type="button"
                          data-testid={`chronicle-chapter-toggle-${mod.id}`}
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() => onToggleModule(mod.id, mod.title)}
                          className="flex-1 min-w-0 text-left flex items-start gap-3 sm:gap-4 cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] rounded-xl"
                        >
                          {/* Ornate Chapter Seal / Medallion + Swaying Ribbon Bookmark on In-Progress */}
                          <span
                            className={`relative mt-0.5 w-9 h-9 sm:w-11 sm:h-11 rounded-full font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums transition-all ${
                              chapterState === 'completed'
                                ? 'bg-[#78977A] text-[#FFFDF8] ring-4 ring-[#78977A]/20'
                                : chapterState === 'in_progress'
                                ? 'bg-[#263B35] text-[#F7F0E4] ring-4 ring-[#E9B98F]/45 dark:bg-[#20B8A6] dark:text-[#0F172A]'
                                : isOpen || isHighlighted
                                ? 'bg-[#FFFDF8] text-[#263B35] border-2 border-[#263B35] dark:bg-slate-800 dark:text-[#F7F0E4] dark:border-[#20B8A6]'
                                : 'bg-[#FFFDF8]/90 text-[#8B654A] border border-[#C9AD84] group-hover:border-[#263B35] group-hover:text-[#263B35] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {chapterState === 'completed' ? (
                              <Check className="w-4.5 h-4.5" aria-hidden="true" />
                            ) : (
                              chapterCode
                            )}
                            {chapterState === 'in_progress' && (
                              <span
                                aria-hidden="true"
                                className={`absolute -bottom-2.5 right-1 w-2.5 h-4 bg-[#E9B98F] rounded-b-xs shadow-2xs ${
                                  prefersReducedMotion ? '' : 'animate-chronicle-bookmark'
                                }`}
                              />
                            )}
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            {/* Clean Unboxed Chapter Metadata */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-semibold text-[#8B654A] dark:text-slate-400">
                              <span className={`tabular-nums ${station.accentTextClass}`}>
                                Chapter {chapterCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{totalModuleLessons} Materi</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  chapterState === 'completed'
                                    ? 'text-[#4B6B4E] dark:text-[#8BB28E]'
                                    : chapterState === 'in_progress'
                                    ? 'text-[#263B35] dark:text-[#20B8A6]'
                                    : ''
                                }
                              >
                                {chapterState === 'completed'
                                  ? 'Selesai'
                                  : chapterState === 'in_progress'
                                  ? `Sedang dipelajari (${completedModuleLessons}/${totalModuleLessons})`
                                  : 'Belum dimulai'}
                              </span>
                            </div>

                            <h3 className="text-base sm:text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4] group-hover:text-[#436146] dark:group-hover:text-[#20B8A6] transition-colors leading-snug">
                              {mod.title}
                            </h3>

                            <p className="text-xs sm:text-[13px] text-[#605043] dark:text-slate-400 leading-relaxed max-w-3xl">
                              {mod.description}
                            </p>
                          </div>
                        </button>

                        {/* Compact Secondary Quiz Button + Explicit Expand/Collapse Chapter Cue */}
                        <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0 pl-0 pt-1 sm:pt-0.5 w-full sm:w-auto">
                          {onOpenQuiz && (
                            <button
                              type="button"
                              data-testid={`module-quiz-btn-${mod.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenQuiz(mod.id);
                              }}
                              className="whitespace-nowrap shrink-0 min-h-[36px] px-2.5 py-1.5 rounded-lg text-[#605043] hover:text-[#263B35] hover:bg-[#EFE5CE] dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 border border-[#C9AD84]/55 dark:border-slate-700 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition"
                            >
                              <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#8B654A] dark:text-slate-400" />
                              <span>Kuis Modul</span>
                            </button>
                          )}

                          <button
                            type="button"
                            aria-label={isOpen ? `Tutup ${mod.title}` : `Buka ${mod.title}`}
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() => onToggleModule(mod.id, mod.title)}
                            className="whitespace-nowrap shrink-0 min-h-[36px] px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold text-[#605043] dark:text-slate-300 hover:bg-[#EFE5CE] dark:hover:bg-slate-800 cursor-pointer transition ml-auto sm:ml-0"
                          >
                            <span>
                              {isOpen ? 'Tutup Bab' : 'Buka Bab'}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-[#263B35] dark:text-white' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* LIGHTWEIGHT OPEN BOOK PAGES FOR CHAPTER LESSONS */}
                      <div
                        id={panelId}
                        className="hp-accordion-grid"
                        data-open={isOpen ? 'true' : 'false'}
                        aria-hidden={!isOpen}
                      >
                        <div className="hp-accordion-inner">
                          <div className="mt-3.5 sm:mt-4 sm:ml-15 rounded-2xl bg-[#FFFDF8]/95 dark:bg-slate-950/65 border border-[#D8BE98]/65 dark:border-slate-800 px-3.5 py-2.5 sm:px-6 sm:py-4 divide-y divide-[#D8BE98]/45 dark:divide-slate-800/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none">
                            {lessons.length > 0 ? (
                              lessons.map((lesson, lessonIdx) => {
                                const lessonStatus = progressMap[lesson.id] ?? 'NOT_STARTED';
                                const isCompleted =
                                  progressAvailable && lessonStatus === 'COMPLETED';
                                const isInProgress =
                                  progressAvailable && lessonStatus === 'IN_PROGRESS';

                                return (
                                  <div
                                    key={lesson.id}
                                    data-testid={`chronicle-lesson-${lesson.id}`}
                                    style={{ '--lesson-idx': lessonIdx } as React.CSSProperties}
                                    className="studio-lesson-item py-3.5 first:pt-1.5 last:pb-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 group"
                                  >
                                    <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3 min-w-0">
                                      <span
                                        className={`sm:mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] font-bold shrink-0 tabular-nums ${
                                          isCompleted
                                            ? 'text-[#436146] dark:text-emerald-300'
                                            : isInProgress
                                            ? 'text-[#263B35] dark:text-[#20B8A6]'
                                            : 'text-[#8B654A] dark:text-slate-400'
                                        }`}
                                      >
                                        {isCompleted ? (
                                          <Check className="w-3.5 h-3.5" aria-label="Selesai" />
                                        ) : (
                                          <Bookmark className="w-3 h-3 opacity-75" aria-hidden="true" />
                                        )}
                                        <span>Hal. {String(lesson.orderIndex).padStart(2, '0')}</span>
                                      </span>

                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                          <h4 className="text-sm font-bold text-[#263B35] dark:text-slate-100 group-hover:text-[#597C5C] dark:group-hover:text-[#20B8A6] transition-colors leading-snug">
                                            {lesson.title}
                                          </h4>
                                          {isInProgress && (
                                            <span className="text-[10.5px] font-semibold text-[#263B35] dark:text-[#20B8A6]">
                                              · Sedang dipelajari
                                            </span>
                                          )}
                                          {isCompleted && (
                                            <span className="text-[10.5px] font-semibold text-[#4B6B4E] dark:text-[#8BB28E]">
                                              · Selesai
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-xs text-[#605043] dark:text-slate-400 line-clamp-2 sm:line-clamp-1 mt-0.5">
                                          {lesson.summary}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-3.5 w-full sm:w-auto pt-1 sm:pt-0 shrink-0">
                                      <span className="text-[11px] font-mono tabular-nums text-[#8B654A] dark:text-slate-400 inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3 shrink-0" />
                                        {lesson.estimatedMinutes}m
                                      </span>
                                      <button
                                        type="button"
                                        data-testid={`open-lesson-btn-${lesson.id}`}
                                        tabIndex={isOpen ? 0 : -1}
                                        onClick={() => onOpenLesson(lesson.id)}
                                        className="hp-btn-tactile whitespace-nowrap shrink-0 min-h-[36px] py-1.5 px-3.5 rounded-lg bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                                      >
                                        <span>Pelajari</span>
                                        <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            ) : (
                              <div className="py-4 text-center text-xs text-[#8B654A] dark:text-slate-400">
                                Materi untuk bab ini sedang disusun.
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Subtle Chapter Ornamental Filigree Divider */}
                      {index < modules.length - 1 && isOpen && (
                        <div
                          aria-hidden="true"
                          className="flex items-center justify-center gap-2 pt-5 text-[#C9AD84] text-[10px]"
                        >
                          <span className="w-8 h-px bg-[#D8BE98]/70" />
                          <span>◆</span>
                          <span className="w-8 h-px bg-[#D8BE98]/70" />
                        </div>
                      )}
                    </article>
                  );
                }
              )}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
