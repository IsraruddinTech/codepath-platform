import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useOptionalCompanion } from '../../context/CompanionContext';
import { api } from '../../lib/api-client';
import type {
  AchievementBadge,
  CompanionFullData,
  LessonProgress,
  QuizAttempt,
  Submission,
  UserStats,
} from '../../types';
import { CapybaraMascot } from '../common/CapybaraMascot';
import {
  buildAdventureLogEntries,
  computeGuildStudyDays,
  resolveContinueJourneyData,
  resolveGuildRaraState,
  resolveGuildWelcomeQuest,
  selectRoyalTrophyShelfBadges,
  type PathWithModules,
  type PlaygroundCompletionRecord,
  type RaraGuildPoseId,
} from './guild-hall-utils';
import { GuildWelcomeHero } from './guild/GuildWelcomeHero';
import { GuildRecordsBand } from './guild/GuildRecordsBand';
import { ContinueJourneySection } from './guild/ContinueJourneySection';
import { RoyalTrophyShelf } from './guild/RoyalTrophyShelf';
import { RoyalBadgesModal } from './guild/RoyalBadgesModal';
import { AdventureLogSection } from './guild/AdventureLogSection';

interface StudentDashboardProps {
  onOpenLesson: (lessonId: string) => void;
  onOpenPath: (slug: string) => void;
  onOpenQuiz: (moduleId: string) => void;
  onNavigate: (view: string) => void;
}

export function StudentDashboard({
  onOpenLesson,
  onOpenQuiz,
  onNavigate,
}: StudentDashboardProps) {
  const { user } = useAuth();
  const companionCtx = useOptionalCompanion();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [progresses, setProgresses] = useState<LessonProgress[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [badges, setBadges] = useState<AchievementBadge[]>([]);
  const [companionData, setCompanionData] = useState<CompanionFullData | null>(null);
  const [pathsWithModules, setPathsWithModules] = useState<PathWithModules[]>([]);
  const [playgroundProgressList, setPlaygroundProgressList] = useState<PlaygroundCompletionRecord[]>([]);
  const [selectedRaraPose, setSelectedRaraPose] = useState<RaraGuildPoseId | null>(null);
  const [isBadgesModalOpen, setIsBadgesModalOpen] = useState(false);

  const liveCompanionData = companionCtx?.companionData ?? companionData;

  useEffect(() => {
    let active = true;

    const loadGuildHallData = async () => {
      setLoading(true);
      try {
        const paths = await api.getLearningPaths().catch(() => []);
        const resolvedPaths = (
          await Promise.all(
            paths.map((p) => api.getLearningPathBySlug(p.slug).catch(() => null))
          )
        ).filter((entry): entry is PathWithModules => Boolean(entry && entry.path));

        const totalPublishedLessonsFallback = resolvedPaths.reduce(
          (acc, entry) =>
            acc +
            (entry.modules || []).reduce(
              (mAcc, mod) => mAcc + (mod.lessons ? mod.lessons.length : 0),
              0
            ),
          0
        );

        if (!user) {
          if (!active) return;
          setPathsWithModules(resolvedPaths);
          setStats({
            completedLessonsCount: 0,
            totalPublishedLessons: totalPublishedLessonsFallback,
            totalPoints: 0,
            completedChallengesCount: 0,
            overallProgressPercentage: 0,
          });
          setProgresses([]);
          setSubmissions([]);
          setQuizAttempts([]);
          setBadges([]);
          setCompanionData(null);
          setPlaygroundProgressList([]);
          return;
        }

        const [progRes, subsRes, quizRes, badgesRes, compRes, pgRes] = await Promise.all([
          api.getMyProgress().catch(() => ({
            progresses: [],
            stats: {
              completedLessonsCount: 0,
              totalPublishedLessons: totalPublishedLessonsFallback,
              totalPoints: 0,
              completedChallengesCount: 0,
              overallProgressPercentage: 0,
            },
            lastLesson: null,
          })),
          api.getMySubmissions().catch(() => []),
          api.getMyQuizAttempts().catch(() => []),
          api.getMyBadges().catch(() => []),
          api.getCompanionData().catch(() => null),
          api.getPlaygroundProgress().catch(() => ({
            completedChallengeIds: [],
            progressList: [],
          })),
        ]);

        if (!active) return;
        setPathsWithModules(resolvedPaths);
        setProgresses(Array.isArray(progRes.progresses) ? progRes.progresses : []);
        setStats(progRes.stats || null);
        setSubmissions(Array.isArray(subsRes) ? subsRes : []);
        setQuizAttempts(Array.isArray(quizRes) ? quizRes : []);
        setBadges(Array.isArray(badgesRes) ? badgesRes : []);
        setCompanionData(compRes);
        setPlaygroundProgressList(
          Array.isArray(pgRes.progressList)
            ? pgRes.progressList.map((item) => ({
                id: item.id,
                challengeId: item.challengeId,
                completedAt: item.completedAt,
              }))
            : []
        );
      } catch (err) {
        console.error('Error loading Royal Guild Hall dashboard:', err);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadGuildHallData();
    const handleProgressUpdated = () => {
      loadGuildHallData();
    };
    window.addEventListener('codepath:progress-updated', handleProgressUpdated);
    return () => {
      active = false;
      window.removeEventListener('codepath:progress-updated', handleProgressUpdated);
    };
  }, [user?.id]);

  const studyDays = useMemo(
    () =>
      computeGuildStudyDays({
        progresses,
        submissions,
        quizAttempts,
        playgroundProgressList,
      }),
    [progresses, submissions, quizAttempts, playgroundProgressList]
  );

  const continueSummary = useMemo(
    () =>
      resolveContinueJourneyData({
        pathsWithModules,
        progresses,
      }),
    [pathsWithModules, progresses]
  );

  const shelfSummary = useMemo(
    () => selectRoyalTrophyShelfBadges(badges, 4),
    [badges]
  );

  const adventureLogEntries = useMemo(
    () =>
      buildAdventureLogEntries({
        progresses,
        submissions,
        quizAttempts,
        playgroundProgressList,
        pathsWithModules,
        maxItems: 5,
      }),
    [progresses, submissions, quizAttempts, playgroundProgressList, pathsWithModules]
  );

  const questSummary = useMemo(
    () =>
      resolveGuildWelcomeQuest({
        isAuthenticated: Boolean(user),
        continueSummary,
        playgroundCompletedCount: playgroundProgressList.length,
      }),
    [user, continueSummary, playgroundProgressList.length]
  );

  const raraState = useMemo(
    () =>
      resolveGuildRaraState({
        isAuthenticated: Boolean(user),
        hasProgress: continueSummary.hasProgress,
        completedLessonsCount: stats?.completedLessonsCount ?? 0,
        unlockedBadgesCount: shelfSummary.unlockedCount,
        lastLessonTitle: continueSummary.primaryItem?.lesson.title,
        activePoseOverride: selectedRaraPose,
      }),
    [
      user,
      continueSummary.hasProgress,
      continueSummary.primaryItem?.lesson.title,
      stats?.completedLessonsCount,
      shelfSummary.unlockedCount,
      selectedRaraPose,
    ]
  );

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="loading"
            size="lg"
            speechBubble="Rara lagi menyiapkan catatan Guild Hall-mu sebentar..."
            bubblePosition="top"
            voiceKey="welcome_back"
          />
        </div>
        <h2 className="text-xl font-bold text-[#263B35] dark:text-white">
          Membuka Royal Guild Hall
        </h2>
        <p className="text-xs text-[#605043] dark:text-slate-400">
          Menyiapkan papan misi, lencana, dan jurnal petualanganmu...
        </p>
      </div>
    );
  }

  const handlePrimaryHeroAction = () => {
    if (questSummary.target.type === 'lesson') {
      onOpenLesson(questSummary.target.lessonId);
    } else {
      onNavigate(questSummary.target.view);
    }
  };

  return (
    <div
      data-testid="royal-guild-hall-dashboard"
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-7 sm:space-y-8"
    >
      {/* SECTION 01 — GUILD WELCOME */}
      <GuildWelcomeHero
        userName={user?.name || 'Penjelajah Kerajaan'}
        isAuthenticated={Boolean(user)}
        raraState={raraState}
        onSelectPose={setSelectedRaraPose}
        quest={questSummary}
        companionData={liveCompanionData}
        hasProgress={continueSummary.hasProgress}
        onPrimaryAction={handlePrimaryHeroAction}
        onNavigate={onNavigate}
      />

      {/* SECTION 02 — GUILD RECORDS */}
      <GuildRecordsBand
        stats={stats}
        studyDays={studyDays}
        isAuthenticated={Boolean(user)}
      />

      {/* SECTION 03 — CONTINUE YOUR JOURNEY */}
      <ContinueJourneySection
        summary={continueSummary}
        onOpenLesson={onOpenLesson}
        onOpenPaths={() => onNavigate('learning-paths')}
      />

      {/* SECTION 04 — ROYAL TROPHY SHELF */}
      <RoyalTrophyShelf
        summary={shelfSummary}
        isAuthenticated={Boolean(user)}
        onOpenAllBadges={() => setIsBadgesModalOpen(true)}
      />

      {/* SECTION 05 — ADVENTURE LOG */}
      <AdventureLogSection
        entries={adventureLogEntries}
        onOpenLesson={onOpenLesson}
        onOpenQuiz={onOpenQuiz}
        onNavigate={onNavigate}
      />

      {/* Full Badge Collection Modal */}
      <RoyalBadgesModal
        isOpen={isBadgesModalOpen}
        onClose={() => setIsBadgesModalOpen(false)}
        badges={badges}
      />
    </div>
  );
}
