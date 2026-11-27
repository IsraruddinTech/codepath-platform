import React from 'react';
import { Coins } from 'lucide-react';

interface CoinBalanceWidgetProps {
  balance: number;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showEarnHint?: boolean;
}

export function CoinBalanceWidget({
  balance,
  onClick,
  size = 'md',
  className = '',
  showEarnHint = false,
}: CoinBalanceWidgetProps) {
  const sizeClasses = {
    sm: 'px-2.5 py-1 text-xs gap-1.5',
    md: 'px-3 py-1.5 text-xs sm:text-sm gap-2',
    lg: 'px-4 py-2 text-base gap-2.5',
  };

  const iconSizes = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`inline-flex items-center rounded-2xl font-bold font-mono transition-all duration-200 select-none ${
        onClick
          ? 'cursor-pointer hover:scale-105 active:scale-95 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 dark:border-amber-500/40 shadow-xs'
          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
      } ${sizeClasses[size]} ${className}`}
      title={onClick ? 'Lihat Toko Aksesoris & Riwayat Koin' : `${balance} CodeCoins`}
    >
      <span className="relative flex items-center justify-center">
        {/* Custom Golden Coin Icon */}
        <svg
          className={`${iconSizes[size]} text-amber-500 dark:text-amber-400 drop-shadow-xs`}
          viewBox="0 0 24 24"
          fill="currentColor"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="12" cy="12" r="10" fill="#F59E0B" stroke="#B45309" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="7.5" fill="#FBBF24" stroke="#D97706" strokeWidth="1" />
          <path
            d="M9.5 9.5C9.5 8.4 10.4 7.5 11.5 7.5H12.5C13.6 7.5 14.5 8.4 14.5 9.5C14.5 10.6 13.6 11.5 12.5 11.5H11.5C10.4 11.5 9.5 12.4 9.5 13.5C9.5 14.6 10.4 15.5 11.5 15.5H12.5C13.6 15.5 14.5 14.6 14.5 13.5"
            stroke="#78350F"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
          <line x1="12" y1="6" x2="12" y2="7.5" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="12" y1="15.5" x2="12" y2="17" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </span>
      <span className="tracking-tight">{balance.toLocaleString('id-ID')}</span>
      <span className="text-[10px] font-sans font-medium text-amber-800/80 dark:text-amber-300/80 hidden sm:inline">
        Coins
      </span>
      {showEarnHint && (
        <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400 font-sans font-normal opacity-80 flex items-center gap-0.5">
          <Coins className="w-2.5 h-2.5" /> +10 kuis
        </span>
      )}
    </button>
  );
}
