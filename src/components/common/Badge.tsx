import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?:
    | 'sage'
    | 'forest'
    | 'sand'
    | 'cocoa'
    | 'teal'
    | 'violet'
    | 'amber'
    | 'emerald'
    | 'slate'
    | 'rose';
  size?: 'sm' | 'md';
  className?: string;
}

export function Badge({
  children,
  variant = 'sage',
  size = 'sm',
  className = '',
}: BadgeProps) {
  const variantStyles = {
    sage: 'bg-[#78977A]/15 text-[#547356] dark:text-[#9BB89D] border-[#78977A]/30',
    forest: 'bg-[#263B35]/10 text-[#263B35] dark:bg-[#20B8A6]/15 dark:text-[#20B8A6] border-[#263B35]/25 dark:border-[#20B8A6]/30',
    sand: 'bg-[#D8B995]/20 text-[#8B654A] dark:text-[#E5CDAF] border-[#D8B995]/40',
    cocoa: 'bg-[#8B654A]/15 text-[#8B654A] dark:text-[#D8B995] border-[#8B654A]/30',
    teal: 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/30',
    violet: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30',
    amber: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
    emerald: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
    slate: 'bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700',
    rose: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2.5 py-0.5',
    md: 'text-xs px-3 py-1',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border transition-colors ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {children}
    </span>
  );
}

interface ProgressBarProps {
  value: number; // 0 to 100
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'sage' | 'teal' | 'violet';
}

export function ProgressBar({
  value,
  showLabel = false,
  size = 'md',
  variant = 'sage',
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));

  const heightClass = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-3.5',
  }[size];

  const gradientClass =
    variant === 'sage'
      ? 'from-[#78977A] to-[#263B35] dark:from-[#78977A] dark:to-[#20B8A6]'
      : variant === 'teal'
      ? 'from-teal-500 to-emerald-400'
      : 'from-violet-500 to-teal-400';

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex justify-between items-center text-xs mb-1.5 text-slate-500 dark:text-slate-400 font-mono">
          <span className="flex items-center gap-1 font-sans font-medium text-[#263B35] dark:text-[#F5EBDD]">
            Progres Belajar
          </span>
          <span className="font-semibold text-[#263B35] dark:text-[#F5EBDD]">{clamped}%</span>
        </div>
      )}
      <div
        className={`w-full bg-[#E8D9C5]/50 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 border border-[#D8B995]/30 dark:border-slate-700/60 ${heightClass}`}
      >
        <div
          className={`h-full rounded-full bg-gradient-to-r ${gradientClass} transition-all duration-500 ease-out`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
