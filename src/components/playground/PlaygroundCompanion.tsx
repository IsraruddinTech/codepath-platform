import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CapybaraExpression, CapybaraMascot } from '../common/CapybaraMascot';
import { Lightbulb, ChevronRight, X } from 'lucide-react';
import { getRaraWorkshopMessage } from './workshop-state';
import { playRaraVoice, stopRaraVoice } from '../../lib/rara-voice';

export type CompanionStatus =
  | 'idle'
  | 'coding'
  | 'thinking'
  | 'happy'
  | 'encouraging'
  | 'celebrating';

interface PlaygroundCompanionProps {
  status: CompanionStatus;
  message?: string;
  hints?: string[];
  isPracticeMode?: boolean;
  accentHex?: string;
  deskLabel?: string;
}

const HYDRATION_REMINDER_MS = 20 * 60 * 1000;
const HYDRATION_SESSION_KEY = 'codepath_playground_hydration_reminded';
const HYDRATION_REMINDER_SPEECH =
  'Oh iya, jangan lupa minum air putih yaa! Biar tetap segar dan fokusnya full lagi~';

const RARA_CLICK_REACTIONS: {
  mood: CapybaraExpression;
  speech: string;
}[] = [
  {
    mood: 'greeting',
    speech: 'Iyaaa, aku di sini kok! Siap bantu cek kodemu kapan aja.',
  },
  {
    mood: 'happy',
    speech: HYDRATION_REMINDER_SPEECH,
  },
  {
    mood: 'thinking',
    speech: 'Punya ide baru? Tulis di Blueprint Desk lalu jalankan, yuk!',
  },
  {
    mood: 'happy',
    speech: HYDRATION_REMINDER_SPEECH,
  },
];

export function PlaygroundCompanion({
  status,
  message,
  hints = [],
  isPracticeMode = false,
  accentHex = '#597C5C',
  deskLabel,
}: PlaygroundCompanionProps) {
  const [hintIndex, setHintIndex] = useState<number>(-1);
  const [showHintModal, setShowHintModal] = useState(false);
  const [clickCount, setClickCount] = useState(0);
  const [clickReaction, setClickReaction] = useState<{
    mood: CapybaraExpression;
    speech: string;
  } | null>(null);
  const [reactionPulseKey, setReactionPulseKey] = useState(0);
  const clickResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevStatusRef = useRef<CompanionStatus | null>(null);

  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = status;

    if (prevStatus === null || prevStatus === status) return;

    if (status === 'celebrating') {
      playRaraVoice('correct');
    } else if (status === 'encouraging') {
      playRaraVoice('retry');
    }
  }, [status]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let alreadyReminded = false;
    try {
      alreadyReminded = window.sessionStorage.getItem(HYDRATION_SESSION_KEY) === '1';
    } catch {
      alreadyReminded = false;
    }
    if (alreadyReminded) return;

    const hydrationTimer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(HYDRATION_SESSION_KEY, '1');
      } catch {
        // Ignore restricted sessionStorage errors
      }
      setClickReaction({
        mood: 'happy',
        speech: HYDRATION_REMINDER_SPEECH,
      });
      setReactionPulseKey((k) => k + 1);
      playRaraVoice('hydration');

      if (clickResetTimerRef.current) clearTimeout(clickResetTimerRef.current);
      clickResetTimerRef.current = setTimeout(() => {
        setClickReaction(null);
      }, 8000);
    }, HYDRATION_REMINDER_MS);

    return () => {
      window.clearTimeout(hydrationTimer);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (clickResetTimerRef.current) clearTimeout(clickResetTimerRef.current);
      stopRaraVoice();
    };
  }, []);

  // Strict Identity Lock: map status strictly to authentic CapybaraMascot moods
  const getBaseMascotMood = (): CapybaraExpression => {
    switch (status) {
      case 'coding':
        return 'coding';
      case 'thinking':
        return 'thinking';
      case 'happy':
        return 'happy';
      case 'encouraging':
        // Friendly thinking expression when inspecting errors
        return 'thinking';
      case 'celebrating':
        return 'celebrating';
      case 'idle':
      default:
        return 'idle';
    }
  };

  const getStatusLabel = () => {
    switch (status) {
      case 'coding':
        return 'Mengamati Kode';
      case 'thinking':
        return 'Menguji Mesin';
      case 'happy':
        return 'Berhasil';
      case 'encouraging':
        return 'Periksa Bersama';
      case 'celebrating':
        return 'Misi Selesai';
      case 'idle':
      default:
        return 'Siap Menemani';
    }
  };

  const getDefaultSpeech = () => {
    switch (status) {
      case 'coding':
        return getRaraWorkshopMessage('typing');
      case 'thinking':
        return getRaraWorkshopMessage('running');
      case 'happy':
        return getRaraWorkshopMessage('success');
      case 'encouraging':
        return getRaraWorkshopMessage('error');
      case 'celebrating':
        return 'Wah, berhasil! Keren!';
      case 'idle':
      default:
        return isPracticeMode
          ? 'Coba baca petunjuk misinya dulu, lalu tekan Jalankan.'
          : getRaraWorkshopMessage('idle');
    }
  };

  const handleRaraClick = () => {
    const nextVoice = clickCount % 2 === 0 ? 'poke' : 'hydration';
    playRaraVoice(nextVoice);
    const nextReaction =
      RARA_CLICK_REACTIONS[clickCount % RARA_CLICK_REACTIONS.length];
    setClickCount((c) => c + 1);
    setClickReaction(nextReaction);
    setReactionPulseKey((k) => k + 1);

    if (clickResetTimerRef.current) clearTimeout(clickResetTimerRef.current);
    clickResetTimerRef.current = setTimeout(() => {
      setClickReaction(null);
    }, 3200);
  };

  const handleNextHint = () => {
    if (hints.length === 0) return;
    if (hintIndex < hints.length - 1) {
      setHintIndex(hintIndex + 1);
    }
    setShowHintModal(true);
  };

  const activeMood = clickReaction ? clickReaction.mood : getBaseMascotMood();
  const activeSpeech = clickReaction
    ? clickReaction.speech
    : message || getDefaultSpeech();

  return (
    <section
      aria-label="Rara's Inventor Assistant"
      className="relative overflow-hidden rounded-2xl border border-[#8B654A]/55 dark:border-[#32403C] bg-gradient-to-br from-[#FBF7EE] via-[#F7F0E4] to-[#EFE5D2] dark:from-[#161E21] dark:via-[#141B1E] dark:to-[#192225] p-3.5 sm:p-4 shadow-sm transition-colors"
    >
      {/* Clockwork brass rail + subtle corner rivets */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-0 right-0 h-[3px]"
        style={{ background: `linear-gradient(90deg, #B87C16 0%, ${accentHex} 60%, #8B654A 100%)` }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-[#C98A1E]/45"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-[#8B654A]/35"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Anchored Rara Workshop Stage + Adjacent Stable Speech Panel */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {/* Fixed-Anchor Avatar Button:
              - interactive={false} & speechBubble="" prevent internal flex-col bubble shifting Rara down
              - transform runs strictly on inner motion wrapper anchored at center-bottom */}
          <button
            type="button"
            onClick={handleRaraClick}
            data-testid="rara-assistant-avatar"
            aria-label="Sapa Rara"
            title="Klik untuk menyapa Rara"
            className="relative shrink-0 w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-xl bg-white/95 dark:bg-[#1B2529] border border-[#8B654A]/45 dark:border-[#3A4A44] shadow-xs flex items-center justify-center p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98A1E] hover:border-[#C98A1E] transition-colors"
          >
            {/* Subtle background clockwork ring */}
            <svg
              viewBox="0 0 76 76"
              className="pointer-events-none absolute inset-0 w-full h-full text-[#C98A1E]/20 dark:text-[#E5A93B]/15"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="38" cy="38" r="31" stroke="currentColor" strokeWidth="1" strokeDasharray="3 4" />
            </svg>

            <motion.div
              key={`${status}-${reactionPulseKey}`}
              initial={reactionPulseKey > 0 ? { y: 0, scale: 1 } : false}
              animate={
                reactionPulseKey > 0
                  ? { y: [0, -4, 0], scale: [1, 1.04, 1] }
                  : { y: 0, scale: 1 }
              }
              transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: 'center bottom' }}
              className="relative z-10 w-[58px] h-[58px] flex items-center justify-center"
            >
              <CapybaraMascot
                mood={activeMood}
                size="sm"
                speechBubble=""
                interactive={false}
                voiceKey={null}
              />
            </motion.div>
          </button>

          {/* Adjacent Speech Bubble & Workshop Context (Stable Height — Zero Vertical Layout Shift) */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px]">
              <span className="font-extrabold tracking-wide text-[#263B35] dark:text-[#F7F0E4]">
                Rara&apos;s Inventor Assistant
              </span>
              <span className="font-semibold text-[#4B6B4D] dark:text-[#A5C6A7]">
                {getStatusLabel()}
              </span>
            </div>

            <div className="relative mt-1.5 rounded-xl bg-white/90 dark:bg-[#10171A] border border-[#8B654A]/30 dark:border-[#2C3A36] px-3 py-2 min-h-[44px] flex items-center">
              {/* Left Speech Pointer Triangle */}
              <span
                aria-hidden="true"
                className="hidden sm:block absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-white/90 dark:bg-[#10171A] border-l border-b border-[#8B654A]/30 dark:border-[#2C3A36]"
              />
              <p
                data-testid="rara-speech-text"
                className="text-xs sm:text-[13px] text-[#263B35] dark:text-slate-200 font-medium leading-snug"
              >
                {activeSpeech}
              </p>
            </div>

            {deskLabel && (
              <p className="text-[10px] text-[#7A5E46] dark:text-slate-400 mt-1.5 truncate">
                {deskLabel}
              </p>
            )}
          </div>
        </div>

        {/* Progressive Hint Trigger (Practice Mode) */}
        {isPracticeMode && hints.length > 0 && (
          <div className="shrink-0 w-full sm:w-auto flex justify-end">
            <button
              type="button"
              onClick={handleNextHint}
              className="workshop-tactile-btn w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C98A1E]/55 bg-[#E9B98F]/25 dark:bg-[#C98A1E]/15 text-[#7A4A0B] dark:text-[#F2B866] text-xs font-bold hover:bg-[#E9B98F]/40 dark:hover:bg-[#C98A1E]/25 transition whitespace-nowrap cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-[#C98A1E]" />
              <span>
                {hintIndex === -1
                  ? 'Minta Petunjuk'
                  : `Petunjuk (${hintIndex + 1}/${hints.length})`}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Hint Modal / Dialog */}
      {showHintModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Petunjuk Rara"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 animate-fade-in"
        >
          <div className="relative w-full max-w-md bg-[#F7F1E5] dark:bg-[#141A1E] border border-[#8B654A]/60 dark:border-[#32403C] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-[#9E6B12] dark:text-[#F2B866] font-bold text-sm">
                <Lightbulb className="w-4.5 h-4.5" />
                <span>Catatan Petunjuk Rara #{hintIndex + 1}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono tabular-nums text-[#8B654A] dark:text-slate-400">
                  {hintIndex + 1} / {hints.length}
                </span>
                <button
                  type="button"
                  onClick={() => setShowHintModal(false)}
                  aria-label="Tutup petunjuk"
                  className="p-1 rounded-lg text-[#5C493A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#1A2226] border border-[#D8B995]/60 dark:border-[#2C3A36] mb-4 text-xs text-[#263B35] dark:text-slate-200 leading-relaxed">
              {hints[hintIndex]}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowHintModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C493A] dark:text-slate-300 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Tutup &amp; Coba Lagi
              </button>

              {hintIndex < hints.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setHintIndex(hintIndex + 1)}
                  className="workshop-tactile-btn px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#78977A] dark:hover:bg-[#6A886C] dark:text-[#111827] text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <span>Petunjuk Berikutnya</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-[11px] text-[#8B654A] dark:text-slate-400 font-mono">
                  Semua petunjuk dibuka
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
