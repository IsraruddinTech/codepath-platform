import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldPlayGardenIntro, getIntroPhase, INTRO_STORAGE_KEY } from './intro-utils';

test('INTRO_STORAGE_KEY is properly defined', () => {
  assert.equal(typeof INTRO_STORAGE_KEY, 'string');
  assert.ok(INTRO_STORAGE_KEY.length > 0);
});

test('shouldPlayGardenIntro returns true on fresh session with standard motion', () => {
  const result = shouldPlayGardenIntro({
    storedValue: null,
    prefersReducedMotion: false,
    forceParam: false,
  });
  assert.equal(result, true);
});

test('shouldPlayGardenIntro returns false if already seen in current session', () => {
  const resultTrueVal = shouldPlayGardenIntro({
    storedValue: 'true',
    prefersReducedMotion: false,
    forceParam: false,
  });
  assert.equal(resultTrueVal, false);

  const resultOneVal = shouldPlayGardenIntro({
    storedValue: '1',
    prefersReducedMotion: false,
    forceParam: false,
  });
  assert.equal(resultOneVal, false);
});

test('shouldPlayGardenIntro respects prefers-reduced-motion', () => {
  const result = shouldPlayGardenIntro({
    storedValue: null,
    prefersReducedMotion: true,
    forceParam: false,
  });
  assert.equal(result, false);
});

test('shouldPlayGardenIntro allows forceParam override even if previously seen', () => {
  const result = shouldPlayGardenIntro({
    storedValue: 'true',
    prefersReducedMotion: false,
    forceParam: true,
  });
  assert.equal(result, true);
});

test('getIntroPhase transitions accurately across elapsed time', () => {
  assert.equal(getIntroPhase(0), 'closed');
  assert.equal(getIntroPhase(150), 'closed');
  assert.equal(getIntroPhase(250), 'greet');
  assert.equal(getIntroPhase(500), 'greet');
  assert.equal(getIntroPhase(770), 'greet');
  assert.equal(getIntroPhase(800), 'parting');
  assert.equal(getIntroPhase(1200), 'parting');
  assert.equal(getIntroPhase(1350), 'finished');
  assert.equal(getIntroPhase(2000), 'finished');
});
