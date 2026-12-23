import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Award,
  RotateCcw,
  Layers,
  ChevronRight,
  Clock,
  Send,
  Coffee,
  Coins,
} from 'lucide-react';
import { Module, Challenge, QuizAttempt } from '../../types';
import { api } from '../../lib/api-client';
import { CodeBlock } from '../common/CodeBlock';
import { Badge, ProgressBar } from '../common/Badge';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { CoinRewardToast } from '../common/CoinRewardToast';
import { playRaraVoice } from '../../lib/rara-voice';

interface ModuleQuizViewProps {
  moduleId: string;
  onBackToCourse: () => void;
  onNavigateLesson?: (lessonId: string) => void;
}

export function ModuleQuizView({ moduleId, onBackToCourse }: ModuleQuizViewProps) {
  const [loading, setLoading] = useState(true);
  const [moduleData, setModuleData] = useState<Module | null>(null);
  const [questions, setQuestions] = useState<Challenge[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [awardedCoins, setAwardedCoins] = useState<number | null>(null);
  const [priorPassedInfo, setPriorPassedInfo] = useState<{
    hasPassed: boolean;
    bestScorePercentage: number | null;
    previousAttempt: QuizAttempt | null;
  }>({ hasPassed: false, bestScorePercentage: null, previousAttempt: null });
  const [quizResult, setQuizResult] = useState<{
    passed: boolean;
    passingScore: number;
    scorePercentage: number;
    correctCount: number;
    totalCount: number;
    results: Array<{
      challengeId: string;
      title: string;
      studentAnswer: string;
      isCorrect: boolean;
      feedback: string;
      explanation?: string;
    }>;
    newlyUnlockedBadges: string[];
  } | null>(null);
  const [showConfirmIncomplete, setShowConfirmIncomplete] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const playedAlmostThereRef = useRef(false);

  useEffect(() => {
    let active = true;
    const fetchQuiz = async () => {
      setLoading(true);
      try {
        const res = await api.getModuleQuiz(moduleId);
        if (!active) return;
        setModuleData(res.module);
        setQuestions(res.questions);
        setCurrentIndex(0);
        playedAlmostThereRef.current = false;
        setAnswers({});
        setQuizResult(null);
        setPriorPassedInfo({
          hasPassed: Boolean(res.hasPassed),
          bestScorePercentage: res.bestScorePercentage ?? null,
          previousAttempt: res.previousAttempt ?? null,
        });
        setErrorMessage(null);
      } catch (err: any) {
        if (!active) return;
        setErrorMessage(err.message || 'Gagal memuat kuis modul.');
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchQuiz();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return () => {
      active = false;
    };
  }, [moduleId]);

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="loading"
            size="lg"
            speechBubble="Menyiapkan lembar kuis buat kamu..."
            bubblePosition="top"
          />
        </div>
        <h2 className="text-xl font-bold text-[#263B35] dark:text-white">Menyiapkan Lembar Kuis</h2>
        <p className="text-xs text-[#605043] dark:text-slate-400">
          Duduk yang nyaman dulu ya, Rara sedang menyiapkan kuis evaluasimu...
        </p>
      </div>
    );
  }

  if (errorMessage || !moduleData || questions.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="confused"
            size="lg"
            speechBubble={errorMessage ? 'Waduh, koneksi lagi agak terganggu!' : 'Soal kuis lagi disiapin ya!'}
            bubblePosition="top"
          />
        </div>
        <h2 className="text-xl font-bold text-[#263B35] dark:text-white">
          {errorMessage ? 'Belum Bisa Memuat Kuis' : 'Soal Kuis Sedang Disiapkan'}
        </h2>
        <p className="text-xs text-[#605043] dark:text-slate-400">
          {errorMessage || 'Soal untuk modul ini sedang dirapikan oleh tim kurikulum.'}
        </p>
        <button
          type="button"
          onClick={onBackToCourse}
          className="px-5 py-2.5 bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold rounded-xl transition"
        >
          Kembali ke Materi Belajar
        </button>
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const totalQ = questions.length;
  const answeredCount = Object.keys(answers).filter((k) => !!answers[k]?.trim()).length;

  const handleSelectOption = (optText: string) => {
    setAnswers({
      ...answers,
      [currentQ.id]: optText,
    });
  };

  const handleTextAnswer = (text: string) => {
    setAnswers({
      ...answers,
      [currentQ.id]: text,
    });
  };

  const executeSubmit = async () => {
    if (isSubmitting) return;
    setShowConfirmIncomplete(false);
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await api.submitModuleQuiz(moduleId, answers);
      setQuizResult(res);

      if (res.passed) {
        setPriorPassedInfo((prev) => ({
          hasPassed: true,
          bestScorePercentage: Math.max(prev.bestScorePercentage ?? 0, res.scorePercentage),
          previousAttempt: res.attempt,
        }));
      }

      const bonus = res.coinsAwarded?.amount || (res as any).moduleBonusCoins;
      if (bonus && bonus > 0) {
        setAwardedCoins(bonus);
      }

      if (res.passed) {
        playRaraVoice('great_job');
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });
      } else {
        playRaraVoice('retry');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal mengirimkan lembar jawaban.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewPreviousPassedResult = () => {
    const prev = priorPassedInfo.previousAttempt;
    if (!prev || !moduleData) return;
    setQuizResult({
      passed: prev.passed,
      passingScore: moduleData.passingScore ?? 70,
      scorePercentage: prev.scorePercentage,
      correctCount: prev.correctAnswersCount,
      totalCount: prev.totalQuestions,
      results: (prev.answers || []).map((a) => ({
        challengeId: a.challengeId,
        title: a.title || questions.find((q) => q.id === a.challengeId)?.title || 'Soal Kuis',
        studentAnswer: a.studentAnswer,
        isCorrect: a.isCorrect,
        feedback: a.feedback,
        explanation: a.explanation,
      })),
      newlyUnlockedBadges: [],
    });
  };

  const handleFinishAttempt = () => {
    if (answeredCount < totalQ) {
      setShowConfirmIncomplete(true);
    } else {
      executeSubmit();
    }
  };

  const handleRetry = () => {
    setQuizResult(null);
    setAnswers({});
    setCurrentIndex(0);
    playedAlmostThereRef.current = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      {/* Top Breadcrumb Navigation */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={onBackToCourse}
          className="flex items-center gap-1.5 text-xs text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Kurikulum</span>
        </button>
        <Badge variant="sage">Kuis Evaluasi Modul</Badge>
      </div>

      {quizResult ? (
        /* QUIZ RESULTS VIEW */
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xl space-y-8">
          <div className="text-center space-y-4">
            {/* Mascot expression based on pass / fail */}
            <div className="flex justify-center pb-2">
              <CapybaraMascot
                mood={quizResult.passed ? 'celebrating' : 'thinking'}
                size="xl"
                animation={quizResult.passed ? 'celebrate' : 'breathing'}
                speechBubble={
                  quizResult.passed
                    ? 'Keren! Satu langkah lagi menuju level berikutnya! Hebat, Rara bangga dengan perkembanganmu!'
                    : 'Tidak apa-apa, kita coba lagi, ya! Rara yakin kamu pasti bisa!'
                }
              />
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#263B35] dark:text-white">
              {quizResult.passed ? 'Selamat, Kamu Lulus!' : 'Hasil Evaluasi Kuis'}
            </h2>
            <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              {quizResult.passed
                ? `Kamu berhasil menjawab ${quizResult.correctCount} dari ${quizResult.totalCount} soal dengan benar dan melampaui batas minimal (${quizResult.passingScore}%).`
                : `Kamu menjawab ${quizResult.correctCount} dari ${quizResult.totalCount} soal dengan benar. Batas minimal kelulusan adalah ${quizResult.passingScore}%.`}
            </p>

            <div className="inline-flex items-center gap-6 py-3 px-6 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 font-mono text-sm">
              <div>
                <span className="text-[#8B654A] dark:text-slate-400 block text-xs">Skor Akhir</span>
                <span
                  className={`text-2xl font-black ${
                    quizResult.passed ? 'text-[#547356] dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {quizResult.scorePercentage}%
                </span>
              </div>
              <div className="w-px h-8 bg-[#D8B995]/40 dark:bg-slate-700" />
              <div>
                <span className="text-[#8B654A] dark:text-slate-400 block text-xs">Status</span>
                <span
                  className={`font-bold ${
                    quizResult.passed ? 'text-[#547356] dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {quizResult.passed ? 'LULUS' : 'REMEDIAL'}
                </span>
              </div>
            </div>

            {/* Badges notification */}
            {quizResult.newlyUnlockedBadges && quizResult.newlyUnlockedBadges.length > 0 && (
              <div className="p-4 rounded-2xl bg-[#78977A]/15 border border-[#78977A]/40 text-[#263B35] dark:text-emerald-300 text-xs flex items-center justify-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>
                  Hore! Kamu dapat lencana baru:{' '}
                  <strong>{quizResult.newlyUnlockedBadges.join(', ')}</strong>!
                </span>
              </div>
            )}

            {/* CodeCoins reward banner */}
            {((quizResult as any).coinsAwarded || (quizResult as any).moduleBonusCoins > 0) && (
              <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-center gap-2 font-bold font-mono">
                <Coins className="w-4 h-4 text-amber-500" />
                <span>
                  Selamat lulus modul! Kamu dapat bonus +{
                    (quizResult as any).coinsAwarded?.amount || (quizResult as any).moduleBonusCoins
                  } Coins masuk ke dompetmu!
                </span>
              </div>
            )}
          </div>

          {/* Per-question breakdown & explanations */}
          <div className="space-y-4 pt-4 border-t border-[#D8B995]/30 dark:border-slate-800">
            <h3 className="font-bold text-[#263B35] dark:text-white text-base flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#78977A] dark:text-teal-400" />
              Pembahasan Seru Tiap Soal
            </h3>

            <div className="space-y-4">
              {quizResult.results.map((res, idx) => (
                <div
                  key={res.challengeId}
                  className={`p-4 rounded-2xl border ${
                    res.isCorrect
                      ? 'bg-[#78977A]/10 border-[#78977A]/40 dark:bg-emerald-950/20 dark:border-emerald-500/30'
                      : 'bg-rose-50 border-rose-200 dark:bg-rose-950/20 dark:border-rose-500/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <span className="font-mono text-xs font-bold text-[#263B35] dark:text-slate-300">
                      Soal #{idx + 1}: {res.title}
                    </span>
                    <Badge variant={res.isCorrect ? 'sage' : 'rose'}>
                      {res.isCorrect ? 'Benar' : 'Salah'}
                    </Badge>
                  </div>
                  <div className="text-xs text-[#605043] dark:text-slate-300 mb-2">
                    Jawabanmu:{' '}
                    <span className="font-mono text-[#263B35] dark:text-white font-semibold">
                      {res.studentAnswer || '(Tidak dijawab)'}
                    </span>
                  </div>
                  {res.explanation && (
                    <div className="text-xs text-[#263B35]/90 dark:text-slate-300 leading-relaxed pt-2 border-t border-[#D8B995]/30 dark:border-slate-800">
                      <span className="font-semibold text-[#8B654A] dark:text-teal-300 block mb-0.5">
                        Pembahasan Konsep:
                      </span>
                      {res.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#D8B995]/30 dark:border-slate-800 flex justify-center gap-4 flex-wrap">
            <button
              type="button"
              onClick={handleRetry}
              className="py-2.5 px-5 rounded-xl border border-[#D8B995] dark:border-slate-700 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 text-[#263B35] dark:text-slate-200 text-xs font-semibold flex items-center gap-2 transition"
            >
              <RotateCcw className="w-4 h-4" /> Coba Lagi Kuis Ini
            </button>
            <button
              type="button"
              onClick={onBackToCourse}
              className="py-2.5 px-6 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition shadow-sm"
            >
              Lanjut ke Materi Lain
            </button>
          </div>
        </div>
      ) : (
        /* ACTIVE MULTI-QUESTION QUIZ RUNNER */
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
          {priorPassedInfo.hasPassed && (
            <div className="p-4 rounded-2xl bg-[#78977A]/15 border border-[#78977A]/40 text-[#263B35] dark:text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[#547356] dark:text-emerald-400 shrink-0" />
                <span>
                  Kamu sudah lulus kuis modul ini (Skor terbaik: {priorPassedInfo.bestScorePercentage ?? 100}%). Kamu tetap bisa mengulang untuk latihan tanpa kehilangan status kelulusan.
                </span>
              </div>
              {priorPassedInfo.previousAttempt && (
                <button
                  type="button"
                  onClick={handleViewPreviousPassedResult}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-emerald-700 dark:hover:bg-emerald-600 text-xs font-bold transition"
                >
                  Lihat Hasil Terakhir
                </button>
              )}
            </div>
          )}

          {/* Header Module Title & Progress */}
          <div>
            <div className="flex items-center justify-between gap-4 mb-2">
              <span className="text-xs font-mono font-semibold text-[#8B654A] dark:text-teal-400">
                {moduleData.title}
              </span>
              <span className="text-xs font-mono text-[#605043] dark:text-slate-400">
                Soal {currentIndex + 1} dari {totalQ}
              </span>
            </div>
            <ProgressBar value={((currentIndex + 1) / totalQ) * 100} size="sm" variant="sage" />
          </div>

          {/* Question Card */}
          <div className="space-y-4">
            {/* Question Card Header with Thinking Companion */}
            <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
              <div className="space-y-2 flex-1">
                <h3 className="text-lg font-bold text-[#263B35] dark:text-white leading-snug">
                  {currentQ.title}
                </h3>
              <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {currentQ.instructions}
              </p>
            </div>
            <div className="shrink-0 self-center sm:self-start">
              <CapybaraMascot
                mood="thinking"
                size="sm"
                speechBubble={
                  answers[currentQ.id]
                    ? 'Udah yakin sama pilihan ini? Yuk lanjut!'
                    : 'Santai aja, baca soalnya pelan-pelan ya~'
                }
                bubblePosition="left"
              />
            </div>
          </div>

            {currentQ.starterCode && (
              <CodeBlock code={currentQ.starterCode} caption="Amati kode di bawah ini" />
            )}

            {/* Multiple Choice Options */}
            {currentQ.options && currentQ.options.length > 0 ? (
              <div className="space-y-2.5 pt-2">
                {currentQ.options.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const isSelected = answers[currentQ.id] === opt.optionText;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(opt.optionText)}
                      className={`w-full p-3.5 min-h-[48px] rounded-2xl border text-left transition flex items-center gap-3 text-xs sm:text-sm cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
                        isSelected
                          ? 'bg-[#78977A]/15 border-[#78977A] text-[#263B35] dark:text-white ring-2 ring-[#78977A]/30'
                          : 'bg-[#F7F1E5]/50 dark:bg-slate-800/60 border-[#D8B995]/40 dark:border-slate-700/80 text-[#263B35] dark:text-slate-200 hover:border-[#78977A]'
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
            ) : (
              <div className="pt-2">
                <label className="block text-xs font-mono text-[#8B654A] dark:text-slate-400 mb-1.5">
                  Ketik jawabanmu di sini:
                </label>
                <input
                  type="text"
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => handleTextAnswer(e.target.value)}
                  placeholder="Ketik jawaban singkat atau hasil output..."
                  className="w-full bg-[#F7F1E5]/60 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#263B35] dark:text-white placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A]"
                />
              </div>
            )}
          </div>

          {/* Navigation Between Questions */}
          <div className="pt-6 border-t border-[#D8B995]/30 dark:border-slate-800 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              className="py-2.5 px-4 rounded-xl border border-[#D8B995] dark:border-slate-700 text-xs font-semibold text-[#263B35] dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#D8B995]/20 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Sebelumnya
            </button>

            {currentIndex < totalQ - 1 ? (
              <button
                type="button"
                onClick={() => {
                  const nextIndex = Math.min(totalQ - 1, currentIndex + 1);
                  if (nextIndex === totalQ - 1 && totalQ > 1 && !playedAlmostThereRef.current) {
                    playedAlmostThereRef.current = true;
                    playRaraVoice('almost_there');
                  }
                  setCurrentIndex(nextIndex);
                }}
                className="py-2.5 px-5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-white text-xs font-bold transition flex items-center gap-1.5"
              >
                Selanjutnya <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinishAttempt}
                disabled={isSubmitting}
                className="py-2.5 px-6 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition flex items-center gap-2 shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                {isSubmitting ? 'Memeriksa...' : 'Kirim Jawaban Kuis'}
              </button>
            )}
          </div>

          {/* Confirm Modal if incomplete */}
          {showConfirmIncomplete && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                Masih ada soal yang belum kamu jawab ({answeredCount}/{totalQ})
              </div>
              <p>Apakah kamu yakin ingin mengumpulkan lembar kuis sekarang?</p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={executeSubmit}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold"
                >
                  Tetap Kumpulkan
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfirmIncomplete(false)}
                  className="px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-800 dark:text-amber-300"
                >
                  Periksa Kembali
                </button>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
              {errorMessage}
            </div>
          )}
        </div>
      )}

      <CoinRewardToast
        show={!!awardedCoins}
        amount={awardedCoins || 25}
        message="Bonus kelulusan modul pertama kali!"
        onClose={() => setAwardedCoins(null)}
      />
    </div>
  );
}
