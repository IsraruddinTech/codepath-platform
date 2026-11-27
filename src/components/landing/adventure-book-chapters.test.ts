import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ADVENTURE_BOOK_CHAPTERS,
  TOTAL_BOOK_CHAPTERS,
  TOTAL_BOOK_PAGES,
  canGoToNextChapter,
  canGoToPreviousChapter,
  clampChapterIndex,
  computeNextBookNavigationState,
  getChapterProgressPercent,
  getSpreadPageNumbers,
  resolveMobileSwipeDirection,
} from './adventure-book-chapters';

describe("Rara's Adventure Book 6-chapter content & navigation guards", () => {
  it('defines exactly 6 distinct chapters with required Indonesian storytelling narratives', () => {
    assert.equal(ADVENTURE_BOOK_CHAPTERS.length, TOTAL_BOOK_CHAPTERS);
    assert.equal(TOTAL_BOOK_CHAPTERS, 6);
    assert.equal(TOTAL_BOOK_PAGES, 12);

    const titles = new Set(ADVENTURE_BOOK_CHAPTERS.map((ch) => ch.title));
    const narratives = new Set(ADVENTURE_BOOK_CHAPTERS.map((ch) => ch.narrative));
    const layouts = new Set(ADVENTURE_BOOK_CHAPTERS.map((ch) => ch.layout));

    assert.equal(titles.size, 6);
    assert.equal(narratives.size, 6);
    assert.equal(layouts.size, 6);

    assert.equal(ADVENTURE_BOOK_CHAPTERS[0].title, 'Awal Petualangan');
    assert.equal(
      ADVENTURE_BOOK_CHAPTERS[0].narrative,
      'Hai! Aku Rara. Selamat datang di CodePath. Yuk, kita mulai mengenal dunia coding bersama.'
    );
    assert.equal(ADVENTURE_BOOK_CHAPTERS[1].title, 'Kenalan dengan Coding');
    assert.equal(ADVENTURE_BOOK_CHAPTERS[2].title, 'Pilih Bahasa Favoritmu');
    assert.equal(ADVENTURE_BOOK_CHAPTERS[3].title, 'Saatnya Praktik!');
    assert.equal(ADVENTURE_BOOK_CHAPTERS[4].title, 'Hadiah Untukmu');
    assert.ok(
      ADVENTURE_BOOK_CHAPTERS[4].footnote?.toLowerCase().includes('pratinjau'),
      'Chapter 5 must explicitly clarify that rewards shown are preview illustrations'
    );
    assert.equal(ADVENTURE_BOOK_CHAPTERS[5].title, 'Petualangan Dimulai!');
    assert.equal(ADVENTURE_BOOK_CHAPTERS[5].hasFinalCta, true);
  });

  it('strictly clamps indices and disables previous on chapter 1 and next on chapter 6', () => {
    assert.equal(clampChapterIndex(-10), 0);
    assert.equal(clampChapterIndex(0), 0);
    assert.equal(clampChapterIndex(5), 5);
    assert.equal(clampChapterIndex(99), 5);
    assert.equal(clampChapterIndex(Number.NaN), 0);

    assert.equal(canGoToPreviousChapter(0), false);
    assert.equal(canGoToNextChapter(0), true);

    assert.equal(canGoToPreviousChapter(3), true);
    assert.equal(canGoToNextChapter(3), true);

    assert.equal(canGoToPreviousChapter(5), true);
    assert.equal(canGoToNextChapter(5), false);
  });

  it('prevents double-click page skipping and out-of-bounds navigation while flipping', () => {
    // Normal forward flip from chapter 0 -> 1
    assert.deepEqual(computeNextBookNavigationState(0, 'next', false), {
      fromIndex: 0,
      toIndex: 1,
      direction: 'next',
    });

    // Rapid double-click while already flipping must be ignored
    assert.equal(computeNextBookNavigationState(0, 'next', true), null);
    assert.equal(computeNextBookNavigationState(3, 'prev', true), null);

    // Boundaries cannot advance past first or last chapter
    assert.equal(computeNextBookNavigationState(0, 'prev', false), null);
    assert.equal(computeNextBookNavigationState(5, 'next', false), null);

    // Valid backward flip from chapter 5 -> 4
    assert.deepEqual(computeNextBookNavigationState(5, 'prev', false), {
      fromIndex: 5,
      toIndex: 4,
      direction: 'prev',
    });
  });

  it('computes accurate 2-page spread numbers and reading progress percentages', () => {
    assert.deepEqual(getSpreadPageNumbers(0), {
      leftPage: 1,
      rightPage: 2,
      totalPages: 12,
    });
    assert.deepEqual(getSpreadPageNumbers(5), {
      leftPage: 11,
      rightPage: 12,
      totalPages: 12,
    });

    assert.equal(getChapterProgressPercent(0), 17);
    assert.equal(getChapterProgressPercent(2), 50);
    assert.equal(getChapterProgressPercent(5), 100);
  });

  it('resolves horizontal mobile swipe gestures while ignoring vertical page scrolls', () => {
    assert.equal(resolveMobileSwipeDirection(-60, 8), 'next');
    assert.equal(resolveMobileSwipeDirection(64, -10), 'prev');
    assert.equal(resolveMobileSwipeDirection(-15, 2), null);
    assert.equal(resolveMobileSwipeDirection(-50, 90), null);
  });
});
