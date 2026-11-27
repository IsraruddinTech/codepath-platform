import React from 'react';
import { Award, CheckCircle2, Lock, X } from 'lucide-react';
import {
  INVENTION_SEALS,
  UnlockedSealsMap,
  countUnlockedSeals,
} from './workshop-state';

interface InventionSealsModalProps {
  isOpen: boolean;
  onClose: () => void;
  seals: UnlockedSealsMap;
}

export function InventionSealsModal({
  isOpen,
  onClose,
  seals,
}: InventionSealsModalProps) {
  if (!isOpen) return null;

  const unlockedCount = countUnlockedSeals(seals);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Segel Penemuan Rara's Clockwork Workshop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 animate-fade-in"
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-[#FAF6EE] dark:bg-[#141A1E] border border-[#8B654A]/55 dark:border-[#32403C] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#8B654A]/30 dark:border-[#283430] bg-[#EFE6D5]/75 dark:bg-[#192226]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#C98A1E]/18 text-[#A86514] dark:text-[#F2B866] flex items-center justify-center border border-[#C98A1E]/35">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#263B35] dark:text-[#F7F0E4]">
                Segel Penemuan Workshop
              </h2>
              <p className="text-xs text-[#5C493A] dark:text-slate-400">
                Tercatat otomatis dari eksperimenmu di bengkel ini ({unlockedCount}/{INVENTION_SEALS.length})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Segel Penemuan"
            className="p-1.5 rounded-lg text-[#5C493A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-white hover:bg-[#8B654A]/15 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Seals List */}
        <div className="p-4 sm:p-5 space-y-2.5 max-h-[65vh] overflow-y-auto">
          {INVENTION_SEALS.map((seal) => {
            const unlockedAt = seals[seal.id];
            const isUnlocked = Boolean(unlockedAt);

            return (
              <div
                key={seal.id}
                className={`rounded-xl border px-4 py-3 flex items-start gap-3 transition ${
                  isUnlocked
                    ? 'bg-white dark:bg-[#192326] border-[#597C5C]/60 dark:border-[#78977A]/50'
                    : 'bg-[#F7F0E4]/65 dark:bg-[#101518] border-[#D8B995]/50 dark:border-[#242F2C] opacity-85'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 font-serif font-bold text-xs ${
                    isUnlocked
                      ? 'bg-[#597C5C]/20 text-[#3F5E42] dark:bg-[#78977A]/25 dark:text-[#A5C6A7] border border-[#597C5C]/35'
                      : 'bg-[#D8B995]/25 text-[#8B654A] dark:bg-slate-800 dark:text-slate-500'
                  }`}
                >
                  {isUnlocked ? (
                    <CheckCircle2 className="w-4.5 h-4.5" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-[#263B35] dark:text-[#F7F0E4]">
                      {seal.romanCode}. {seal.title}
                    </h3>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        isUnlocked
                          ? 'text-[#4B6B4D] dark:text-[#A5C6A7]'
                          : 'text-[#8B654A] dark:text-slate-500'
                      }`}
                    >
                      {isUnlocked ? 'Tercapai' : 'Belum'}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C493A] dark:text-slate-300 mt-0.5">
                    {seal.description}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-[#8B654A] dark:text-slate-400 mt-1">
                    <span>{seal.deskHint}</span>
                    {unlockedAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(unlockedAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
