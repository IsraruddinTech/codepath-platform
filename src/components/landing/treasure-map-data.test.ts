import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPLORER_RARA_BASE_ACCESSORIES,
  MAP_VIEWBOX,
  TREASURE_CHECKPOINTS,
  clampPanPercent,
  computeCameraTransform,
  computeTrailDashOffset,
  getAdjacentCheckpointId,
  sampleTrailPoint,
} from './treasure-map-data.ts';

describe('The CodePath Treasure Map pure geometry & navigation logic', () => {
  it('defines all 5 required adventure checkpoints in sequential order within map bounds', () => {
    assert.equal(TREASURE_CHECKPOINTS.length, 5);
    assert.deepEqual(
      TREASURE_CHECKPOINTS.map((cp) => cp.name),
      [
        'Starting Village',
        'Forest of Knowledge',
        'Challenge Bridge',
        'Badge Mountain',
        'Treasure Island',
      ]
    );

    let prevFraction = -1;
    for (const cp of TREASURE_CHECKPOINTS) {
      assert.ok(cp.point.x > 0 && cp.point.x < MAP_VIEWBOX.width);
      assert.ok(cp.point.y > 0 && cp.point.y < MAP_VIEWBOX.height);
      assert.ok(cp.trailFraction > prevFraction);
      prevFraction = cp.trailFraction;
      assert.ok(cp.ctaLabel.length > 0);
    }

    assert.ok(EXPLORER_RARA_BASE_ACCESSORIES.includes('hat_explorer'));
    assert.ok(EXPLORER_RARA_BASE_ACCESSORIES.includes('bag_backpack'));
    assert.ok(EXPLORER_RARA_BASE_ACCESSORIES.includes('item_compass'));
  });

  it('computeCameraTransform returns neutral overview for null and bounded zoom for checkpoints', () => {
    const overview = computeCameraTransform(null);
    assert.deepEqual(overview, { scale: 1, xPercent: 0, yPercent: 0 });

    const villageCam = computeCameraTransform('starting-village');
    assert.ok(villageCam.scale > 1.3);
    assert.ok(villageCam.xPercent > 0, 'Left checkpoint pans map right toward center');

    const islandCam = computeCameraTransform('treasure-island');
    assert.ok(islandCam.scale > 1.3);
    assert.ok(islandCam.xPercent < 0, 'Right checkpoint pans map left toward center');

    const compactCam = computeCameraTransform('treasure-island', { x: 0, y: 0 }, true);
    assert.ok(compactCam.scale <= 1.28, 'Compact viewport uses gentler zoom');
  });

  it('clampPanPercent locks pan to 0 at overview scale and clamps extreme drags when zoomed', () => {
    assert.deepEqual(clampPanPercent({ x: 50, y: -40 }, 1), { x: 0, y: 0 });

    const clamped = clampPanPercent({ x: 999, y: -999 }, 1.5);
    assert.ok(clamped.x > 0 && clamped.x <= 25);
    assert.ok(clamped.y < 0 && clamped.y >= -25);
  });

  it('sampleTrailPoint smoothly interpolates Explorer Rara along the winding path', () => {
    const start = sampleTrailPoint(0);
    const mid = sampleTrailPoint(0.5);
    const end = sampleTrailPoint(1);

    assert.deepEqual(start, TREASURE_CHECKPOINTS[0].point);
    assert.deepEqual(mid, TREASURE_CHECKPOINTS[2].point);
    assert.deepEqual(end, TREASURE_CHECKPOINTS[4].point);

    const quarter = sampleTrailPoint(0.125);
    assert.ok(quarter.x > start.x && quarter.x < mid.x);
  });

  it('computeTrailDashOffset draws trail proportionally to fraction', () => {
    assert.equal(computeTrailDashOffset(1000, 0), 1000);
    assert.equal(computeTrailDashOffset(1000, 0.5), 500);
    assert.equal(computeTrailDashOffset(1000, 1), 0);
    assert.equal(computeTrailDashOffset(1000, 1.5), 0);
  });

  it('getAdjacentCheckpointId cycles cleanly forward and backward', () => {
    assert.equal(getAdjacentCheckpointId(null, 'next'), 'starting-village');
    assert.equal(
      getAdjacentCheckpointId('starting-village', 'next'),
      'forest-of-knowledge'
    );
    assert.equal(
      getAdjacentCheckpointId('treasure-island', 'next'),
      'starting-village'
    );
    assert.equal(
      getAdjacentCheckpointId('starting-village', 'prev'),
      'treasure-island'
    );
  });
});
