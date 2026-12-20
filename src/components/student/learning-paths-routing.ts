import type { LearningPath, Lesson, Module } from '../../types';
import { ApiError } from '../../lib/api-client';

export type LearningPathsRouteMode = 'list' | 'detail';

export interface ParsedLearningPathsRoute {
  isLearningPathsRoute: boolean;
  mode: LearningPathsRouteMode;
  slug: string | undefined;
}

export interface LearningPathDetailPayload {
  path: LearningPath;
  modules: (Module & { lessons: Lesson[] })[];
}

export type LearningPathsViewResolution =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; status?: number; code?: string }
  | { kind: 'empty' }
  | { kind: 'not-found'; requestedSlug: string }
  | {
      kind: 'ready';
      mode: LearningPathsRouteMode;
      paths: LearningPath[];
      activePath: LearningPath;
      modules: (Module & { lessons: Lesson[] })[];
    };

/**
 * Parses URL search params for learning-paths navigation.
 * - `?view=learning-paths` (without `?path=`) => list/overview mode (`slug: undefined`)
 * - `?view=learning-paths&path=<slug>` or `?view=path-detail&path=<slug>` => detail mode (`slug: <slug>`)
 */
export function parseLearningPathsRouteFromSearch(search: string): ParsedLearningPathsRoute {
  const params = new URLSearchParams(search);
  const view = params.get('view')?.trim() || '';
  const rawPath = params.get('path')?.trim() || '';

  const isLearningPathsRoute =
    view === 'learning-paths' || view === 'path-detail' || rawPath.length > 0;

  if (!isLearningPathsRoute) {
    return {
      isLearningPathsRoute: false,
      mode: 'list',
      slug: undefined,
    };
  }

  if (rawPath.length > 0) {
    return {
      isLearningPathsRoute: true,
      mode: 'detail',
      slug: rawPath,
    };
  }

  return {
    isLearningPathsRoute: true,
    mode: 'list',
    slug: undefined,
  };
}

/**
 * Builds a canonical browser URL string for learning-paths list or detail view,
 * removing stale lesson/module/token params so refresh & Back/Forward stay consistent.
 */
export function buildLearningPathsUrl(currentHref: string, slug?: string): string {
  const url = new URL(currentHref);
  url.pathname = '/';
  url.searchParams.set('view', 'learning-paths');
  const cleanSlug = slug?.trim();
  if (cleanSlug) {
    url.searchParams.set('path', cleanSlug);
  } else {
    url.searchParams.delete('path');
  }
  url.searchParams.delete('lesson');
  url.searchParams.delete('module');
  url.searchParams.delete('token');
  return url.toString();
}

/**
 * Normalizes and validates the array returned by `GET /api/v1/learning-paths`.
 * Never fabricates fallback curriculum records when the backend returns empty data.
 */
export function normalizeLearningPathsResponse(payload: unknown): LearningPath[] {
  const rawList = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { paths?: unknown }).paths)
      ? ((payload as { paths: unknown[] }).paths)
      : [];

  return rawList
    .filter((item): item is LearningPath => {
      if (!item || typeof item !== 'object') return false;
      const candidate = item as Partial<LearningPath>;
      return (
        typeof candidate.id === 'string' &&
        candidate.id.trim().length > 0 &&
        typeof candidate.slug === 'string' &&
        candidate.slug.trim().length > 0 &&
        typeof candidate.title === 'string' &&
        candidate.title.trim().length > 0
      );
    })
    .map((item) => ({
      ...item,
      orderIndex: typeof item.orderIndex === 'number' && Number.isFinite(item.orderIndex) ? item.orderIndex : 0,
      modulesCount:
        typeof item.modulesCount === 'number' && Number.isFinite(item.modulesCount)
          ? item.modulesCount
          : undefined,
      lessonsCount:
        typeof item.lessonsCount === 'number' && Number.isFinite(item.lessonsCount)
          ? item.lessonsCount
          : undefined,
    }))
    .sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
}

export function isNotFoundError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof ApiError) {
    return err.status === 404 || err.code === 'NOT_FOUND';
  }
  if (typeof err === 'object') {
    const candidate = err as { status?: unknown; code?: unknown };
    return candidate.status === 404 || candidate.code === 'NOT_FOUND';
  }
  return false;
}

export function extractErrorMessage(err: unknown, fallback = 'Gagal memuat data jalur belajar.'): string {
  if (err instanceof ApiError && err.message.trim().length > 0) {
    return err.message.trim();
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message.trim();
  }
  return fallback;
}

/**
 * Resolves the UI state of LearningPathsView with strict separation between:
 * - `loading`: data is currently being fetched
 * - `error`: network / 5xx / non-404 API failure (never disguised as Not Found)
 * - `empty`: API succeeded (`200`) with 0 published paths in PostgreSQL (no fake fallback)
 * - `not-found`: an explicit `?path=<slug>` was requested and does not exist (404)
 * - `ready`: live PostgreSQL curriculum loaded and ready to render
 */
export function resolveLearningPathsViewState(input: {
  loading: boolean;
  requestedSlug?: string;
  paths: LearningPath[];
  listError: unknown;
  detailData: LearningPathDetailPayload | null;
  detailError: unknown;
}): LearningPathsViewResolution {
  const { loading, requestedSlug, paths, listError, detailData, detailError } = input;
  const cleanRequestedSlug = requestedSlug?.trim() || undefined;

  if (loading) {
    return { kind: 'loading' };
  }

  // Non-404 list API failure -> distinct error state
  if (listError && !isNotFoundError(listError)) {
    const status = listError instanceof ApiError ? listError.status : undefined;
    const code = listError instanceof ApiError ? listError.code : undefined;
    return {
      kind: 'error',
      message: extractErrorMessage(
        listError,
        'Gagal memuat daftar jalur belajar dari server. Silakan coba lagi.'
      ),
      status,
      code,
    };
  }

  // Detail mode with explicit requested slug
  if (cleanRequestedSlug) {
    if (detailError) {
      if (isNotFoundError(detailError)) {
        return { kind: 'not-found', requestedSlug: cleanRequestedSlug };
      }
      const status = detailError instanceof ApiError ? detailError.status : undefined;
      const code = detailError instanceof ApiError ? detailError.code : undefined;
      return {
        kind: 'error',
        message: extractErrorMessage(
          detailError,
          'Terjadi gangguan saat memuat detail jalur belajar.'
        ),
        status,
        code,
      };
    }

    if (!detailData || !detailData.path) {
      return { kind: 'not-found', requestedSlug: cleanRequestedSlug };
    }

    const mergedPaths = paths.length > 0 ? paths : [detailData.path];
    return {
      kind: 'ready',
      mode: 'detail',
      paths: mergedPaths,
      activePath: detailData.path,
      modules: detailData.modules || [],
    };
  }

  // List mode (`?view=learning-paths` without `?path=`)
  if (paths.length === 0) {
    return { kind: 'empty' };
  }

  if (detailError && !isNotFoundError(detailError)) {
    const status = detailError instanceof ApiError ? detailError.status : undefined;
    const code = detailError instanceof ApiError ? detailError.code : undefined;
    return {
      kind: 'error',
      message: extractErrorMessage(
        detailError,
        'Daftar jalur belajar tersedia, tetapi gagal memuat detail modul.'
      ),
      status,
      code,
    };
  }

  const activePath = detailData?.path || paths[0];
  return {
    kind: 'ready',
    mode: 'list',
    paths,
    activePath,
    modules: detailData?.modules || [],
  };
}
