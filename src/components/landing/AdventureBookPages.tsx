import React from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import {
  AdventureBookChapter,
  TOTAL_BOOK_PAGES,
  getSpreadPageNumbers,
} from './adventure-book-chapters';

interface LeftPageProps {
  chapter: AdventureBookChapter;
  chapterIndex: number;
  prefersReducedMotion?: boolean;
  showPageTurnHint?: boolean;
  canGoPrev?: boolean;
}

interface RightPageProps {
  chapter: AdventureBookChapter;
  chapterIndex: number;
  isAuthenticated: boolean;
  onPrimaryCta: () => void;
  showPageTurnHint?: boolean;
  canGoNext?: boolean;
}

/**
 * Distinct handcrafted visual illustration for each of the 6 chapters.
 * Zero code editors/terminals and zero AI sparkle/star particles.
 */
export function ChapterIllustration({
  chapter,
  prefersReducedMotion = false,
  compact = false,
}: {
  chapter: AdventureBookChapter;
  prefersReducedMotion?: boolean;
  compact?: boolean;
}) {
  const mascotSize = compact ? 'md' : 'lg';

  switch (chapter.layout) {
    case 'welcome-portrait':
      return (
        <div className="relative w-full h-full flex flex-col items-center justify-end overflow-hidden rounded-xl bg-gradient-to-b from-[#F5E9CE] via-[#F1E6CC] to-[#D4E4CE]">
          {/* Cozy meadow & wooden archway backdrop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 240 200"
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMax slice"
            fill="none"
          >
            <circle cx="188" cy="42" r="24" fill="#F2C894" fillOpacity="0.55" />
            <path d="M0 128 Q64 98 128 122 T240 112 L240 200 L0 200 Z" fill="#D5E3CC" />
            <path d="M0 156 Q90 134 166 154 T240 144 L240 200 L0 200 Z" fill="#BDD2B3" />
            {/* Wooden welcome gate */}
            <rect x="34" y="54" width="7" height="104" rx="3" fill="#7D5A40" />
            <rect x="199" y="54" width="7" height="104" rx="3" fill="#7D5A40" />
            <path d="M26 56 Q120 26 214 56" stroke="#7D5A40" strokeWidth="8" strokeLinecap="round" />
            <rect x="74" y="42" width="92" height="22" rx="6" fill="#FAF3E2" stroke="#7D5A40" strokeWidth="2" />
            <text x="120" y="56.5" textAnchor="middle" fill="#263B35" fontSize="10" fontWeight="800">
              CODEPATH
            </text>
            {/* Pine silhouettes */}
            <polygon points="22,102 10,136 34,136" fill="#5D7E60" />
            <polygon points="218,106 206,138 230,138" fill="#4E6F52" />
          </svg>

          {/* Authentic Rara welcoming visitors */}
          <div className="relative z-10 pb-2">
            <CapybaraMascot
              expression="greeting"
              animation={prefersReducedMotion ? 'none' : 'breathing'}
              size={mascotSize}
              interactive={false}
              equippedAccessories={[]}
            />
          </div>
        </div>
      );

    case 'concept-split':
      return (
        <div className="relative w-full h-full flex flex-col items-center justify-between p-3 overflow-hidden rounded-xl bg-gradient-to-b from-[#F7EEDB] to-[#E6EFE2]">
          {/* Creative objects orbiting Rara's ideas: Website, App, Lightbulb */}
          <svg
            viewBox="0 0 240 116"
            className="w-full h-[52%] shrink-0"
            role="img"
            aria-label="Ilustrasi website, aplikasi mobile, dan ide kreatif dari coding"
            fill="none"
          >
            {/* Dotted idea connector paths */}
            <path
              d="M52 72 Q96 28 120 46 Q144 28 188 72"
              stroke="#B88E5B"
              strokeWidth="1.6"
              strokeDasharray="4 4"
            />
            {/* Website frame */}
            <g transform="translate(14, 34)">
              <rect width="62" height="46" rx="8" fill="#FFFDF8" stroke="#301E16" strokeWidth="1.8" />
              <rect x="0" y="0" width="62" height="12" rx="6" fill="#E9B98F" />
              <rect x="8" y="18" width="22" height="20" rx="4" fill="#C9DEC3" />
              <rect x="35" y="19" width="19" height="5" rx="2" fill="#78977A" />
              <rect x="35" y="28" width="15" height="4" rx="2" fill="#D8C4A0" />
              <text x="31" y="58" textAnchor="middle" fill="#436449" fontSize="8.5" fontWeight="700">
                Website
              </text>
            </g>
            {/* Warm idea lightbulb */}
            <g transform="translate(96, 8)">
              <circle cx="24" cy="24" r="19" fill="#F6D58E" stroke="#301E16" strokeWidth="1.8" />
              <path d="M18 24 C18 19 30 19 30 24 C30 28 27 30 27 33 L21 33 C21 30 18 28 18 24 Z" fill="#FFF9EA" stroke="#301E16" strokeWidth="1.5" />
              <rect x="20" y="34" width="8" height="4" rx="1.5" fill="#8B654A" />
              <text x="24" y="54" textAnchor="middle" fill="#436449" fontSize="8.5" fontWeight="700">
                Ide Kreatif
              </text>
            </g>
            {/* Mobile app card */}
            <g transform="translate(170, 30)">
              <rect width="44" height="54" rx="9" fill="#263B35" stroke="#301E16" strokeWidth="1.8" />
              <rect x="5" y="7" width="34" height="36" rx="4" fill="#FAF3E2" />
              <rect x="9" y="12" width="26" height="11" rx="3" fill="#78977A" />
              <rect x="9" y="27" width="12" height="11" rx="3" fill="#E9B98F" />
              <rect x="23" y="27" width="12" height="11" rx="3" fill="#C9DEC3" />
              <circle cx="22" cy="48" r="2" fill="#E9B98F" />
              <text x="22" y="65" textAnchor="middle" fill="#436449" fontSize="8.5" fontWeight="700">
                Aplikasi
              </text>
            </g>
          </svg>

          <div className="relative z-10 -mt-3">
            <CapybaraMascot
              expression="thinking"
              animation={prefersReducedMotion ? 'none' : 'breathing'}
              size={compact ? 'sm' : 'md'}
              interactive={false}
              equippedAccessories={[]}
            />
          </div>
        </div>
      );

    case 'language-grid':
      return (
        <div className="w-full h-full grid grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-[#F4EAD2]/80 border border-[#DEC9A6]/70">
          {/* JavaScript */}
          <div className="rounded-xl bg-[#FAF4E4] border border-[#E2CFAF] p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#F2C85B] border-[1.8px] border-[#301E16] text-[#263B35] font-extrabold text-xs">
                JS
              </span>
              <svg aria-hidden="true" className="w-5 h-5 text-[#C58E2A]" viewBox="0 0 24 24" fill="none">
                <path d="M13 3L5 14h6l-1 7 9-11h-6l0-7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="mt-2">
              <p className="text-[11px] font-extrabold text-[#263B35] leading-tight">JavaScript</p>
              <p className="text-[9.5px] text-[#5D6B5E] leading-tight mt-0.5">Interaksi web</p>
            </div>
          </div>

          {/* HTML */}
          <div className="rounded-xl bg-[#FAF4E4] border border-[#E2CFAF] p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#DE7D58] border-[1.8px] border-[#301E16] text-[#FAF6EE] font-extrabold text-[10px]">
                HTML
              </span>
              <svg aria-hidden="true" className="w-5 h-5 text-[#C45E3B]" viewBox="0 0 24 24" fill="none">
                <rect x="4" y="4" width="16" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
                <rect x="4" y="13" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
                <rect x="13" y="13" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </div>
            <div className="mt-2">
              <p className="text-[11px] font-extrabold text-[#263B35] leading-tight">HTML</p>
              <p className="text-[9.5px] text-[#5D6B5E] leading-tight mt-0.5">Struktur halaman</p>
            </div>
          </div>

          {/* CSS */}
          <div className="rounded-xl bg-[#FAF4E4] border border-[#E2CFAF] p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#4F8A8B] border-[1.8px] border-[#301E16] text-[#FAF6EE] font-extrabold text-[10.5px]">
                CSS
              </span>
              <svg aria-hidden="true" className="w-5 h-5 text-[#3B7172]" viewBox="0 0 24 24" fill="none">
                <circle cx="9" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="15" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="12" cy="15" r="3.5" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </div>
            <div className="mt-2">
              <p className="text-[11px] font-extrabold text-[#263B35] leading-tight">CSS</p>
              <p className="text-[9.5px] text-[#5D6B5E] leading-tight mt-0.5">Warna & gaya</p>
            </div>
          </div>

          {/* Python */}
          <div className="rounded-xl bg-[#FAF4E4] border border-[#E2CFAF] p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#5D7A5F] border-[1.8px] border-[#301E16] text-[#FAF6EE] font-extrabold text-[11px]">
                PY
              </span>
              <svg aria-hidden="true" className="w-5 h-5 text-[#436449]" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <div className="mt-2">
              <p className="text-[11px] font-extrabold text-[#263B35] leading-tight">Python</p>
              <p className="text-[9.5px] text-[#5D6B5E] leading-tight mt-0.5">Logika & otomasi</p>
            </div>
          </div>
        </div>
      );

    case 'practice-craft':
      return (
        <div className="relative w-full h-full flex flex-col items-center justify-between p-3 overflow-hidden rounded-xl bg-gradient-to-b from-[#F5ECDA] to-[#DFE9D9]">
          {/* Cozy craft workbench illustration (NO large code editor!) */}
          <svg
            viewBox="0 0 240 108"
            className="w-full h-[50%] shrink-0"
            role="img"
            aria-label="Ilustrasi meja praktik kreatif dengan balok langkah dan hasil karya mini"
            fill="none"
          >
            {/* Three tactile craft blocks: Susun -> Coba -> Hasil */}
            <g transform="translate(14, 18)">
              <rect width="58" height="32" rx="8" fill="#E9B98F" stroke="#301E16" strokeWidth="1.7" />
              <text x="29" y="20" textAnchor="middle" fill="#263B35" fontSize="10" fontWeight="800">
                1. Susun
              </text>
            </g>
            <path d="M76 34 L88 34" stroke="#7D5A40" strokeWidth="2" strokeLinecap="round" />
            <g transform="translate(92, 18)">
              <rect width="56" height="32" rx="8" fill="#8AB07D" stroke="#301E16" strokeWidth="1.7" />
              <text x="28" y="20" textAnchor="middle" fill="#FAF6EE" fontSize="10" fontWeight="800">
                2. Coba
              </text>
            </g>
            <path d="M152 34 L164 34" stroke="#7D5A40" strokeWidth="2" strokeLinecap="round" />
            {/* Miniature finished postcard easel */}
            <g transform="translate(168, 10)">
              <rect width="58" height="48" rx="8" fill="#FFFDF8" stroke="#301E16" strokeWidth="1.7" />
              <circle cx="29" cy="24" r="11" fill="#D5E8CE" />
              <path d="M29 31 L29 20" stroke="#436449" strokeWidth="2" strokeLinecap="round" />
              <path d="M29 22 C24 18 21 21 24 24 C26 25.5 28 23.5 29 22 Z" fill="#78977A" />
              <path d="M29 22 C34 18 37 21 34 24 C32 25.5 30 23.5 29 22 Z" fill="#78977A" />
              <text x="29" y="44" textAnchor="middle" fill="#436449" fontSize="7.5" fontWeight="800">
                Karyamu!
              </text>
            </g>
            {/* Wooden craft desk surface */}
            <rect x="10" y="76" width="220" height="16" rx="6" fill="#B68458" stroke="#301E16" strokeWidth="1.6" />
          </svg>

          <div className="relative z-10 -mt-5">
            <CapybaraMascot
              expression="reading"
              animation={prefersReducedMotion ? 'none' : 'breathing'}
              size={compact ? 'sm' : 'md'}
              interactive={false}
              equippedAccessories={[]}
            />
          </div>
        </div>
      );

    case 'reward-preview':
      return (
        <div className="relative w-full h-full flex flex-col items-center justify-between p-2.5 overflow-hidden rounded-xl bg-gradient-to-b from-[#F7EED7] to-[#E7EBD9]">
          {/* Illustrated Treasure Chest, Coins, Badge & Accessories Preview */}
          <svg
            viewBox="0 0 240 120"
            className="w-full h-[54%] shrink-0"
            role="img"
            aria-label="Ilustrasi pratinjau peti hadiah, koin belajar, lencana daun, dan aksesori Rara"
            fill="none"
          >
            {/* Golden Coin */}
            <g transform="translate(20, 22)">
              <circle cx="20" cy="20" r="17" fill="#F2C85B" stroke="#301E16" strokeWidth="1.8" />
              <circle cx="20" cy="20" r="11" stroke="#A6761E" strokeWidth="1.3" strokeDasharray="3 2" />
              <text x="20" y="24" textAnchor="middle" fill="#6E4711" fontSize="11" fontWeight="800">
                C
              </text>
              <text x="20" y="48" textAnchor="middle" fill="#436449" fontSize="8" fontWeight="700">
                Koin
              </text>
            </g>

            {/* Wooden Treasure Chest */}
            <g transform="translate(82, 20)">
              <rect x="6" y="22" width="64" height="36" rx="6" fill="#9A5F39" stroke="#301E16" strokeWidth="1.8" />
              <path d="M6 26 C6 12 70 12 70 26 Z" fill="#B77549" stroke="#301E16" strokeWidth="1.8" />
              <rect x="6" y="24" width="64" height="6" fill="#E9B98F" stroke="#301E16" strokeWidth="1.4" />
              <rect x="33" y="23" width="10" height="12" rx="2.5" fill="#F2C85B" stroke="#301E16" strokeWidth="1.5" />
              <text x="38" y="70" textAnchor="middle" fill="#436449" fontSize="8" fontWeight="700">
                Peti Hadiah
              </text>
            </g>

            {/* Botanical Achievement Badge */}
            <g transform="translate(178, 18)">
              <path d="M22 4 L38 11 L35 30 L22 40 L9 30 L6 11 Z" fill="#5D7A5F" stroke="#301E16" strokeWidth="1.8" />
              <path d="M22 29 L22 16" stroke="#FAF3E2" strokeWidth="2" strokeLinecap="round" />
              <path d="M22 18 C16 14 14 18 17 21 C19 22 21 20 22 18 Z" fill="#E9B98F" />
              <path d="M22 18 C28 14 30 18 27 21 C25 22 23 20 22 18 Z" fill="#E9B98F" />
              <text x="22" y="52" textAnchor="middle" fill="#436449" fontSize="8" fontWeight="700">
                Lencana
              </text>
            </g>

            {/* Explorer Hat & Glasses Preview Ribbon */}
            <g transform="translate(18, 86)">
              <ellipse cx="22" cy="14" rx="18" ry="6" fill="#C99A6B" stroke="#301E16" strokeWidth="1.5" />
              <path d="M11 13 C12 4 32 4 33 13 Z" fill="#B17F52" stroke="#301E16" strokeWidth="1.5" />
            </g>
            <g transform="translate(176, 86)">
              <circle cx="14" cy="12" r="7" fill="#FAF6EE" stroke="#301E16" strokeWidth="1.6" />
              <circle cx="32" cy="12" r="7" fill="#FAF6EE" stroke="#301E16" strokeWidth="1.6" />
              <line x1="21" y1="12" x2="25" y2="12" stroke="#301E16" strokeWidth="1.6" />
            </g>
          </svg>

          <div className="relative z-10 -mt-3">
            <CapybaraMascot
              expression="greeting"
              animation={prefersReducedMotion ? 'none' : 'breathing'}
              size={compact ? 'sm' : 'md'}
              interactive={false}
              equippedAccessories={[]}
            />
          </div>
        </div>
      );

    case 'finale-map':
    default:
      return (
        <div className="relative w-full h-full flex flex-col items-center justify-end overflow-hidden rounded-xl bg-gradient-to-b from-[#FAF3E2] via-[#E5EFE0] to-[#C8DDC1]">
          {/* CodePath Adventure Trail Map Backdrop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 240 200"
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMax slice"
            fill="none"
          >
            <circle cx="52" cy="40" r="22" fill="#F4D3A4" fillOpacity="0.6" />
            <path d="M0 116 Q66 86 132 110 T240 98 L240 200 L0 200 Z" fill="#DCE8D5" />
            <path d="M0 152 Q80 128 160 152 T240 142 L240 200 L0 200 Z" fill="#C2D8BA" />
            {/* Winding golden trail */}
            <path
              d="M22 186 C64 158, 102 148, 128 122 C152 98, 134 74, 184 52"
              stroke="#E5CCA2"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <path
              d="M22 186 C64 158, 102 148, 128 122 C152 98, 134 74, 184 52"
              stroke="#B88E5B"
              strokeWidth="1.7"
              strokeDasharray="4 6"
              strokeLinecap="round"
            />
            {/* Checkpoint pins along the trail */}
            <circle cx="42" cy="172" r="5" fill="#78977A" stroke="#301E16" strokeWidth="1.5" />
            <circle cx="128" cy="122" r="5" fill="#E9B98F" stroke="#301E16" strokeWidth="1.5" />
            <circle cx="184" cy="52" r="6" fill="#F2C85B" stroke="#301E16" strokeWidth="1.5" />
            {/* Brass Compass */}
            <g transform="translate(182, 136)">
              <circle cx="20" cy="20" r="15" fill="#E9B98F" stroke="#301E16" strokeWidth="1.6" />
              <circle cx="20" cy="20" r="10.5" fill="#FFFDF8" />
              <polygon points="20,12 23,20 20,28 17,20" fill="#B6543D" />
            </g>
            {/* Pine accents */}
            <polygon points="34,94 22,126 46,126" fill="#5D7E60" />
            <polygon points="212,68 198,104 226,104" fill="#4E6F52" />
          </svg>

          <div className="relative z-10 pb-2">
            <CapybaraMascot
              expression="greeting"
              animation={prefersReducedMotion ? 'none' : 'wave'}
              size={mascotSize}
              interactive={false}
              equippedAccessories={[]}
            />
          </div>
        </div>
      );
  }
}

/**
 * Left Storybook Page: Chapter visual scene, illustration title, page number,
 * and subtle corner cue when navigating backward is enabled.
 */
export function AdventureBookLeftPage({
  chapter,
  chapterIndex,
  prefersReducedMotion = false,
  showPageTurnHint = false,
  canGoPrev = false,
}: LeftPageProps) {
  const { leftPage } = getSpreadPageNumbers(chapterIndex);

  return (
    <div className="relative h-full w-full flex flex-col justify-between p-3.5 sm:p-4 lg:p-5 bg-[#FAF3E2] text-[#263B35] select-none overflow-hidden">
      {/* Spine inner shadow on right edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#7E593D]/20 via-[#7E593D]/6 to-transparent z-10"
      />

      {/* Quiet left page curl highlight on bottom-left corner when clickable */}
      {showPageTurnHint && canGoPrev && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 w-9 h-9 bg-gradient-to-tr from-[#DEC7A0]/80 via-[#F2E5C9]/60 to-transparent rounded-tr-xl z-10"
        />
      )}

      {/* Top metadata line (unboxed typography) */}
      <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold text-[#436449]">
        <span className="truncate">{chapter.leftPageTitle}</span>
        <span className="tabular-nums text-[#7A6655] shrink-0">
          {chapter.chapterLabel}
        </span>
      </div>

      {/* Main Chapter Illustration */}
      <div className="relative z-10 flex-1 my-2.5 min-h-0">
        <ChapterIllustration
          chapter={chapter}
          prefersReducedMotion={prefersReducedMotion}
        />
      </div>

      {/* Footer with page number + quiet navigation hint */}
      <div className="relative z-10 flex items-center justify-between pt-1.5 border-t border-[#E6D7BC] text-[10px] text-[#7A6655]">
        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
          {showPageTurnHint && canGoPrev && (
            <ChevronLeft className="w-3.5 h-3.5 text-[#436449]" />
          )}
          <span>Hal. {String(leftPage).padStart(2, '0')}</span>
        </span>
        <span className="font-medium text-[#7A6655]/85">
          {showPageTurnHint && canGoPrev ? 'Klik untuk kembali' : "Rara's Adventure Book"}
        </span>
      </div>
    </div>
  );
}

/**
 * Right Storybook Page: Chapter title, narrative prose, varied editorial details,
 * Chapter 6 primary CTA button, and right-edge page turn cue.
 */
export function AdventureBookRightPage({
  chapter,
  chapterIndex,
  isAuthenticated,
  onPrimaryCta,
  showPageTurnHint = false,
  canGoNext = false,
}: RightPageProps) {
  const { rightPage } = getSpreadPageNumbers(chapterIndex);

  return (
    <div className="relative h-full w-full flex flex-col justify-between p-3.5 sm:p-4 lg:p-5 bg-[#FBF4E3] text-[#263B35] select-none overflow-hidden text-left">
      {/* Spine inner shadow on left edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#7E593D]/20 via-[#7E593D]/6 to-transparent z-10"
      />

      {/* Sage bookmark ribbon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-4 w-2.5 h-7 sm:h-8 bg-[#5D7A5F] rounded-b-sm"
      />

      {/* Subtle bottom-right page curl highlight when next page is available */}
      {showPageTurnHint && canGoNext && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 w-9 h-9 bg-gradient-to-tl from-[#DEC7A0]/80 via-[#F2E5C9]/60 to-transparent rounded-tl-xl z-10"
        />
      )}

      {/* Chapter Heading */}
      <div className="relative z-10 pr-5 space-y-1 shrink-0">
        <p className="text-[9.5px] sm:text-[10.5px] font-bold text-[#436449] tabular-nums truncate">
          {chapter.chapterLabel} · {chapter.subtitle}
        </p>
        <h3 className="text-[13.5px] sm:text-[15px] lg:text-[16.5px] font-extrabold tracking-[-0.02em] leading-tight text-[#263B35]">
          {chapter.title}
        </h3>
        <div className="w-8 h-[2px] rounded-full bg-[#D8B995]" />
      </div>

      {/* Chapter Narrative + Varied Editorial Content */}
      <div className="relative z-10 flex-1 flex flex-col justify-center gap-2 py-1.5 min-h-0">
        <p className="text-[11px] sm:text-[12px] lg:text-[12.5px] font-bold leading-snug text-[#263B35]">
          &ldquo;{chapter.narrative}&rdquo;
        </p>

        <p className="text-[10px] sm:text-[10.5px] lg:text-[11px] leading-snug text-[#52453A]">
          {chapter.supportingNote}
        </p>

        {/* Varied quiet unboxed highlights */}
        {chapter.layout === 'language-grid' ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5 text-[9.5px] sm:text-[10.5px] text-[#436449] font-semibold">
            {chapter.highlights.map((item) => (
              <p key={item} className="truncate">
                · {item.split(' — ')[0]}
              </p>
            ))}
          </div>
        ) : (
          <ul className="space-y-0.5 pt-0.5 text-[9.5px] sm:text-[10.5px] text-[#436449] font-semibold">
            {chapter.highlights.map((item) => (
              <li key={item} className="leading-snug">
                · {item}
              </li>
            ))}
          </ul>
        )}

        {/* Transparent preview disclaimer for Chapter 5 */}
        {chapter.footnote && (
          <p className="text-[9px] sm:text-[9.5px] leading-snug text-[#7A6655] italic">
            {chapter.footnote}
          </p>
        )}

        {/* Working Final CTA inside Chapter 6 */}
        {chapter.hasFinalCta && (
          <div className="pt-1">
            <button
              type="button"
              data-testid="adventure-book-chapter6-cta"
              onClick={(e) => {
                e.stopPropagation();
                onPrimaryCta();
              }}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1C2E29] text-[#F7F0E4] font-extrabold text-[11px] sm:text-xs shadow-sm cursor-pointer whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F]"
            >
              <span>
                {isAuthenticated
                  ? 'Lanjut ke Dashboard'
                  : 'Mulai Belajar Bersama Rara'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[#E9B98F]" />
            </button>
          </div>
        )}
      </div>

      {/* Footer with page number + quiet navigation cue */}
      <div className="relative z-10 shrink-0 flex items-center justify-between pt-1.5 border-t border-[#E6D7BC] text-[10px] text-[#7A6655]">
        <span className="font-medium text-[#7A6655]/85">
          {showPageTurnHint && canGoNext ? 'Klik untuk lanjut' : 'Akhir cerita'}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
          <span>
            Hal. {String(rightPage).padStart(2, '0')} / {TOTAL_BOOK_PAGES}
          </span>
          {showPageTurnHint && canGoNext && (
            <ChevronRight className="w-3.5 h-3.5 text-[#436449]" />
          )}
        </span>
      </div>
    </div>
  );
}

/**
 * Mobile Single-Page Storybook Card (< 640px):
 * Avoids cramped dual pages on narrow screens, displays full chapter artwork +
 * legible narrative + Chapter 6 CTA, and supports swipe + tap navigation.
 */
export function AdventureBookMobilePage({
  chapter,
  chapterIndex,
  isAuthenticated,
  onPrimaryCta,
  prefersReducedMotion = false,
}: {
  chapter: AdventureBookChapter;
  chapterIndex: number;
  isAuthenticated: boolean;
  onPrimaryCta: () => void;
  prefersReducedMotion?: boolean;
}) {
  const { leftPage, rightPage } = getSpreadPageNumbers(chapterIndex);

  return (
    <div className="w-full rounded-2xl bg-[#6B4229] p-[5px] shadow-[0_12px_28px_rgba(10,18,15,0.45)]">
      <div className="relative w-full rounded-xl bg-[#FBF4E3] border border-[#D8C4A0] p-4 text-left text-[#263B35] space-y-3.5 overflow-hidden">
        {/* Top chapter & page metadata */}
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#436449]">
          <span>
            {chapter.chapterLabel} · {chapter.title}
          </span>
          <span className="tabular-nums text-[#7A6655] shrink-0">
            Hal. {leftPage}–{rightPage} / {TOTAL_BOOK_PAGES}
          </span>
        </div>

        {/* Dedicated chapter illustration */}
        <div className="w-full h-[176px]">
          <ChapterIllustration
            chapter={chapter}
            prefersReducedMotion={prefersReducedMotion}
            compact
          />
        </div>

        {/* Readable narrative */}
        <div className="space-y-2">
          <p className="text-sm font-extrabold leading-snug text-[#263B35]">
            &ldquo;{chapter.narrative}&rdquo;
          </p>
          <p className="text-xs leading-relaxed text-[#52453A]">
            {chapter.supportingNote}
          </p>
          <ul className="space-y-1 text-xs font-semibold text-[#436449]">
            {chapter.highlights.map((item) => (
              <li key={item}>· {item}</li>
            ))}
          </ul>
          {chapter.footnote && (
            <p className="text-[11px] leading-snug text-[#7A6655] italic">
              {chapter.footnote}
            </p>
          )}
        </div>

        {/* Chapter 6 CTA on Mobile */}
        {chapter.hasFinalCta && (
          <div className="pt-1">
            <button
              type="button"
              data-testid="adventure-book-chapter6-cta"
              onClick={(e) => {
                e.stopPropagation();
                onPrimaryCta();
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#263B35] hover:bg-[#1C2E29] text-[#F7F0E4] font-extrabold text-sm shadow-sm cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B98F]"
            >
              <span>
                {isAuthenticated
                  ? 'Lanjut ke Dashboard'
                  : 'Mulai Belajar Bersama Rara'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0 text-[#E9B98F]" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
