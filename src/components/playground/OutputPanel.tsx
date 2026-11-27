import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Terminal,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  HelpCircle,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Gauge,
} from 'lucide-react';
import { ConsoleMessage } from '../../lib/sandbox/js-runner';

interface TestItem {
  description: string;
  passed: boolean;
  expected: string;
  actual?: string;
  error?: string;
}

interface OutputPanelProps {
  logs: ConsoleMessage[];
  error?: {
    name: string;
    message: string;
    stack?: string;
    friendlyTip: string;
    line?: number;
    column?: number;
  };
  durationMs: number;
  status: 'IDLE' | 'RUNNING' | 'SUCCESS' | 'ERROR' | 'TIMEOUT';
  onClearOutput: () => void;
  // Test suite props for Mode Latihan
  isPracticeMode?: boolean;
  testResults?: TestItem[];
  allPassed?: boolean;
  accentHex?: string;
  focusMode?: boolean;
}

export function OutputPanel({
  logs,
  error,
  durationMs,
  status,
  onClearOutput,
  isPracticeMode = false,
  testResults = [],
  allPassed = false,
  accentHex = '#597C5C',
  focusMode = false,
}: OutputPanelProps) {
  const [activeTab, setActiveTab] = useState<'console' | 'error' | 'tests'>('console');
  const [showStack, setShowStack] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);

  const revealBodyRef = useRef<HTMLDivElement>(null);
  const dialNeedleRef = useRef<SVGLineElement>(null);

  // Auto-switch to error tab if an error occurs, or console when success runs without practice test panel
  useEffect(() => {
    if (error) {
      setActiveTab('error');
    } else if (isPracticeMode && testResults.length > 0) {
      setActiveTab('tests');
    } else if (status === 'SUCCESS') {
      setActiveTab('console');
    }
  }, [error, testResults, isPracticeMode, status]);

  // GSAP choreographed Testing Chamber dial & result reveal
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bodyEl = revealBodyRef.current;
    const needleEl = dialNeedleRef.current;

    if (needleEl) {
      gsap.killTweensOf(needleEl);
      if (reduced) {
        gsap.set(needleEl, { rotation: status === 'SUCCESS' ? 35 : status === 'ERROR' || status === 'TIMEOUT' ? -30 : 0, transformOrigin: '16px 20px' });
      } else if (status === 'RUNNING') {
        gsap.to(needleEl, {
          rotation: 42,
          transformOrigin: '16px 20px',
          duration: 0.45,
          yoyo: true,
          repeat: -1,
          ease: 'sine.inOut',
        });
      } else if (status === 'SUCCESS') {
        gsap.to(needleEl, {
          rotation: 36,
          transformOrigin: '16px 20px',
          duration: 0.5,
          ease: 'back.out(1.6)',
        });
      } else if (status === 'ERROR' || status === 'TIMEOUT') {
        gsap.to(needleEl, {
          rotation: -32,
          transformOrigin: '16px 20px',
          duration: 0.4,
          ease: 'power2.out',
        });
      } else {
        gsap.to(needleEl, {
          rotation: 0,
          transformOrigin: '16px 20px',
          duration: 0.35,
          ease: 'power2.out',
        });
      }
    }

    if (bodyEl && !reduced && (status === 'SUCCESS' || status === 'ERROR' || status === 'TIMEOUT')) {
      gsap.fromTo(
        bodyEl,
        { opacity: 0.35, y: 6 },
        { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out' }
      );
    }
  }, [status, logs.length, error]);

  const handleCopyLogs = () => {
    const text = logs.map((l) => `[${l.type.toUpperCase()}] ${l.args.join(' ')}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopiedLog(true);
    setTimeout(() => setCopiedLog(false), 2000);
  };

  const errorCount = (error ? 1 : 0) + logs.filter((l) => l.type === 'error').length;
  const passedTestsCount = testResults.filter((t) => t.passed).length;

  const statusBorderClass =
    status === 'SUCCESS'
      ? 'border-[#597C5C]/80'
      : status === 'ERROR' || status === 'TIMEOUT'
      ? 'border-[#D96B52]/75'
      : status === 'RUNNING'
      ? 'border-[#C98A1E]/80'
      : 'border-[#8B654A]/65 dark:border-[#35453F]';

  return (
    <div
      data-testid="testing-chamber"
      className={`flex flex-col h-full rounded-2xl overflow-hidden border-2 bg-[#12181B] shadow-md text-slate-200 transition-colors ${statusBorderClass}`}
      style={{
        boxShadow:
          status === 'SUCCESS'
            ? '0 12px 30px -10px rgba(89, 124, 92, 0.35)'
            : status === 'ERROR' || status === 'TIMEOUT'
            ? '0 12px 30px -10px rgba(217, 107, 82, 0.3)'
            : '0 12px 30px -14px rgba(32, 24, 16, 0.5)',
      }}
    >
      {/* Top Brass Instrument Strip */}
      <div
        aria-hidden="true"
        className="h-[3px] w-full"
        style={{
          background:
            status === 'SUCCESS'
              ? 'linear-gradient(90deg, #597C5C, #78977A)'
              : status === 'ERROR' || status === 'TIMEOUT'
              ? 'linear-gradient(90deg, #C66D51, #E07A5F)'
              : status === 'RUNNING'
              ? 'linear-gradient(90deg, #C98A1E, #F4CA54)'
              : `linear-gradient(90deg, #B87C16, ${accentHex})`,
        }}
      />

      {/* Chamber Top Bezel with Brass Gauge & Machine Indicator Lamp */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#1B2226] border-b border-[#2D3A3E]">
        <div className="flex items-center gap-2 min-w-0">
          {/* Miniature Brass Dial SVG */}
          <svg viewBox="0 0 32 24" className="w-6 h-4.5 shrink-0" aria-hidden="true">
            <path
              d="M4 20 A12 12 0 0 1 28 20"
              fill="#12181B"
              stroke="#C98A1E"
              strokeOpacity="0.7"
              strokeWidth="1.5"
            />
            <line
              ref={dialNeedleRef}
              x1="16"
              y1="20"
              x2="16"
              y2="10"
              stroke={
                status === 'SUCCESS'
                  ? '#78977A'
                  : status === 'ERROR' || status === 'TIMEOUT'
                  ? '#E07A5F'
                  : '#E5A93B'
              }
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="16" cy="20" r="2" fill="#D8B995" />
          </svg>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F7F0E4] truncate">
            The Testing Chamber
          </span>
        </div>

        {/* Mechanical Chamber Indicator Lamp */}
        <div className="flex items-center gap-2 shrink-0">
          <span
            aria-hidden="true"
            className={`w-2.5 h-2.5 rounded-full border ${
              status === 'SUCCESS'
                ? 'bg-[#78977A] border-[#A5C6A7] shadow-[0_0_8px_rgba(120,151,122,0.85)]'
                : status === 'ERROR' || status === 'TIMEOUT'
                ? 'bg-[#E07A5F] border-[#F4B1A1] shadow-[0_0_8px_rgba(224,122,95,0.85)]'
                : status === 'RUNNING'
                ? 'bg-[#F4CA54] border-[#FFF5CC] shadow-[0_0_8px_rgba(244,202,84,0.9)] animate-workshop-pulse'
                : 'bg-[#463B2D] border-[#8B654A]/65'
            }`}
          />
          <span
            className={`text-[11px] font-mono font-semibold ${
              status === 'SUCCESS'
                ? 'text-[#A5C6A7]'
                : status === 'ERROR' || status === 'TIMEOUT'
                ? 'text-[#F09A86]'
                : status === 'RUNNING'
                ? 'text-[#F4CA54]'
                : 'text-[#D8B995]/85'
            }`}
          >
            {status === 'RUNNING'
              ? 'Menguji...'
              : status === 'SUCCESS'
              ? 'Menyala · Berhasil'
              : status === 'TIMEOUT'
              ? 'Timeout'
              : status === 'ERROR'
              ? 'Perlu Dicek'
              : 'Standby'}
          </span>
        </div>
      </div>

      {/* Navigation Tabs & Chamber Actions */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-3.5 py-2 bg-[#161E22] border-b border-[#263339] text-xs">
        <div className="flex items-center gap-1 overflow-x-auto">
          {/* Tab 1: Console Logs */}
          <button
            type="button"
            onClick={() => setActiveTab('console')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'console'
                ? 'bg-[#263338] text-[#F7F0E4] border border-[#455855]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#202C32]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-[#78977A]" />
            <span>Hasil Uji</span>
            {logs.length > 0 && (
              <span className="text-[10px] font-mono tabular-nums text-slate-300">
                ({logs.length})
              </span>
            )}
          </button>

          {/* Tab 2: Error Panel */}
          <button
            type="button"
            onClick={() => setActiveTab('error')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'error'
                ? 'bg-[#2B1D1B] border border-[#D96B52]/60 text-[#F4B1A1]'
                : errorCount > 0
                ? 'text-[#F09A86] hover:bg-[#2B1D1B]/60'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#202C32]'
            }`}
          >
            <AlertTriangle
              className={`w-3.5 h-3.5 ${errorCount > 0 ? 'text-[#E07A5F]' : 'text-slate-400'}`}
            />
            <span>Pemeriksaan</span>
            {errorCount > 0 && (
              <span className="text-[10px] font-mono tabular-nums text-[#F4B1A1]">
                ({errorCount})
              </span>
            )}
          </button>

          {/* Tab 3: Test Suite (only in Practice Mode) */}
          {isPracticeMode && (
            <button
              type="button"
              onClick={() => setActiveTab('tests')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'tests'
                  ? 'bg-[#263338] text-[#F7F0E4] border border-[#455855]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#202C32]'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-[#E5A93B]" />
              <span>Uji Misi</span>
              {testResults.length > 0 && (
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    allPassed ? 'text-[#A5C6A7]' : 'text-[#F2B866]'
                  }`}
                >
                  {passedTestsCount}/{testResults.length}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Clear & Copy Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {logs.length > 0 && activeTab === 'console' && (
            <button
              type="button"
              onClick={handleCopyLogs}
              title="Salin seluruh hasil"
              aria-label="Salin seluruh hasil"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#243238] transition cursor-pointer"
            >
              {copiedLog ? (
                <Check className="w-3.5 h-3.5 text-[#78977A]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClearOutput}
            title="Bersihkan Testing Chamber"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono text-slate-400 hover:text-[#F09A86] hover:bg-[#2B1D1B]/60 transition cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span className="hidden sm:inline">Bersihkan</span>
          </button>
        </div>
      </div>

      {/* Testing Chamber Body */}
      <div
        ref={revealBodyRef}
        className={`flex-1 p-3 sm:p-3.5 overflow-y-auto font-mono text-xs leading-relaxed ${
          focusMode ? 'min-h-[340px] max-h-[540px]' : 'min-h-[240px] max-h-[400px]'
        }`}
      >
        {/* TAB 1: Console Logs View */}
        {activeTab === 'console' && (
          <div className="space-y-2 h-full">
            {status === 'RUNNING' && logs.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center animate-workshop-reveal">
                <div className="w-12 h-12 rounded-xl border border-[#C98A1E]/55 bg-[#C98A1E]/12 flex items-center justify-center mb-3">
                  <Gauge className="w-5 h-5 text-[#E5A93B] animate-workshop-pulse" />
                </div>
                <p className="font-sans font-semibold text-sm text-[#F7F0E4]">
                  Mesin lagi bekerja, tunggu sebentar ya...
                </p>
                <p className="font-sans text-xs text-slate-400 mt-1">
                  Testing Chamber sedang memproses kodemu.
                </p>
              </div>
            ) : status === 'SUCCESS' && logs.length === 0 ? (
              <div className="py-10 flex flex-col items-center justify-center text-center animate-workshop-reveal">
                <div className="w-11 h-11 rounded-xl border border-[#78977A]/50 bg-[#597C5C]/15 flex items-center justify-center mb-3">
                  <CheckCircle2 className="w-5 h-5 text-[#A5C6A7]" />
                </div>
                <p className="font-sans font-semibold text-sm text-[#F7F0E4]">
                  Berhasil dijalankan tanpa error
                </p>
                <p className="font-sans text-xs text-slate-400 max-w-xs mt-1 leading-relaxed">
                  Tidak ada teks yang dicetak. Gunakan{' '}
                  <code className="px-1.5 py-0.5 rounded bg-[#1E292E] border border-[#32434A] text-[#E5A93B] text-[11px]">
                    print()
                  </code>{' '}
                  atau{' '}
                  <code className="px-1.5 py-0.5 rounded bg-[#1E292E] border border-[#32434A] text-[#E5A93B] text-[11px]">
                    console.log()
                  </code>{' '}
                  untuk menampilkan hasilnya di sini.
                </p>
              </div>
            ) : logs.length === 0 ? (
              /* A. Standby State: Mechanical Brass Testing Chamber Illustration */
              <div className="py-8 flex flex-col items-center justify-center text-center">
                <svg
                  aria-hidden="true"
                  className="w-32 h-22 mb-3 text-[#8B654A]"
                  viewBox="0 0 144 92"
                  fill="none"
                >
                  {/* Clockwork gears behind chamber */}
                  <circle
                    cx="32"
                    cy="34"
                    r="13"
                    stroke="#C98A1E"
                    strokeOpacity="0.4"
                    strokeWidth="3.5"
                    strokeDasharray="4 3"
                  />
                  <circle
                    cx="112"
                    cy="36"
                    r="11"
                    stroke="#8B654A"
                    strokeOpacity="0.45"
                    strokeWidth="3"
                    strokeDasharray="3.5 3"
                  />
                  {/* Brass arched testing vessel */}
                  <path
                    d="M32 76 V36 A40 40 0 0 1 112 36 V76"
                    stroke="currentColor"
                    strokeOpacity="0.7"
                    strokeWidth="1.8"
                  />
                  <rect
                    x="22"
                    y="76"
                    width="100"
                    height="8"
                    rx="3"
                    fill="#1D262A"
                    stroke="currentColor"
                    strokeOpacity="0.6"
                    strokeWidth="1.4"
                  />
                  {/* Standby Glass Window & Flat Signal */}
                  <path
                    d="M42 72 V38 A30 30 0 0 1 102 38 V72 Z"
                    fill="#182226"
                    stroke="#364642"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M50 50 H63 L67 44 L73 56 L78 50 H94"
                    stroke="#78977A"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Dim top indicator bulb */}
                  <circle cx="72" cy="14" r="3.5" fill="#C98A1E" fillOpacity="0.42" stroke="#C98A1E" strokeOpacity="0.65" strokeWidth="1" />
                </svg>

                <p className="font-sans font-semibold text-sm text-[#F7F0E4]">
                  Mesin siap digunakan. Jalankan kodemu untuk melihat hasilnya.
                </p>
                <p className="font-sans text-xs text-slate-400 max-w-xs mt-1.5 leading-relaxed">
                  Tekan{' '}
                  <span className="text-[#E5A93B] font-semibold">Jalankan</span> atau{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-[#1E292E] border border-[#32434A] text-slate-200 text-[10px] font-mono">
                    Ctrl + Enter
                  </kbd>{' '}
                  kapan saja.
                </p>
              </div>
            ) : (
              /* B. Success / Logged Output State */
              <div className="space-y-1.5">
                {status === 'SUCCESS' && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 mb-2 rounded-lg bg-[#597C5C]/20 border border-[#78977A]/45 text-[#A5C6A7] font-sans text-xs">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#78977A] shrink-0" />
                      <span>Nah, hasilnya sudah muncul!</span>
                    </span>
                    {durationMs > 0 && (
                      <span className="font-mono tabular-nums text-[11px] opacity-90">
                        {durationMs}ms
                      </span>
                    )}
                  </div>
                )}

                {logs.map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-2.5 py-1.5 px-2.5 rounded-lg transition ${
                      log.type === 'error'
                        ? 'bg-[#2B1D1B] border border-[#D96B52]/40 text-[#F4B1A1]'
                        : log.type === 'warn'
                        ? 'bg-[#2B2418] border border-[#C98A1E]/35 text-[#F2D091]'
                        : log.type === 'info'
                        ? 'bg-[#172630] border border-[#4C87A8]/35 text-[#9DD0EB]'
                        : 'hover:bg-[#192227] text-[#F7F0E4]'
                    }`}
                  >
                    <span className="text-[10px] text-slate-500 select-none shrink-0 font-mono tabular-nums pt-0.5">
                      {log.timestamp}
                    </span>
                    {log.type !== 'log' && (
                      <span className="text-[10px] font-mono uppercase tracking-wider shrink-0 pt-0.5 opacity-80">
                        [{log.type}]
                      </span>
                    )}
                    <div className="flex-1 whitespace-pre-wrap break-words leading-relaxed">
                      {log.args.join(' ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Error Panel View */}
        {activeTab === 'error' && (
          <div>
            {!error ? (
              <div className="py-12 flex flex-col items-center justify-center text-center text-slate-400">
                <CheckCircle2 className="w-8 h-8 text-[#78977A] mb-2" />
                <p className="font-sans font-semibold text-sm text-[#F7F0E4]">
                  Semua aman, belum ada catatan error
                </p>
                <p className="font-sans text-xs text-slate-400 max-w-xs mt-1">
                  Tidak ada syntax error maupun runtime error pada pengujian terakhir.
                </p>
              </div>
            ) : (
              /* C. Warm Encouraging Error State */
              <div className="space-y-3.5">
                <div className="p-4 rounded-xl bg-[#261B1A] border border-[#D96B52]/55 text-[#F7D7CE] space-y-2.5">
                  <div className="flex items-start gap-2 font-bold text-sm text-[#F4A693]">
                    <XCircle className="w-4.5 h-4.5 text-[#E07A5F] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div>
                        {error.name}: {error.message}
                      </div>
                      {typeof error.line === 'number' && (
                        <div className="text-[11px] font-mono text-[#E9B98F] mt-0.5 tabular-nums">
                          Terdeteksi di sekitar baris {error.line}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Friendly Beginner Explanation */}
                  <div className="p-3 rounded-lg bg-[#151A1D] border border-[#D96B52]/30">
                    <div className="flex items-center gap-1.5 text-[#E5A93B] font-sans font-bold text-xs mb-1">
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Hmm, ada bagian yang perlu kita periksa. Coba lagi, yuk.</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed font-sans">
                      {error.friendlyTip}
                    </p>
                  </div>
                </div>

                {/* Collapsible Technical Stack Trace */}
                {error.stack && (
                  <div className="border border-[#263339] rounded-xl overflow-hidden bg-[#101518]">
                    <button
                      type="button"
                      onClick={() => setShowStack(!showStack)}
                      className="w-full px-3.5 py-2 text-left flex items-center justify-between text-slate-400 hover:text-slate-200 text-xs font-sans font-semibold cursor-pointer"
                    >
                      <span>Detail Stack Trace Teknis</span>
                      {showStack ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {showStack && (
                      <pre className="p-3 text-[11px] text-slate-400 border-t border-[#263339] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                        {error.stack}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Test Results View (Mode Latihan) */}
        {activeTab === 'tests' && isPracticeMode && (
          <div className="space-y-3">
            {testResults.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center text-slate-400">
                <Compass className="w-8 h-8 text-slate-500 mb-2" />
                <p className="font-sans font-semibold text-sm text-[#F7F0E4]">
                  Pengujian misi belum dijalankan
                </p>
                <p className="font-sans text-xs text-slate-400 max-w-xs mt-1">
                  Klik tombol <span className="text-[#A5C6A7] font-semibold">Periksa Jawaban</span> untuk menguji kodemu terhadap misi ini.
                </p>
              </div>
            ) : (
              <div>
                {/* Overall Test Status Banner */}
                <div
                  className={`p-3.5 rounded-xl border mb-3 flex items-center justify-between ${
                    allPassed
                      ? 'bg-[#192822] border-[#597C5C]/60 text-[#C6DEC8]'
                      : 'bg-[#292218] border-[#C98A1E]/50 text-[#F2D6A7]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {allPassed ? (
                      <CheckCircle2 className="w-5 h-5 text-[#78977A] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-[#E5A93B] shrink-0" />
                    )}
                    <div>
                      <div className="font-sans font-bold text-xs sm:text-sm">
                        {allPassed
                          ? 'Semua Pengujian Misi Berhasil!'
                          : `${passedTestsCount} dari ${testResults.length} Pengujian Berhasil`}
                      </div>
                      <div className="text-[11px] opacity-85 font-sans mt-0.5">
                        {allPassed
                          ? 'Rancangan kodemu sudah memenuhi kriteria misi.'
                          : 'Periksa bagian yang belum lolos lalu coba lagi.'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Individual Test Cards */}
                <div className="space-y-2">
                  {testResults.map((t, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border text-xs ${
                        t.passed
                          ? 'bg-[#17221E] border-[#597C5C]/45 text-slate-200'
                          : 'bg-[#241A19] border-[#D96B52]/40 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {t.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-[#78977A] shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#E07A5F] shrink-0" />
                          )}
                          <span className="font-sans font-semibold text-[#F7F0E4]">
                            Uji #{idx + 1}: {t.description}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-mono font-bold shrink-0 ${
                            t.passed ? 'text-[#A5C6A7]' : 'text-[#F09A86]'
                          }`}
                        >
                          {t.passed ? 'LOLOS' : 'BELUM'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] mt-2 pt-2 border-t border-[#243137]">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Ekspektasi:</span>
                          <code className="text-[#E5A93B]">{t.expected}</code>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Hasil Kodemu:</span>
                          <code className={t.passed ? 'text-[#A5C6A7]' : 'text-[#F09A86]'}>
                            {t.error ? `Error: ${t.error}` : t.actual || 'undefined'}
                          </code>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Testing Chamber Status Footer */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-[#161F24] border-t border-[#233036] text-[11px] font-mono text-slate-400">
        <div className="flex items-center gap-2">
          {status === 'RUNNING' ? (
            <span className="flex items-center gap-1.5 text-[#E5A93B]">
              <span className="w-2 h-2 rounded-full bg-[#E5A93B] animate-workshop-pulse" />
              <span>Sedang menguji kode...</span>
            </span>
          ) : status === 'SUCCESS' ? (
            <span className="flex items-center gap-1.5 text-[#A5C6A7]">
              <span className="w-2 h-2 rounded-full bg-[#78977A]" />
              <span>Pengujian Selesai</span>
            </span>
          ) : status === 'TIMEOUT' ? (
            <span className="flex items-center gap-1.5 text-[#E5A93B]">
              <span className="w-2 h-2 rounded-full bg-[#E5A93B]" />
              <span>Batas Waktu Terlampaui</span>
            </span>
          ) : status === 'ERROR' ? (
            <span className="flex items-center gap-1.5 text-[#F09A86]">
              <span className="w-2 h-2 rounded-full bg-[#D96B52]" />
              <span>Perlu Pemeriksaan</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              <span>Siap Menguji</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 tabular-nums">
          {durationMs > 0 && (
            <span className="flex items-center gap-1 text-slate-300">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>{durationMs}ms</span>
            </span>
          )}
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-[10px] text-slate-400">
            Ruang Uji Terisolasi
          </span>
        </div>
      </div>
    </div>
  );
}
