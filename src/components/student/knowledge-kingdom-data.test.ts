import test from 'node:test';
import assert from 'node:assert/strict';
import type { Lesson, LessonProgress } from '../../types';
import {
  KINGDOM_REGION_ORDER,
  KINGDOM_REGIONS,
  buildExplorerCollection,
  buildRegionCheckpoints,
  buildSmoothTrailSvgPath,
  buildTrailBezierSegments,
  clampKingdomPan,
  computeClearRaraCoords,
  computeKingdomCamera,
  computeLearningMilestones,
  computePathProgressSummary,
  computeRaraTrailTarget,
  evaluateRegionTrailAtProgress,
  getRaraKingdomMessage,
  resolveKingdomRegionKey,
  sampleRegionTrailPoint,
} from './knowledge-kingdom-data.ts';
import type { ModuleWithLessons } from './learning-camp-utils.ts';

function makeLesson(id: string, moduleId: string, orderIndex: number, title: string): Lesson {
  return {
    id,
    moduleId,
    title,
    slug: id,
    summary: `Ringkasan ${title}`,
    objectives: [],
    estimatedMinutes: 10,
    orderIndex,
    status: 'PUBLISHED',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function makeModules(count = 4): ModuleWithLessons[] {
  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    const modId = `mod-${num}`;
    return {
      id: modId,
      learningPathId: 'lp-1',
      title: `Modul ${num} — Bab ${num}`,
      description: `Deskripsi modul ${num}`,
      orderIndex: num,
      status: 'PUBLISHED',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      lessons: [
        makeLesson(`les-${num}-1`, modId, 1, `Materi ${num}.1`),
        makeLesson(`les-${num}-2`, modId, 2, `Materi ${num}.2`),
      ],
    };
  });
}

test('4 regions match programming languages strictly while locking Rara character identity', () => {
  assert.deepEqual(KINGDOM_REGION_ORDER, ['javascript', 'html', 'css', 'python']);
  assert.equal(KINGDOM_REGIONS.javascript.regionName, 'Ember Valley');
  assert.equal(KINGDOM_REGIONS.javascript.languageName, 'JavaScript');
  assert.equal(KINGDOM_REGIONS.html.regionName, 'Structure Kingdom');
  assert.equal(KINGDOM_REGIONS.html.languageName, 'HTML');
  assert.equal(KINGDOM_REGIONS.css.regionName, 'Colorful Garden');
  assert.equal(KINGDOM_REGIONS.css.languageName, 'CSS');
  assert.equal(KINGDOM_REGIONS.python.regionName, 'Logic Forest');
  assert.equal(KINGDOM_REGIONS.python.languageName, 'Python');

  assert.equal(resolveKingdomRegionKey('Python', 'python-dasar'), 'python');
  assert.equal(resolveKingdomRegionKey('CSS', 'modern-css'), 'css');
  assert.equal(resolveKingdomRegionKey('HTML', 'html-fundamentals'), 'html');
  assert.equal(resolveKingdomRegionKey('JavaScript', 'javascript-untuk-pemula'), 'javascript');

  for (const key of KINGDOM_REGION_ORDER) {
    const reg = KINGDOM_REGIONS[key];
    assert.equal('raraCostume' in reg, false);
    assert.equal('raraOutfit' in reg, false);
  }
});

test('buildRegionCheckpoints maps every real module in strict order with honest progress states', () => {
  const unordered = [makeModules(3)[2], makeModules(3)[0], makeModules(3)[1]];
  const progressMap: Record<string, LessonProgress['status']> = {
    'les-1-1': 'COMPLETED',
    'les-1-2': 'COMPLETED',
    'les-2-1': 'IN_PROGRESS',
  };

  // Guest / unavailable progress always yields NOT_STARTED with zero fake locks
  const guestCps = buildRegionCheckpoints('javascript', unordered, progressMap, false);
  assert.equal(guestCps.length, 3);
  assert.deepEqual(
    guestCps.map((c) => c.module.id),
    ['mod-1', 'mod-2', 'mod-3']
  );
  assert.ok(guestCps.every((c) => c.status === 'NOT_STARTED'));

  // Authenticated & loaded progress reflects exact COMPLETED / IN_PROGRESS / NOT_STARTED
  const authCps = buildRegionCheckpoints('javascript', unordered, progressMap, true);
  assert.equal(authCps[0].status, 'COMPLETED');
  assert.equal(authCps[1].status, 'IN_PROGRESS');
  assert.equal(authCps[2].status, 'NOT_STARTED');

  // Checkpoints lie cleanly inside viewBox bounds
  for (const cp of authCps) {
    assert.ok(cp.point.x > 50 && cp.point.x < 1350);
    assert.ok(cp.point.y > 50 && cp.point.y < 780);
  }
});

test('computeKingdomCamera supports overview zoom out, region zoom, checkpoint focus, and bounded clamping', () => {
  const overview = computeKingdomCamera({
    mode: 'overview',
    regionKey: 'javascript',
  });
  assert.equal(overview.scale, 1);
  assert.equal(overview.xPercent, 0);
  assert.equal(overview.yPercent, 0);

  const valleyFocus = computeKingdomCamera({
    mode: 'region',
    regionKey: 'javascript',
    isCompactViewport: false,
  });
  assert.ok(valleyFocus.scale > 1.3);
  // Ember Valley is bottom-left, so camera translates right (+X) and up (-Y)
  assert.ok(valleyFocus.xPercent > 0);
  assert.ok(valleyFocus.yPercent < 0);

  const gardenFocus = computeKingdomCamera({
    mode: 'region',
    regionKey: 'css',
    isCompactViewport: false,
  });
  // Colorful Garden is top-right, so camera translates left (-X) and down (+Y)
  assert.ok(gardenFocus.xPercent < 0);
  assert.ok(gardenFocus.yPercent > 0);

  const extremePan = clampKingdomPan({ x: 999, y: -999 }, 1.6);
  assert.ok(extremePan.x <= 25 && extremePan.x > 0);
  assert.ok(extremePan.y >= -25 && extremePan.y < 0);

  const trailStart = sampleRegionTrailPoint('python', 0);
  const trailEnd = sampleRegionTrailPoint('python', 1);
  assert.notDeepEqual(trailStart, trailEnd);
});

test('getRaraKingdomMessage speaks truthful Indonesian across events and never invents progress', () => {
  const region = KINGDOM_REGIONS.javascript;

  const guestOverview = getRaraKingdomMessage({
    region,
    cameraMode: 'overview',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    event: 'overview',
  });
  assert.equal(guestOverview.message, 'Hai! Mau menjelajah wilayah mana hari ini?');

  const zeroProgress = getRaraKingdomMessage({
    region,
    cameraMode: 'overview',
    isAuthenticated: true,
    progressLoaded: true,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    event: 'overview',
  });
  assert.equal(zeroProgress.message, 'Tidak perlu buru-buru. Kita mulai dari awal saja.');

  const selectRegion = getRaraKingdomMessage({
    region: KINGDOM_REGIONS.html,
    cameraMode: 'region',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 10,
    event: 'select_region',
  });
  assert.match(selectRegion.message, /Wah, kita sudah sampai di wilayah baru!/);

  const openCp = getRaraKingdomMessage({
    region,
    cameraMode: 'checkpoint',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    selectedModuleTitle: 'Modul 1 — Pengenalan JavaScript',
    event: 'open_checkpoint',
  });
  assert.match(openCp.message, /Sepertinya ada sesuatu yang menarik di sini/);

  const openMod = getRaraKingdomMessage({
    region,
    cameraMode: 'checkpoint',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 0,
    inProgressCount: 0,
    totalCount: 11,
    selectedModuleTitle: 'Modul 1 — Pengenalan JavaScript',
    event: 'open_module',
  });
  assert.match(openMod.message, /Yuk, kita buka bab ini/);

  const continueLearn = getRaraKingdomMessage({
    region,
    cameraMode: 'region',
    isAuthenticated: true,
    progressLoaded: true,
    completedCount: 1,
    inProgressCount: 1,
    totalCount: 11,
    continueLessonTitle: 'Variabel dan Tipe Data',
    event: 'continue_learning',
  });
  assert.match(continueLearn.message, /Siap\? Kita lanjut dari sini, ya/);

  const guestNote = getRaraKingdomMessage({
    region,
    cameraMode: 'region',
    isAuthenticated: false,
    progressLoaded: false,
    completedCount: 5, // must be ignored if unauthenticated!
    inProgressCount: 0,
    totalCount: 11,
    event: 'note',
  });
  assert.doesNotMatch(guestNote.message, /materi lagi selesai/);

  const realCompleted = getRaraKingdomMessage({
    region,
    cameraMode: 'region',
    isAuthenticated: true,
    progressLoaded: true,
    completedCount: 1,
    inProgressCount: 0,
    totalCount: 11,
    event: 'note',
  });
  assert.match(realCompleted.message, /Yeay! Satu materi lagi selesai!/);
});

test('buildExplorerCollection renders 4 honest collection seals and never fabricates unlocks', () => {
  const modules = makeModules(2);
  const emptySummary = computePathProgressSummary(modules, []);
  const guestMilestones = computeLearningMilestones({
    isAuthenticated: false,
    progressLoaded: false,
    summary: emptySummary,
    stationName: 'Ember Valley',
  });
  const guestSeals = buildExplorerCollection(guestMilestones, false);
  assert.deepEqual(
    guestSeals.map((s) => s.title),
    ['First Discovery', 'First Chapter Completed', 'Five Lessons Completed', 'Region Mastered']
  );
  assert.ok(guestSeals.every((s) => !s.unlocked));

  const realSummary = computePathProgressSummary(modules, [
    { id: 'p1', userId: 'u1', lessonId: 'les-1-1', status: 'COMPLETED', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 'p2', userId: 'u1', lessonId: 'les-1-2', status: 'COMPLETED', updatedAt: '2026-01-02T00:00:00Z' },
  ]);
  const realMilestones = computeLearningMilestones({
    isAuthenticated: true,
    progressLoaded: true,
    summary: realSummary,
    stationName: 'Ember Valley',
  });
  const realSeals = buildExplorerCollection(realMilestones, true);
  assert.equal(realSeals.find((s) => s.id === 'first_lesson')?.unlocked, true);
  assert.equal(realSeals.find((s) => s.id === 'first_module')?.unlocked, true);
  assert.equal(realSeals.find((s) => s.id === 'five_lessons')?.unlocked, false);
});

test('shared Bezier trail engine aligns SVG path, checkpoints, and Rara path tracking across all 4 regions', () => {
  for (const key of KINGDOM_REGION_ORDER) {
    const reg = KINGDOM_REGIONS[key];
    const segs = buildTrailBezierSegments(reg.trailSamples);
    const svgPath = buildSmoothTrailSvgPath(reg.trailSamples);
    assert.ok(segs.length >= 2);
    assert.ok(svgPath.startsWith(`M ${reg.trailSamples[0].x} ${reg.trailSamples[0].y}`));

    const cps = buildRegionCheckpoints(key, makeModules(10), {}, false);
    for (const cp of cps) {
      const evaluated = evaluateRegionTrailAtProgress(key, cp.trailFraction);
      assert.equal(cp.point.x, evaluated.point.x);
      assert.equal(cp.point.y, evaluated.point.y);
    }

    // Forward selection (02 -> 06) and backward selection (06 -> 03) follow strictly ordered trailT
    const raraAt02 = computeRaraTrailTarget({
      regionKey: key,
      cameraMode: 'checkpoint',
      checkpoints: cps,
      selectedCheckpointId: cps[1].module.id,
    });
    const raraAt06 = computeRaraTrailTarget({
      regionKey: key,
      cameraMode: 'checkpoint',
      checkpoints: cps,
      selectedCheckpointId: cps[5].module.id,
    });
    const raraBackTo03 = computeRaraTrailTarget({
      regionKey: key,
      cameraMode: 'checkpoint',
      checkpoints: cps,
      selectedCheckpointId: cps[2].module.id,
    });

    assert.ok(raraAt06.trailT > raraAt02.trailT, `Forward tracking invalid for ${key}`);
    assert.ok(raraBackTo03.trailT < raraAt06.trailT, `Backward tracking invalid for ${key}`);

    // Rara stays directly atop/beside the curve (~6 SVG units vertical offset) and clears the active pin (~34+ units away)
    const curvePt = evaluateRegionTrailAtProgress(key, raraAt06.trailT).point;
    const distFromCurve = Math.hypot(raraAt06.point.x - curvePt.x, raraAt06.point.y - curvePt.y);
    const distFromPin = Math.hypot(
      raraAt06.point.x - cps[5].point.x,
      raraAt06.point.y - cps[5].point.y
    );
    assert.ok(distFromCurve <= 8, `Rara too far from curve in ${key}: ${distFromCurve}`);
    assert.ok(distFromPin >= 30 && distFromPin <= 60, `Rara spacing from checkpoint in ${key}: ${distFromPin}`);
  }
});

test('computeClearRaraCoords places Rara close to the active trail across all 4 regions', () => {
  const signposts = KINGDOM_REGION_ORDER.map((k) => KINGDOM_REGIONS[k].signpostCoords);
  for (const key of KINGDOM_REGION_ORDER) {
    const cps = buildRegionCheckpoints(key, makeModules(10), {}, false);
    const cpPoints = cps.map((c) => c.point);
    const rara = computeClearRaraCoords({
      cameraMode: 'region',
      regionKey: key,
      targetPoint: cpPoints[0],
      checkpointPoints: cpPoints,
      signpostPoints: signposts,
    });
    assert.ok(rara.x >= 70 && rara.x <= 1330);
    assert.ok(rara.y >= 90 && rara.y <= 790);
    for (const pt of cpPoints) {
      assert.ok(
        Math.hypot(rara.x - pt.x, rara.y - pt.y) >= 30,
        `Rara overlaps checkpoint in ${key}`
      );
    }
  }
});

test('KnowledgeKingdomMap enforces compact centered width, exact 1400:820 aspect ratio, and non-trapping page scroll', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const mapSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/student/KnowledgeKingdomMap.tsx'),
    'utf8'
  );
  const artworkSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/student/KnowledgeKingdomArtwork.tsx'),
    'utf8'
  );
  const viewSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/student/LearningPathsView.tsx'),
    'utf8'
  );

  // Priority 1: Compact centered desktop container (max-w-[960px]), tablet 94%, mobile padding 12-16px
  assert.match(mapSource, /w-full md:w-\[94%\] lg:w-full max-w-\[960px\] mx-auto px-3 sm:px-4/);
  assert.doesNotMatch(mapSource, /max-w-7xl/);

  // Priority 2 & 3: Exact 1400:820 aspect ratio on tablet/desktop without distorting min-h or scroll-trapping overscroll-contain
  assert.match(mapSource, /md:aspect-\[1400\/820\]/);
  assert.doesNotMatch(mapSource, /lg:min-h-\[550px\]/);
  assert.doesNotMatch(mapSource, /md:min-h-\[430px\]/);
  assert.doesNotMatch(mapSource, /overscroll-contain/);
  assert.match(mapSource, /overscroll-auto/);
  assert.match(mapSource, /overflow-x-auto overflow-y-hidden/);

  // Priority 4: SVG viewBox & preserveAspectRatio locked, all interactive controls preserved
  assert.match(artworkSource, /viewBox=\{`0 0 \$\{KINGDOM_VIEWBOX\.width\} \$\{KINGDOM_VIEWBOX\.height\}`\}/);
  assert.match(artworkSource, /preserveAspectRatio="xMidYMid meet"/);
  for (const testId of [
    'map-zoom-in-btn',
    'map-zoom-out-btn',
    'camera-reset-btn',
    'camera-overview-btn',
    'map-rara-guide',
    'map-rara-bubble',
    'kingdom-region-info-bar',
    'compact-region-switcher',
  ]) {
    assert.ok(mapSource.includes(testId), `Missing preserved interactive control: ${testId}`);
  }

  // Priority 6: Below-map LearningPathsView sections remain intact & reachable without scroll-blocking overflow-hidden
  assert.match(viewSource, /overflow-x-clip/);
  assert.match(viewSource, /data-testid="learning-paths-directory"/);
  assert.match(viewSource, /royal-chronicle-section/);
});

