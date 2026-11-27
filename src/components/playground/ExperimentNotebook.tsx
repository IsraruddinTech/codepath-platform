import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, FileText, Trash2 } from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { EngineTechBadge } from './TechLogo';
import { WORKSHOP_ENGINES, WorkshopEngineId } from './workshop-state';

interface ExperimentNotebookProps {
  isOpen: boolean;
  onClose: () => void;
  engine: WorkshopEngineId;
  experimentTitle: string;
  experimentGuide?: string;
  noteValue: string;
  onChangeNote: (nextNote: string) => void;
}

export function ExperimentNotebook({
  isOpen,
  onClose,
  engine,
  experimentTitle,
  experimentGuide,
  noteValue,
  onChangeNote,
}: ExperimentNotebookProps) {
  const desk = WORKSHOP_ENGINES[engine];

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.section
          key="experiment-notebook"
          aria-label="Experiment Notebook"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-[#8B654A]/55 dark:border-[#32403C] bg-[#FAF6EE] dark:bg-[#151D20] overflow-hidden shadow-sm"
        >
          {/* Notebook Header with Brass Bookmark Accent */}
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#EFE5D4] dark:bg-[#1A2428] border-b border-[#8B654A]/30 dark:border-[#2C3A36]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-7 px-1.5 rounded-lg bg-white/95 dark:bg-[#12181B] border border-[#8B654A]/40 dark:border-[#354640] flex items-center justify-center shrink-0">
                <EngineTechBadge engine={engine} size={17} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#263B35] dark:text-[#F7F0E4]">
                    Experiment Notebook
                  </h3>
                  <span className="text-[11px] text-[#8B654A] dark:text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[11px] font-medium text-[#5C493A] dark:text-slate-300 truncate">
                    {desk.deskName}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Experiment Notebook"
              className="p-1.5 rounded-lg text-[#5C493A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Notebook Body */}
          <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Left: Current Experiment Guide & Authentic Rara Reading */}
            <div className="md:col-span-5 space-y-2.5">
              <div className="flex items-start gap-3">
                <div className="shrink-0 w-11 h-11 rounded-xl bg-white dark:bg-[#1D272A] border border-[#8B654A]/35 dark:border-[#2F3E3A] flex items-center justify-center overflow-hidden">
                  <div className="scale-75">
                    <CapybaraMascot expression="reading" size="sm" interactive={false} />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#8B654A] dark:text-[#E9B98F]">
                    Catatan Eksperimen Aktif
                  </div>
                  <div className="text-sm font-bold text-[#263B35] dark:text-[#F7F0E4] leading-snug">
                    {experimentTitle}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white/85 dark:bg-[#11171A] border border-[#8B654A]/30 dark:border-[#293632] p-3 text-xs text-[#5C493A] dark:text-slate-300 leading-relaxed">
                <div className="flex items-center gap-1.5 font-semibold text-[#263B35] dark:text-slate-200 mb-1">
                  <FileText className="w-3.5 h-3.5 text-[#597C5C]" />
                  <span>Panduan Meja Kerja</span>
                </div>
                <p>
                  {experimentGuide ||
                    'Catat hipotesis, hasil pengamatan di Testing Chamber, atau bagian kode yang ingin kamu uji ulang di sini.'}
                </p>
              </div>
            </div>

            {/* Right: Local Inventor's Field Notes */}
            <div className="md:col-span-7 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`notebook-note-${engine}`}
                  className="text-xs font-bold text-[#263B35] dark:text-[#F7F0E4]"
                >
                  Jurnal Penemu ({desk.shortName})
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#8B654A] dark:text-slate-400">
                    Tersimpan otomatis di browser
                  </span>
                  {noteValue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeNote('')}
                      className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </div>

              <textarea
                id={`notebook-note-${engine}`}
                value={noteValue}
                onChange={(e) => onChangeNote(e.target.value)}
                rows={4}
                placeholder={`Tulis catatan eksperimen ${desk.shortName} di sini (misal: apa yang dicoba, hasil pengamatan, atau ide berikutnya)...`}
                className="w-full rounded-xl border border-[#8B654A]/45 dark:border-[#2F3E3A] bg-white dark:bg-[#101619] px-3.5 py-2.5 text-xs text-[#263B35] dark:text-[#F7F0E4] placeholder-[#8B654A]/60 dark:placeholder-slate-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#597C5C]"
              />
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
