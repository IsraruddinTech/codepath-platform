import React, { useEffect } from 'react';
import { Coins, CheckCircle2 } from 'lucide-react';
import confetti from 'canvas-confetti';

interface CoinRewardToastProps {
  show: boolean;
  amount: number;
  message: string;
  onClose: () => void;
}

export function CoinRewardToast({
  show,
  amount,
  message,
  onClose,
}: CoinRewardToastProps) {
  useEffect(() => {
    if (show) {
      try {
        confetti({
          particleCount: 35,
          spread: 60,
          origin: { y: 0.8 },
          colors: ['#F59E0B', '#FBBF24', '#78977A', '#D8B995'],
        });
      } catch (e) {
        // Safe fallback
      }

      const timer = setTimeout(() => {
        onClose();
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [show, onClose]);

  if (!show) return null;

  return (
    <div className="fixed top-20 right-6 z-50 animate-bounce">
      <div className="flex items-center gap-3 px-5 py-3.5 rounded-3xl bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-2xl border-2 border-amber-300 dark:border-amber-400">
        <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
          <svg
            className="w-6 h-6 text-yellow-200"
            viewBox="0 0 24 24"
            fill="currentColor"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle cx="12" cy="12" r="10" fill="#FBBF24" stroke="#78350F" strokeWidth="1.5" />
            <circle cx="12" cy="12" r="7.5" fill="#FDE68A" stroke="#B45309" strokeWidth="1" />
            <path
              d="M9.5 9.5C9.5 8.4 10.4 7.5 11.5 7.5H12.5C13.6 7.5 14.5 8.4 14.5 9.5C14.5 10.6 13.6 11.5 12.5 11.5H11.5C10.4 11.5 9.5 12.4 9.5 13.5C9.5 14.6 10.4 15.5 11.5 15.5H12.5C13.6 15.5 14.5 14.6 14.5 13.5"
              stroke="#78350F"
              strokeWidth="1.8"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </div>
        <div>
          <div className="flex items-center gap-1.5 font-black text-sm tracking-tight text-white">
            <Coins className="w-4 h-4 text-yellow-200" />
            <span>+{amount} CodeCoins!</span>
          </div>
          <div className="text-xs text-amber-100 font-medium">{message}</div>
        </div>
      </div>
    </div>
  );
}
