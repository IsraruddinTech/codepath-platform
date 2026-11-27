/**
 * Pure state, route-gating, and timeline logic for Rara's Adventure Gateway.
 * Decoupled from React and DOM APIs for deterministic unit testing.
 */

export const GATEWAY_STORAGE_KEY = 'codepath_rara_gateway_seen_v1';

export const GATEWAY_STAGES = [
  'KINGDOM_REVEAL',
  'CAMERA_APPROACH',
  'GATE_OPEN',
  'RARA_APPEARS',
  'WELCOME_MESSAGE',
  'ENTER_CODEPATH',
  'EXISTING_HOMEPAGE',
] as const;

export type GatewayStage = (typeof GATEWAY_STAGES)[number];

export interface GatewayVisibilityParams {
  pathname: string;
  search: string;
  storedValue: string | null;
  forcePlay?: boolean;
}

/**
 * Exact sequential GSAP timeline timings (in seconds).
 * Stages run strictly one after another with clear narrative pacing.
 */
export const GATEWAY_TIMING = {
  kingdomRevealStart: 0,
  kingdomRevealDuration: 1.35,
  cameraApproachStart: 1.35,
  cameraApproachDuration: 1.45,
  gateOpenStart: 2.8,
  gateOpenDuration: 1.25,
  raraAppearStart: 4.05,
  raraAppearDuration: 0.65,
  welcomeMessageStart: 4.7,
  welcomeMessageDuration: 0.55,
  enterCodepathStart: 5.25,
  enterFlythroughDuration: 0.95,
  reducedMotionExitDuration: 0.25,
} as const;

const INTERNAL_QUERY_KEYS = ['lesson', 'module', 'quiz', 'path', 'token'] as const;

/**
 * Returns true ONLY when the user enters via the root route (`/` or `/?view=landing`)
 * without direct internal view/resource/auth query parameters.
 * Guarantees direct URLs to internal pages are never blocked by the intro.
 */
export function isRootEntryRoute(pathname: string, search: string): boolean {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  if (normalizedPath !== '/') {
    return false;
  }

  const params = new URLSearchParams(search);

  for (const key of INTERNAL_QUERY_KEYS) {
    if (params.has(key) && params.get(key)?.trim() !== '') {
      return false;
    }
  }

  const view = params.get('view');
  if (view && view !== 'landing') {
    return false;
  }

  return true;
}

/**
 * Determines whether Rara's Adventure Gateway should render on initial page load.
 * Rules:
 * - `?autostart=1` or `?skipIntro=1` always skips straight to the homepage.
 * - `forcePlay` or `?intro=1` / `?intro=true` forces playback (preview / testing).
 * - Internal URLs never show the intro.
 * - Once seen/dismissed in the current browser session (`sessionStorage`), never re-shows.
 */
export function shouldShowGateway({
  pathname,
  search,
  storedValue,
  forcePlay = false,
}: GatewayVisibilityParams): boolean {
  const params = new URLSearchParams(search);

  if (
    params.get('autostart') === '1' ||
    params.get('autostart') === 'true' ||
    params.get('skipIntro') === '1'
  ) {
    return false;
  }

  const hasForceQuery =
    params.get('intro') === '1' || params.get('intro') === 'true';

  if (forcePlay || hasForceQuery) {
    return true;
  }

  if (!isRootEntryRoute(pathname, search)) {
    return false;
  }

  if (storedValue === '1' || storedValue === 'true') {
    return false;
  }

  return true;
}

/**
 * When `prefers-reduced-motion` is enabled, start calmly at the open-gate
 * welcome stage without running the long camera approach animation.
 */
export function getInitialGatewayStage(prefersReducedMotion: boolean): GatewayStage {
  return prefersReducedMotion ? 'ENTER_CODEPATH' : 'KINGDOM_REVEAL';
}

export function getStageIndex(stage: GatewayStage): number {
  return GATEWAY_STAGES.indexOf(stage);
}

export function isStageAtLeast(
  current: GatewayStage,
  target: GatewayStage
): boolean {
  return getStageIndex(current) >= getStageIndex(target);
}
