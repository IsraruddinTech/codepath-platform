import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HOMEPAGE_TRACKS,
  HERO_RARA_GREETINGS,
  HOMEPAGE_FAQS,
  RARA_COZY_ACTIONS,
  RARA_COZY_MODES,
  RARA_CUSTOMIZE_OPTIONS,
  RARA_REST_STOP_INITIAL_DIALOG,
  getNextCozyActionId,
  getNextHeroGreetingIndex,
  mergeLivePathsWithTracks,
  togglePreviewAccessory,
} from './homepage-data.ts';
import type { LearningPath } from '../../types/index.ts';

describe('CodePath homepage-data pure logic & copy hygiene', () => {
  it('getNextHeroGreetingIndex cycles smoothly across all Hero Rara greetings', () => {
    assert.ok(HERO_RARA_GREETINGS.length >= 3);
    assert.equal(getNextHeroGreetingIndex(0), 1);
    assert.equal(
      getNextHeroGreetingIndex(HERO_RARA_GREETINGS.length - 1),
      0
    );
    assert.equal(getNextHeroGreetingIndex(-5), 1);
  });

  it('DEFAULT_HOMEPAGE_TRACKS contains 4 clean language cards with zero code snippets and zero Rara repetition', () => {
    assert.equal(DEFAULT_HOMEPAGE_TRACKS.length, 4);
    assert.deepEqual(
      DEFAULT_HOMEPAGE_TRACKS.map((t) => t.name),
      ['JavaScript', 'HTML', 'CSS', 'Python']
    );

    for (const track of DEFAULT_HOMEPAGE_TRACKS) {
      assert.equal('sampleCode' in track, false);
      assert.equal('sampleOutput' in track, false);
      assert.equal('raraExpression' in track, false);
      assert.ok(track.tagline.length > 0);
    }
  });

  it('mergeLivePathsWithTracks normalizes live level while keeping concise homepage copy', () => {
    const liveMock: LearningPath[] = [
      {
        id: 'p-1',
        slug: 'python-dasar',
        title: 'Python Dasar',
        description: 'Deskripsi teknis panjang berbasis terminal.',
        language: 'Python',
        level: 'Pemula (Beginner)',
        status: 'PUBLISHED',
        orderIndex: 4,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'p-2',
        slug: 'modern-css',
        title: 'Modern CSS',
        description: 'Deskripsi teknis CSS panjang.',
        language: 'CSS',
        level: 'Pemula hingga Menengah',
        status: 'PUBLISHED',
        orderIndex: 3,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const merged = mergeLivePathsWithTracks(liveMock);
    assert.equal(merged.length, 4);
    assert.equal(merged[3].description, DEFAULT_HOMEPAGE_TRACKS[3].description);
    assert.equal(merged[3].difficulty, 'Pemula');
    assert.equal(merged[2].difficulty, 'Pemula–Menengah');
    assert.equal(merged[0].name, 'JavaScript');
  });

  it('provides Rara Rest Stop initial greeting and 3 distinct natural interactions', () => {
    assert.equal(
      RARA_REST_STOP_INITIAL_DIALOG,
      'Hai! Mau ngobrol sebentar? Aku punya cerita, nih.'
    );
    assert.deepEqual(RARA_COZY_ACTIONS, ['sapa', 'ngobrol', 'istirahat']);
    assert.equal(RARA_COZY_MODES.sapa.label, 'Sapa Rara');
    assert.equal(RARA_COZY_MODES.sapa.expression, 'greeting');
    assert.equal(RARA_COZY_MODES.sapa.animation, 'wave');
    assert.equal(RARA_COZY_MODES.ngobrol.label, 'Ajak ngobrol');
    assert.equal(RARA_COZY_MODES.ngobrol.expression, 'happy');
    assert.equal(RARA_COZY_MODES.ngobrol.animation, 'tilt');
    assert.equal(RARA_COZY_MODES.istirahat.label, 'Istirahat dulu');
    assert.equal(RARA_COZY_MODES.istirahat.expression, 'sleepy');
    assert.equal(RARA_COZY_MODES.istirahat.animation, 'breathing');

    const dialogs = new Set([
      RARA_REST_STOP_INITIAL_DIALOG,
      RARA_COZY_MODES.sapa.dialog,
      RARA_COZY_MODES.ngobrol.dialog,
      RARA_COZY_MODES.istirahat.dialog,
    ]);
    assert.equal(dialogs.size, 4);

    assert.equal(getNextCozyActionId(null), 'sapa');
    assert.equal(getNextCozyActionId('sapa'), 'ngobrol');
    assert.equal(getNextCozyActionId('istirahat'), 'sapa');
  });

  it('avoids repetitive AI buzzwords across homepage copy arrays', () => {
    const allCopy = [
      ...HERO_RARA_GREETINGS,
      RARA_REST_STOP_INITIAL_DIALOG,
      ...DEFAULT_HOMEPAGE_TRACKS.flatMap((t) => [t.tagline, t.description]),
      ...Object.values(RARA_COZY_MODES).map((m) => m.dialog),
      ...HOMEPAGE_FAQS.flatMap((f) => [f.question, f.answer]),
    ].join(' ');

    for (const banned of ['perjalanan', 'bertumbuh', 'menyenangkan', 'pengalaman']) {
      assert.equal(
        new RegExp(banned, 'i').test(allCopy),
        false,
        `Copy should avoid repetitive AI cliché: ${banned}`
      );
    }
  });

  it('togglePreviewAccessory adds and removes accessories purely without side effects', () => {
    const initial = ['hat_explorer'];
    const added = togglePreviewAccessory(initial, 'glasses_dev');
    assert.deepEqual(added, ['hat_explorer', 'glasses_dev']);
    assert.deepEqual(initial, ['hat_explorer']);

    const removed = togglePreviewAccessory(added, 'hat_explorer');
    assert.deepEqual(removed, ['glasses_dev']);
  });

  it('provides 4 Treasure Island customization accessories and 4 concise FAQs', () => {
    assert.equal(RARA_CUSTOMIZE_OPTIONS.length, 4);
    assert.equal(HOMEPAGE_FAQS.length, 4);
  });
});
