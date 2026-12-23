import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Compass, Layers, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api-client';
import { useAuth } from '../../context/AuthContext';
import type { AchievementBadge, LearningPath, Lesson, LessonProgress, Module } from '../../types';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { KingdomScrollBackdrop } from './KingdomScrollBackdrop';
import { KnowledgeKingdomMap } from './KnowledgeKingdomMap';
import { RarasAdventureJournal } from './RarasAdventureJournal';
import { ExplorersCollection } from './ExplorersCollection';
import { TheRoyalChronicle } from './TheRoyalChronicle';
import { LanguageIcon } from './LanguageIcon';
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
  resolveKingdomRegionKey,
  type KingdomCameraMode,
  type KingdomCheckpoint,
  type KingdomRegionKey,
  type RaraKingdomEvent,
} from './knowledge-kingdom-data';
import {
  normalizeLearningPathsResponse,
  resolveLearningPathsViewState,
  type LearningPathDetailPayload,
} from './learning-paths-routing';

interface LearningPathsViewProps {
  onOpenLesson: (lessonId: string) => void;
  onOpenQuiz?: (moduleId: string) => void;
  selectedSlug?: string;
  onSelectPathSlug?: (slug: string | undefined) => void;
}

export function LearningPathsView({
  onOpenLesson,
  onOpenQuiz,
  selectedSlug,
  onSelectPathSlug,
}: LearningPathsViewProps) {
  const { user } = useAuth();
  const normalizedSelectedSlug = selectedSlug?.trim() || undefined;

  const [loading, setLoading] = useState(true);
  const [availablePaths, setAvailablePaths] = useState<LearningPath[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [pathData, setPathData] = useState<LearningPathDetailPayload | null>(null);
  const [detailError, setDetailError] = useState<unknown>(null);

  // Real backend progress, badges & coin wallet state (strictly populated when authenticated)
  const [progresses, setProgresses] = useState<LessonProgress[]>([]);
  const [lastLesson, setLastLesson] = useState<Lesson | null>(null);
  const [badges, setBadges] = useState<AchievementBadge[]>([]);
  const [coinBalance, setCoinBalance] = useState<number | null>(null);
  const [progressLoaded, setProgressLoaded] = useState(false);

  // Interactive Knowledge Kingdom map camera, checkpoint, search & chronicle state
  const [cameraMode, setCameraMode] = useState<KingdomCameraMode>(
    normalizedSelectedSlug ? 'region' : 'overview'
  );
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LessonStatusFilter>('ALL');
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null);
  const [kingdomEvent, setKingdomEvent] = useState<RaraKingdomEvent>('overview');
  const [selectedModuleTitle, setSelectedModuleTitle] = useState<string | undefined>(undefined);
  const userCollapsedRef = useRef(false);
  const requestSeqRef = useRef(0);

  // Keep camera mode synchronized when URL query (?path=...) changes via navigation or Back/Forward
  useEffect(() => {
    setSelectedCheckpointId(null);
    setSelectedModuleTitle(undefined);
    setSearchQuery('');
    setStatusFilter('ALL');
    setExpandedModuleId(null);
    userCollapsedRef.current = false;
    if (normalizedSelectedSlug) {
      setCameraMode('region');
      setKingdomEvent('select_region');
    } else {
      setCameraMode('overview');
      setKingdomEvent('overview');
    }
  }, [normalizedSelectedSlug]);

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

    const loadUserState = () => {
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
    };

    loadUserState();

    const handleCoinsUpdated = (e: Event) => {
      const custom = e as CustomEvent<{ balance?: number }>;
      if (typeof custom.detail?.balance === 'number') {
        setCoinBalance(custom.detail.balance);
      } else {
        loadUserState();
      }
    };

    const handleProgressUpdated = () => {
      loadUserState();
    };

    window.addEventListener('codepath:coins-updated', handleCoinsUpdated);
    window.addEventListener('codepath:progress-updated', handleProgressUpdated);

    return () => {
      active = false;
      window.removeEventListener('codepath:coins-updated', handleCoinsUpdated);
      window.removeEventListener('codepath:progress-updated', handleProgressUpdated);
    };
  }, [user?.id]);

  const fetchCurriculum = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    setListError(null);
    setDetailError(null);

    try {
      // 1. Always fetch live published paths from GET /api/v1/learning-paths (PostgreSQL)
      const rawPaths = await api.getLearningPaths();
      if (requestSeqRef.current !== reqId) return;

      const normalizedPaths = normalizeLearningPathsResponse(rawPaths);
      setAvailablePaths(normalizedPaths);

      // 2. Determine which detail slug to fetch:
      //    - Explicit ?path=<slug> => validate & fetch that exact slug (404 triggers true Not Found)
      //    - List mode (?view=learning-paths without ?path=) => fetch first live path if catalog is non-empty
      const targetDetailSlug = normalizedSelectedSlug || normalizedPaths[0]?.slug;

      if (!targetDetailSlug) {
        // Catalog is genuinely empty (200 OK with 0 paths) -> empty state, never fake Not Found
        setPathData(null);
        return;
      }

      try {
        const detail = await api.getLearningPathBySlug(targetDetailSlug);
        if (requestSeqRef.current !== reqId) return;
        setPathData(detail);
      } catch (err) {
        if (requestSeqRef.current !== reqId) return;
        console.error('Error loading learning path detail:', err);
        setPathData(null);
        setDetailError(err);
      }
    } catch (err) {
      if (requestSeqRef.current !== reqId) return;
      console.error('Error loading learning paths list:', err);
      setAvailablePaths([]);
      setPathData(null);
      setListError(err);
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [normalizedSelectedSlug]);

  useEffect(() => {
    fetchCurriculum();
  }, [fetchCurriculum]);

  const viewState = useMemo(
    () =>
      resolveLearningPathsViewState({
        loading,
        requestedSlug: normalizedSelectedSlug,
        paths: availablePaths,
        listError,
        detailData: pathData,
        detailError,
      }),
    [loading, normalizedSelectedSlug, availablePaths, listError, pathData, detailError]
  );

  const activePath = viewState.kind === 'ready' ? viewState.activePath : null;
  const livePaths = viewState.kind === 'ready' ? viewState.paths : availablePaths;

  const modules = useMemo(() => {
    const raw = viewState.kind === 'ready' ? viewState.modules : [];
    return [...raw].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [viewState]);

  const progressMap = useMemo(() => buildProgressMap(progresses), [progresses]);
  const isAuthenticated = Boolean(user);
  const progressAvailable = isAuthenticated && progressLoaded;

  const progressSummary = useMemo(
    () => computePathProgressSummary(modules, progresses, lastLesson),
    [modules, progresses, lastLesson]
  );

  const region = getKingdomRegionConfig(
    activePath?.language,
    activePath?.slug || normalizedSelectedSlug
  );
  const station = getCampStationConfig(
    activePath?.language,
    activePath?.slug || normalizedSelectedSlug
  );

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

  const openPathBySlug = useCallback(
    (targetSlug: string) => {
      userCollapsedRef.current = false;
      setCameraMode('region');
      setSelectedCheckpointId(null);
      setSelectedModuleTitle(undefined);
      setKingdomEvent('select_region');
      setSearchQuery('');
      setStatusFilter('ALL');
      setExpandedModuleId(null);

      if (onSelectPathSlug) {
        onSelectPathSlug(targetSlug);
      }
    },
    [onSelectPathSlug]
  );

  const handleSelectRegion = (regionKey: KingdomRegionKey) => {
    const matchedLivePath = livePaths.find(
      (p) => resolveKingdomRegionKey(p.language, p.slug) === regionKey
    );
    const targetSlug = matchedLivePath?.slug || KINGDOM_REGIONS[regionKey].slug;
    openPathBySlug(targetSlug);
  };

  const handleZoomOverview = () => {
    setCameraMode('overview');
    setSelectedCheckpointId(null);
    setSelectedModuleTitle(undefined);
    setKingdomEvent('overview');
    if (normalizedSelectedSlug && onSelectPathSlug) {
      onSelectPathSlug(undefined);
    }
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

  // 1. LOADING STATE
  if (viewState.kind === 'loading') {
    return (
      <div
        data-testid="learning-paths-loading"
        className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry"
      >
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

  // 2. API / NETWORK / SERVER ERROR STATE (strictly separated from Not Found)
  if (viewState.kind === 'error') {
    return (
      <div
        data-testid="learning-paths-error"
        className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry"
      >
        <div className="flex justify-center">
          <CapybaraMascot
            mood="confused"
            size="lg"
            speechBubble="Koneksi ke perpustakaan kerajaan terganggu."
            bubblePosition="top"
          />
        </div>
        <h3 className="text-lg font-bold text-[#263B35] dark:text-[#F7F0E4]">
          Gagal Memuat Jalur Belajar
        </h3>
        <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
          {viewState.message}
        </p>
        <button
          type="button"
          onClick={fetchCurriculum}
          className="mt-2 px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Coba Lagi</span>
        </button>
      </div>
    );
  }

  // 3. HONEST EMPTY STATE (API succeeded 200 OK with 0 published paths; zero static fallback)
  if (viewState.kind === 'empty') {
    return (
      <div
        data-testid="learning-paths-empty"
        className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry"
      >
        <div className="flex justify-center">
          <CapybaraMascot
            mood="empty"
            size="lg"
            speechBubble="Katalog jalur belajar masih kosong di server."
            bubblePosition="top"
          />
        </div>
        <h3 className="text-lg font-bold text-[#263B35] dark:text-[#F7F0E4]">
          Belum Ada Jalur Belajar Tersedia
        </h3>
        <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
          Server merespons dengan daftar kurikulum kosong. Pastikan database kurikulum sudah terisi dan jalur pembelajaran berstatus terbit.
        </p>
        <button
          type="button"
          onClick={fetchCurriculum}
          className="mt-2 px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Muat Ulang</span>
        </button>
      </div>
    );
  }

  // 4. TRUE NOT FOUND STATE (explicit invalid ?path=<slug> returned 404)
  if (viewState.kind === 'not-found') {
    return (
      <div
        data-testid="learning-paths-not-found"
        className="max-w-md mx-auto px-4 py-20 text-center space-y-4 animate-capy-entry"
      >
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
        <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
          Jalur belajar dengan identitas{' '}
          <span className="font-mono font-semibold text-[#263B35] dark:text-[#E9B98F]">
            {viewState.requestedSlug}
          </span>{' '}
          tidak tersedia. Silakan periksa kembali tautan atau kembali ke daftar jalur belajar.
        </p>
        <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
          {onSelectPathSlug && (
            <button
              type="button"
              data-testid="back-to-learning-paths-list-btn"
              onClick={() => onSelectPathSlug(undefined)}
              className="px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F0E4] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lihat Semua Jalur Belajar</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchCurriculum}
            className="px-4 py-2.5 rounded-xl bg-[#FAF4E8] hover:bg-[#EFE4CC] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#263B35] dark:text-slate-100 border border-[#D8B995]/70 dark:border-slate-700 font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
          >
            Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  const { activePath: path, paths: catalogPaths } = viewState;

  return (
    <div data-testid="knowledge-kingdom-view" className="relative overflow-x-clip">
      {/* Multi-Layer Scroll Parallax Horizon */}
      <KingdomScrollBackdrop region={region} />

      {/* 1. KINGDOM MAP + 2. REGION INFORMATION */}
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
      <div className="relative z-10 max-w-6xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 pt-5 sm:pt-6 pb-12 sm:pb-16 space-y-8 sm:space-y-10">
        {/* LIVE LEARNING PATHS DIRECTORY (Directly from PostgreSQL GET /api/v1/learning-paths) */}
        <section
          aria-label="Daftar Jalur Belajar CodePath"
          data-testid="learning-paths-directory"
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#8B654A] dark:text-[#E9B98F] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Daftar Jalur Belajar ({catalogPaths.length} Jalur Terbit)</span>
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight">
                Pilih Jalur Pembelajaran di Knowledge Kingdom
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {catalogPaths.map((item) => {
              const itemRegion = getKingdomRegionConfig(item.language, item.slug);
              const isSelected = item.slug === path.slug;
              const modulesLabel =
                typeof item.modulesCount === 'number'
                  ? `${item.modulesCount} Modul`
                  : isSelected
                    ? `${modules.length} Modul`
                    : 'Kurikulum Terstruktur';
              const lessonsLabel =
                typeof item.lessonsCount === 'number' ? `${item.lessonsCount} Materi` : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`learning-path-card-${item.slug}`}
                  data-selected={isSelected ? 'true' : 'false'}
                  onClick={() => openPathBySlug(item.slug)}
                  className={`group text-left rounded-2xl p-4 sm:p-5 border transition-all duration-200 flex flex-col justify-between gap-3.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#263B35] ${
                    isSelected
                      ? 'bg-[#FFFDF8] dark:bg-slate-900 border-[#263B35] dark:border-[#20B8A6] shadow-md ring-1 ring-[#263B35]/15 dark:ring-[#20B8A6]/30'
                      : 'bg-[#FAF5EB]/95 hover:bg-[#FFFDF8] dark:bg-slate-900/75 dark:hover:bg-slate-900 border-[#D8B995]/65 dark:border-slate-800 hover:border-[#78977A] shadow-xs'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <LanguageIcon
                        stationKey={itemRegion.key}
                        className="w-9 h-9 shrink-0"
                      />
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#436146] dark:text-[#A5C6A7]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{item.status === 'PUBLISHED' ? 'Terbit' : item.status}</span>
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className={`text-[11px] font-bold ${itemRegion.accentTextClass}`}>
                        {itemRegion.regionName} · {item.language}
                      </p>
                      <h3 className="text-sm sm:text-[15px] font-extrabold text-[#263B35] dark:text-[#F7F0E4] leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#605043] dark:text-slate-300 leading-relaxed line-clamp-3">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#D8B995]/45 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#605043] dark:text-slate-400 tabular-nums">
                      <BookOpen className="w-3.5 h-3.5 text-[#78977A] shrink-0" aria-hidden="true" />
                      <span>
                        {modulesLabel}
                        {lessonsLabel ? ` · ${lessonsLabel}` : ''}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#263B35] dark:text-[#E9B98F] group-hover:translate-x-0.5 transition-transform">
                      <span>{isSelected ? 'Aktif' : 'Buka'}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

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
