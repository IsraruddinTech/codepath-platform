import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOADING_ASSET_PATH,
  LOADING_BG_COLOR,
  LOADING_FADE_OUT_MS,
  LOADING_MESSAGES,
  LOADING_REDUCED_MOTION_FADE_OUT_MS,
  getFadeOutDurationMs,
  getLoadingMessage,
  getNextLoadingMessageIndex,
  shouldShowInitialLoading,
} from './loading-screen-logic';

test('LOADING_BG_COLOR matches Warm Ivory #F7F0E4 and points to attached transparent PNG', () => {
  assert.equal(LOADING_BG_COLOR, '#F7F0E4');
  assert.equal(LOADING_ASSET_PATH, '/assets/aistudio/image_4e1f51e7.png');
});

test('LOADING_MESSAGES contains exact friendly Indonesian copy starting with primary message', () => {
  assert.equal(LOADING_MESSAGES[0], 'Lagi menyiapkan dunia CodePath...');
  assert.equal(LOADING_MESSAGES[1], 'Rara lagi bersantai sebentar...');
  assert.equal(LOADING_MESSAGES[2], 'Sebentar, ya! Kita siapkan semuanya.');
  assert.equal(LOADING_MESSAGES[3], 'Hampir siap. Rara sudah menunggu!');
  assert.equal(LOADING_MESSAGES.length, 4);
});

test('shouldShowInitialLoading stays true while auth or document is loading and finishes immediately once ready', () => {
  assert.equal(
    shouldShowInitialLoading({
      isAuthLoading: true,
      isDocumentReady: false,
      hasCompletedInitialLoad: false,
    }),
    true
  );
  assert.equal(
    shouldShowInitialLoading({
      isAuthLoading: true,
      isDocumentReady: true,
      hasCompletedInitialLoad: false,
    }),
    true
  );
  assert.equal(
    shouldShowInitialLoading({
      isAuthLoading: false,
      isDocumentReady: false,
      hasCompletedInitialLoad: false,
    }),
    true
  );
  assert.equal(
    shouldShowInitialLoading({
      isAuthLoading: false,
      isDocumentReady: true,
      hasCompletedInitialLoad: false,
    }),
    false
  );
});

test('shouldShowInitialLoading never re-triggers after initial load has completed', () => {
  assert.equal(
    shouldShowInitialLoading({
      isAuthLoading: true,
      isDocumentReady: false,
      hasCompletedInitialLoad: true,
    }),
    false
  );
  assert.equal(
    shouldShowInitialLoading({
      isAuthLoading: false,
      isDocumentReady: true,
      hasCompletedInitialLoad: true,
    }),
    false
  );
});

test('getNextLoadingMessageIndex and getLoadingMessage cycle cleanly through all messages', () => {
  assert.equal(getNextLoadingMessageIndex(0), 1);
  assert.equal(getNextLoadingMessageIndex(2), 3);
  assert.equal(getNextLoadingMessageIndex(3), 0);
  assert.equal(getLoadingMessage(0), 'Lagi menyiapkan dunia CodePath...');
  assert.equal(getLoadingMessage(4), 'Lagi menyiapkan dunia CodePath...');
  assert.equal(getLoadingMessage(-1), 'Lagi menyiapkan dunia CodePath...');
});

test('getFadeOutDurationMs respects prefers-reduced-motion', () => {
  assert.equal(getFadeOutDurationMs(false), LOADING_FADE_OUT_MS);
  assert.equal(getFadeOutDurationMs(true), LOADING_REDUCED_MOTION_FADE_OUT_MS);
  assert.ok(getFadeOutDurationMs(true) < getFadeOutDurationMs(false));
});
