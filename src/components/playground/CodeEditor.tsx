import React, { useRef } from 'react';
import { Keyboard, FileCode2 } from 'lucide-react';

export interface CodeEditorTab {
  id: string;
  label: string;
  icon?: React.ReactNode;
}

interface CodeEditorProps {
  code: string;
  onChange: (newCode: string) => void;
  onRun: () => void;
  disabled?: boolean;
  isDirty?: boolean;
  autosaveStatus?: 'saved' | 'saving' | 'unsaved' | 'idle';
  title?: string;
  languageLabel?: string;
  placeholder?: string;
  indentSpaces?: number;
  accentHex?: string;
  tabs?: CodeEditorTab[];
  activeTabId?: string;
  onSelectTab?: (tabId: string) => void;
  headerActions?: React.ReactNode;
  focusMode?: boolean;
}

export function CodeEditor({
  code,
  onChange,
  onRun,
  disabled = false,
  isDirty = false,
  autosaveStatus = 'idle',
  title = 'script.js',
  languageLabel,
  placeholder,
  indentSpaces,
  accentHex = '#78977A',
  tabs,
  activeTabId,
  onSelectTab,
  headerActions,
  focusMode = false,
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  const lines = code.split('\n');
  const lineCount = Math.max(lines.length, 1);
  const isPython = title.endsWith('.py');
  const resolvedIndent = indentSpaces ?? (isPython ? 4 : 2);
  const indentUnit = ' '.repeat(resolvedIndent);

  // Sync scroll between textarea and line numbers gutter
  const handleScroll = () => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  // Keyboard shortcut (Ctrl/Cmd + Enter to Run) & Indentation handling
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Run shortcut
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onRun();
      return;
    }

    const textarea = textareaRef.current;
    if (!textarea) return;

    // Tab key: insert spaces
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      if (e.shiftKey) {
        // Shift+Tab: unindent
        const currentLineStart = code.lastIndexOf('\n', start - 1) + 1;
        if (code.slice(currentLineStart, currentLineStart + resolvedIndent) === indentUnit) {
          const updated =
            code.substring(0, currentLineStart) +
            code.substring(currentLineStart + resolvedIndent);
          onChange(updated);
          setTimeout(() => {
            textarea.selectionStart = textarea.selectionEnd = Math.max(
              currentLineStart,
              start - resolvedIndent
            );
          }, 0);
        }
      } else {
        // Tab: indent
        const updated = code.substring(0, start) + indentUnit + code.substring(end);
        onChange(updated);
        setTimeout(() => {
          textarea.selectionStart = textarea.selectionEnd = start + resolvedIndent;
        }, 0);
      }
      return;
    }

    // Enter key: preserve indentation level and add indent after '{', '(', '[', or ':' (Python)
    if (e.key === 'Enter') {
      const start = textarea.selectionStart;
      const currentLineStart = code.lastIndexOf('\n', start - 1) + 1;
      const currentLine = code.substring(currentLineStart, start);
      const match = currentLine.match(/^(\s*)/);
      let indent = match ? match[1] : '';

      const lastChar = currentLine.trim().slice(-1);
      if (
        lastChar === '{' ||
        lastChar === '(' ||
        lastChar === '[' ||
        (isPython && lastChar === ':')
      ) {
        indent += indentUnit;
      }

      e.preventDefault();
      const updated = code.substring(0, start) + '\n' + indent + code.substring(start);
      onChange(updated);
      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 1 + indent.length;
      }, 0);
      return;
    }

    // Auto-close brackets/quotes
    const pairs: Record<string, string> = {
      '(': ')',
      '{': '}',
      '[': ']',
      '"': '"',
      "'": "'",
      '`': '`',
    };

    if (pairs[e.key] && textarea.selectionStart === textarea.selectionEnd) {
      const start = textarea.selectionStart;
      const nextChar = code[start];
      // Only auto-pair if followed by whitespace, bracket, or end of line
      if (!nextChar || /\s|[)\]},;]/.test(nextChar)) {
        e.preventDefault();
        const updated =
          code.substring(0, start) + e.key + pairs[e.key] + code.substring(start);
        onChange(updated);
        setTimeout(() => {
          textarea.selectionStart = textarea.selectionEnd = start + 1;
        }, 0);
      }
    }
  };

  const resolvedPlaceholder =
    placeholder ||
    (isPython
      ? '# Tulis kode Python kamu di sini...'
      : title.endsWith('.html')
      ? '<!-- Tulis kode HTML di sini -->'
      : title.endsWith('.css')
      ? '/* Tulis kode CSS di sini */'
      : '// Tulis kode JavaScript kamu di sini...');

  const resolvedLangLabel =
    languageLabel ||
    (isPython
      ? 'Python 3 Sandbox'
      : title.endsWith('.html')
      ? 'HTML5 Document'
      : title.endsWith('.css')
      ? 'CSS3 Stylesheet'
      : 'JavaScript ES2022');

  return (
    <div
      className="group relative flex flex-col h-full rounded-2xl overflow-hidden border-2 border-[#8B654A]/70 dark:border-[#3A4A43] bg-[#12181B] shadow-md transition-colors focus-within:border-[#C98A1E]"
      style={{
        boxShadow: '0 12px 30px -14px rgba(32, 24, 16, 0.5)',
      }}
    >
      {/* Top Antique Brass & Language Accent Rail */}
      <div
        aria-hidden="true"
        className="h-[3px] w-full opacity-95 transition-opacity"
        style={{
          background: `linear-gradient(90deg, #B87C16 0%, ${accentHex} 55%, #8B654A 100%)`,
        }}
      />

      {/* Blueprint Desk Header / File Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#1B2226] border-b border-[#2D3A3E] text-xs select-none">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-[#C98A1E]/75 border border-[#6B4D36] shrink-0"
          />
          <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-widest text-[#D8B995]/90 pr-2 border-r border-[#344246]">
            Blueprint Desk
          </span>

          {tabs && tabs.length > 0 && onSelectTab ? (
            <div className="flex items-center gap-1" role="tablist" aria-label="File blueprint">
              {tabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectTab(tab.id)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-[#263338] text-[#F7F0E4] border border-[#455855]'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-[#202C32]'
                    }`}
                  >
                    {tab.icon || <FileCode2 className="w-3.5 h-3.5" style={{ color: isActive ? accentHex : undefined }} />}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[#F7F0E4] font-mono text-xs font-semibold">
              <FileCode2 className="w-3.5 h-3.5 shrink-0" style={{ color: accentHex }} />
              <span>{title}</span>
            </div>
          )}

          {isDirty && (
            <span className="text-[11px] font-mono text-[#E9B98F]">
              · Diedit
            </span>
          )}

          {autosaveStatus === 'saving' && (
            <span className="text-[11px] text-[#E5A93B] font-mono">
              · Menyimpan...
            </span>
          )}

          {autosaveStatus === 'saved' && !isDirty && (
            <span className="text-[11px] text-[#9FC0A1] font-mono">
              · Tersimpan
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-slate-400 text-[11px] font-mono shrink-0">
          {headerActions}
          <span className="hidden sm:inline-flex items-center gap-1">
            <Keyboard className="w-3 h-3 text-slate-400" />
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#212D33] text-slate-200 border border-[#32434A] text-[10px]">
                Ctrl
              </kbd>{' '}
              +{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-[#212D33] text-slate-200 border border-[#32434A] text-[10px]">
                Enter
              </kbd>
            </span>
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="tabular-nums">{lineCount} baris</span>
        </div>
      </div>

      {/* Editor Body with Line Numbers & Monospace Textarea — Completely Clutter-Free Typing Area */}
      <div
        className={`relative flex-1 flex font-mono text-xs sm:text-[13px] bg-[#12181B] ${
          focusMode ? 'min-h-[430px] sm:min-h-[520px]' : 'min-h-[340px] sm:min-h-[400px]'
        }`}
      >
        {/* Line Numbers Gutter */}
        <div
          ref={lineNumbersRef}
          aria-hidden="true"
          className="select-none py-4 pl-2.5 pr-3 text-right font-mono text-xs tabular-nums text-slate-500 bg-[#151D21] border-r border-[#222E33] overflow-hidden leading-[22px] shrink-0 w-11 sm:w-12"
        >
          {Array.from({ length: lineCount }).map((_, i) => (
            <div key={i} className="h-[22px] leading-[22px]">
              {i + 1}
            </div>
          ))}
        </div>

        {/* Textarea Code Input */}
        <textarea
          ref={textareaRef}
          aria-label={`Editor kode ${title}`}
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          disabled={disabled}
          placeholder={resolvedPlaceholder}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="w-full flex-1 p-4 bg-transparent text-[#F7F0E4] resize-none outline-none font-mono leading-[22px] selection:bg-[#78977A]/35 overflow-auto whitespace-pre placeholder-slate-600 focus:ring-0 border-0"
          style={{ tabSize: resolvedIndent }}
        />
      </div>

      {/* Editor Footer Brass Trim Bar */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-[#182025] border-t border-[#263339] text-[11px] font-mono text-slate-400">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: accentHex }}
          />
          <span className="truncate">{resolvedLangLabel}</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="whitespace-nowrap">Tab: {resolvedIndent} spasi</span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
          <span>{code.length} karakter</span>
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-[#8B654A]/65 border border-[#6B4D36]"
          />
        </div>
      </div>
    </div>
  );
}
