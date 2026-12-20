import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createExpressApp } from '../../backend/app';
import { createApiRouter } from '../../backend/api';
import { createJsonRepositoryBundle } from '../../backend/repositories/json';
import { Database } from '../../backend/db';
import { ApiError } from '../../lib/api-client';
import type { LearningPath, Lesson, Module } from '../../types';
import {
  buildLearningPathsUrl,
  normalizeLearningPathsResponse,
  parseLearningPathsRouteFromSearch,
  resolveLearningPathsViewState,
  type LearningPathDetailPayload,
} from './learning-paths-routing';

const SAMPLE_PATHS: LearningPath[] = [
  {
    id: 'lp-js-intro',
    title: 'JavaScript untuk Pemula',
    slug: 'javascript-untuk-pemula',
    description: 'Pelajari dasar JavaScript secara interaktif.',
    language: 'JavaScript',
    level: 'Pemula (Beginner)',
    orderIndex: 1,
    status: 'PUBLISHED',
    modulesCount: 10,
    lessonsCount: 11,
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
  {
    id: 'lp-html-intro',
    title: 'HTML Fundamentals',
    slug: 'html-fundamentals',
    description: 'Membangun kerangka halaman web semantik.',
    language: 'HTML',
    level: 'Pemula (Beginner)',
    orderIndex: 2,
    status: 'PUBLISHED',
    modulesCount: 10,
    lessonsCount: 10,
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
  {
    id: 'lp-css-intro',
    title: 'Modern CSS',
    slug: 'modern-css',
    description: 'Tata letak modern dengan Flexbox dan Grid.',
    language: 'CSS',
    level: 'Pemula hingga Menengah',
    orderIndex: 3,
    status: 'PUBLISHED',
    modulesCount: 10,
    lessonsCount: 10,
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
  {
    id: 'lp-python-intro',
    title: 'Python Dasar',
    slug: 'python-dasar',
    description: 'Dasar pemrograman Python langkah demi langkah.',
    language: 'Python',
    level: 'Pemula (Beginner)',
    orderIndex: 4,
    status: 'PUBLISHED',
    modulesCount: 10,
    lessonsCount: 10,
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
];

function makeDetail(path: LearningPath): LearningPathDetailPayload {
  const sampleLesson: Lesson = {
    id: `les-${path.id}-1`,
    moduleId: `mod-${path.id}-1`,
    title: `Pengenalan ${path.language}`,
    slug: `pengenalan-${path.slug}`,
    summary: 'Materi pembuka.',
    objectives: [],
    estimatedMinutes: 10,
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  };
  const sampleModule: Module & { lessons: Lesson[] } = {
    id: `mod-${path.id}-1`,
    learningPathId: path.id,
    title: `Modul 1 ${path.language}`,
    description: 'Bab pertama.',
    orderIndex: 1,
    status: 'PUBLISHED',
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
    lessons: [sampleLesson],
  };
  return {
    path,
    modules: [sampleModule],
  };
}

async function startTempServer(app: ReturnType<typeof createExpressApp>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

test('1. ?view=learning-paths parses as list mode (not detail) and refresh preserves route cleanly', () => {
  const listRoute = parseLearningPathsRouteFromSearch('?view=learning-paths');
  assert.deepEqual(listRoute, {
    isLearningPathsRoute: true,
    mode: 'list',
    slug: undefined,
  });

  // Refreshing ?view=learning-paths&path=python-dasar stays in detail mode with exact slug
  const detailRoute = parseLearningPathsRouteFromSearch('?view=learning-paths&path=python-dasar');
  assert.deepEqual(detailRoute, {
    isLearningPathsRoute: true,
    mode: 'detail',
    slug: 'python-dasar',
  });

  // Back/Forward URL builder cleanly adds/removes ?path= and strips stale lesson/module/token params
  const toDetail = buildLearningPathsUrl(
    'https://codepath-platform-five.vercel.app/?view=lesson&lesson=les-1-1&token=abc',
    'modern-css'
  );
  assert.equal(
    toDetail,
    'https://codepath-platform-five.vercel.app/?view=learning-paths&path=modern-css'
  );

  const backToList = buildLearningPathsUrl(toDetail, undefined);
  assert.equal(backToList, 'https://codepath-platform-five.vercel.app/?view=learning-paths');
});

test('2-5. Live /api/v1/learning-paths returns all 4 published paths and detail routes resolve for every slug', async () => {
  const db = new Database();
  const repos = createJsonRepositoryBundle(() => db);
  const apiRouter = createApiRouter({ getRepositories: () => repos });
  const app = createExpressApp({
    apiRouter,
    getDriver: () => 'json',
  });

  const srv = await startTempServer(app);
  try {
    const listRes = await fetch(`${srv.baseUrl}/api/v1/learning-paths`);
    assert.equal(listRes.status, 200);
    const listPayload = await listRes.json();
    const paths = normalizeLearningPathsResponse(listPayload);

    assert.equal(paths.length, 4, 'API must return all 4 published learning paths');
    assert.deepEqual(
      paths.map((p) => p.slug),
      ['javascript-untuk-pemula', 'html-fundamentals', 'modern-css', 'python-dasar']
    );

    for (const p of paths) {
      assert.equal(p.status, 'PUBLISHED');
      assert.ok(p.title.length > 0);
      assert.ok(p.description.length > 0);
      assert.ok(typeof p.modulesCount === 'number' && p.modulesCount > 0);

      // Navigating to detail for each path must succeed with HTTP 200 and modules
      const detailRes = await fetch(`${srv.baseUrl}/api/v1/learning-paths/${encodeURIComponent(p.slug)}`);
      assert.equal(detailRes.status, 200);
      const detailPayload = (await detailRes.json()) as LearningPathDetailPayload;
      assert.equal(detailPayload.path.slug, p.slug);
      assert.ok(Array.isArray(detailPayload.modules) && detailPayload.modules.length > 0);

      const resolvedDetail = resolveLearningPathsViewState({
        loading: false,
        requestedSlug: p.slug,
        paths,
        listError: null,
        detailData: detailPayload,
        detailError: null,
      });
      assert.equal(resolvedDetail.kind, 'ready');
      if (resolvedDetail.kind === 'ready') {
        assert.equal(resolvedDetail.mode, 'detail');
        assert.equal(resolvedDetail.activePath.slug, p.slug);
        assert.equal(resolvedDetail.paths.length, 4);
      }
    }

    // List mode (?view=learning-paths without ?path=) shows all 4 cards and never Not Found
    const firstDetailRes = await fetch(
      `${srv.baseUrl}/api/v1/learning-paths/${encodeURIComponent(paths[0].slug)}`
    );
    const firstDetail = (await firstDetailRes.json()) as LearningPathDetailPayload;
    const resolvedList = resolveLearningPathsViewState({
      loading: false,
      requestedSlug: undefined,
      paths,
      listError: null,
      detailData: firstDetail,
      detailError: null,
    });
    assert.equal(resolvedList.kind, 'ready');
    if (resolvedList.kind === 'ready') {
      assert.equal(resolvedList.mode, 'list');
      assert.equal(resolvedList.paths.length, 4);
      assert.equal(resolvedList.activePath.slug, 'javascript-untuk-pemula');
    }

    // Invalid slug still returns real 404 NOT_FOUND
    const invalidRes = await fetch(`${srv.baseUrl}/api/v1/learning-paths/slug-tidak-valid-xyz`);
    assert.equal(invalidRes.status, 404);
    const invalidBody = (await invalidRes.json()) as { code?: string };
    assert.equal(invalidBody.code, 'NOT_FOUND');
  } finally {
    await srv.close();
  }
});

test('6-8. Loading, empty catalog (200 []), API error (503/network), and invalid slug (404) states are strictly separated', () => {
  // Loading state
  const loadingState = resolveLearningPathsViewState({
    loading: true,
    requestedSlug: undefined,
    paths: [],
    listError: null,
    detailData: null,
    detailError: null,
  });
  assert.equal(loadingState.kind, 'loading');

  // Empty catalog (API returned 200 { paths: [] } on ?view=learning-paths) -> empty, NOT not-found
  const emptyState = resolveLearningPathsViewState({
    loading: false,
    requestedSlug: undefined,
    paths: [],
    listError: null,
    detailData: null,
    detailError: null,
  });
  assert.equal(emptyState.kind, 'empty');

  // Server/network error (503 DATABASE_UNAVAILABLE) -> error, NOT not-found
  const serverErrState = resolveLearningPathsViewState({
    loading: false,
    requestedSlug: undefined,
    paths: [],
    listError: new ApiError('Layanan database sementara tidak tersedia.', 503, 'DATABASE_UNAVAILABLE'),
    detailData: null,
    detailError: null,
  });
  assert.equal(serverErrState.kind, 'error');
  if (serverErrState.kind === 'error') {
    assert.equal(serverErrState.status, 503);
    assert.equal(serverErrState.code, 'DATABASE_UNAVAILABLE');
  }

  // Detail API server error on valid slug -> error, NOT not-found
  const detailErrState = resolveLearningPathsViewState({
    loading: false,
    requestedSlug: 'javascript-untuk-pemula',
    paths: SAMPLE_PATHS,
    listError: null,
    detailData: null,
    detailError: new ApiError('Server tidak dapat dijangkau.', 0, 'NETWORK_ERROR'),
  });
  assert.equal(detailErrState.kind, 'error');

  // Explicit invalid slug returning 404 -> true not-found
  const notFoundState = resolveLearningPathsViewState({
    loading: false,
    requestedSlug: 'jalur-palsu-404',
    paths: SAMPLE_PATHS,
    listError: null,
    detailData: null,
    detailError: new ApiError('Jalur pembelajaran tidak ditemukan.', 404, 'NOT_FOUND'),
  });
  assert.deepEqual(notFoundState, {
    kind: 'not-found',
    requestedSlug: 'jalur-palsu-404',
  });

  // Ready state with unordered payload still sorts cleanly by orderIndex
  const normalized = normalizeLearningPathsResponse({
    paths: [SAMPLE_PATHS[3], SAMPLE_PATHS[1], SAMPLE_PATHS[0], SAMPLE_PATHS[2]],
  });
  assert.deepEqual(
    normalized.map((p) => p.slug),
    ['javascript-untuk-pemula', 'html-fundamentals', 'modern-css', 'python-dasar']
  );
  const ready = resolveLearningPathsViewState({
    loading: false,
    requestedSlug: undefined,
    paths: normalized,
    listError: null,
    detailData: makeDetail(normalized[0]),
    detailError: null,
  });
  assert.equal(ready.kind, 'ready');
});
