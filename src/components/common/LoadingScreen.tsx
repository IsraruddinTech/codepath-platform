import React, { useEffect, useState } from 'react';
import {
  LOADING_ASSET_PATH,
  LOADING_MESSAGE_INTERVAL_MS,
  getFadeOutDurationMs,
  getLoadingMessage,
  getNextLoadingMessageIndex,
} from './loading-screen-logic';

interface LoadingScreenProps {
  /** Whether the application is currently in its initial loading state */
  isLoading: boolean;
  /** Optional override message for contextual loading screens */
  message?: string;
}

interface FloatingBubble {
  id: string;
  sizeClass: string;
  positionClass: string;
  animClass: string;
  delayStyle: string;
}

const CHILL_BUBBLES: readonly FloatingBubble[] = [
  {
    id: 'b1',
    sizeClass: 'w-2.5 h-2.5',
    positionClass: 'left-[10%] bottom-[22%]',
    animClass: 'animate-chill-bubble-a',
    delayStyle: '0s',
  },
  {
    id: 'b2',
    sizeClass: 'w-2 h-2',
    positionClass: 'left-[20%] bottom-[14%]',
    animClass: 'animate-chill-bubble-b',
    delayStyle: '0.9s',
  },
  {
    id: 'b3',
    sizeClass: 'w-3 h-3',
    positionClass: 'right-[12%] bottom-[24%]',
    animClass: 'animate-chill-bubble-a',
    delayStyle: '0.45s',
  },
  {
    id: 'b4',
    sizeClass: 'w-2 h-2',
    positionClass: 'right-[22%] bottom-[15%]',
    animClass: 'animate-chill-bubble-b',
    delayStyle: '1.35s',
  },
  {
    id: 'b5',
    sizeClass: 'w-1.5 h-1.5',
    positionClass: 'left-[34%] bottom-[10%]',
    animClass: 'animate-chill-bubble-a',
    delayStyle: '1.7s',
  },
  {
    id: 'b6',
    sizeClass: 'w-1.5 h-1.5',
    positionClass: 'right-[33%] bottom-[11%]',
    animClass: 'animate-chill-bubble-b',
    delayStyle: '0.25s',
  },
];

/**
 * RARA'S CHILL TIME LOADING EXPERIENCE
 * Global fullscreen loading screen for CodePath.
 *
 * Uses the authentic transparent PNG illustration of Rara relaxing in her yellow
 * duck floatie with heart sunglasses and drink directly over Warm Ivory (#F7F0E4),
 * with gentle rigid-body floating/bobbing, subtle rising bubbles, calm loading
 * indicator, rotating friendly Indonesian copy, smooth fade-in/out, and full
 * prefers-reduced-motion compliance.
 */
export function LoadingScreen({ isLoading, message }: LoadingScreenProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [shouldRender, setShouldRender] = useState<boolean>(isLoading);
  const [isVisible, setIsVisible] = useState<boolean>(isLoading);
  const [messageIndex, setMessageIndex] = useState<number>(0);
  const [imageError, setImageError] = useState<boolean>(false);

  // Track live OS prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Synchronize mount & smooth fade-out immediately when isLoading turns false (zero artificial wait)
  useEffect(() => {
    if (isLoading) {
      setShouldRender(true);
      const rafId = window.requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    setIsVisible(false);
    const fadeMs = getFadeOutDurationMs(prefersReducedMotion);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
    }, fadeMs);
    return () => window.clearTimeout(timer);
  }, [isLoading, prefersReducedMotion]);

  // Gently cycle friendly messages if loading stays active across intervals
  useEffect(() => {
    if (!isLoading || message) return;
    const intervalId = window.setInterval(() => {
      setMessageIndex((prev) => getNextLoadingMessageIndex(prev));
    }, LOADING_MESSAGE_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [isLoading, message]);

  if (!shouldRender) {
    return null;
  }

  const fadeDurationMs = getFadeOutDurationMs(prefersReducedMotion);
  const activeMessage = message ?? getLoadingMessage(messageIndex);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={isLoading}
      aria-label={activeMessage}
      data-testid="codepath-loading-screen"
      data-loading-active={isLoading ? 'true' : 'false'}
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      className={`fixed inset-0 z-[10000] flex flex-col items-center justify-between bg-[#F7F0E4] text-[#263B35] px-6 py-8 sm:py-10 select-none transition-opacity ease-out ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      style={{
        transitionDuration: `${fadeDurationMs}ms`,
      }}
    >
      {/* Subtle Top Brand Mark */}
      <header className="flex items-center gap-2.5 opacity-90">
        <img
          src="/assets/mascot/capybara-sidebar-logo.png"
          alt="Logo CodePath"
          referrerPolicy="no-referrer"
          className="w-7 h-7 sm:w-8 sm:h-8 object-contain pointer-events-none"
          loading="eager"
        />
        <span className="font-extrabold text-base sm:text-lg tracking-tight text-[#263B35] leading-none">
          Code<span className="text-[#78977A]">Path</span>
        </span>
      </header>

      {/* Center Stage: Transparent Rara Chill Illustration + Gentle Bubbles + Indicator */}
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-md py-6">
        <div className="relative flex items-center justify-center w-64 h-60 sm:w-80 sm:h-72">
          {/* Subtle rising water bubbles around Rara (hidden under reduced motion) */}
          {!prefersReducedMotion && (
            <div
              aria-hidden="true"
              data-testid="loading-bubbles"
              className="pointer-events-none absolute inset-0 overflow-visible"
            >
              {CHILL_BUBBLES.map((bubble) => (
                <span
                  key={bubble.id}
                  className={`absolute rounded-full border border-[#78977A]/55 bg-[#FFFDF8]/75 ${bubble.sizeClass} ${bubble.positionClass} ${bubble.animClass}`}
                  style={{ animationDelay: bubble.delayStyle }}
                />
              ))}
            </div>
          )}

          {/* Soft translucent water-ripple shadow beneath the duck floatie (never a box) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-3 sm:bottom-4 inset-x-0 mx-auto w-36 sm:w-44 h-3.5 rounded-full bg-[#78977A]/16 ${
              prefersReducedMotion ? '' : 'animate-chill-ripple'
            }`}
          />

          {/* Main Authentic Transparent Rara Illustration (rigid-body float only, zero distortion) */}
          <div
            data-testid="loading-rara-float"
            className={`relative z-10 flex items-center justify-center ${
              prefersReducedMotion ? '' : 'animate-chill-float'
            }`}
          >
            {!imageError ? (
              <img
                src={LOADING_ASSET_PATH}
                alt="Rara sedang bersantai di pelampung bebek kuning"
                data-testid="loading-rara-image"
                loading="eager"
                decoding="sync"
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-52 sm:w-64 md:w-72 max-w-[68vw] h-auto object-contain bg-transparent pointer-events-none"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-24 h-24 rounded-full border-2 border-[#78977A]/35 flex items-center justify-center text-sm font-bold text-[#263B35]"
              >
                CodePath
              </div>
            )}
          </div>
        </div>

        {/* Calm Loading Indicator + Friendly Status Copy */}
        <div className="mt-5 sm:mt-6 flex flex-col items-center gap-3.5 text-center">
          <div
            aria-hidden="true"
            data-testid="loading-progress-bar"
            className="w-36 sm:w-44 h-1.5 rounded-full bg-[#E5D9C3] overflow-hidden"
          >
            <div
              className={`h-full rounded-full bg-[#78977A] ${
                prefersReducedMotion
                  ? 'w-2/3 opacity-75'
                  : 'w-1/2 animate-chill-bar'
              }`}
            />
          </div>

          <p
            data-testid="loading-message"
            className="text-sm sm:text-[15px] font-semibold text-[#4E4237] tracking-[-0.01em] text-balance min-h-[1.5rem] transition-opacity duration-200"
          >
            {activeMessage}
          </p>
        </div>
      </div>

      {/* Bottom spacer for optical vertical centering against top brand mark */}
      <div aria-hidden="true" className="h-7 sm:h-8" />
    </div>
  );
}
