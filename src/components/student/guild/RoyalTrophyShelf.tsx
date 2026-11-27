import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Award, ChevronRight } from 'lucide-react';
import type { AchievementBadge } from '../../../types';
import type { RoyalTrophyShelfSummary } from '../guild-hall-utils';

interface RoyalTrophyShelfProps {
  summary: RoyalTrophyShelfSummary;
  isAuthenticated: boolean;
  onOpenAllBadges: () => void;
}

function RoyalBadgeMedallion({
  badge,
  prefersReducedMotion,
}: {
  badge: AchievementBadge;
  prefersReducedMotion: boolean;
}) {
  const unlocked = Boolean(badge.isUnlocked);
  const stroke = unlocked ? '#263B35' : '#967D62';
  const accent =
    badge.category === 'progress'
      ? '#78977A'
      : badge.category === 'milestone'
      ? '#C98A1E'
      : '#C66D51';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 72 68"
      className={`w-16 h-15 shrink-0 transition-transform duration-200 ${
        prefersReducedMotion ? '' : 'group-hover:-translate-y-0.5 group-hover:rotate-[-2deg]'
      }`}
      fill="none"
    >
      {unlocked && (
        <>
          <path
            d="M25 45 L20 62 L29 57 L36 62 V45"
            fill="#5D7A5F"
            stroke="#263B35"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M47 45 L52 62 L43 57 L36 62 V45"
            fill="#476349"
            stroke="#263B35"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </>
      )}

      <circle
        cx="36"
        cy="30"
        r="21"
        fill={unlocked ? accent : '#EDE2CC'}
        fillOpacity={unlocked ? 0.22 : 0.72}
        stroke={stroke}
        strokeWidth={unlocked ? '1.8' : '1.3'}
        strokeDasharray={unlocked ? undefined : '4 3'}
      />
      <circle
        cx="36"
        cy="30"
        r="16"
        fill={unlocked ? '#FFFDF8' : '#F6EEDF'}
        stroke={unlocked ? '#F4CA54' : stroke}
        strokeWidth={unlocked ? '2.2' : '1.1'}
        strokeOpacity={unlocked ? 0.95 : 0.45}
      />

      {badge.category === 'progress' && (
        <path
          d="M26 24 Q35 21 36 26 Q37 21 46 24 L45 36 Q36 33 36 38 Q36 33 27 36 Z"
          fill={unlocked ? '#78977A' : 'none'}
          fillOpacity={unlocked ? 0.4 : 0}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}

      {badge.category === 'quiz' && (
        <path
          d="M36 20 L44 25 V33 C44 37.5 40.5 40.5 36 42 C31.5 40.5 28 37.5 28 33 V25 Z"
          fill={unlocked ? '#E9B98F' : 'none'}
          fillOpacity={unlocked ? 0.55 : 0}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}

      {badge.category === 'milestone' && (
        <path
          d="M25 36 L28 24 L32.5 29.5 L36 21.5 L39.5 29.5 L44 24 L47 36 Z"
          fill={unlocked ? '#F4CA54' : 'none'}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/**
 * SECTION 04 — ROYAL TROPHY SHELF
 * Carved oak display shelf showing up to 4 real achievement badges (full color when unlocked, muted when locked).
 */
export function RoyalTrophyShelf({
  summary,
  isAuthenticated,
  onOpenAllBadges,
}: RoyalTrophyShelfProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.section
      aria-label="Royal Trophy Shelf"
      data-testid="royal-trophy-shelf"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: 0.13, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-[24px] border border-[#B89265]/75 dark:border-slate-800 bg-gradient-to-b from-[#FAF2E1] via-[#F5EAD3] to-[#EFE0C3] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 shadow-[0_14px_34px_-22px_rgba(78,56,34,0.25)] dark:shadow-none overflow-hidden"
    >
      {/* Top Carved Oak Cornice */}
      <div
        aria-hidden="true"
        className="h-2 w-full bg-gradient-to-r from-[#8B654A] via-[#A47958] to-[#8B654A] dark:from-slate-800 dark:via-slate-700 dark:to-slate-800"
      />

      <div className="px-5 py-5 sm:px-7 sm:py-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#C9AD84]/55 dark:border-slate-800 pb-3.5">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="inline-flex items-center gap-2">
              <Award className="w-4 h-4 text-[#C98A1E] shrink-0" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight">
                Royal Trophy Shelf
              </h2>
            </span>
            <span aria-hidden="true" className="text-[#C9A47C] dark:text-slate-600">
              ·
            </span>
            <span className="text-xs text-[#605043] dark:text-slate-400 tabular-nums">
              {isAuthenticated && summary.totalCount > 0
                ? `${summary.unlockedCount} dari ${summary.totalCount} lencana terbuka`
                : 'Rak koleksi lencana pencapaianmu'}
            </span>
          </div>

          {summary.totalCount > 0 && (
            <button
              type="button"
              data-testid="view-all-badges-btn"
              onClick={onOpenAllBadges}
              className="guild-tactile-btn whitespace-nowrap shrink-0 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFFDF8]/90 hover:bg-[#EFE4CC] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#C9AD84]/70 dark:border-slate-700 text-xs font-semibold text-[#263B35] dark:text-slate-200 inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer"
            >
              <span>Lihat Semua Lencana</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {summary.shelfBadges.length === 0 ? (
          <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-400 py-2">
            Masuk untuk membuka dan memajang lencana pencapaianmu di Royal Trophy Shelf.
          </p>
        ) : (
          <div className="relative">
            <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-5 pb-2">
              {summary.shelfBadges.map((badge) => {
                const unlocked = Boolean(badge.isUnlocked);
                return (
                  <div
                    key={badge.id}
                    data-testid={`trophy-badge-${badge.code}`}
                    data-unlocked={unlocked ? 'true' : 'false'}
                    className={`group flex flex-col items-center text-center transition-opacity ${
                      unlocked ? 'opacity-100' : 'opacity-70'
                    }`}
                  >
                    <div className="relative flex flex-col items-center">
                      <RoyalBadgeMedallion
                        badge={badge}
                        prefersReducedMotion={Boolean(prefersReducedMotion)}
                      />
                      <span
                        aria-hidden="true"
                        className={`mt-1 w-14 h-1.5 rounded-t-sm border-t ${
                          unlocked
                            ? 'bg-[#C99B4E]/90 border-[#E9B98F]'
                            : 'bg-[#B99E7D]/70 border-[#D8B995]'
                        }`}
                      />
                      <span
                        aria-hidden="true"
                        className="lg:hidden w-28 sm:w-32 h-2 rounded-full bg-gradient-to-b from-[#9E7554] via-[#835E40] to-[#6B4A31] dark:from-slate-700 dark:to-slate-800 shadow-[0_3px_8px_-2px_rgba(77,55,38,0.32)]"
                      />
                    </div>

                    <div className="mt-3 space-y-0.5 max-w-[200px]">
                      <h3
                        className={`text-xs sm:text-sm font-bold leading-snug ${
                          unlocked
                            ? 'text-[#263B35] dark:text-[#F7F0E4]'
                            : 'text-[#605043] dark:text-slate-300'
                        }`}
                      >
                        {badge.title}
                      </h3>
                      <p className="text-[11px] text-[#605043] dark:text-slate-400 line-clamp-2 leading-snug">
                        {badge.description}
                      </p>
                      <p
                        className={`text-[11px] font-semibold pt-0.5 ${
                          unlocked
                            ? 'text-[#597C5C] dark:text-[#20B8A6]'
                            : 'text-[#8B654A] dark:text-slate-500'
                        }`}
                      >
                        {unlocked ? 'Terpasang di rak' : 'Terkunci'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Horizontal Wooden Shelf Beam */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-[66px] inset-x-0 h-2.5 rounded-full bg-gradient-to-b from-[#9E7554] via-[#835E40] to-[#6B4A31] dark:from-slate-700 dark:to-slate-800 shadow-[0_4px_10px_-2px_rgba(77,55,38,0.35)] z-0 pointer-events-none opacity-90"
            />
          </div>
        )}
      </div>
    </motion.section>
  );
}
