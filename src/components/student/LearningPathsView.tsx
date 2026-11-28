import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { api } from '../../lib/api-client';
import { useAuth } from '../../context/AuthContext';
import type { AchievementBadge, LearningPath, Lesson, LessonProgress, Module } from '../../types';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { KingdomScrollBackdrop } from './KingdomScrollBackdrop';
import { KnowledgeKingdomMap } from './KnowledgeKingdomMap';
import { RarasAdventureJournal } from './RarasAdventureJournal';
import { ExplorersCollection } from './ExplorersCollection';
import { TheRoyalChronicle } from './TheRoyalChronicle';
import {
  buildProgressMap,
  computeLearningMilestones,
  computePathProgressSummary,
  filterJournalModules,
  getCampStationConfig,
  type LessonStatusFilter,
} from './learning-camp-utils';
import {
  KINGDOM_REGIONS,
  buildRegionCheckpoints,
  getKingdomRegionConfig,
  getRaraKingdomMessage,
  type KingdomCameraMode,
  type KingdomCheckpoint,
  type KingdomRegionKey,
  type RaraKingdomEvent,
} from './knowledge-kingdom-data';

interface LearningPathsViewProps {
  onOpenLesson: (lessonId: string) => void;
  onOpenQuiz?: (moduleId: string) => void;
  selectedSlug?: string;
}

export function LearningPathsView({
  onOpenLesson,
  onOpenQuiz,
  selectedSlug = 'javascript-untuk-pemula',
}: LearningPathsViewProps) {
  const { user } = useAuth();
  const [currentSlug, setCurrentSlug] = useState<string>(selectedSlug);
  const [loading, setLoading] = useState(true);
  const [pathData, setPathData] = useState<{
    path: LearningPath;
    modules: (Module & { lessons: Lesson[] })[];
  } | null>(null);

  // Real backend progress, badges & coin wallet state (strictly populated when authenticated)
  const [progresses, setProgresses] = useState<LessonProgress[]>([]);
  const [lastLesson, setLastLesson] = useState<Lesson | null>(null);
  const [badges, setBadges] = useState<AchievementBadge[]>([]);
  const [coinBalance, setCoinBalance] = useState<number | null>(null);
  const [progressLoaded, setProgressLoaded] = useState(false);

  // Interactive Knowledge Kingdom map camera, checkpoint, search & chronicle state
  const [cameraMode, setCameraMode] = useState<KingdomCameraMode>('overview');
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LessonStatusFilter>('ALL');
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null);
  const [kingdomEvent, setKingdomEvent] = useState<RaraKingdomEvent>('overview');
  const [selectedModuleTitle, setSelectedModuleTitle] = useState<string | undefined>(undefined);
  const userCollapsedRef = useRef(false);

  useEffect(() => {
    if (selectedSlug && selectedSlug !== currentSlug) {
      setCurrentSlug(selectedSlug);
    }
  }, [selectedSlug]);

  // Fetch real user progress, badges, and coins strictly when authenticated
  useEffect(() => {
    let active = true;
    if (!user) {
      setProgresses([]);
      setLastLesson(null);
      setBadges([]);
      setCoinBalance(null);
      setProgressLoaded(false);
      setStatusFilter('ALL');
      return;
    }

    Promise.all([
      api.getMyProgress(),
      api.getMyBadges().catch(() => []),
      api.getCoinWallet().catch(() => null),
    ])
      .then(([progRes, badgesRes, walletRes]) => {
        if (!active) return;
        setProgresses(Array.isArray(progRes.progresses) ? progRes.progresses : []);
        setLastLesson(progRes.lastLesson || null);
        setBadges(Array.isArray(badgesRes) ? badgesRes : []);
        setCoinBalance(
          walletRes?.wallet && typeof walletRes.wallet.balance === 'number'
            ? walletRes.wallet.balance
            : null
        );
        setProgressLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setProgresses([]);
        setLastLesson(null);
        setBadges([]);
        setCoinBalance(null);
        setProgressLoaded(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const fetchPath = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getLearningPathBySlug(currentSlug);
      setPathData(data);
    } catch (err) {
      console.error('Error loading path:', err);
      setPathData(null);
    } finally {
      setLoading(false);
    }
  }, [currentSlug]);

  useEffect(() => {
    fetchPath();
  }, [fetchPath]);

  const modules = useMemo(() => {
    const raw = pathData?.modules || [];
    return [...raw].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [pathData]);

  const progressMap = useMemo(() => buildProgressMap(progresses), [progresses]);
  const isAuthenticated = Boolean(user);
  const progressAvailable = isAuthenticated && progressLoaded;

  const progressSummary = useMemo(
    () => computePathProgressSummary(modules, progresses, lastLesson),
    [modules, progresses, lastLesson]
  );

  const region = getKingdomRegionConfig(pathData?.path?.language, pathData?.path?.slug || currentSlug);
  const station = getCampStationConfig(pathData?.path?.language, pathData?.path?.slug || currentSlug);

  const checkpoints = useMemo(
    () => buildRegionCheckpoints(region.key, modules, progressMap, progressAvailable),
    [region.key, modules, progressMap, progressAvailable]
  );

  const milestonesSummary = useMemo(
    () =>
      computeLearningMilestones({
        isAuthenticated,
        progressLoaded,
        summary: progressSummary,
        stationName: region.regionName,
        badges,
      }),
    [isAuthenticated, progressLoaded, progressSummary, region.regionName, badges]
  );

  const filteredModules = useMemo(
    () =>
      filterJournalModules(
        modules,
        searchQuery,
        statusFilter,
        progressMap,
        progressAvailable
      ),
    [modules, searchQuery, statusFilter, progressMap, progressAvailable]
  );

  // Maintain single active chapter open on load/region/filter change without blocking manual collapse
  useEffect(() => {
    if (filteredModules.length === 0) {
      setExpandedModuleId(null);
      return;
    }

    const stillVisible =
      expandedModuleId !== null &&
      filteredModules.some((m) => m.module.id === expandedModuleId);

    if (!stillVisible && !userCollapsedRef.current) {
      const preferredId =
        progressSummary.hasProgress &&
        progressSummary.activeModule &&
        filteredModules.some((m) => m.module.id === progressSummary.activeModule?.id)
          ? progressSummary.activeModule.id
          : filteredModules[0].module.id;
      setExpandedModuleId(preferredId);
    }
  }, [filteredModules, expandedModuleId, progressSummary]);

  const handleSelectRegion = (regionKey: KingdomRegionKey) => {
    const targetRegion = KINGDOM_REGIONS[regionKey];
    userCollapsedRef.current = false;
    setCameraMode('region');
    setSelectedCheckpointId(null);
    setSelectedModuleTitle(undefined);
    setKingdomEvent('select_region');

    if (targetRegion.slug !== currentSlug) {
      setCurrentSlug(targetRegion.slug);
      setSearchQuery('');
      setStatusFilter('ALL');
      setExpandedModuleId(null);
    }
  };

  const handleZoomOverview = () => {
    setCameraMode('overview');
    setSelectedCheckpointId(null);
    setSelectedModuleTitle(undefined);
    setKingdomEvent('overview');
  };

  const handleSelectCheckpoint = (checkpoint: KingdomCheckpoint) => {
    userCollapsedRef.current = false;
    setSelectedCheckpointId(checkpoint.module.id);
    setCameraMode('checkpoint');
    setExpandedModuleId(checkpoint.module.id);
    setSelectedModuleTitle(checkpoint.module.title);
    setKingdomEvent('open_checkpoint');
  };

  const handleOpenModuleChronicle = (moduleId: string, moduleTitle: string) => {
    userCollapsedRef.current = false;
    setExpandedModuleId(moduleId);
    setSelectedCheckpointId(moduleId);
    setSelectedModuleTitle(moduleTitle);
    setKingdomEvent('open_module');
    const el = document.getElementById('royal-chronicle-section');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleModule = (moduleId: string, moduleTitle: string) => {
    setExpandedModuleId((prev) => {
      const next = prev === moduleId ? null : moduleId;
      userCollapsedRef.current = next === null;
      if (next) {
        setSelectedCheckpointId(moduleId);
        setSelectedModuleTitle(moduleTitle);
        setKingdomEvent('open_module');
      }
      return next;
    });
  };

  const handleSearchChange = (q: string) => {
    userCollapsedRef.current = false;
    setSearchQuery(q);
    setKingdomEvent(q.trim().length > 0 ? 'search' : 'overview');
  };

  const handleStatusFilterChange = (status: LessonStatusFilter) => {
    userCollapsedRef.current = false;
    setStatusFilter(status);
  };

  const handleStartOrContinue = (lessonId: string) => {
    if (progressSummary.hasProgress) {
      setKingdomEvent('continue_learning');
    }
    onOpenLesson(lessonId);
  };

  const handleAdventureAction = (action: 'greet' | 'point_map' | 'note' | 'rest') => {
    setKingdomEvent(action);
  };

  const raraState = useMemo(
    () =>
      getRaraKingdomMessage({
        region,
        cameraMode,
        isAuthenticated,
        progressLoaded,
        completedCount: progressSummary.completedLessons,
        inProgressCount: progressSummary.inProgressLessons,
        totalCount: progressSummary.totalLessons,
        selectedModuleTitle,
        continueLessonTitle: progressSummary.continueLesson?.title,
        lastOpenedLessonTitle: progressSummary.lastOpenedLesson?.title,
        searchQuery,
        event: kingdomEvent,
      }),
    [
      region,
      cameraMode,
      isAuthenticated,
      progressLoaded,
      progressSummary,
      selectedModuleTitle,
      searchQuery,
      kingdomEvent,
    ]
  );

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="loading"
            size="lg"
            speechBubble="Membuka peta Knowledge Kingdom..."
            bubblePosition="top"
          />
        </div>
        <h2 className="text-xl font-bold text-[#263B35] dark:text-[#F7F0E4]">
          Memasuki Rara&apos;s Knowledge Kingdom
        </h2>
        <p className="text-xs text-[#605043] dark:text-slate-400">
          Menyiapkan empat wilayah kerajaan, landmark checkpoint, dan Royal Chronicle...
        </p>
      </div>
    );
  }

  if (!pathData || !pathData.path) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="confused"
            size="lg"
            speechBubble="Wilayah kerajaan belum ditemukan."
            bubblePosition="top"
          />
        </div>
        <h3 className="text-lg font-bold text-[#263B35] dark:text-[#F7F0E4]">
          Jalur Belajar Tidak Ditemukan
        </h3>
        <p className="text-xs text-[#605043] dark:text-slate-400">
          Silakan periksa kembali tautan atau muat ulang halaman.
        </p>
        <button
          type="button"
          onClick={fetchPath}
          className="mt-2 px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  const { path } = pathData;

  return (
    <div data-testid="knowledge-kingdom-view" className="relative overflow-x-clip">
      {/* Multi-Layer Scroll Parallax Horizon */}
      <KingdomScrollBackdrop region={region} />

      {/* 1. KINGDOM MAP + 2. REGION INFORMATION (No Redundant Region Cards or Progress Bars!) */}
      <KnowledgeKingdomMap
        path={path}
        activeRegionKey={region.key}
        region={region}
        cameraMode={cameraMode}
        checkpoints={checkpoints}
        selectedCheckpointId={selectedCheckpointId}
        progressAvailable={progressAvailable}
        isAuthenticated={isAuthenticated}
        summary={progressSummary}
        raraState={raraState}
        onSelectRegion={handleSelectRegion}
        onZoomOverview={handleZoomOverview}
        onSelectCheckpoint={handleSelectCheckpoint}
        onOpenModuleChronicle={handleOpenModuleChronicle}
        onStartOrContinue={handleStartOrContinue}
        onOpenQuiz={onOpenQuiz}
        onGreetRara={() => handleAdventureAction('greet')}
      />

      {/* STORYBOOK CONTENT COLUMN (Each Section Has One Distinct Purpose) */}
      <div className="relative z-10 max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-12 sm:pb-16 space-y-8 sm:space-y-12">
        {/* 3. EXPLORER'S FIELD NOTES (Contextual Companion) */}
        <RarasAdventureJournal
          region={region}
          raraState={raraState}
          activeEvent={kingdomEvent}
          selectedModuleTitle={selectedModuleTitle}
          onSelectAction={handleAdventureAction}
        />

        {/* 4. EXPLORER'S COLLECTION (Real Seals & Milestones, Zero Duplicated Stats) */}
        <ExplorersCollection
          region={region}
          isAuthenticated={isAuthenticated}
          progressLoaded={progressLoaded}
          milestonesSummary={milestonesSummary}
          coinBalance={coinBalance}
        />

        {/* 5. THE ROYAL CHRONICLE — A BOOK OF KNOWLEDGE */}
        <TheRoyalChronicle
          station={station}
          regionName={region.regionName}
          highlightedModuleId={selectedCheckpointId}
          modules={filteredModules}
          totalModulesCount={modules.length}
          expandedModuleId={expandedModuleId}
          onToggleModule={handleToggleModule}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          statusFilter={statusFilter}
          onStatusFilterChange={handleStatusFilterChange}
          progressAvailable={progressAvailable}
          progressMap={progressMap}
          onOpenLesson={onOpenLesson}
          onOpenQuiz={onOpenQuiz}
        />
      </div>
    </div>
  );
}
