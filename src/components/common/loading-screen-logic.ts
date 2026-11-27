/**
 * Pure state and messaging logic for CodePath's global LoadingScreen
 * ("Rara's Chill Time Loading Experience").
 * Decoupled from React/DOM for deterministic unit testing.
 */

export const LOADING_BG_COLOR = '#F7F0E4';
export const LOADING_ASSET_PATH = '/assets/aistudio/image_4e1f51e7.png';

export const LOADING_MESSAGES = [
  'Lagi menyiapkan dunia CodePath...',
  'Rara lagi bersantai sebentar...',
  'Sebentar, ya! Kita siapkan semuanya.',
  'Hampir siap. Rara sudah menunggu!',
] as const;

export const LOADING_MESSAGE_INTERVAL_MS = 1850;
export const LOADING_FADE_OUT_MS = 260;
export const LOADING_REDUCED_MOTION_FADE_OUT_MS = 120;

export interface InitialLoadingInput {
  isAuthLoading: boolean;
  isDocumentReady: boolean;
  hasCompletedInitialLoad: boolean;
}

/**
 * Determines whether the global initial loading screen should remain active.
 * - Active while initial authentication check OR initial document load is still in progress.
 * - Immediately resolves to false as soon as both are ready (no artificial delay).
 * - Once initial load completes, never re-triggers during ordinary internal navigation.
 */
export function shouldShowInitialLoading({
  isAuthLoading,
  isDocumentReady,
  hasCompletedInitialLoad,
}: InitialLoadingInput): boolean {
  if (hasCompletedInitialLoad) {
    return false;
  }
  return isAuthLoading || !isDocumentReady;
}

/**
 * Returns the next rotating casual Indonesian message index.
 */
export function getNextLoadingMessageIndex(
  currentIndex: number,
  total: number = LOADING_MESSAGES.length
): number {
  if (total <= 0) return 0;
  const safeCurrent = Number.isFinite(currentIndex) ? Math.max(0, Math.floor(currentIndex)) : 0;
  return (safeCurrent + 1) % total;
}

/**
 * Safely returns the loading message string for a given index.
 */
export function getLoadingMessage(index: number): string {
  const safeIndex =
    Number.isFinite(index) && index >= 0
      ? Math.floor(index) % LOADING_MESSAGES.length
      : 0;
  return LOADING_MESSAGES[safeIndex];
}

/**
 * Returns smooth fade-out duration respecting prefers-reduced-motion.
 */
export function getFadeOutDurationMs(prefersReducedMotion: boolean): number {
  return prefersReducedMotion
    ? LOADING_REDUCED_MOTION_FADE_OUT_MS
    : LOADING_FADE_OUT_MS;
}
