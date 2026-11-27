import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Shield } from 'lucide-react';
import type { UserStats } from '../../../types';
import type { GuildStudyDaysSummary } from '../guild-hall-utils';

interface GuildRecordsBandProps {
  stats: UserStats | null;
  studyDays: GuildStudyDaysSummary;
  isAuthenticated: boolean;
}

/**
 * SECTION 02 — GUILD RECORDS
 * Unified royal ledger presenting at most 3 core real metrics:
 * 1. Materi Selesai
 * 2. Total XP
 * 3. Hari Belajar (real active study days / streak; explicit empty condition when 0)
 */
export function GuildRecordsBand({
  stats,
  studyDays,
  isAuthenticated,
}: GuildRecordsBandProps) {
  const prefersReducedMotion = useReducedMotion();

  const completedLessons = stats?.completedLessonsCount ?? 0;
  const totalLessons = stats?.totalPublishedLessons ?? 0;
  const totalPoints = stats?.totalPoints ?? 0;
  const completedChallenges = stats?.completedChallengesCount ?? 0;
  const progressPct = Math.min(100, Math.max(0, stats?.overallProgressPercentage ?? 0));

  return (
    <motion.section
      aria-label="Guild Records"
      data-testid="guild-records-section"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl border border-[#C9AD84]/70 dark:border-slate-800 bg-[#FFFDF8] dark:bg-slate-900 shadow-[0_10px_28px_-22px_rgba(78,56,34,0.24)] dark:shadow-none overflow-hidden"
    >
      {/* Header Ledger Rule */}
      <div className="px-5 py-3.5 sm:px-7 border-b border-[#E4D1B1]/70 dark:border-slate-800 bg-[#FAF2E1]/70 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#8B654A] dark:text-[#E9B98F] shrink-0" aria-hidden="true" />
          <h2 className="text-sm sm:text-base font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight">
            Guild Records
          </h2>
          <span aria-hidden="true" className="text-[#C9A47C] dark:text-slate-600">
            ·
          </span>
          <span className="text-xs text-[#605043] dark:text-slate-400">
            Catatan Perkembanganmu
          </span>
        </div>

        {isAuthenticated && completedChallenges > 0 && (
          <span className="text-xs font-medium text-[#597C5C] dark:text-[#9BB89D] tabular-nums">
            {completedChallenges} tantangan berhasil diselesaikan
          </span>
        )}
      </div>

      {/* 3 Core Royal Medallion Records */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E4D1B1]/65 dark:divide-slate-800">
        {/* 1. Materi Selesai */}
        <div
          data-testid="guild-record-lessons"
          className="px-5 py-5 sm:px-6 flex items-center gap-4 group"
        >
          {/* Brass & Sage Medallion */}
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="w-11 h-11 shrink-0 transition-transform duration-200 group-hover:scale-105"
            fill="none"
          >
            <circle cx="24" cy="24" r="21" fill="#E9EFE6" stroke="#78977A" strokeWidth="1.8" />
            <circle cx="24" cy="24" r="16.5" stroke="#B98C4B" strokeWidth="1.2" strokeDasharray="3 2" />
            <path
              d="M16 18 Q24 15 24 20 Q24 15 32 18 V30 Q24 27 24 32 Q24 27 16 30 Z"
              fill="#78977A"
              fillOpacity="0.28"
              stroke="#263B35"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-xs font-semibold text-[#605043] dark:text-slate-400">
              Materi Selesai
            </div>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-black text-[#263B35] dark:text-white">
                {completedLessons}
              </span>
              <span className="text-xs font-semibold text-[#8B654A] dark:text-slate-400">
                / {totalLessons > 0 ? totalLessons : '—'}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#EFE4CC] dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#78977A] dark:bg-[#20B8A6] transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* 2. Total XP */}
        <div
          data-testid="guild-record-xp"
          className="px-5 py-5 sm:px-6 flex items-center gap-4 group"
        >
          {/* Gold Royal Emblem */}
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="w-11 h-11 shrink-0 transition-transform duration-200 group-hover:scale-105"
            fill="none"
          >
            <circle cx="24" cy="24" r="21" fill="#FBF0D4" stroke="#C98A1E" strokeWidth="1.8" />
            <circle cx="24" cy="24" r="16.5" stroke="#E9B98F" strokeWidth="1.2" />
            <path
              d="M25.5 14 L18 25 H24 L22.5 34 L30 23 H24 Z"
              fill="#F4CA54"
              stroke="#6F4F37"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-semibold text-[#605043] dark:text-slate-400">
              Total XP
            </div>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-black text-[#9C6514] dark:text-[#F4CA54]">
                {totalPoints}
              </span>
              <span className="text-xs font-bold text-[#8B654A] dark:text-slate-400">XP</span>
            </div>
            <div className="text-[11px] text-[#8B654A] dark:text-slate-400">
              {totalPoints > 0
                ? 'Akumulasi poin dari latihan & kuis'
                : 'Belum ada poin terkumpul'}
            </div>
          </div>
        </div>

        {/* 3. Hari Belajar */}
        <div
          data-testid="guild-record-study-days"
          className="px-5 py-5 sm:px-6 flex items-center gap-4 group"
        >
          {/* Terracotta & Brass Seal */}
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="w-11 h-11 shrink-0 transition-transform duration-200 group-hover:scale-105"
            fill="none"
          >
            <circle cx="24" cy="24" r="21" fill="#FBECE5" stroke="#C66D51" strokeWidth="1.8" />
            <circle cx="24" cy="24" r="16.5" stroke="#D8B995" strokeWidth="1.2" strokeDasharray="3 2" />
            <path
              d="M24 14 C27 19 30 22 30 26.5 C30 30.2 27.3 33 24 33 C20.7 33 18 30.2 18 26.5 C18 23.2 20 20.5 22 18.5 C22.5 21 24 21 24 14 Z"
              fill="#E9B98F"
              stroke="#6F4F37"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-semibold text-[#605043] dark:text-slate-400">
              Hari Belajar
            </div>
            {isAuthenticated && studyDays.hasStudyHistory ? (
              <>
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-2xl font-black text-[#263B35] dark:text-white">
                    {studyDays.activeDaysCount}
                  </span>
                  <span className="text-xs font-semibold text-[#8B654A] dark:text-slate-400">
                    hari aktif
                  </span>
                </div>
                <div className="text-[11px] text-[#597C5C] dark:text-[#9BB89D]">
                  {studyDays.consecutiveStreakDays > 1
                    ? `${studyDays.consecutiveStreakDays} hari berturut-turut`
                    : 'Tercatat dari aktivitas belajarmu'}
                </div>
              </>
            ) : (
              <>
                <div className="text-lg font-extrabold text-[#605043] dark:text-slate-300">
                  Belum tercatat
                </div>
                <div className="text-[11px] text-[#8B654A] dark:text-slate-400">
                  {isAuthenticated
                    ? 'Akan terisi saat kamu mulai belajar'
                    : 'Masuk untuk melacak hari belajarmu'}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
