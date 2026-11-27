import React from 'react';
import { RotateCcw, AlertTriangle, X, ShieldCheck } from 'lucide-react';

interface ResetConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ResetConfirmModal({
  isOpen,
  onClose,
  onConfirm,
}: ResetConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Konfirmasi Reset Kode"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 animate-fade-in"
    >
      <div className="relative w-full max-w-md bg-[#F7F1E5] dark:bg-slate-900 border border-[#8B654A]/55 dark:border-slate-800 rounded-2xl shadow-2xl p-6 overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
            <RotateCcw className="w-5 h-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Batal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h3 className="text-base font-bold text-[#263B35] dark:text-white mb-2">
          Kembalikan Kode ke Semula?
        </h3>

        <p className="text-xs text-[#605043] dark:text-slate-300 leading-relaxed mb-4">
          Kode yang sedang kamu edit saat ini akan dikembalikan ke template awal latihan. Perubahan yang belum disimpan akan hilang.
        </p>

        {/* Safety assurance */}
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-[11px] flex items-center gap-2 mb-5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            Jangan khawatir: <strong>Koin</strong>, <strong>XP</strong>, dan <strong>progres akunmu</strong> tetap aman dan tidak akan terhapus.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#605043] dark:text-slate-300 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Ya, Reset Kode</span>
          </button>
        </div>
      </div>
    </div>
  );
}
