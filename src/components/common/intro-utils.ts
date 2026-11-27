/**
 * Helper utilities for the Capybara Garden Entrance intro transition.
 * Pure logic decoupled from React DOM for deterministic testing and accessibility.
 */

export const INTRO_STORAGE_KEY = 'codepath_garden_intro_seen_v1';

export type IntroPhase = 'closed' | 'greet' | 'parting' | 'finished';

export interface IntroDecisionParams {
  storedValue: string | null;
  prefersReducedMotion: boolean;
  forceParam?: boolean;
}

/**
 * Determines whether the garden entrance animation should run.
 * Rules:
 * - If forceParam is true, ALWAYS run (for demo, preview, testing).
 * - If user prefers reduced motion, NEVER run the elaborate curtain motion.
 * - If storedValue is already present in sessionStorage, do NOT run again in this session.
 * - Otherwise, run on the first session visit.
 */
export function shouldPlayGardenIntro({
  storedValue,
  prefersReducedMotion,
  forceParam = false,
}: IntroDecisionParams): boolean {
  if (forceParam) {
    return true;
  }
  if (prefersReducedMotion) {
    return false;
  }
  if (storedValue === 'true' || storedValue === '1') {
    return false;
  }
  return true;
}

/**
 * Computes intro phase according to elapsed time (in milliseconds)
 * Total target duration is 1350ms - 1450ms.
 * - 0ms to 240ms: closed curtains entering & meeting
 * - 240ms to 780ms: capybara greeting, blinking, waving paw
 * - 780ms to 1350ms: lush curtains parting left & right revealing the app
 * - >= 1350ms: finished, ready for DOM teardown
 */
export function getIntroPhase(elapsedMs: number): IntroPhase {
  if (elapsedMs < 240) return 'closed';
  if (elapsedMs < 780) return 'greet';
  if (elapsedMs < 1350) return 'parting';
  return 'finished';
}
