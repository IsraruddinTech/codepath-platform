import React, { useState } from 'react';
import { X, BookOpen, Code2, ArrowRight, AlertTriangle } from 'lucide-react';
import { PLAYGROUND_TOPIC_EXAMPLES, PlaygroundTopicExample } from '../../lib/playground/playground-data';
import { CodeBlock } from '../common/CodeBlock';

interface TopicExamplesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectExample: (code: string, meta?: { title: string; topic: string; description: string }) => void;
  isDirty?: boolean;
}

export function TopicExamplesModal({
  isOpen,
  onClose,
  onSelectExample,
  isDirty = false,
}: TopicExamplesModalProps) {
  const [selectedExample, setSelectedExample] = useState<PlaygroundTopicExample>(
    PLAYGROUND_TOPIC_EXAMPLES[0]
  );
  const [showConfirm, setShowConfirm] = useState(false);

  if (!isOpen) return null;

  const handleApply = (example: PlaygroundTopicExample) => {
    if (isDirty) {
      setSelectedExample(example);
      setShowConfirm(true);
    } else {
      onSelectExample(example.code, {
        title: example.title,
        topic: example.topic,
        description: example.description,
      });
      onClose();
    }
  };

  const confirmApply = () => {
    onSelectExample(selectedExample.code, {
      title: selectedExample.title,
      topic: selectedExample.topic,
      description: selectedExample.description,
    });
    setShowConfirm(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Contoh Kode JavaScript Berdasarkan Topik"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 animate-fade-in"
    >
      <div className="relative w-full max-w-4xl bg-[#F7F1E5] dark:bg-[#141A1E] border border-[#D8B995]/70 dark:border-[#2F3E3A] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#D8B995]/40 dark:border-[#283430] bg-white/75 dark:bg-[#192226]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#D98A2B]/15 text-[#A86514] dark:text-[#F2B866] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#263B35] dark:text-[#F7F0E4]">
                Contoh Materi — Meja Mekanik Interaktif
              </h2>
              <p className="text-xs text-[#605043] dark:text-slate-400">
                Pilih topik untuk memuat contoh kode JavaScript siap pakai ke editor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-2 rounded-xl text-[#605043] hover:text-[#263B35] hover:bg-[#D8B995]/20 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content: Split Master-Detail Layout */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-[420px]">
          {/* Left: Topic List */}
          <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-[#D8B995]/40 dark:border-[#283430] bg-[#FAF6EE] dark:bg-[#101619] p-3 overflow-y-auto space-y-1.5 shrink-0">
            <span className="text-[11px] font-mono uppercase text-[#8B654A] dark:text-slate-400 px-2 font-bold block mb-1">
              Topik ({PLAYGROUND_TOPIC_EXAMPLES.length})
            </span>
            {PLAYGROUND_TOPIC_EXAMPLES.map((ex) => {
              const isCurrent = selectedExample.id === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    setSelectedExample(ex);
                    setShowConfirm(false);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl text-xs transition flex items-start gap-2.5 cursor-pointer ${
                    isCurrent
                      ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-[#1E2B2E] dark:text-[#F2B866] font-semibold shadow-xs'
                      : 'text-[#605043] dark:text-slate-300 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Code2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isCurrent ? 'text-[#E5A93B]' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-xs">{ex.title}</div>
                    <div className="text-[11px] opacity-80 mt-0.5 truncate">{ex.topic}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Code Preview & Description */}
          <div className="flex-1 p-5 overflow-y-auto flex flex-col justify-between bg-white dark:bg-[#12181B]">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#A86514] dark:text-[#F2B866] mb-1.5">
                <span>{selectedExample.topic}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400">JavaScript ES2022</span>
              </div>
              <h3 className="text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4] mb-1">
                {selectedExample.title}
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-300 mb-3 leading-relaxed">
                {selectedExample.description}
              </p>

              {/* Code Preview */}
              <CodeBlock
                code={selectedExample.code}
                language="javascript"
                caption="Pratinjau Kode"
              />
            </div>

            {/* Overwrite Warning Banner if Dirty */}
            {showConfirm && (
              <div className="p-3.5 rounded-xl bg-[#FAF0DC] dark:bg-[#292218] border border-[#D98A2B]/50 text-[#7A4A0B] dark:text-[#F2D6A7] text-xs my-3 flex items-start gap-2.5 animate-fade-in">
                <AlertTriangle className="w-4 h-4 text-[#D98A2B] shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-bold block">Kode di editor saat ini sudah diubah!</span>
                  <span>
                    Jika kamu memuat contoh ini, perubahan kodemu saat ini akan ditimpa. Lanjutkan?
                  </span>
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={confirmApply}
                      className="px-3 py-1 rounded-lg bg-[#D98A2B] hover:bg-[#B8731E] text-white font-bold text-xs transition cursor-pointer"
                    >
                      Ya, Muat Contoh
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowConfirm(false)}
                      className="px-3 py-1 rounded-lg border border-[#D98A2B]/60 text-[#7A4A0B] dark:text-[#F2D6A7] text-xs transition cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Action Footer */}
            <div className="flex items-center justify-end gap-3 pt-3 mt-3 border-t border-[#D8B995]/30 dark:border-[#263339]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#605043] dark:text-slate-300 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Tutup
              </button>
              {!showConfirm && (
                <button
                  type="button"
                  onClick={() => handleApply(selectedExample)}
                  className="workshop-tactile-btn px-5 py-2 rounded-xl bg-gradient-to-b from-[#F0B84B] to-[#D99A26] hover:from-[#F4C25C] hover:to-[#C98A1E] text-[#1A2420] text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span>Gunakan Contoh Ini</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
