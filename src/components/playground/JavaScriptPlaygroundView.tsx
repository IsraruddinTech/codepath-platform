import React, { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Columns2,
  Maximize,
  Terminal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api-client';
import {
  PLAYGROUND_CHALLENGES,
  PlaygroundChallengePublic,
} from '../../lib/playground/playground-data';
import {
  executeJavaScriptSandbox,
  executeJavaScriptTests,
  ConsoleMessage,
  ClientExecutionResult,
} from '../../lib/sandbox/js-runner';
import { CodeEditor } from './CodeEditor';
import { OutputPanel } from './OutputPanel';
import { TopicExamplesModal } from './TopicExamplesModal';
import { ResetConfirmModal } from './ResetConfirmModal';
import { PlaygroundCompanion } from './PlaygroundCompanion';
import { PracticeChallengeSelector } from './PracticeChallengeSelector';
import { WorkshopControlBar } from './WorkshopControlBar';
import { WorkshopEnergyConduit } from './WorkshopEnergyConduit';
import { ExperimentNotebook } from './ExperimentNotebook';
import { useOptionalWorkshopShell } from './WorkshopShellContext';
import { WORKSHOP_ENGINES, getRaraWorkshopMessage } from './workshop-state';
import { CoinRewardToast } from '../common/CoinRewardToast';

interface JavaScriptPlaygroundViewProps {
  onNavigate?: (view: string, param?: string) => void;
  initialMode?: 'free' | 'practice';
  initialChallengeId?: string;
}

const DEFAULT_FREE_CODE = '';

export function JavaScriptPlaygroundView({
  initialMode = 'free',
  initialChallengeId,
}: JavaScriptPlaygroundViewProps) {
  const { user } = useAuth();
  const workshopShell = useOptionalWorkshopShell();
  const desk = WORKSHOP_ENGINES.javascript;
  const focusMode = workshopShell?.focusMode ?? false;

  // Mode: 'free' (Mode Bebas) vs 'practice' (Mode Latihan)
  const [mode, setMode] = useState<'free' | 'practice'>(initialMode);

  // Challenges State
  const [challenges] = useState<PlaygroundChallengePublic[]>(PLAYGROUND_CHALLENGES);
  const [selectedChallenge, setSelectedChallenge] = useState<PlaygroundChallengePublic>(
    PLAYGROUND_CHALLENGES.find((c) => c.id === initialChallengeId) || PLAYGROUND_CHALLENGES[0]
  );
  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>([]);

  // Code state
  const [code, setCode] = useState<string>(DEFAULT_FREE_CODE);
  const [initialTemplateCode, setInitialTemplateCode] = useState<string>(DEFAULT_FREE_CODE);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'idle'>('idle');
  const [activeExampleMeta, setActiveExampleMeta] = useState<{
    title: string;
    topic: string;
    description: string;
  } | null>(null);

  // Execution & Output state
  const [logs, setLogs] = useState<ConsoleMessage[]>([]);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [execStatus, setExecStatus] = useState<'IDLE' | 'RUNNING' | 'SUCCESS' | 'ERROR' | 'TIMEOUT'>('IDLE');
  const [currentError, setCurrentError] = useState<{
    name: string;
    message: string;
    stack?: string;
    friendlyTip: string;
  } | undefined>(undefined);

  // Practice Test Suite state
  const [testResults, setTestResults] = useState<Array<{
    description: string;
    passed: boolean;
    expected: string;
    actual?: string;
    error?: string;
  }>>([]);
  const [allPassed, setAllPassed] = useState<boolean>(false);
  const [isEvaluatingServer, setIsEvaluatingServer] = useState<boolean>(false);

  // Mascot Companion state
  const [mascotStatus, setMascotStatus] = useState<
    'idle' | 'coding' | 'thinking' | 'happy' | 'encouraging' | 'celebrating'
  >('idle');
  const [mascotMessage, setMascotMessage] = useState<string | undefined>(undefined);

  // Modals & UI Controls
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [awardedCoins, setAwardedCoins] = useState<number | null>(null);
  const [mobileTab, setMobileTab] = useState<'editor' | 'output' | 'challenge'>('editor');
  const [focusPane, setFocusPane] = useState<'split' | 'editor' | 'output'>('split');

  // Autosave timeout ref
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load progress on mount
  useEffect(() => {
    api.getPlaygroundProgress()
      .then((res) => {
        if (res.completedChallengeIds) {
          setCompletedChallengeIds(res.completedChallengeIds);
        }
      })
      .catch(() => {});
  }, [user]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  // Sync mode changes & load corresponding code template
  useEffect(() => {
    if (mode === 'free') {
      const savedFree = localStorage.getItem('codepath_playground_free_code');
      const isOldDefault =
        savedFree && savedFree.includes('SELAMAT DATANG DI JAVASCRIPT PLAYGROUND');
      if (isOldDefault) {
        localStorage.removeItem('codepath_playground_free_code');
      }
      const startCode = isOldDefault ? '' : (savedFree ?? DEFAULT_FREE_CODE);
      setCode(startCode);
      setInitialTemplateCode(DEFAULT_FREE_CODE);
      setIsDirty(startCode !== DEFAULT_FREE_CODE);
      setActiveExampleMeta(null);
      setLogs([]);
      setDurationMs(0);
      setTestResults([]);
      setAllPassed(false);
      setCurrentError(undefined);
      setExecStatus('IDLE');
      setMascotStatus('idle');
      setMascotMessage(getRaraWorkshopMessage('idle'));
    } else {
      const template = selectedChallenge.starterCode;
      const savedChallenge = localStorage.getItem(`codepath_pg_draft_${selectedChallenge.id}`);
      const currentCode = savedChallenge || template;
      setCode(currentCode);
      setInitialTemplateCode(template);
      setIsDirty(currentCode !== template);
      setActiveExampleMeta(null);
      setLogs([]);
      setDurationMs(0);
      setTestResults([]);
      setAllPassed(false);
      setCurrentError(undefined);
      setExecStatus('IDLE');
      setMascotStatus('idle');
      setMascotMessage(getRaraWorkshopMessage('idle', { challengeTitle: selectedChallenge.title }));
    }
  }, [mode, selectedChallenge.id]);

  // Code change handler with typing debouncer & autosave
  const handleCodeChange = (newCode: string) => {
    setCode(newCode);
    setIsDirty(newCode !== initialTemplateCode);
    setAutosaveStatus('unsaved');

    setMascotStatus('coding');
    setMascotMessage(getRaraWorkshopMessage('typing'));
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setMascotStatus((prev) => (prev === 'coding' ? 'idle' : prev));
    }, 2000);

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      setAutosaveStatus('saving');
      const key = mode === 'free' ? 'free' : selectedChallenge.id;

      if (mode === 'free') {
        localStorage.setItem('codepath_playground_free_code', newCode);
      } else {
        localStorage.setItem(`codepath_pg_draft_${selectedChallenge.id}`, newCode);
      }

      if (user) {
        api.savePlaygroundDraft(key, newCode)
          .then(() => setAutosaveStatus('saved'))
          .catch(() => setAutosaveStatus('idle'));
      } else {
        setAutosaveStatus('saved');
      }
    }, 1200);
  };

  // Run Code in Sandbox Web Worker
  const handleRunCode = async () => {
    if (execStatus === 'RUNNING') return;
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);

    setExecStatus('RUNNING');
    setMascotStatus('thinking');
    setMascotMessage(getRaraWorkshopMessage('running'));
    setCurrentError(undefined);
    workshopShell?.triggerConduitPulse();

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileTab('output');
    }

    try {
      const result: ClientExecutionResult = await executeJavaScriptSandbox(code, 1500);

      setLogs(result.logs);
      setDurationMs(result.durationMs);
      setExecStatus(result.status);

      if (result.status === 'SUCCESS') {
        setCurrentError(undefined);
        setMascotStatus('happy');
        setMascotMessage(getRaraWorkshopMessage('success'));
        workshopShell?.recordExperiment('javascript', 'success');
      } else if (result.status === 'TIMEOUT') {
        setCurrentError(result.error);
        setMascotStatus('encouraging');
        setMascotMessage('Batas waktu 1.5 detik terlampaui. Periksa apakah ada loop tanpa henti.');
        workshopShell?.recordExperiment('javascript', 'error');
      } else {
        setCurrentError(result.error);
        setMascotStatus('encouraging');
        setMascotMessage(getRaraWorkshopMessage('error'));
        workshopShell?.recordExperiment('javascript', 'error');
      }
    } catch (err: any) {
      setExecStatus('ERROR');
      setCurrentError({
        name: 'ExecutionError',
        message: err.message || 'Gagal mengeksekusi kode',
        friendlyTip: 'Pastikan sintaks kodemu valid sebelum menjalankannya.',
      });
      setMascotStatus('encouraging');
      setMascotMessage(getRaraWorkshopMessage('error'));
      workshopShell?.recordExperiment('javascript', 'error');
    }
  };

  // Check Practice Solution (Run Tests & Server Validation)
  const handleCheckSolution = async () => {
    if (isEvaluatingServer || execStatus === 'RUNNING') return;
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);

    setIsEvaluatingServer(true);
    setExecStatus('RUNNING');
    setMascotStatus('thinking');
    setMascotMessage(getRaraWorkshopMessage('running'));
    workshopShell?.triggerConduitPulse();

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileTab('output');
    }

    try {
      const clientTestRun = await executeJavaScriptTests(code, selectedChallenge.testCases, 2000);
      setLogs(clientTestRun.logs);
      setDurationMs(clientTestRun.durationMs);
      setTestResults(clientTestRun.testResults);
      setAllPassed(clientTestRun.allPassed);

      if (!clientTestRun.allPassed) {
        setExecStatus('ERROR');
        setCurrentError(clientTestRun.error);
        setMascotStatus('encouraging');
        setMascotMessage('Masih ada kasus uji yang belum pas. Cek tab Uji Misi ya!');
        workshopShell?.recordExperiment('javascript', 'error');
        setIsEvaluatingServer(false);
        return;
      }

      const serverRes = await api.evaluatePlaygroundChallenge(selectedChallenge.id, code, {
        allPassed: clientTestRun.allPassed,
        status: clientTestRun.status,
        errorName: clientTestRun.error?.name,
        errorMessage: clientTestRun.error?.message,
        consoleOutputs: clientTestRun.logs.map((l) => l.args.join(' ')).slice(0, 50),
        testResults: clientTestRun.testResults.map((tr) => ({
          description: tr.description,
          passed: tr.passed,
          actual: tr.actual,
          error: tr.error,
        })),
      });

      if (serverRes.evaluation.status === 'ACCEPTED') {
        setExecStatus('SUCCESS');
        setAllPassed(true);
        setCurrentError(undefined);
        workshopShell?.recordExperiment('javascript', 'success');

        if (!completedChallengeIds.includes(selectedChallenge.id)) {
          setCompletedChallengeIds([...completedChallengeIds, selectedChallenge.id]);
        }

        confetti({
          particleCount: 90,
          spread: 70,
          origin: { y: 0.65 },
        });

        if (serverRes.coinsAwarded && serverRes.coinsAwarded > 0) {
          setAwardedCoins(serverRes.coinsAwarded);
        }

        setMascotStatus('celebrating');
        setMascotMessage(
          serverRes.isFirstTime
            ? `Wah, berhasil! Kamu dapat +${selectedChallenge.coinReward} Koin!`
            : 'Wah, berhasil! Solusimu terverifikasi benar.'
        );
      } else {
        setExecStatus('ERROR');
        setMascotStatus('encouraging');
        setMascotMessage(serverRes.evaluation.feedback || getRaraWorkshopMessage('error'));
        workshopShell?.recordExperiment('javascript', 'error');
      }
    } catch (err: any) {
      setExecStatus('ERROR');
      setMascotStatus('encouraging');
      setMascotMessage(err.message || 'Gagal mengevaluasi jawaban.');
      workshopShell?.recordExperiment('javascript', 'error');
    } finally {
      setIsEvaluatingServer(false);
    }
  };

  // Reset current code to starter template
  const handleConfirmReset = () => {
    setCode(initialTemplateCode);
    setIsDirty(false);
    setLogs([]);
    setCurrentError(undefined);
    setTestResults([]);
    setAllPassed(false);
    setExecStatus('IDLE');
    setIsResetModalOpen(false);
    setMascotStatus('idle');
    setMascotMessage(getRaraWorkshopMessage('reset'));

    if (mode === 'free') {
      localStorage.removeItem('codepath_playground_free_code');
    } else {
      localStorage.removeItem(`codepath_pg_draft_${selectedChallenge.id}`);
    }
  };

  // Clear Output only
  const handleClearOutput = () => {
    setLogs([]);
    setCurrentError(undefined);
    setTestResults([]);
    setExecStatus('IDLE');
    setMascotMessage('Testing Chamber sudah dibersihkan. Siap coba lagi!');
  };

  // Select a challenge in practice mode
  const handleSelectChallenge = (c: PlaygroundChallengePublic) => {
    setSelectedChallenge(c);
    setMobileTab('editor');
  };

  const activeExperimentTitle =
    mode === 'practice'
      ? selectedChallenge.title
      : activeExampleMeta?.title || 'Eksperimen Bebas JavaScript';

  const activeExperimentGuide =
    mode === 'practice'
      ? selectedChallenge.instructions
      : activeExampleMeta?.description ||
        'Uji fungsi, variabel, loop, atau logika JavaScript di Web Worker terisolasi.';

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pb-8 space-y-3 animate-workshop-reveal relative z-10">
      {/* Workbench Control Bar */}
      <WorkshopControlBar
        mode={mode}
        onChangeMode={setMode}
        practiceLabel="Tantangan Praktik"
        completedCount={completedChallengeIds.length}
        onOpenExamples={() => setIsTopicModalOpen(true)}
        examplesLabel="Contoh Materi"
        onReset={() => {
          if (isDirty) setIsResetModalOpen(true);
          else handleConfirmReset();
        }}
        onClearOutput={handleClearOutput}
        onRun={handleRunCode}
        isRunning={execStatus === 'RUNNING'}
        runLabel="Jalankan"
        onCheckChallenge={handleCheckSolution}
        isCheckingChallenge={isEvaluatingServer}
        checkLabel="Periksa Jawaban"
        accentHex={desk.accentHex}
      />

      {/* Experiment Notebook (Collapsible) */}
      {workshopShell && (
        <ExperimentNotebook
          isOpen={workshopShell.isNotebookOpen}
          onClose={() => workshopShell.setIsNotebookOpen(false)}
          engine="javascript"
          experimentTitle={activeExperimentTitle}
          experimentGuide={activeExperimentGuide}
          noteValue={workshopShell.notebookNotes.javascript}
          onChangeNote={(val) => workshopShell.updateNotebookNote('javascript', val)}
        />
      )}

      {/* Focus Mode Pane Switcher (Desktop) & Mobile/Tablet Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Mobile & Tablet Switcher (< lg) */}
        <div
          role="tablist"
          aria-label="Panel Playground JavaScript"
          className="flex lg:hidden w-full items-center gap-1 bg-[#FAF6EE] dark:bg-[#151D20] p-1 rounded-xl border border-[#D8B995]/55 dark:border-[#2C3A36] text-xs font-bold"
        >
          {mode === 'practice' && (
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'challenge'}
              onClick={() => setMobileTab('challenge')}
              className={`flex-1 py-2 rounded-lg text-center transition cursor-pointer ${
                mobileTab === 'challenge'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#20B8A6] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              Misi Soal
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'editor'}
            onClick={() => setMobileTab('editor')}
            className={`flex-1 py-2 rounded-lg text-center transition cursor-pointer ${
              mobileTab === 'editor'
                ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#20B8A6] dark:text-[#111827]'
                : 'text-[#605043] dark:text-slate-300'
            }`}
          >
            Blueprint Desk
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'output'}
            onClick={() => setMobileTab('output')}
            className={`flex-1 py-2 rounded-lg text-center transition cursor-pointer ${
              mobileTab === 'output'
                ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                : 'text-[#605043] dark:text-slate-300'
            }`}
          >
            Testing Chamber {logs.length > 0 ? `(${logs.length})` : ''}
          </button>
        </div>

        {/* Focus Mode Pane Control (Desktop >= lg) */}
        {focusMode && (
          <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-[#FAF6EE] dark:bg-[#151D20] border border-[#8B654A]/40 dark:border-[#2C3A36] text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFocusPane('split')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                focusPane === 'split'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Split Panel</span>
            </button>
            <button
              type="button"
              onClick={() => setFocusPane('editor')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                focusPane === 'editor'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              <Maximize className="w-3.5 h-3.5" />
              <span>Fokus Editor</span>
            </button>
            <button
              type="button"
              onClick={() => setFocusPane('output')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                focusPane === 'output'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Fokus Testing Chamber</span>
            </button>
          </div>
        )}
      </div>

      {/* Practice Mission Band (Full-width structured 2-column mission header + selector when in Practice Mode) */}
      {mode === 'practice' && !(focusMode && focusPane !== 'split') && (
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch animate-workshop-reveal ${
            mobileTab !== 'challenge' ? 'hidden lg:grid' : 'grid'
          }`}
        >
          {/* Selected Challenge Details Card */}
          <div className="lg:col-span-7 bg-[#FAF6EE] dark:bg-[#151D20] border border-[#8B654A]/45 dark:border-[#2C3A36] rounded-2xl p-4 shadow-xs space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D8B995]/30 dark:border-[#263339]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#8B654A] dark:text-[#F2B866]">
                  <span>Misi Meja Mekanik Interaktif · Ember Valley</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedChallenge.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    +{selectedChallenge.coinReward} Koin
                  </span>
                </div>
                {completedChallengeIds.includes(selectedChallenge.id) && (
                  <span className="flex items-center gap-1 text-xs font-bold text-[#4B6B4D] dark:text-[#9FC0A1]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Terselesaikan</span>
                  </span>
                )}
              </div>

              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#263B35] dark:text-[#F7F0E4]">
                  {selectedChallenge.title}
                </h2>
                <span className="text-xs text-[#A86514] dark:text-[#F2B866] font-mono">
                  {selectedChallenge.topic}
                </span>
              </div>

              <div className="text-xs text-[#605043] dark:text-slate-300 leading-relaxed whitespace-pre-line bg-white/85 dark:bg-[#101619] p-3 rounded-xl border border-[#D8B995]/40 dark:border-[#263339] font-sans">
                {selectedChallenge.instructions}
              </div>
            </div>

            <div className="text-[11px] text-[#8B654A] dark:text-slate-400 pt-1">
              <span className="font-semibold">Konsep:</span>{' '}
              <span className="font-mono">{selectedChallenge.concepts.join(' · ')}</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <PracticeChallengeSelector
              challenges={challenges}
              selectedChallengeId={selectedChallenge.id}
              completedIds={completedChallengeIds}
              onSelectChallenge={handleSelectChallenge}
            />
          </div>
        </div>
      )}

      {/* Blueprint Energy Conduit */}
      <WorkshopEnergyConduit
        status={execStatus}
        pulseId={workshopShell?.conduitPulseId ?? 0}
        accentHex={desk.accentHex}
      />

      {/* Main Blueprint Desk (60%) & Testing Chamber + Rara (40%) Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Blueprint Desk */}
        <div
          className={`${
            focusMode && focusPane === 'editor'
              ? 'lg:col-span-12'
              : focusMode && focusPane === 'output'
              ? 'hidden'
              : 'lg:col-span-7'
          } ${mobileTab !== 'editor' ? 'hidden lg:flex' : 'flex'} flex-col`}
        >
          <CodeEditor
            code={code}
            onChange={handleCodeChange}
            onRun={handleRunCode}
            disabled={execStatus === 'RUNNING' || isEvaluatingServer}
            isDirty={isDirty}
            autosaveStatus={autosaveStatus}
            title={mode === 'practice' ? `${selectedChallenge.id}.js` : 'scratchpad.js'}
            languageLabel={desk.runtimeLabel}
            indentSpaces={2}
            accentHex={desk.accentHex}
            focusMode={focusMode}
          />
        </div>

        {/* Testing Chamber + Rara's Inventor Assistant */}
        <div
          className={`${
            focusMode && focusPane === 'output'
              ? 'lg:col-span-12'
              : focusMode && focusPane === 'editor'
              ? 'hidden'
              : 'lg:col-span-5'
          } ${mobileTab !== 'output' ? 'hidden lg:flex' : 'flex'} flex-col gap-3.5`}
        >
          <div className="flex-1 flex flex-col">
            <OutputPanel
              logs={logs}
              error={currentError}
              durationMs={durationMs}
              status={execStatus}
              onClearOutput={handleClearOutput}
              isPracticeMode={mode === 'practice'}
              testResults={testResults}
              allPassed={allPassed}
              accentHex={desk.accentHex}
              focusMode={focusMode}
            />
          </div>

          <PlaygroundCompanion
            status={mascotStatus}
            message={mascotMessage}
            hints={mode === 'practice' ? selectedChallenge.hints : []}
            isPracticeMode={mode === 'practice'}
            accentHex={desk.accentHex}
            deskLabel={`${desk.deskName} · ${desk.kingdomLink}`}
          />
        </div>
      </div>

      {/* Keep Rara reachable in Focus Editor mode */}
      {focusMode && focusPane === 'editor' && (
        <PlaygroundCompanion
          status={mascotStatus}
          message={mascotMessage}
          hints={mode === 'practice' ? selectedChallenge.hints : []}
          isPracticeMode={mode === 'practice'}
          accentHex={desk.accentHex}
          deskLabel={`${desk.deskName} · ${desk.kingdomLink}`}
        />
      )}

      {/* Modals */}
      <TopicExamplesModal
        isOpen={isTopicModalOpen}
        onClose={() => setIsTopicModalOpen(false)}
        onSelectExample={(exampleCode, meta) => {
          setMode('free');
          setCode(exampleCode);
          setInitialTemplateCode(exampleCode);
          setIsDirty(false);
          setLogs([]);
          setCurrentError(undefined);
          setExecStatus('IDLE');
          if (meta) {
            setActiveExampleMeta(meta);
          }
          setMascotStatus('coding');
          setMascotMessage(
            getRaraWorkshopMessage('example-loaded', { exampleTitle: meta?.title })
          );
        }}
        isDirty={isDirty}
      />

      <ResetConfirmModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        onConfirm={handleConfirmReset}
      />

      <CoinRewardToast
        show={!!awardedCoins}
        amount={awardedCoins || 15}
        message={`Latihan "${selectedChallenge.title}" berhasil diselesaikan!`}
        onClose={() => setAwardedCoins(null)}
      />
    </div>
  );
}

