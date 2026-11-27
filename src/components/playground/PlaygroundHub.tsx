import React, { useState, useEffect } from 'react';
import { Award, X } from 'lucide-react';
import { JavaScriptPlaygroundView } from './JavaScriptPlaygroundView';
import { HtmlCssPlaygroundView } from './HtmlCssPlaygroundView';
import { PythonPlaygroundView } from './PythonPlaygroundView';
import { WorkshopShellProvider, useOptionalWorkshopShell } from './WorkshopShellContext';
import { RoyalWorkshopBackdrop } from './RoyalWorkshopBackdrop';
import { RoyalWorkshopHeader } from './RoyalWorkshopHeader';
import { InventionSealsModal } from './InventionSealsModal';
import {
  WorkshopEngineId,
  INVENTION_SEALS,
  resolveWorkshopEngineFromSearch,
} from './workshop-state';

interface PlaygroundHubProps {
  onNavigate?: (view: string, param?: string) => void;
}

interface PlaygroundHubInnerProps {
  onNavigate?: (view: string, param?: string) => void;
  activeEngine: WorkshopEngineId;
  onSelectEngine: (engine: WorkshopEngineId) => void;
}

function PlaygroundHubInner({
  onNavigate,
  activeEngine,
  onSelectEngine,
}: PlaygroundHubInnerProps) {
  const workshopShell = useOptionalWorkshopShell();
  const lastUnlockedSeal = workshopShell?.lastUnlockedSeal ?? null;
  const dismissLastUnlockedSeal = workshopShell?.dismissLastUnlockedSeal;

  // Auto-dismiss newly unlocked seal notice after 5s
  useEffect(() => {
    if (!lastUnlockedSeal || !dismissLastUnlockedSeal) return;
    const timer = setTimeout(() => {
      dismissLastUnlockedSeal();
    }, 5000);
    return () => clearTimeout(timer);
  }, [lastUnlockedSeal, dismissLastUnlockedSeal]);

  if (!workshopShell) return null;

  const unlockedSealDef = lastUnlockedSeal
    ? INVENTION_SEALS.find((s) => s.id === lastUnlockedSeal)
    : null;

  return (
    <div className="relative min-h-[calc(100vh-4rem)] space-y-3">
      {/* Layered Castle-Workshop Parallax Atmosphere */}
      <RoyalWorkshopBackdrop activeEngine={activeEngine} />

      {/* Royal Workshop Entrance + Experiment Desk Tabs */}
      <RoyalWorkshopHeader
        activeEngine={activeEngine}
        onSelectEngine={onSelectEngine}
        focusMode={workshopShell.focusMode}
        onToggleFocusMode={workshopShell.toggleFocusMode}
        unlockedSealsCount={workshopShell.unlockedCount}
        totalSealsCount={workshopShell.totalSeals}
        onOpenSeals={() => workshopShell.setIsSealsOpen(true)}
        isNotebookOpen={workshopShell.isNotebookOpen}
        onToggleNotebook={() => workshopShell.setIsNotebookOpen(!workshopShell.isNotebookOpen)}
      />

      {/* Non-intrusive Seal Unlocked Notice */}
      {unlockedSealDef && (
        <div className="max-w-7xl mx-auto px-3 sm:px-6 relative z-10">
          <div
            role="status"
            aria-live="polite"
            className="animate-workshop-reveal rounded-xl border border-[#C98A1E]/55 bg-[#FAF0DC] dark:bg-[#251E15] px-4 py-2.5 flex items-center justify-between gap-3 text-xs shadow-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Award className="w-4 h-4 text-[#C98A1E] shrink-0" />
              <div className="min-w-0">
                <span className="font-bold text-[#263B35] dark:text-[#F7F0E4]">
                  Segel Penemuan Tercapai: {unlockedSealDef.title}
                </span>
                <span className="text-[#5C493A] dark:text-slate-300 ml-1.5 hidden sm:inline">
                  — {unlockedSealDef.description}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  workshopShell.dismissLastUnlockedSeal();
                  workshopShell.setIsSealsOpen(true);
                }}
                className="font-bold text-[#9E6B12] dark:text-[#F2B866] hover:underline cursor-pointer"
              >
                Lihat Segel
              </button>
              <button
                type="button"
                onClick={workshopShell.dismissLastUnlockedSeal}
                aria-label="Tutup pemberitahuan segel"
                className="p-1 rounded-lg text-[#5C493A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Experiment Desk Workspace */}
      <div key={activeEngine} className="animate-workshop-reveal">
        {activeEngine === 'python' ? (
          <PythonPlaygroundView onNavigate={onNavigate} />
        ) : activeEngine === 'html-css' ? (
          <HtmlCssPlaygroundView onNavigate={onNavigate} />
        ) : (
          <JavaScriptPlaygroundView onNavigate={onNavigate} />
        )}
      </div>

      {/* Invention Seals Modal */}
      <InventionSealsModal
        isOpen={workshopShell.isSealsOpen}
        onClose={() => workshopShell.setIsSealsOpen(false)}
        seals={workshopShell.seals}
      />
    </div>
  );
}

export function PlaygroundHub({ onNavigate }: PlaygroundHubProps) {
  const [activeEngine, setActiveEngine] = useState<WorkshopEngineId>(() =>
    typeof window === 'undefined'
      ? 'python'
      : resolveWorkshopEngineFromSearch(window.location.search)
  );

  useEffect(() => {
    const syncEngineFromUrl = () => {
      const next = resolveWorkshopEngineFromSearch(window.location.search);
      setActiveEngine(next);
    };
    syncEngineFromUrl();
    window.addEventListener('popstate', syncEngineFromUrl);
    return () => window.removeEventListener('popstate', syncEngineFromUrl);
  }, []);

  const handleSelectEngine = (engine: WorkshopEngineId) => {
    setActiveEngine(engine);
    const url = new URL(window.location.href);
    url.searchParams.set('engine', engine);
    window.history.replaceState({}, '', url.toString());
  };

  return (
    <WorkshopShellProvider activeEngine={activeEngine}>
      <PlaygroundHubInner
        onNavigate={onNavigate}
        activeEngine={activeEngine}
        onSelectEngine={handleSelectEngine}
      />
    </WorkshopShellProvider>
  );
}
