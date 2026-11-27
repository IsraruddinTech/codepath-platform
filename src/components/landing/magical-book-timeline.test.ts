import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAGICAL_BOOK_STAGES,
  getBookPoseForStage,
  getCameraTransformForStage,
  getNextMagicalBookStage,
  getStageCopy,
  getStageDurationMs,
} from './magical-book-timeline';

describe("Rara's Adventure Book cinematic CTA timeline", () => {
  it('progresses cleanly through all 7 ordered stages and stays settled at CTA_READY', () => {
    assert.deepEqual(MAGICAL_BOOK_STAGES, [
      'IDLE_READING',
      'OPEN_BOOK',
      'CAMERA_ZOOM_IN',
      'BOOK_INTERACTIVE',
      'CAMERA_ZOOM_OUT',
      'CLOSE_BOOK',
      'CTA_READY',
    ]);

    let stage = MAGICAL_BOOK_STAGES[0];
    const visited = [stage];

    for (let i = 0; i < MAGICAL_BOOK_STAGES.length - 1; i += 1) {
      stage = getNextMagicalBookStage(stage);
      visited.push(stage);
    }

    assert.deepEqual(visited, MAGICAL_BOOK_STAGES);
    assert.equal(getNextMagicalBookStage('CTA_READY'), 'CTA_READY');
  });

  it('never auto-closes the book while the user is reading in BOOK_INTERACTIVE', () => {
    assert.equal(getStageDurationMs('IDLE_READING', false), null);
    assert.equal(getStageDurationMs('BOOK_INTERACTIVE', false), null);
    assert.equal(getStageDurationMs('BOOK_INTERACTIVE', true), null);
    assert.equal(getStageDurationMs('CTA_READY', false), null);

    const openMs = getStageDurationMs('OPEN_BOOK', false);
    const zoomInMs = getStageDurationMs('CAMERA_ZOOM_IN', false);
    const zoomOutMs = getStageDurationMs('CAMERA_ZOOM_OUT', false);
    const closeMs = getStageDurationMs('CLOSE_BOOK', false);

    assert.ok(openMs && openMs > 0);
    assert.ok(zoomInMs && zoomInMs > 0);
    assert.ok(zoomOutMs && zoomOutMs > 0);
    assert.ok(closeMs && closeMs > 0);

    // Reduced motion transitions are shorter than full cinematic durations
    const reducedOpenMs = getStageDurationMs('OPEN_BOOK', true);
    assert.ok(reducedOpenMs && openMs && reducedOpenMs < openMs);
  });

  it('uses genuine 3D cover and turning page angles for open, reading, and close choreography', () => {
    const idle = getBookPoseForStage('IDLE_READING');
    const open = getBookPoseForStage('OPEN_BOOK');
    const reading = getBookPoseForStage('BOOK_INTERACTIVE');
    const close = getBookPoseForStage('CLOSE_BOOK');
    const ready = getBookPoseForStage('CTA_READY');

    assert.ok(idle.coverRotateY < 0 && idle.coverRotateY > -45);
    assert.equal(idle.isSpreadRevealed, false);
    assert.equal(idle.raraExpression, 'idle');

    assert.ok(open.coverRotateY <= -170);
    assert.ok(open.turnPageRotateY <= -160);
    assert.equal(open.isSpreadRevealed, true);
    assert.equal(open.pawPose, 'opening');

    assert.equal(reading.isZoomedIn, true);
    assert.equal(reading.bookRotateX, 0);

    assert.equal(close.coverRotateY, 0);
    assert.equal(close.turnPageRotateY, 0);
    assert.equal(close.pawPose, 'closing');

    assert.equal(ready.coverRotateY, 0);
    assert.equal(ready.raraExpression, 'greeting');
    assert.equal(ready.raraAnimation, 'wave');
    assert.equal(ready.pawPose, 'waving');
  });

  it('computes bounded responsive camera zoom per viewport and disables zoom for reduced motion', () => {
    const desktopZoom = getCameraTransformForStage('BOOK_INTERACTIVE', 'desktop', false);
    const tabletZoom = getCameraTransformForStage('BOOK_INTERACTIVE', 'tablet', false);
    const mobileZoom = getCameraTransformForStage('BOOK_INTERACTIVE', 'mobile', false);
    const reducedZoom = getCameraTransformForStage('BOOK_INTERACTIVE', 'desktop', true);
    const closedCamera = getCameraTransformForStage('CTA_READY', 'desktop', false);

    assert.ok(desktopZoom.scale > tabletZoom.scale);
    assert.ok(tabletZoom.scale > mobileZoom.scale);
    assert.ok(mobileZoom.scale <= 1.08);
    assert.equal(reducedZoom.scale, 1);
    assert.equal(reducedZoom.xPercent, 0);
    assert.equal(closedCamera.scale, 1);
  });

  it('provides natural Indonesian copy across idle, reading, and CTA ready states', () => {
    const idleCopy = getStageCopy('IDLE_READING');
    const interactiveCopy = getStageCopy('BOOK_INTERACTIVE');
    const readyCopy = getStageCopy('CTA_READY');

    assert.ok(idleCopy.heading.includes('Rara'));
    assert.equal(interactiveCopy.heading, "Rara's Adventure Book");
    assert.equal(readyCopy.heading, 'Yuk, mulai dari satu langkah kecil!');
  });
});
