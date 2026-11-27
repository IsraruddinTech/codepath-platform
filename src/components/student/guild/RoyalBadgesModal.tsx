import React, { useEffect } from 'react';
import { Award, Lock, X } from 'lucide-react';
import type { AchievementBadge } from '../../../types';

interface RoyalBadgesModalProps {
  isOpen: boolean;
  onClose: () => void;
  badges: AchievementBadge[];
}

/**
 * Accessible collection modal launched from Royal Trophy Shelf ("Lihat Semua Lencana")
 * so users can inspect every authentic badge without cluttering the Guild Hall overview.
 */
export function RoyalBadgesModal({ isOpen, onClose, badges }: RoyalBadgesModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const unlockedCount = badges.filter((b) => Boolean(b.isUnlocked)).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Semua Lencana Kerajaan"
      data-testid="royal-badges-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A2824]/60 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-[24px] border border-[#C9AD84] dark:border-slate-700 bg-[#FAF3E3] dark:bg-slate-900 shadow-2xl p-5 sm:p-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#D8B995]/60 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Award className="w-4.5 h-4.5 text-[#C98A1E]" aria-hidden="true" />
              <h3 className="text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4]">
                Koleksi Lencana Kerajaan
              </h3>
            </div>
            <p className="text-xs text-[#605043] dark:text-slate-400 tabular-nums">
              {unlockedCount} dari {badges.length} lencana telah terbuka dari perjalanan belajarmu
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup daftar lencana"
            className="min-h-[38px] min-w-[38px] rounded-xl border border-[#C9AD84]/70 dark:border-slate-700 bg-[#FFFDF8] dark:bg-slate-800 text-[#605043] hover:text-[#263B35] dark:text-slate-300 dark:hover:text-white flex items-center justify-center cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {badges.map((b) => {
            const unlocked = Boolean(b.isUnlocked);
            return (
              <div
                key={b.id}
                className={`rounded-2xl border p-4 flex items-start gap-3.5 transition ${
                  unlocked
                    ? 'bg-[#FFFDF8] dark:bg-slate-800/90 border-[#78977A]/60 dark:border-[#20B8A6]/40'
                    : 'bg-[#F3E9D2]/65 dark:bg-slate-950/50 border-[#D8B995]/50 dark:border-slate-800 opacity-75'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    unlocked
                      ? 'bg-[#FBF0D4] text-[#9C6514] border border-[#E9B98F]'
                      : 'bg-[#E8D9C5]/70 dark:bg-slate-800 text-[#8B654A] dark:text-slate-400'
                  }`}
                >
                  {unlocked ? <Award className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-[#263B35] dark:text-white truncate">
                      {b.title}
                    </h4>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        unlocked
                          ? 'text-[#597C5C] dark:text-[#20B8A6]'
                          : 'text-[#8B654A] dark:text-slate-500'
                      }`}
                    >
                      {unlocked ? 'Terbuka' : 'Terkunci'}
                    </span>
                  </div>
                  <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
                    {b.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
