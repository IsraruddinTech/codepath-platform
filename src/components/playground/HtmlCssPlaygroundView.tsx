import React, { useState, useEffect, useRef, useMemo } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Monitor,
  ChevronRight,
  Copy,
  Check,
  BookOpen,
  X,
  Columns2,
  Maximize,
  Eye,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api-client';
import {
  HTML_CSS_PRESET_EXAMPLES,
  HTML_CSS_PRACTICE_CHALLENGES,
  HtmlCssExample,
  HtmlCssChallenge,
} from '../../lib/playground/html-css-playground-data';
import { CodeEditor } from './CodeEditor';
import { TechLogo } from './TechLogo';
import { PlaygroundCompanion } from './PlaygroundCompanion';
import { WorkshopControlBar } from './WorkshopControlBar';
import { WorkshopEnergyConduit } from './WorkshopEnergyConduit';
import { ExperimentNotebook } from './ExperimentNotebook';
import { useOptionalWorkshopShell } from './WorkshopShellContext';
import { WORKSHOP_ENGINES, getRaraWorkshopMessage } from './workshop-state';
import { CoinRewardToast } from '../common/CoinRewardToast';

interface HtmlCssPlaygroundViewProps {
  onNavigate?: (view: string, param?: string) => void;
  initialMode?: 'free' | 'practice';
  initialChallengeId?: string;
}

export function HtmlCssPlaygroundView({
  initialMode = 'free',
  initialChallengeId,
}: HtmlCssPlaygroundViewProps) {
  const { user } = useAuth();
  const workshopShell = useOptionalWorkshopShell();
  const desk = WORKSHOP_ENGINES['html-css'];
  const focusMode = workshopShell?.focusMode ?? false;

  // Mode: 'free' (Mode Bebas) vs 'practice' (Tantangan Praktik)
  const [mode, setMode] = useState<'free' | 'practice'>(initialMode);
  const [activeTab, setActiveTab] = useState<'html' | 'css'>('html');

  // Challenges & Examples
  const [challenges] = useState<HtmlCssChallenge[]>(HTML_CSS_PRACTICE_CHALLENGES);
  const [selectedChallenge, setSelectedChallenge] = useState<HtmlCssChallenge>(
    HTML_CSS_PRACTICE_CHALLENGES.find((c) => c.id === initialChallengeId) ||
      HTML_CSS_PRACTICE_CHALLENGES[0]
  );
  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>([]);
  const [isExampleModalOpen, setIsExampleModalOpen] = useState(false);

  // Code state
  const defaultInitial = HTML_CSS_PRESET_EXAMPLES[0];
  const [htmlCode, setHtmlCode] = useState<string>(defaultInitial.defaultHtml);
  const [cssCode, setCssCode] = useState<string>(defaultInitial.defaultCss);
  const [activeExampleTitle, setActiveExampleTitle] = useState<string>(defaultInitial.title);
  const [activeExampleDesc, setActiveExampleDesc] = useState<string>(defaultInitial.description);

  // Viewport mode: 'desktop' vs 'mobile'
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [autoRun, setAutoRun] = useState<boolean>(true);
  const [previewRunCount, setPreviewRunCount] = useState<number>(0);
  const [chamberStatus, setChamberStatus] = useState<'IDLE' | 'RUNNING' | 'SUCCESS' | 'ERROR'>('IDLE');

  // Evaluation & Validation state
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evaluationResult, setEvaluationResult] = useState<{
    status: 'ACCEPTED' | 'INCORRECT' | 'ERROR';
    score: number;
    feedback: string;
    checks: Array<{ description: string; passed: boolean; tip?: string }>;
  } | null>(null);

  // Companion Mascot State
  const [mascotStatus, setMascotStatus] = useState<
    'idle' | 'coding' | 'thinking' | 'happy' | 'encouraging' | 'celebrating'
  >('idle');
  const [mascotTip, setMascotTip] = useState<string>(
    'Hai! Mau bikin tampilan web apa hari ini?'
  );

  // Toast / Coins / Responsive Tabs
  const [awardedCoins, setAwardedCoins] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('editor');
  const [focusPane, setFocusPane] = useState<'split' | 'editor' | 'preview'>('split');

  // Preview iframe ref
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const autoRunTimerRef = useRef<NodeJS.Timeout | null>(null);
  const pulseResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch user completed challenges
  useEffect(() => {
    if (!user) return;
    api
      .getPlaygroundProgress()
      .then((res) => {
        if (res.completedChallengeIds) {
          setCompletedChallengeIds(res.completedChallengeIds);
        }
      })
      .catch(() => {});
  }, [user]);

  // Construct combined safe HTML document for sandboxed iframe
  const combinedDocument = useMemo(() => {
    const sanitizedCss = cssCode.replace(/<\/style>/gi, '<\\/style>');
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    /* Safe container base styles */
    ${sanitizedCss}
  </style>
</head>
<body>
  ${htmlCode}
</body>
</html>`;
  }, [htmlCode, cssCode]);

  // Update iframe preview
  const updatePreview = (fromUserAction = false) => {
    if (!iframeRef.current) return;
    try {
      iframeRef.current.srcdoc = combinedDocument;
      if (fromUserAction) {
        setPreviewRunCount((c) => c + 1);
        workshopShell?.recordExperiment('html-css', 'preview');
      }
    } catch (e) {
      console.warn('Error rendering preview:', e);
    }
  };

  useEffect(() => {
    if (autoRun) {
      if (autoRunTimerRef.current) clearTimeout(autoRunTimerRef.current);
      autoRunTimerRef.current = setTimeout(() => {
        updatePreview(false);
      }, 350);
    }
    return () => {
      if (autoRunTimerRef.current) clearTimeout(autoRunTimerRef.current);
    };
  }, [combinedDocument, autoRun]);

  useEffect(() => {
    return () => {
      if (pulseResetTimerRef.current) clearTimeout(pulseResetTimerRef.current);
    };
  }, []);

  // Manual run preview
  const handleRunPreview = () => {
    if (pulseResetTimerRef.current) clearTimeout(pulseResetTimerRef.current);
    setChamberStatus('RUNNING');
    setMascotStatus('thinking');
    setMascotTip(getRaraWorkshopMessage('running'));
    workshopShell?.triggerConduitPulse();

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileTab('preview');
    }

    pulseResetTimerRef.current = setTimeout(() => {
      updatePreview(true);
      setChamberStatus('SUCCESS');
      setMascotStatus('happy');
      setMascotTip(getRaraWorkshopMessage('success'));
    }, 280);
  };

  // Switch to practice challenge
  const handleSelectChallenge = (ch: HtmlCssChallenge) => {
    setSelectedChallenge(ch);
    setHtmlCode(ch.starterHtml);
    setCssCode(ch.starterCss);
    setEvaluationResult(null);
    setChamberStatus('IDLE');
    setMascotStatus('coding');
    setMascotTip(getRaraWorkshopMessage('idle', { challengeTitle: ch.title }));
    updatePreview(false);
  };

  // Reset to default
  const handleReset = () => {
    if (mode === 'practice') {
      setHtmlCode(selectedChallenge.starterHtml);
      setCssCode(selectedChallenge.starterCss);
      setEvaluationResult(null);
    } else {
      setHtmlCode(defaultInitial.defaultHtml);
      setCssCode(defaultInitial.defaultCss);
      setActiveExampleTitle(defaultInitial.title);
      setActiveExampleDesc(defaultInitial.description);
    }
    setChamberStatus('IDLE');
    setMascotStatus('idle');
    setMascotTip(getRaraWorkshopMessage('reset'));
    updatePreview(false);
  };

  // Clear active tab code
  const handleClear = () => {
    if (activeTab === 'html') {
      setHtmlCode('');
    } else {
      setCssCode('');
    }
    setChamberStatus('IDLE');
    setMascotStatus('idle');
    setMascotTip(`Tab ${activeTab.toUpperCase()} telah dirapikan.`);
  };

  // Load preset example
  const handleLoadExample = (ex: HtmlCssExample) => {
    setMode('free');
    setHtmlCode(ex.defaultHtml);
    setCssCode(ex.defaultCss);
    setActiveExampleTitle(ex.title);
    setActiveExampleDesc(ex.description);
    setEvaluationResult(null);
    setIsExampleModalOpen(false);
    setChamberStatus('SUCCESS');
    setMascotStatus('happy');
    setMascotTip(getRaraWorkshopMessage('example-loaded', { exampleTitle: ex.title }));
    updatePreview(true);
  };

  // Run automated evaluation
  const handleEvaluate = async () => {
    setIsEvaluating(true);
    setChamberStatus('RUNNING');
    setMascotStatus('thinking');
    setMascotTip(getRaraWorkshopMessage('running'));
    workshopShell?.triggerConduitPulse();

    try {
      const res = await api.evaluateHtmlCssPlayground(
        selectedChallenge.id,
        htmlCode,
        cssCode
      );
      setEvaluationResult(res.evaluation);

      if (res.evaluation.status === 'ACCEPTED') {
        setChamberStatus('SUCCESS');
        setMascotStatus('celebrating');
        setMascotTip('Wah, berhasil! Semua kriteria HTML & CSS terpenuhi sempurna.');
        workshopShell?.recordExperiment('html-css', 'preview');

        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#263B35', '#78977A', '#D8B995', '#E5A93B'],
        });

        if (res.coinsAwarded > 0) {
          setAwardedCoins(res.coinsAwarded);
          setCompletedChallengeIds((prev) =>
            prev.includes(selectedChallenge.id) ? prev : [...prev, selectedChallenge.id]
          );
        }
      } else {
        setChamberStatus('ERROR');
        setMascotStatus('encouraging');
        setMascotTip(getRaraWorkshopMessage('error'));
      }
    } catch {
      setChamberStatus('ERROR');
      setMascotStatus('encouraging');
      setMascotTip('Gagal mengevaluasi latihan. Silakan coba kembali.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const copyToClipboard = () => {
    const textToCopy = activeTab === 'html' ? htmlCode : cssCode;
    navigator.clipboard.writeText(textToCopy);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleEditorChange = (val: string) => {
    if (activeTab === 'html') {
      setHtmlCode(val);
    } else {
      setCssCode(val);
    }
    setMascotStatus('coding');
    setMascotTip(getRaraWorkshopMessage('typing'));
  };

  const activeExperimentTitle =
    mode === 'practice' ? selectedChallenge.title : activeExampleTitle;

  const activeExperimentGuide =
    mode === 'practice' ? selectedChallenge.instructions : activeExampleDesc;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pb-8 space-y-3 animate-workshop-reveal relative z-10">
      {/* Workbench Control Bar */}
      <WorkshopControlBar
        mode={mode}
        onChangeMode={(nextMode) => {
          setMode(nextMode);
          setChamberStatus('IDLE');
          if (nextMode === 'free') {
            setEvaluationResult(null);
            setMascotStatus('idle');
            setMascotTip(getRaraWorkshopMessage('idle'));
          } else {
            setHtmlCode(selectedChallenge.starterHtml);
            setCssCode(selectedChallenge.starterCss);
            setMascotStatus('coding');
            setMascotTip(
              getRaraWorkshopMessage('idle', { challengeTitle: selectedChallenge.title })
            );
          }
        }}
        practiceLabel="Tantangan Praktik"
        completedCount={completedChallengeIds.length}
        onOpenExamples={() => setIsExampleModalOpen(true)}
        examplesLabel="Contoh Kode"
        onReset={handleReset}
        onClearOutput={handleClear}
        clearLabel={`Kosongkan ${activeTab.toUpperCase()}`}
        onRun={handleRunPreview}
        isRunning={chamberStatus === 'RUNNING'}
        runLabel="Jalankan"
        onCheckChallenge={handleEvaluate}
        isCheckingChallenge={isEvaluating}
        accentHex={desk.accentHex}
      />

      {/* Experiment Notebook (Collapsible) */}
      {workshopShell && (
        <ExperimentNotebook
          isOpen={workshopShell.isNotebookOpen}
          onClose={() => workshopShell.setIsNotebookOpen(false)}
          engine="html-css"
          experimentTitle={activeExperimentTitle}
          experimentGuide={activeExperimentGuide}
          noteValue={workshopShell.notebookNotes['html-css']}
          onChangeNote={(val) => workshopShell.updateNotebookNote('html-css', val)}
        />
      )}

      {/* Practice Mission Card if in Practice Mode */}
      {mode === 'practice' && (
        <div className="bg-[#FAF6EE] dark:bg-[#151D20] border border-[#8B654A]/45 dark:border-[#2C3A36] rounded-2xl p-4 space-y-3 animate-workshop-reveal">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#A2492B] dark:text-[#F09A86]">
                <span>Misi Rancang Web · Structure Kingdom &amp; Colorful Garden</span>
                <span aria-hidden="true">·</span>
                <span>{selectedChallenge.topic}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedChallenge.difficulty}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">+{selectedChallenge.coinReward} Koin</span>
                {completedChallengeIds.includes(selectedChallenge.id) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#4B6B4D] dark:text-[#9FC0A1]">Selesai</span>
                  </>
                )}
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#263B35] dark:text-[#F7F0E4] mt-0.5">
                {selectedChallenge.title}
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-300 mt-1 leading-relaxed">
                {selectedChallenge.instructions}
              </p>
            </div>

            <div className="shrink-0">
              <label htmlFor="html-challenge-select" className="sr-only">
                Pilih Tantangan HTML dan CSS
              </label>
              <select
                id="html-challenge-select"
                value={selectedChallenge.id}
                onChange={(e) => {
                  const ch = challenges.find((c) => c.id === e.target.value);
                  if (ch) handleSelectChallenge(ch);
                }}
                className="w-full md:w-auto bg-white dark:bg-[#101619] border border-[#D8B995]/65 dark:border-[#2F3E3A] rounded-xl px-3 py-2 text-xs font-bold text-[#263B35] dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#D96B52]"
              >
                {challenges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} {completedChallengeIds.includes(c.id) ? '✓' : ''} (+{c.coinReward} Koin)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Requirements Checklist */}
          <div className="pt-2.5 border-t border-[#D8B995]/30 dark:border-[#263339]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8B654A] dark:text-slate-400 mb-1.5">
              Kriteria Keberhasilan
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {selectedChallenge.requirements.map((req, rIdx) => {
                const checkState = evaluationResult?.checks[rIdx];
                return (
                  <li
                    key={rIdx}
                    className={`text-xs flex items-start gap-2 py-1.5 px-2.5 rounded-lg border transition ${
                      checkState?.passed
                        ? 'bg-[#78977A]/12 border-[#78977A]/40 text-[#263B35] dark:text-[#9FC0A1]'
                        : checkState && !checkState.passed
                        ? 'bg-[#D96B52]/10 border-[#D96B52]/40 text-[#8A3220] dark:text-[#F4B1A1]'
                        : 'bg-white/70 dark:bg-[#101619] border-[#D8B995]/35 dark:border-[#243137] text-[#605043] dark:text-slate-300'
                    }`}
                  >
                    {checkState?.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#78977A] shrink-0 mt-0.5" />
                    ) : checkState && !checkState.passed ? (
                      <AlertCircle className="w-3.5 h-3.5 text-[#D96B52] shrink-0 mt-0.5" />
                    ) : (
                      <span className="w-3.5 h-3.5 rounded-full border border-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span>{req}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Mobile & Focus Pane Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Panel Playground HTML dan CSS"
          className="flex lg:hidden w-full items-center gap-1 bg-[#FAF6EE] dark:bg-[#151D20] p-1 rounded-xl border border-[#D8B995]/55 dark:border-[#2C3A36] text-xs font-bold"
        >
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
            aria-selected={mobileTab === 'preview'}
            onClick={() => setMobileTab('preview')}
            className={`flex-1 py-2 rounded-lg text-center transition cursor-pointer ${
              mobileTab === 'preview'
                ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                : 'text-[#605043] dark:text-slate-300'
            }`}
          >
            Testing Chamber (Preview)
          </button>
        </div>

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
              onClick={() => setFocusPane('preview')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                focusPane === 'preview'
                  ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                  : 'text-[#605043] dark:text-slate-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Fokus Testing Chamber</span>
            </button>
          </div>
        )}
      </div>

      {/* Blueprint Energy Conduit */}
      <WorkshopEnergyConduit
        status={chamberStatus}
        pulseId={workshopShell?.conduitPulseId ?? 0}
        accentHex={desk.accentHex}
      />

      {/* Main Workspace Grid: 60% Blueprint Desk / 40% Testing Chamber + Rara */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Side: Blueprint Desk with index.html & style.css Tabs */}
        <div
          className={`${
            focusMode && focusPane === 'editor'
              ? 'lg:col-span-12'
              : focusMode && focusPane === 'preview'
              ? 'hidden'
              : 'lg:col-span-7'
          } ${mobileTab !== 'editor' ? 'hidden lg:flex' : 'flex'} flex-col gap-3`}
        >
          <div className="flex-1 flex flex-col">
            <CodeEditor
              code={activeTab === 'html' ? htmlCode : cssCode}
              onChange={handleEditorChange}
              onRun={handleRunPreview}
              title={activeTab === 'html' ? 'index.html' : 'style.css'}
              languageLabel={activeTab === 'html' ? 'HTML5 Markup' : 'CSS3 Stylesheet'}
              indentSpaces={2}
              accentHex={activeTab === 'html' ? '#C66D51' : '#4C87A8'}
              focusMode={focusMode}
              tabs={[
                {
                  id: 'html',
                  label: 'index.html',
                  icon: <TechLogo kind="html5" size={14} />,
                },
                {
                  id: 'css',
                  label: 'style.css',
                  icon: <TechLogo kind="css3" size={14} />,
                },
              ]}
              activeTabId={activeTab}
              onSelectTab={(id) => setActiveTab(id as 'html' | 'css')}
              headerActions={
                <button
                  type="button"
                  onClick={copyToClipboard}
                  title="Salin kode tab aktif"
                  aria-label="Salin kode"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-[#243238] transition cursor-pointer"
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-[#78977A]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              }
            />
          </div>

          {/* Evaluation Feedback Alert */}
          {evaluationResult && (
            <div
              className={`p-4 rounded-2xl border text-xs sm:text-sm space-y-1.5 animate-workshop-reveal ${
                evaluationResult.status === 'ACCEPTED'
                  ? 'bg-[#597C5C]/12 border-[#597C5C]/50 text-[#263B35] dark:text-[#C6DEC8]'
                  : 'bg-[#C66D51]/10 border-[#C66D51]/50 text-[#8A3220] dark:text-[#F4B1A1]'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {evaluationResult.status === 'ACCEPTED' ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-[#597C5C] shrink-0" />
                ) : (
                  <AlertCircle className="w-4.5 h-4.5 text-[#C66D51] shrink-0" />
                )}
                <span>
                  {evaluationResult.status === 'ACCEPTED'
                    ? 'Evaluasi Misi Lolos!'
                    : `Evaluasi Belum Memenuhi (${evaluationResult.score}/100)`}
                </span>
              </div>
              <p className="text-xs leading-relaxed">{evaluationResult.feedback}</p>
            </div>
          )}
        </div>

        {/* Right Side: The Testing Chamber (Isolated Live Preview) & Rara's Inventor Assistant */}
        <div
          className={`${
            focusMode && focusPane === 'preview'
              ? 'lg:col-span-12'
              : focusMode && focusPane === 'editor'
              ? 'hidden'
              : 'lg:col-span-5'
          } ${mobileTab !== 'preview' ? 'hidden lg:flex' : 'flex'} flex-col gap-3.5`}
        >
          <div
            data-testid="testing-chamber"
            className="rounded-2xl overflow-hidden border-2 border-[#8B654A]/70 dark:border-[#3A4A43] bg-[#12181B] shadow-md flex flex-col flex-1"
          >
            {/* Top Brass Strip */}
            <div
              aria-hidden="true"
              className="h-[3px] w-full"
              style={{
                background:
                  chamberStatus === 'RUNNING'
                    ? 'linear-gradient(90deg, #C98A1E, #F4CA54)'
                    : chamberStatus === 'SUCCESS'
                    ? 'linear-gradient(90deg, #597C5C, #78977A)'
                    : chamberStatus === 'ERROR'
                    ? 'linear-gradient(90deg, #C66D51, #E07A5F)'
                    : 'linear-gradient(90deg, #C66D51, #4C87A8)',
              }}
            />

            {/* Chamber Top Bezel */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#1B2226] border-b border-[#2D3A3E]">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                    chamberStatus === 'SUCCESS'
                      ? 'bg-[#78977A] border-[#A5C6A7] shadow-[0_0_8px_rgba(120,151,122,0.85)]'
                      : chamberStatus === 'ERROR'
                      ? 'bg-[#E07A5F] border-[#F4B1A1] shadow-[0_0_8px_rgba(224,122,95,0.85)]'
                      : chamberStatus === 'RUNNING'
                      ? 'bg-[#F4CA54] border-[#FFF5CC] shadow-[0_0_8px_rgba(244,202,84,0.9)] animate-workshop-pulse'
                      : 'bg-[#463B2D] border-[#8B654A]/65'
                  }`}
                />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#F7F0E4] truncate">
                  The Testing Chamber · Live Preview
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoRun}
                    onChange={(e) => setAutoRun(e.target.checked)}
                    className="rounded border-slate-600 bg-[#1B2428] text-[#78977A] focus:ring-[#78977A]"
                  />
                  <span>Live Otomatis</span>
                </label>

                <div className="flex items-center bg-[#101518] rounded-lg p-0.5 border border-[#2A373C]">
                  <button
                    type="button"
                    onClick={() => setViewportMode('desktop')}
                    className={`p-1.5 rounded-md transition cursor-pointer ${
                      viewportMode === 'desktop'
                        ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Pratinjau Desktop"
                    aria-label="Pratinjau Desktop"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportMode('mobile')}
                    className={`p-1.5 rounded-md transition cursor-pointer ${
                      viewportMode === 'mobile'
                        ? 'bg-[#263B35] text-[#F7F0E4] dark:bg-[#78977A] dark:text-[#111827]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Pratinjau Ponsel 375px"
                    aria-label="Pratinjau Ponsel 375px"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Isolated Sandbox Preview Stage */}
            <div
              className={`flex-1 p-3 sm:p-3.5 bg-[#182126] flex items-center justify-center ${
                focusMode ? 'min-h-[420px]' : 'min-h-[325px]'
              } overflow-x-auto`}
            >
              {viewportMode === 'mobile' ? (
                <div className="w-full max-w-[375px] h-[480px] bg-[#1F2C28] rounded-[34px] p-2.5 shadow-xl border-2 border-[#8B654A]/65 relative flex flex-col shrink-0">
                  <div className="w-24 h-3.5 bg-[#0F1416] rounded-full mx-auto mb-2 shrink-0" />
                  <iframe
                    ref={iframeRef}
                    title="Pratinjau HTML & CSS (Mobile)"
                    sandbox="allow-scripts"
                    srcDoc={combinedDocument}
                    className="w-full flex-1 rounded-[24px] bg-white border-0"
                  />
                  <div className="w-20 h-1 bg-white/30 rounded-full mx-auto mt-2 shrink-0" />
                </div>
              ) : (
                <div
                  className={`w-full ${
                    focusMode ? 'h-[480px]' : 'h-[350px]'
                  } bg-white rounded-xl border border-[#2D3D43] overflow-hidden shadow-inner`}
                >
                  <iframe
                    ref={iframeRef}
                    title="Pratinjau HTML & CSS (Desktop)"
                    sandbox="allow-scripts"
                    srcDoc={combinedDocument}
                    className="w-full h-full border-0"
                  />
                </div>
              )}
            </div>

            {/* Chamber Status Footer */}
            <div className="flex items-center justify-between px-4 py-1.5 bg-[#161F24] border-t border-[#233036] text-[11px] font-mono text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#4C87A8]" />
                <span>
                  {viewportMode === 'mobile' ? 'Viewport 375px' : 'Viewport Desktop'}
                </span>
                {previewRunCount > 0 && (
                  <span className="text-[#A5C6A7] tabular-nums">
                    · Diuji {previewRunCount}×
                  </span>
                )}
              </div>
              <span className="hidden sm:inline text-[10px] text-slate-400">
                Iframe Terisolasi (sandbox)
              </span>
            </div>
          </div>

          <PlaygroundCompanion
            status={mascotStatus}
            message={mascotTip}
            accentHex={desk.accentHex}
            deskLabel={`${desk.deskName} · ${desk.kingdomLink}`}
            isPracticeMode={mode === 'practice'}
          />
        </div>
      </div>

      {/* Keep Rara reachable in Focus Editor mode */}
      {focusMode && focusPane === 'editor' && (
        <PlaygroundCompanion
          status={mascotStatus}
          message={mascotTip}
          accentHex={desk.accentHex}
          deskLabel={`${desk.deskName} · ${desk.kingdomLink}`}
          isPracticeMode={mode === 'practice'}
        />
      )}

      {/* Preset Examples Modal */}
      {isExampleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Koleksi Contoh Kode HTML dan CSS"
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4 animate-fade-in"
        >
          <div className="bg-[#F7F1E5] dark:bg-[#141A1E] border border-[#8B654A]/55 dark:border-[#2F3E3A] rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#D8B995]/40 dark:border-[#283430] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#C66D51]/15 text-[#A2492B] dark:text-[#F09A86] flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#263B35] dark:text-[#F7F0E4]">
                    Contoh Materi — Meja Rancang Web
                  </h3>
                  <p className="text-xs text-[#605043] dark:text-slate-400">
                    Pilih sketsa HTML &amp; CSS siap pakai untuk langsung diuji di Chamber
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExampleModalOpen(false)}
                aria-label="Tutup modal contoh"
                className="p-1.5 text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1">
              {HTML_CSS_PRESET_EXAMPLES.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => handleLoadExample(ex)}
                  className="workshop-tactile-btn text-left p-4 rounded-xl border border-[#8B654A]/40 dark:border-[#2A3733] bg-white/90 dark:bg-[#192226] hover:border-[#C66D51] cursor-pointer transition space-y-1.5 group"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#A2492B] dark:text-[#F09A86]">
                    <span>{ex.category}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <h4 className="font-bold text-sm text-[#263B35] dark:text-[#F7F0E4]">
                    {ex.title}
                  </h4>
                  <p className="text-xs text-[#605043] dark:text-slate-300 line-clamp-2">
                    {ex.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Coin Reward Toast */}
      {awardedCoins !== null && (
        <CoinRewardToast
          show={true}
          amount={awardedCoins}
          message={`Selamat! Kamu menyelesaikan tantangan "${selectedChallenge.title}".`}
          onClose={() => setAwardedCoins(null)}
        />
      )}
    </div>
  );
}
