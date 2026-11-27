import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  INVENTION_SEALS,
  InventionSealId,
  LEGACY_NOTEBOOK_STORAGE_KEY,
  LEGACY_STAMPS_STORAGE_KEY,
  NOTEBOOK_STORAGE_KEY,
  NotebookNotesMap,
  SEALS_STORAGE_KEY,
  UnlockedSealsMap,
  WorkshopEngineId,
  countUnlockedSeals,
  mergeLegacyNotebookNotes,
  parseUnlockedSeals,
  recordWorkshopSeals,
} from './workshop-state';

interface WorkshopShellContextValue {
  activeEngine: WorkshopEngineId;
  focusMode: boolean;
  setFocusMode: (value: boolean) => void;
  toggleFocusMode: () => void;
  seals: UnlockedSealsMap;
  unlockedCount: number;
  totalSeals: number;
  recordExperiment: (engine: WorkshopEngineId, outcome: 'success' | 'error' | 'preview') => void;
  lastUnlockedSeal: InventionSealId | null;
  dismissLastUnlockedSeal: () => void;
  notebookNotes: NotebookNotesMap;
  updateNotebookNote: (engine: WorkshopEngineId, note: string) => void;
  isNotebookOpen: boolean;
  setIsNotebookOpen: (open: boolean) => void;
  isSealsOpen: boolean;
  setIsSealsOpen: (open: boolean) => void;
  conduitPulseId: number;
  triggerConduitPulse: () => void;
}

const WorkshopShellContext = createContext<WorkshopShellContextValue | null>(null);

interface WorkshopShellProviderProps {
  activeEngine: WorkshopEngineId;
  children: React.ReactNode;
}

export function WorkshopShellProvider({ activeEngine, children }: WorkshopShellProviderProps) {
  const [focusMode, setFocusMode] = useState(false);
  const [isNotebookOpen, setIsNotebookOpen] = useState(false);
  const [isSealsOpen, setIsSealsOpen] = useState(false);
  const [lastUnlockedSeal, setLastUnlockedSeal] = useState<InventionSealId | null>(null);
  const [conduitPulseId, setConduitPulseId] = useState(0);

  const [seals, setSeals] = useState<UnlockedSealsMap>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const primary = parseUnlockedSeals(window.localStorage.getItem(SEALS_STORAGE_KEY));
      const legacy = parseUnlockedSeals(window.localStorage.getItem(LEGACY_STAMPS_STORAGE_KEY));
      return { ...legacy, ...primary };
    } catch {
      return {};
    }
  });

  const [notebookNotes, setNotebookNotes] = useState<NotebookNotesMap>(() => {
    if (typeof window === 'undefined') {
      return { python: '', 'html-css': '', javascript: '' };
    }
    try {
      return mergeLegacyNotebookNotes(
        window.localStorage.getItem(NOTEBOOK_STORAGE_KEY),
        window.localStorage.getItem(LEGACY_NOTEBOOK_STORAGE_KEY)
      );
    } catch {
      return { python: '', 'html-css': '', javascript: '' };
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(SEALS_STORAGE_KEY, JSON.stringify(seals));
    } catch {
      // Ignore storage quota errors
    }
  }, [seals]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(NOTEBOOK_STORAGE_KEY, JSON.stringify(notebookNotes));
    } catch {
      // Ignore storage quota errors
    }
  }, [notebookNotes]);

  const recordExperiment = useCallback(
    (engine: WorkshopEngineId, outcome: 'success' | 'error' | 'preview') => {
      setSeals((prev) => {
        const { nextSeals, newlyUnlocked } = recordWorkshopSeals({
          currentSeals: prev,
          engine,
          outcome,
        });
        if (newlyUnlocked.length > 0) {
          setLastUnlockedSeal(newlyUnlocked[newlyUnlocked.length - 1]);
        }
        return nextSeals;
      });
    },
    []
  );

  const updateNotebookNote = useCallback((engine: WorkshopEngineId, note: string) => {
    setNotebookNotes((prev) => ({
      ...prev,
      [engine]: note,
    }));
  }, []);

  const toggleFocusMode = useCallback(() => {
    setFocusMode((prev) => !prev);
  }, []);

  const dismissLastUnlockedSeal = useCallback(() => {
    setLastUnlockedSeal(null);
  }, []);

  const triggerConduitPulse = useCallback(() => {
    setConduitPulseId((c) => c + 1);
  }, []);

  return (
    <WorkshopShellContext.Provider
      value={{
        activeEngine,
        focusMode,
        setFocusMode,
        toggleFocusMode,
        seals,
        unlockedCount: countUnlockedSeals(seals),
        totalSeals: INVENTION_SEALS.length,
        recordExperiment,
        lastUnlockedSeal,
        dismissLastUnlockedSeal,
        notebookNotes,
        updateNotebookNote,
        isNotebookOpen,
        setIsNotebookOpen,
        isSealsOpen,
        setIsSealsOpen,
        conduitPulseId,
        triggerConduitPulse,
      }}
    >
      {children}
    </WorkshopShellContext.Provider>
  );
}

export function useOptionalWorkshopShell(): WorkshopShellContextValue | null {
  return useContext(WorkshopShellContext);
}
