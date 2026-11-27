import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';

interface CodeBlockProps {
  code: string;
  language?: string;
  caption?: string;
  showLineNumbers?: boolean;
}

function highlightSyntax(line: string) {
  // Regex to match comments, strings, keywords, numbers, booleans, and builtins
  const tokenRegex =
    /(\/\/.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b(?:const|let|var|function|return|if|else|for|while|break|switch|case|default|new|typeof|async|await|import|export|from|class|try|catch|throw)\b)|(\b(?:true|false|null|undefined)\b)|(\b\d+(?:\.\d+)?\b)|(\b(?:console|log|document|window|Array|Object|Math|JSON|parseInt|parseFloat|push|pop|map|filter|reduce|length)\b)/g;

  const elements: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      elements.push(line.substring(lastIndex, match.index));
    }

    const [fullMatch, comment, str, kw, boolVal, num, builtin] = match;

    if (comment) {
      elements.push(
        <span key={match.index} className="text-[#78977A] italic">
          {comment}
        </span>
      );
    } else if (str) {
      elements.push(
        <span key={match.index} className="text-[#E5CDAF]">
          {str}
        </span>
      );
    } else if (kw) {
      elements.push(
        <span key={match.index} className="text-[#20B8A6] font-semibold">
          {kw}
        </span>
      );
    } else if (boolVal) {
      elements.push(
        <span key={match.index} className="text-[#F687B3] font-medium">
          {boolVal}
        </span>
      );
    } else if (num) {
      elements.push(
        <span key={match.index} className="text-[#A78BFA]">
          {num}
        </span>
      );
    } else if (builtin) {
      elements.push(
        <span key={match.index} className="text-[#90CDF4]">
          {builtin}
        </span>
      );
    }

    lastIndex = match.index + fullMatch.length;
  }

  if (lastIndex < line.length) {
    elements.push(line.substring(lastIndex));
  }

  return elements.length > 0 ? elements : line;
}

export function CodeBlock({
  code,
  language = 'javascript',
  caption,
  showLineNumbers = true,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.warn('Copy failed', e);
    }
  };

  const lines = code.trim().split('\n');

  return (
    <div className="my-4 rounded-2xl overflow-hidden border border-[#D8B995]/40 dark:border-slate-800 bg-[#141C24] dark:bg-[#0c121e] shadow-lg">
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#1C2733] dark:bg-slate-900/90 border-b border-[#2D3F52] dark:border-slate-800 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E28B78]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#D8B995]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#78977A]" />
          </div>
          <span className="ml-2 font-mono uppercase text-[10px] tracking-wider text-[#9BB89D] dark:text-[#20B8A6] font-semibold flex items-center gap-1">
            <Terminal className="w-3 h-3" />
            {language}
          </span>
          {caption && <span className="text-slate-400 hidden sm:inline">• {caption}</span>}
        </div>
        <button
          onClick={handleCopy}
          type="button"
          aria-label="Salin kode"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#253444] dark:bg-slate-800 hover:bg-[#32455A] dark:hover:bg-slate-700 text-slate-200 transition text-[11px] font-mono border border-[#3C5168] dark:border-slate-700 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300 font-medium">Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              <span>Salin</span>
            </>
          )}
        </button>
      </div>

      {/* Code body */}
      <div className="p-4 font-mono text-xs sm:text-sm leading-relaxed overflow-x-auto text-[#E2E8F0]">
        <pre className="flex">
          {showLineNumbers && (
            <div className="select-none pr-4 text-right text-slate-500 font-mono text-xs leading-relaxed border-r border-slate-700/60 mr-4">
              {lines.map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
          )}
          <code className="flex-1 font-mono">
            {lines.map((line, idx) => (
              <div key={idx} className="whitespace-pre">
                {highlightSyntax(line)}
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}
