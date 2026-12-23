import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  RotateCcw,
  Send,
  Zap,
} from 'lucide-react';
import { Challenge, ChallengeOption } from '../../types';
import { api } from '../../lib/api-client';
import { CodeBlock } from '../common/CodeBlock';
import { Badge } from '../common/Badge';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { CoinRewardToast } from '../common/CoinRewardToast';
import { playRaraVoice } from '../../lib/rara-voice';
import { useOptionalCompanion } from '../../context/CompanionContext';

export interface HydratedChallengeSubmission {
  id: string;
  challengeId: string;
  answer: string;
  status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
  score: number;
  feedback: string;
  explanation?: string;
  submittedAt: string;
}

interface ChallengeRunnerProps {
  challenge: Challenge;
  initialSubmission?: HydratedChallengeSubmission | null;
  onCompleted?: (payload: {
    challengeId: string;
    answer: string;
    evaluation: {
      status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
      score: number;
      feedback: string;
      explanation?: string;
    };
    submissionId?: string;
    submittedAt?: string;
    lessonCompleted: boolean;
  }) => void;
}

export function ChallengeRunner({
  challenge,
  initialSubmission = null,
  onCompleted,
}: ChallengeRunnerProps) {
  const companionCtx = useOptionalCompanion();
  const companionName = companionCtx?.profile?.name || 'Rara';
  const options = challenge.options || [];
  const isChoiceBased =
    challenge.type === 'MULTIPLE_CHOICE' ||
    challenge.type === 'TRUE_FALSE' ||
    (challenge.type === 'PREDICT_OUTPUT' && options.length > 0);

  const [selectedOption, setSelectedOption] = useState<string>(() =>
    isChoiceBased && initialSubmission?.answer ? initialSubmission.answer : ''
  );
  const [typedAnswer, setTypedAnswer] = useState<string>(() =>
    !isChoiceBased && initialSubmission?.answer ? initialSubmission.answer : ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [awardedCoins, setAwardedCoins] = useState<number | null>(null);
  const [wasPreviouslySolved, setWasPreviouslySolved] = useState<boolean>(
    initialSubmission?.status === 'ACCEPTED'
  );
  const [result, setResult] = useState<{
    status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
    score: number;
    feedback: string;
    explanation?: string;
  } | null>(() =>
    initialSubmission
      ? {
          status: initialSubmission.status,
          score: initialSubmission.score,
          feedback: initialSubmission.feedback,
          explanation: initialSubmission.explanation,
        }
      : null
  );

  // Sync hydrated state when switching challenges or when backend submission finishes loading
  useEffect(() => {
    if (initialSubmission) {
      if (isChoiceBased) {
        setSelectedOption(initialSubmission.answer || '');
        setTypedAnswer('');
      } else {
        setTypedAnswer(initialSubmission.answer || '');
        setSelectedOption('');
      }
      setResult({
        status: initialSubmission.status,
        score: initialSubmission.score,
        feedback: initialSubmission.feedback,
        explanation: initialSubmission.explanation,
      });
      if (initialSubmission.status === 'ACCEPTED') {
        setWasPreviouslySolved(true);
      }
    } else {
      setSelectedOption('');
      setTypedAnswer('');
      setResult(null);
      setWasPreviouslySolved(false);
    }
  }, [challenge.id, initialSubmission?.id, initialSubmission?.status, isChoiceBased]);

  const handleOptionSelect = (optionText: string) => {
    if (result?.status === 'ACCEPTED') return;
    setSelectedOption(optionText);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const answer = isChoiceBased ? selectedOption : typedAnswer;

    if (!answer || answer.trim() === '') return;

    setIsSubmitting(true);
    try {
      const response = await api.submitChallenge(challenge.id, answer);
      setResult(response.evaluation);

      const coinBonus = response.coinsAwarded?.amount || (response as any).coinsEarned;
      if (coinBonus && coinBonus > 0) {
        setAwardedCoins(coinBonus);
      }

      if (response.evaluation.status === 'ACCEPTED') {
        setWasPreviouslySolved(true);
        playRaraVoice('celebrate');
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.7 },
        });
        if (onCompleted) {
          onCompleted({
            challengeId: challenge.id,
            answer,
            evaluation: response.evaluation,
            submissionId: response.submission?.id,
            submittedAt: response.submission?.submittedAt,
            lessonCompleted: Boolean(response.lessonCompleted),
          });
        }
      } else if (response.evaluation.status === 'INCORRECT') {
        playRaraVoice('encourage');
      }
    } catch (err: any) {
      setResult({
        status: 'ERROR',
        score: 0,
        feedback: err.message || 'Gagal mengirim jawaban ke server.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setSelectedOption('');
    setTypedAnswer('');
  };

  const difficultyVariant =
    challenge.difficulty === 'EASY'
      ? 'sage'
      : challenge.difficulty === 'MEDIUM'
      ? 'sand'
      : 'rose';

  const getMascotState = () => {
    if (isSubmitting) {
      return {
        mood: 'loading' as const,
        bubble: `${companionName} lagi ngecek kodemu sebentar...`,
      };
    }
    if (result?.status === 'ACCEPTED') {
      return {
        mood: 'celebrating' as const,
        bubble: `Hebat! ${companionName} bangga dengan perkembanganmu!`,
      };
    }
    if (result?.status === 'INCORRECT') {
      return {
        mood: 'thinking' as const,
        bubble: `Tidak apa-apa, kita coba lagi, ya! ${companionName} temani periksa kembali.`,
      };
    }
    if (result?.status === 'ERROR') {
      return {
        mood: 'confused' as const,
        bubble: `Koneksi lagi agak nyangkut, yuk coba klik lagi bersama ${companionName}!`,
      };
    }
    if (selectedOption || typedAnswer.trim()) {
      return {
        mood: 'thinking' as const,
        bubble: `Udah yakin? Yuk periksa hasilnya bersama ${companionName}!`,
      };
    }
    return {
      mood: 'coding' as const,
      bubble: `Baca petunjuknya pelan-pelan ya, ${companionName} siap menemanimu!`,
    };
  };

  const mascotState = getMascotState();

  return (
    <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-xs relative overflow-hidden transition">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-[#D8B995]/25 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Badge variant={difficultyVariant}>{challenge.difficulty}</Badge>
          <Badge variant="sage">+{challenge.points} XP</Badge>
          <span className="text-xs text-[#8B654A] dark:text-slate-400 font-mono">
            {challenge.type === 'MULTIPLE_CHOICE' && 'Pilihan Ganda'}
            {challenge.type === 'TRUE_FALSE' && 'Benar / Salah'}
            {challenge.type === 'PREDICT_OUTPUT' && 'Prediksi Output'}
            {challenge.type === 'FILL_IN_BLANK' && 'Lengkapi Kode'}
          </span>
        </div>
        {(result?.status === 'ACCEPTED' || wasPreviouslySolved) && (
          <span className="flex items-center gap-1.5 text-xs text-[#547356] dark:text-emerald-400 font-semibold bg-[#78977A]/15 dark:bg-emerald-500/10 px-3 py-1 rounded-full border border-[#78977A]/30 dark:border-emerald-500/30">
            <CheckCircle2 className="w-4 h-4" />
            Terselesaikan (+{result?.status === 'ACCEPTED' ? result.score : challenge.points} XP)
          </span>
        )}
      </div>

      {/* Challenge Title, Instruction & Responsive Mascot Companion */}
      <div className="flex flex-col sm:flex-row items-start justify-between gap-4 mb-4">
        <div className="flex-1">
          <h3 className="text-lg font-bold text-[#263B35] dark:text-slate-100 mb-2">{challenge.title}</h3>
          <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {challenge.instructions}
          </p>
        </div>
        <div className="shrink-0 self-center sm:self-start">
          <CapybaraMascot
            mood={mascotState.mood}
            size="sm"
            speechBubble={mascotState.bubble}
            bubblePosition="left"
          />
        </div>
      </div>

      {/* Code Snippet if provided */}
      {challenge.starterCode && (
        <div className="mb-4">
          <CodeBlock code={challenge.starterCode} caption="Amati kode berikut" />
        </div>
      )}

      {/* Form Submission */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type 1: Multiple Choice or Predict Output with Options */}
        {(challenge.type === 'MULTIPLE_CHOICE' ||
          (challenge.type === 'PREDICT_OUTPUT' && options.length > 0)) && (
          <div className="space-y-2.5">
            <div className="text-xs font-mono text-[#8B654A] dark:text-slate-400 mb-1">
              Pilih satu jawaban yang tepat:
            </div>
            {options.map((opt, idx) => {
              const letter = String.fromCharCode(65 + idx);
              const isSelected = selectedOption === opt.optionText;

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleOptionSelect(opt.optionText)}
                  className={`w-full p-3.5 min-h-[48px] rounded-2xl border text-left transition flex items-center gap-3 text-xs sm:text-sm cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                    isSelected
                      ? 'bg-[#78977A]/15 border-[#78977A] text-[#263B35] dark:text-white ring-2 ring-[#78977A]/30'
                      : 'bg-[#F7F1E5]/40 dark:bg-slate-800/60 border-[#D8B995]/40 dark:border-slate-700/80 text-[#263B35] dark:text-slate-200 hover:border-[#78977A]'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                      isSelected
                        ? 'bg-[#263B35] text-white dark:bg-teal-500 dark:text-slate-950'
                        : 'bg-[#D8B995]/30 dark:bg-slate-700 text-[#8B654A] dark:text-slate-300'
                    }`}
                  >
                    {letter}
                  </span>
                  <span className="leading-relaxed">{opt.optionText}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Type 2: TRUE_FALSE */}
        {challenge.type === 'TRUE_FALSE' && (
          <div className="space-y-2.5">
            <div className="text-xs font-mono text-[#8B654A] dark:text-slate-400 mb-1">
              Pilih pernyataan Benar atau Salah:
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Benar', val: 'Benar' },
                { label: 'Salah', val: 'Salah' },
              ].map((item) => {
                const isSelected = selectedOption === item.val;
                return (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => handleOptionSelect(item.val)}
                    className={`p-3.5 min-h-[48px] rounded-2xl border text-center font-bold text-xs sm:text-sm cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                      isSelected
                        ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-teal-500 dark:text-slate-950 border-[#263B35] dark:border-teal-500 shadow-sm'
                        : 'bg-[#F7F1E5]/40 dark:bg-slate-800/60 border-[#D8B995]/40 dark:border-slate-700/80 text-[#263B35] dark:text-slate-200 hover:border-[#78977A]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Type 2: Free Text / Fill in the blank */}
        {challenge.type === 'FILL_IN_BLANK' ||
          (challenge.type === 'PREDICT_OUTPUT' && options.length === 0) ? (
          <div>
            <label className="block text-xs font-mono text-[#8B654A] dark:text-slate-400 mb-1.5">
              Jawabanmu:
            </label>
            <input
              type="text"
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
              placeholder="Ketik jawabanmu di sini (case-sensitive)..."
              disabled={result?.status === 'ACCEPTED'}
              className="w-full bg-[#F7F1E5]/50 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#263B35] dark:text-white placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A]"
            />
          </div>
        ) : null}

        {/* Evaluation Result Feedback Banner */}
        {result && (
          <div
            className={`p-4 rounded-2xl border text-xs sm:text-sm space-y-1.5 ${
              result.status === 'ACCEPTED'
                ? 'bg-[#78977A]/15 border-[#78977A]/50 text-[#263B35] dark:text-emerald-200'
                : result.status === 'INCORRECT'
                ? 'bg-rose-50 border-rose-200 dark:bg-rose-950/20 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
                : 'bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {result.status === 'ACCEPTED' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#78977A] dark:text-emerald-400" />
                  <span>Jawaban Benar! (+{result.score} XP)</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-rose-500" />
                  <span>Belum Tepat</span>
                </>
              )}
            </div>
            <p className="text-xs leading-relaxed opacity-90">{result.feedback}</p>
            {result.explanation && (
              <div className="pt-2 border-t border-[#D8B995]/30 dark:border-slate-700/60 text-xs">
                <span className="font-semibold block mb-0.5">Penjelasan Konsep:</span>
                <p className="leading-relaxed">{result.explanation}</p>
              </div>
            )}
          </div>
        )}

        {/* Buttons Action Bar */}
        <div className="flex items-center gap-3 pt-2">
          {result?.status !== 'ACCEPTED' ? (
            <button
              type="submit"
              disabled={isSubmitting || (!selectedOption && !typedAnswer.trim())}
              className="py-2.5 px-5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] disabled:opacity-50 disabled:cursor-not-allowed text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
            >
              <Send className="w-3.5 h-3.5" />
              {isSubmitting ? 'Memeriksa...' : 'Kirim Jawaban'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReset}
              className="py-2 px-4 rounded-xl border border-[#D8B995] dark:border-slate-700 hover:bg-[#D8B995]/20 text-[#263B35] dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Coba Ulang Latihan
            </button>
          )}

          {result?.status === 'INCORRECT' && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] underline ml-2"
            >
              Coba Lagi
            </button>
          )}
        </div>
      </form>

      <CoinRewardToast
        show={!!awardedCoins}
        amount={awardedCoins || 10}
        message="Tantangan koding pertama kali selesai!"
        onClose={() => setAwardedCoins(null)}
      />
    </div>
  );
}
