import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CheckCircle2,
  BookOpen,
  Award,
  AlertTriangle,
  Info,
  Lightbulb,
  ExternalLink,
  ChevronRight,
  Layers,
  Coffee,
} from 'lucide-react';
import { Lesson, LessonBlock, Challenge, Module, LessonProgress } from '../../types';
import { api } from '../../lib/api-client';
import { CodeBlock } from '../common/CodeBlock';
import { Badge } from '../common/Badge';
import { ChallengeRunner, type HydratedChallengeSubmission } from '../challenges/ChallengeRunner';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { playRaraVoice } from '../../lib/rara-voice';
import { useOptionalCompanion } from '../../context/CompanionContext';

interface LessonViewProps {
  lessonId: string;
  onNavigateLesson: (id: string) => void;
  onBackToCourse: (learningPathSlug?: string | null) => void;
  onOpenQuiz?: (moduleId: string) => void;
}

export function LessonView({
  lessonId,
  onNavigateLesson,
  onBackToCourse,
  onOpenQuiz,
}: LessonViewProps) {
  const companionCtx = useOptionalCompanion();
  const companionName = companionCtx?.profile?.name || 'Rara';
  const [data, setData] = useState<{
    lesson: Lesson;
    module?: Module;
    learningPathSlug?: string | null;
    blocks: LessonBlock[];
    challenges: Challenge[];
    challengeSubmissions?: Record<string, HydratedChallengeSubmission>;
    moduleQuiz?: {
      moduleId: string;
      hasQuiz: boolean;
      passed: boolean;
      bestScorePercentage: number | null;
    } | null;
    prevLesson: { id: string; title: string } | null;
    nextLesson: { id: string; title: string } | null;
    progress: LessonProgress | null;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const reqSeqRef = useRef(0);

  const fetchLesson = async () => {
    const reqId = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getLesson(lessonId);
      if (reqSeqRef.current !== reqId) return;
      setData(res);

      // Mark as IN_PROGRESS if currently NOT_STARTED (non-fatal background sync so a transient error never hides the lesson)
      if (res.progress?.status === 'NOT_STARTED') {
        api
          .updateLessonProgress(lessonId, 'IN_PROGRESS')
          .then((progRes) => {
            if (reqSeqRef.current !== reqId) return;
            if (progRes?.progress) {
              setData((prev) => (prev ? { ...prev, progress: progRes.progress } : prev));
            }
          })
          .catch(() => {});
      }
    } catch (err: any) {
      if (reqSeqRef.current !== reqId) return;
      setError(err.message || 'Gagal memuat materi');
    } finally {
      if (reqSeqRef.current === reqId) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchLesson();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [lessonId]);

  const handleChallengeCompleted = (payload: {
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
  }) => {
    // Update submissions & progress in-place without unmounting ChallengeRunner or showing a loading spinner
    setData((prev) => {
      if (!prev) return prev;
      const nextSubmissions: Record<string, HydratedChallengeSubmission> = {
        ...(prev.challengeSubmissions || {}),
        [payload.challengeId]: {
          id: payload.submissionId || `sub-${payload.challengeId}`,
          challengeId: payload.challengeId,
          answer: payload.answer,
          status: payload.evaluation.status,
          score: payload.evaluation.score,
          feedback: payload.evaluation.feedback,
          explanation: payload.evaluation.explanation,
          submittedAt: payload.submittedAt || new Date().toISOString(),
        },
      };

      const nextProgress: LessonProgress | null = payload.lessonCompleted
        ? {
            id: prev.progress?.id || `prog-${prev.lesson.id}`,
            userId: prev.progress?.userId || '',
            lessonId: prev.lesson.id,
            status: 'COMPLETED',
            completedAt: prev.progress?.completedAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        : prev.progress?.status === 'NOT_STARTED'
        ? {
            id: prev.progress?.id || `prog-${prev.lesson.id}`,
            userId: prev.progress?.userId || '',
            lessonId: prev.lesson.id,
            status: 'IN_PROGRESS',
            updatedAt: new Date().toISOString(),
          }
        : prev.progress;

      return {
        ...prev,
        challengeSubmissions: nextSubmissions,
        progress: nextProgress,
      };
    });

    if (payload.lessonCompleted) {
      setActionFeedback({
        type: 'success',
        message: 'Semua latihan di materi ini selesai! Status materi otomatis ditandai Selesai.',
      });
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  const handleMarkComplete = async () => {
    if (markingComplete) return;
    setMarkingComplete(true);
    try {
      const res = await api.updateLessonProgress(lessonId, 'COMPLETED');
      setData((prev) => (prev ? { ...prev, progress: res.progress } : prev));
      playRaraVoice('great_job');
      setActionFeedback({ type: 'success', message: 'Materi berhasil ditandai selesai!' });
      setTimeout(() => setActionFeedback(null), 3500);
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err.message || 'Gagal memperbarui status materi.' });
      setTimeout(() => setActionFeedback(null), 4000);
    } finally {
      setMarkingComplete(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="loading"
            size="lg"
            speechBubble="Yuk, Rara temani kamu belajar materi baru!"
            bubblePosition="top"
          />
        </div>
        <h2 className="text-xl font-bold text-[#263B35] dark:text-white">Menyiapkan Ruang Belajar</h2>
        <p className="text-xs text-[#605043] dark:text-slate-400">
          Rara sedang menyusun penjelasan konsep dan contoh kode...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="confused"
            size="lg"
            speechBubble="Materi ini belum dapat ditemukan."
            bubblePosition="top"
          />
        </div>
        <h2 className="text-xl font-bold text-[#263B35] dark:text-white">Materi Tidak Ditemukan</h2>
        <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-400">{error || 'Data materi pembelajaran tidak tersedia atau telah dipindahkan.'}</p>
        <button
          type="button"
          onClick={() => onBackToCourse(null)}
          className="px-5 py-2.5 bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold rounded-xl transition"
        >
          Kembali ke Daftar Jalur Belajar
        </button>
      </div>
    );
  }

  const {
    lesson,
    module: parentModule,
    learningPathSlug,
    blocks,
    challenges,
    challengeSubmissions,
    moduleQuiz,
    prevLesson,
    nextLesson,
    progress,
  } = data;
  const isCompleted = progress?.status === 'COMPLETED';
  const isAlmostDoneWithModule =
    !nextLesson || Boolean(moduleQuiz?.hasQuiz && !moduleQuiz.passed && isCompleted);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      {/* Breadcrumb Navigation */}
      <nav className="flex items-center gap-1.5 text-xs text-[#605043] dark:text-slate-400 mb-6 flex-wrap font-mono">
        <button
          type="button"
          onClick={() => onBackToCourse(learningPathSlug)}
          className="hover:text-[#263B35] dark:hover:text-[#20B8A6] transition flex items-center gap-1 font-sans"
        >
          <Layers className="w-3.5 h-3.5 text-[#78977A]" />
          Kurikulum
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-[#D8B995] dark:text-slate-600" />
        <span className="text-[#605043] dark:text-slate-400">{parentModule?.title || 'Modul'}</span>
        <ChevronRight className="w-3.5 h-3.5 text-[#D8B995] dark:text-slate-600" />
        <span className="text-[#263B35] dark:text-slate-200 font-semibold truncate max-w-xs">{lesson.title}</span>
      </nav>

      {/* Lesson Header Card with Reading Companion Mascot */}
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 sm:p-8 mb-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Badge variant="sage">Modul {parentModule?.orderIndex || 1}</Badge>
            <Badge variant="sand">
              <Clock className="w-3 h-3" />
              {lesson.estimatedMinutes} Menit
            </Badge>
          </div>
          {isCompleted ? (
            <span className="flex items-center gap-1.5 text-xs text-[#547356] dark:text-emerald-400 font-semibold bg-[#78977A]/15 dark:bg-emerald-500/10 px-3 py-1 rounded-full border border-[#78977A]/30 dark:border-emerald-500/30">
              <CheckCircle2 className="w-4 h-4" /> Materi Selesai
            </span>
          ) : (
            <button
              type="button"
              onClick={handleMarkComplete}
              disabled={markingComplete}
              className="px-3.5 py-1.5 rounded-xl bg-[#78977A]/15 border border-[#78977A]/40 hover:bg-[#78977A]/25 text-[#547356] dark:text-teal-300 text-xs font-semibold transition flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {markingComplete ? 'Menyimpan...' : 'Tandai Selesai'}
            </button>
          )}
        </div>

        {actionFeedback && (
          <div
            className={`mb-4 p-3 rounded-xl text-xs flex items-center gap-2 ${
              actionFeedback.type === 'success'
                ? 'bg-[#78977A]/15 border border-[#78977A]/40 text-[#263B35] dark:text-emerald-300'
                : 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionFeedback.message}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-start justify-between gap-6 mb-3">
          <div className="flex-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#263B35] dark:text-white tracking-tight mb-3">
              {lesson.title}
            </h1>
            {lesson.summary && (
              <p className="text-sm sm:text-base text-[#605043] dark:text-slate-300 leading-relaxed">{lesson.summary}</p>
            )}
          </div>
          <div className="shrink-0 self-center sm:self-start">
            <CapybaraMascot
              mood="reading"
              size="md"
              speechBubble="Selamat membaca materi! Rara siap menemanimu belajar pelan-pelan ya~"
              bubblePosition="left"
              voiceKey={isAlmostDoneWithModule ? 'almost_there' : 'poke'}
            />
          </div>
        </div>

        {/* Objectives Box */}
        {lesson.objectives && lesson.objectives.length > 0 && (
          <div className="mt-6 p-4 rounded-2xl bg-[#F7F1E5]/70 dark:bg-slate-800/80 border border-[#D8B995]/40 dark:border-slate-700">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#8B654A] dark:text-teal-400 font-bold mb-2 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#78977A]" />
              Tujuan Pembelajaran:
            </h2>
            <ul className="space-y-1.5 text-xs text-[#605043] dark:text-slate-300">
              {lesson.objectives.map((obj, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-[#78977A] font-bold">•</span>
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Lesson Blocks Content */}
      <article className="space-y-6 mb-12">
        {blocks.map((block) => {
          const { type, content, id } = block;

          if (type === 'heading') {
            const Tag = content.level === 3 ? 'h3' : 'h2';
            return (
              <Tag
                key={id}
                className={`font-bold text-[#263B35] dark:text-white tracking-tight pt-4 ${
                  content.level === 3
                    ? 'text-lg text-[#8B654A] dark:text-teal-300'
                    : 'text-xl sm:text-2xl border-b border-[#D8B995]/30 dark:border-slate-800 pb-2'
                }`}
              >
                {content.text}
              </Tag>
            );
          }

          if (type === 'paragraph') {
            return (
              <p key={id} className="text-sm sm:text-base text-[#263B35]/90 dark:text-slate-300 leading-relaxed">
                {content.text}
              </p>
            );
          }

          if (type === 'code') {
            return (
              <CodeBlock
                key={id}
                code={content.code || ''}
                language={content.language || 'javascript'}
                caption={content.caption}
              />
            );
          }

          if (type === 'callout') {
            const isTip = content.calloutType === 'tip';
            const isWarning = content.calloutType === 'warning';
            const isDanger = content.calloutType === 'danger';

            const bgClass = isTip
              ? 'bg-[#78977A]/15 border-[#78977A]/40 text-[#263B35] dark:text-teal-200'
              : isWarning
              ? 'bg-[#D8B995]/25 border-[#D8B995]/60 text-[#8B654A] dark:text-amber-200'
              : isDanger
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-200'
              : 'bg-white dark:bg-slate-900 border-[#D8B995]/40 dark:border-slate-700 text-[#263B35] dark:text-slate-300';

            const Icon = isTip ? Lightbulb : isWarning ? AlertTriangle : Info;

            return (
              <div key={id} className={`p-4 rounded-2xl border ${bgClass} my-4 shadow-xs`}>
                <div className="flex items-start gap-3">
                  <Icon className="w-5 h-5 shrink-0 mt-0.5 text-[#78977A] dark:text-teal-400" />
                  <div className="space-y-1">
                    {content.title && <h3 className="font-bold text-xs sm:text-sm">{content.title}</h3>}
                    <p className="text-xs sm:text-sm leading-relaxed">{content.text}</p>
                  </div>
                </div>
              </div>
            );
          }

          if (type === 'summary') {
            return (
              <div
                key={id}
                className="my-6 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 shadow-sm"
              >
                <span className="font-mono text-xs uppercase tracking-wider font-bold block mb-1 text-[#8B654A] dark:text-violet-300">
                  Rangkuman Materi
                </span>
                <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-300 leading-relaxed">{content.text}</p>
              </div>
            );
          }

          if (type === 'link') {
            let safeHref: string | null = null;
            if (typeof content.url === 'string' && content.url.trim()) {
              try {
                const parsed = new URL(content.url.trim());
                if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                  safeHref = parsed.toString();
                }
              } catch {
                safeHref = null;
              }
            }
            return (
              <div key={id} className="my-2">
                {safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#78977A] dark:text-teal-400 hover:underline font-mono"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {content.text || safeHref}
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#605043] dark:text-slate-400 font-mono">
                    {content.text || 'Tautan tidak valid'}
                  </span>
                )}
              </div>
            );
          }

          return null;
        })}
      </article>

      {/* Interactive Challenges Section with Capybara Hint */}
      {challenges.length > 0 && (
        <section className="mb-12 pt-8 border-t border-[#D8B995]/30 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <span className="font-mono text-xs uppercase tracking-wider text-[#78977A] dark:text-teal-400 font-semibold flex items-center gap-1.5 mb-1">
                <Award className="w-4 h-4" /> Uji Pemahaman Mandiri
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#263B35] dark:text-white">
                Tantangan &amp; Latihan Interaktif
              </h2>
              <p className="text-xs text-[#605043] dark:text-slate-400 mt-1">
                Amati instruksi di bawah ini untuk memperkuat logika kodingmu.
              </p>
            </div>
            <CapybaraMascot
              mood="coding"
              size="sm"
              speechBubble={`Ayo coba pecahkan latihan kodenya bersama ${companionName}!`}
              bubblePosition="left"
            />
          </div>

          <div className="space-y-6">
            {challenges.map((challenge) => (
              <ChallengeRunner
                key={challenge.id}
                challenge={challenge}
                initialSubmission={challengeSubmissions?.[challenge.id] || null}
                onCompleted={handleChallengeCompleted}
              />
            ))}
          </div>
        </section>
      )}

      {/* Bottom Lesson Navigation */}
      <div className="pt-8 border-t border-[#D8B995]/30 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
        {prevLesson ? (
          <button
            type="button"
            onClick={() => onNavigateLesson(prevLesson.id)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 hover:border-[#78977A] text-[#263B35] dark:text-slate-300 transition text-xs font-semibold group text-left shadow-xs"
          >
            <ArrowLeft className="w-4 h-4 text-[#8B654A] dark:text-slate-500 group-hover:text-[#78977A] transition" />
            <div>
              <span className="block text-[10px] text-[#605043] dark:text-slate-500 font-mono">Materi Sebelumnya</span>
              <span className="truncate max-w-[150px] sm:max-w-[200px] block">{prevLesson.title}</span>
            </div>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-3 flex-wrap ml-auto">
          {moduleQuiz?.hasQuiz && onOpenQuiz && (
            <button
              type="button"
              onClick={() => onOpenQuiz(moduleQuiz.moduleId)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F7F1E5] hover:bg-[#EFE2C6] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#D8B995] dark:border-slate-700 text-[#263B35] dark:text-slate-200 transition text-xs font-bold shadow-xs"
            >
              <Award className="w-4 h-4 text-[#8B654A] dark:text-amber-400" />
              <span>
                {moduleQuiz.passed
                  ? `Kuis Modul Lulus (${moduleQuiz.bestScorePercentage ?? 100}%)`
                  : 'Kerjakan Kuis Modul'}
              </span>
            </button>
          )}

          {nextLesson ? (
            <button
              type="button"
              onClick={() => onNavigateLesson(nextLesson.id)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] transition text-xs font-bold group text-right shadow-md shadow-[#263B35]/15"
            >
              <div>
                <span className="block text-[10px] text-[#D8B995] dark:text-[#111827]/80 font-mono">Materi Selanjutnya</span>
                <span className="truncate max-w-[150px] sm:max-w-[200px] block">{nextLesson.title}</span>
              </div>
              <ArrowRight className="w-4 h-4 transition group-hover:translate-x-0.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onBackToCourse(learningPathSlug)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#8B654A] hover:bg-[#72523B] text-white transition text-xs font-bold shadow-md"
            >
              <Award className="w-4 h-4" />
              Kembali ke Kurikulum
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
