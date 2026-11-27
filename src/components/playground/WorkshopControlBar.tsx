import React from 'react';
import { motion } from 'motion/react';
import {
  Play,
  RotateCcw,
  Trash2,
  BookOpen,
  CheckCircle2,
  Compass,
  Code2,
} from 'lucide-react';

interface WorkshopControlBarProps {
  mode: 'free' | 'practice';
  onChangeMode: (mode: 'free' | 'practice') => void;
  practiceLabel?: string;
  completedCount?: number;
  onOpenExamples: () => void;
  examplesLabel?: string;
  onReset: () => void;
  onClearOutput: () => void;
  clearLabel?: string;
  onRun: () => void;
  isRunning?: boolean;
  runLabel?: string;
  onCheckChallenge?: () => void;
  isCheckingChallenge?: boolean;
  checkLabel?: string;
  accentHex?: string;
}

export function WorkshopControlBar({
  mode,
  onChangeMode,
  practiceLabel = 'Tantangan Praktik',
  completedCount = 0,
  onOpenExamples,
  examplesLabel = 'Contoh Materi',
  onReset,
  onClearOutput,
  clearLabel = 'Bersihkan',
  onRun,
  isRunning = false,
  runLabel = 'Jalankan',
  onCheckChallenge,
  isCheckingChallenge = false,
  checkLabel = 'Periksa Jawaban',
  accentHex = '#597C5C',
}: WorkshopControlBarProps) {
  return (
    <div className="relative rounded-2xl border border-[#8B654A]/50 dark:border-[#2C3A36] bg-gradient-to-r from-[#FAF6EE] via-[#F7F0E4] to-[#F3E9D6] dark:from-[#151D20] dark:via-[#141C1F] dark:to-[#182124] px-3.5 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
      {/* Left: Experiment Mode Switcher & Examples Trigger */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Mode Meja Kerja"
          className="inline-flex items-center p-1 rounded-xl bg-[#EAE0CD] dark:bg-[#101619] border border-[#8B654A]/35 dark:border-[#263339]"
        >
          <button
            type="button"
            onClick={() => onChangeMode('free')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              mode === 'free'
                ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827] shadow-xs'
                : 'text-[#5C493A] dark:text-slate-300 hover:text-[#263B35] dark:hover:text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Mode Bebas</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeMode('practice')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              mode === 'practice'
                ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827] shadow-xs'
                : 'text-[#5C493A] dark:text-slate-300 hover:text-[#263B35] dark:hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{practiceLabel}</span>
            {completedCount > 0 && (
              <span className="font-mono tabular-nums text-[10px] opacity-85">
                ({completedCount})
              </span>
            )}
          </button>
        </div>

        <motion.button
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={onOpenExamples}
          className="workshop-tactile-btn px-3 py-2 rounded-xl bg-white/95 dark:bg-[#1A2428] border border-[#8B654A]/40 dark:border-[#2F3E3A] hover:border-[#597C5C] text-[#263B35] dark:text-slate-200 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: accentHex }} />
          <span>{examplesLabel}</span>
        </motion.button>
      </div>

      {/* Right: Mechanical Workbench Controls + Brass Run Lever */}
      <div className="flex flex-wrap items-center gap-2 ml-auto">
        <button
          type="button"
          onClick={onReset}
          title="Kembalikan kode ke kondisi awal"
          className="workshop-tactile-btn px-2.5 py-2 rounded-xl text-xs font-semibold text-[#5C493A] dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/10 transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          onClick={onClearOutput}
          title="Bersihkan Testing Chamber"
          className="workshop-tactile-btn px-2.5 py-2 rounded-xl text-xs font-semibold text-[#5C493A] dark:text-slate-300 hover:text-[#263B35] dark:hover:text-white hover:bg-[#EFE6D5] dark:hover:bg-[#1E292D] transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{clearLabel}</span>
        </button>

        {mode === 'practice' && onCheckChallenge && (
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onCheckChallenge}
            disabled={isCheckingChallenge || isRunning}
            className="workshop-tactile-btn px-3.5 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] dark:bg-[#78977A] dark:hover:bg-[#6A886C] text-[#F7F0E4] dark:text-[#111827] font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isCheckingChallenge ? 'Memeriksa...' : checkLabel}</span>
          </motion.button>
        )}

        {/* Primary Activation: Clockwork Brass Run Control with Status Indicator Lamp */}
        <motion.button
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={onRun}
          disabled={isRunning || isCheckingChallenge}
          title="Yuk, jalankan kodemu dan lihat hasilnya! (Ctrl + Enter)"
          className="workshop-tactile-btn px-4 py-2 rounded-xl bg-gradient-to-b from-[#F0B84B] to-[#D99A26] hover:from-[#F4C25C] hover:to-[#C98A1E] text-[#1A2420] font-extrabold text-xs transition flex items-center gap-2 whitespace-nowrap shadow-sm border border-[#9E6B12]/55 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full border border-[#6B4D36]/50 ${
              isRunning
                ? 'bg-[#FFF5CC] shadow-[0_0_8px_#FFF5CC] animate-workshop-pulse'
                : 'bg-[#263B35]/80'
            }`}
          />
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{isRunning ? 'Menjalankan...' : runLabel}</span>
        </motion.button>
      </div>
    </div>
  );
}
