import React from 'react';
import { motion } from 'motion/react';
import { Award, BookMarked, Maximize2, Minimize2, Shield } from 'lucide-react';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { EngineTechBadge } from './TechLogo';
import {
  WORKSHOP_ENGINES,
  WORKSHOP_ENGINE_LIST,
  WorkshopEngineId,
} from './workshop-state';

interface RoyalWorkshopHeaderProps {
  activeEngine: WorkshopEngineId;
  onSelectEngine: (engine: WorkshopEngineId) => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  unlockedSealsCount: number;
  totalSealsCount: number;
  onOpenSeals: () => void;
  isNotebookOpen: boolean;
  onToggleNotebook: () => void;
}

/**
 * Rara's Clockwork Workshop Entrance inside the Knowledge Kingdom castle.
 * Pairs layered stone-and-timber architecture, an arched window overlooking Knowledge Kingdom hills & turret,
 * a grand mechanical clock with swinging brass pendulum, interlocking brass gears, copper pipes,
 * hanging warm lantern, tool rack & blueprint, authentic Rara mascot, and official language logos.
 */
export function RoyalWorkshopHeader({
  activeEngine,
  onSelectEngine,
  focusMode,
  onToggleFocusMode,
  unlockedSealsCount,
  totalSealsCount,
  onOpenSeals,
  isNotebookOpen,
  onToggleNotebook,
}: RoyalWorkshopHeaderProps) {
  const activeDesk = WORKSHOP_ENGINES[activeEngine];

  if (focusMode) {
    return (
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-2xl bg-[#FAF6EE] dark:bg-[#151D20] border border-[#8B654A]/50 dark:border-[#32433E] shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <EngineTechBadge engine={activeEngine} size={18} />
            <span className="text-xs font-extrabold text-[#263B35] dark:text-[#F7F0E4] truncate">
              Rara&apos;s Clockwork Workshop
            </span>
            <span className="text-xs text-[#8B654A] dark:text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-semibold text-[#605043] dark:text-slate-300 truncate">
              {activeDesk.deskName}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleNotebook}
              className={`workshop-tactile-btn px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                isNotebookOpen
                  ? 'bg-[#263B35] text-[#F7F0E4] border-[#263B35] dark:bg-[#78977A] dark:text-[#111827] dark:border-[#78977A]'
                  : 'bg-white dark:bg-[#1B2428] text-[#263B35] dark:text-slate-200 border-[#D8B995]/70 dark:border-[#2F3E3A] hover:border-[#8B654A]'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Experiment Notebook</span>
            </button>

            <button
              type="button"
              onClick={onToggleFocusMode}
              className="workshop-tactile-btn px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#263B35] text-[#F7F0E4] hover:bg-[#1A2824] dark:bg-[#E5A93B] dark:text-[#181B18] dark:hover:bg-[#D99B2B] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Keluar Mode Fokus</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Rara's Clockwork Workshop Entrance"
      className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 space-y-2.5 relative z-10"
    >
      {/* Clockwork Workshop Entrance — Layered Mechanical Invention Room Scene */}
      <div className="relative overflow-hidden rounded-2xl border border-[#8B654A]/55 dark:border-[#34433E] bg-gradient-to-br from-[#FBF7EF] via-[#F3EADB] to-[#E6D8BF] dark:from-[#161D20] dark:via-[#141A1D] dark:to-[#1C2326] shadow-sm">
        {/* Castle Stone Mortar Grid along workshop wall */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-18"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, transparent 31px, rgba(139,101,74,0.16) 32px), linear-gradient(to right, transparent 63px, rgba(139,101,74,0.1) 64px)',
            backgroundSize: '64px 32px',
          }}
        />

        {/* Illustrated Clockwork Workshop Panorama: Hanging Lantern + Blueprint + Arched Kingdom Window + Grand Clock + Swinging Pendulum + Brass Gears + Copper Pipes */}
        <svg
          aria-hidden="true"
          viewBox="0 0 880 184"
          className="pointer-events-none hidden lg:block absolute inset-y-0 right-0 h-full w-[78%] select-none"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id="cw-window-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CEE1EC" />
              <stop offset="56%" stopColor="#F5ECD8" />
              <stop offset="100%" stopColor="#EFE2C7" />
            </linearGradient>
            <linearGradient id="cw-sunbeam-grad" x1="0.45" y1="0" x2="0.1" y2="1">
              <stop offset="0%" stopColor="#FFF5CC" stopOpacity="0.54" />
              <stop offset="100%" stopColor="#FFF5CC" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="cw-lantern-glow" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="#F4CA54" stopOpacity="0.44" />
              <stop offset="100%" stopColor="#F4CA54" stopOpacity="0" />
            </radialGradient>
            <clipPath id="cw-arch-clip">
              <path d="M248 150 V68 A46 46 0 0 1 340 68 V150 Z" />
            </clipPath>
          </defs>

          {/* Upper Copper Pipe Run with Brass Joints */}
          <g opacity="0.82">
            <path
              d="M20 16 H200 Q216 16 216 32 V48"
              stroke="#A86514"
              strokeOpacity="0.48"
              strokeWidth="5"
              fill="none"
            />
            <path
              d="M358 22 H740 Q758 22 758 40 V148"
              stroke="#9C5D2A"
              strokeOpacity="0.5"
              strokeWidth="5.5"
              fill="none"
            />
            <rect x="92" y="11" width="10" height="10" rx="2" fill="#C98A1E" fillOpacity="0.7" />
            <rect x="526" y="17" width="10" height="10" rx="2" fill="#C98A1E" fillOpacity="0.7" />
            <rect x="752" y="88" width="12" height="7" rx="2" fill="#C98A1E" fillOpacity="0.7" />
          </g>

          {/* Hanging Warm Brass Pendant Lantern (center-left clear stage) */}
          <g className="animate-workshop-lantern">
            <line x1="88" y1="0" x2="88" y2="28" stroke="#6B4D36" strokeWidth="1.8" />
            <circle cx="88" cy="52" r="34" fill="url(#cw-lantern-glow)" />
            <path d="M74 30 H102 L108 44 H68 Z" fill="#A86514" fillOpacity="0.72" stroke="#6B4D36" strokeWidth="1.2" />
            <rect x="73" y="44" width="30" height="22" rx="4" fill="#F8DC88" fillOpacity="0.78" stroke="#8B654A" strokeWidth="1.3" />
            <line x1="88" y1="44" x2="88" y2="66" stroke="#8B654A" strokeOpacity="0.55" strokeWidth="1.1" />
          </g>

          {/* Pinned Mechanical Blueprint & Oak Bookshelf */}
          <g opacity="0.9">
            <rect
              x="126"
              y="26"
              width="92"
              height="64"
              rx="4"
              fill="#FAF6EE"
              fillOpacity="0.82"
              stroke="#8B654A"
              strokeOpacity="0.45"
              strokeWidth="1.3"
            />
            <path d="M124 26 H220" stroke="#6B4D36" strokeOpacity="0.6" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="152" cy="52" r="13" stroke="#4C87A8" strokeOpacity="0.55" strokeWidth="1.2" fill="none" />
            <circle cx="152" cy="52" r="5.5" stroke="#C98A1E" strokeOpacity="0.55" strokeWidth="1.1" fill="none" />
            <path
              d="M172 42 H206 M172 52 H202 M172 62 H196"
              stroke="#605043"
              strokeOpacity="0.45"
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            {/* Wooden Tool & Experiment Bookshelf */}
            <rect x="132" y="120" width="96" height="8" rx="2" fill="#8B654A" fillOpacity="0.6" />
            <rect x="140" y="90" width="10" height="30" rx="1.5" fill="#597C5C" fillOpacity="0.72" />
            <rect x="152" y="94" width="9" height="26" rx="1.5" fill="#C66D51" fillOpacity="0.68" />
            <rect x="163" y="88" width="11" height="32" rx="1.5" fill="#C98A1E" fillOpacity="0.65" />
            <rect x="176" y="96" width="9" height="24" rx="1.5" fill="#4C87A8" fillOpacity="0.65" />
            <circle cx="204" cy="108" r="9.5" fill="#FAF6EE" fillOpacity="0.85" stroke="#A86514" strokeWidth="1.5" />
            <line x1="204" y1="108" x2="210" y2="102" stroke="#263B35" strokeWidth="1.4" strokeLinecap="round" />
          </g>

          {/* Arched Castle Window Overlooking Knowledge Kingdom (Unobstructed Center-Stage!) */}
          <g>
            <path
              d="M240 152 V68 A54 54 0 0 1 348 68 V152 Z"
              fill="#DFD2BC"
              fillOpacity="0.7"
              stroke="#8B654A"
              strokeOpacity="0.55"
              strokeWidth="2.2"
            />
            <g clipPath="url(#cw-arch-clip)">
              <rect x="246" y="18" width="96" height="134" fill="url(#cw-window-sky)" />
              <circle cx="310" cy="48" r="13" fill="#FFF3C4" opacity="0.94" />
              <path
                className="animate-workshop-cloud"
                d="M258 55 C253 55 252 49 257 48 C259 42 268 41 272 46 C276 43 284 44 285 50 C290 50 290 55 284 55 Z"
                fill="#FFFDF8"
                fillOpacity="0.9"
              />
              <path d="M242 114 Q276 86 310 106 T346 100 V150 H242 Z" fill="#A9BC8E" opacity="0.78" />
              <rect x="270" y="76" width="14" height="28" fill="#EFE4CC" stroke="#8B654A" strokeOpacity="0.5" strokeWidth="1" />
              <polygon points="268,76 277,62 286,76" fill="#C66D51" opacity="0.88" />
              <line x1="277" y1="62" x2="277" y2="53" stroke="#6B4D36" strokeWidth="1.2" />
              <polygon points="277,53 286,56 277,59" fill="#E5A93B" />
              <path d="M242 130 Q278 110 314 126 T346 120 V150 H242 Z" fill="#78977A" opacity="0.86" />
            </g>

            <line x1="294" y1="22" x2="294" y2="150" stroke="#6B4D36" strokeOpacity="0.45" strokeWidth="1.6" />
            <line x1="248" y1="90" x2="340" y2="90" stroke="#6B4D36" strokeOpacity="0.4" strokeWidth="1.4" />
            <path d="M248 150 V68 A46 46 0 0 1 340 68 V150 Z" fill="none" stroke="#6B4D36" strokeOpacity="0.55" strokeWidth="2.2" />

            <path
              className="animate-workshop-curtain"
              d="M248 24 H266 C264 60 256 100 259 148 H248 Z"
              fill="#C66D51"
              fillOpacity="0.38"
            />
            <path
              className="animate-workshop-curtain"
              d="M340 24 H322 C324 60 332 100 329 148 H340 Z"
              fill="#C66D51"
              fillOpacity="0.36"
            />

            <polygon
              className="animate-workshop-sunbeam"
              points="276,36 334,36 254,182 172,182"
              fill="url(#cw-sunbeam-grad)"
            />
          </g>

          {/* Grand Mechanical Clock + Swinging Brass Pendulum + Interlocking Clockwork Gears (Open Middle-Right Stage!) */}
          <g>
            {/* Tall Oak & Brass Pendulum Case */}
            <rect
              x="372"
              y="22"
              width="76"
              height="128"
              rx="18"
              fill="#8B654A"
              fillOpacity="0.18"
              stroke="#8B654A"
              strokeOpacity="0.52"
              strokeWidth="1.8"
            />
            {/* Swinging Brass Pendulum */}
            <g className="animate-workshop-pendulum">
              <line x1="410" y1="80" x2="410" y2="128" stroke="#9E6B12" strokeWidth="2.2" />
              <circle cx="410" cy="132" r="10" fill="#E5A93B" fillOpacity="0.9" stroke="#6B4D36" strokeWidth="1.4" />
              <circle cx="410" cy="132" r="4" fill="#FAF6EE" fillOpacity="0.75" />
            </g>

            {/* Grand Clock Face */}
            <circle cx="410" cy="52" r="29" fill="#FAF6EE" fillOpacity="0.95" stroke="#9E6B12" strokeWidth="3" />
            <circle cx="410" cy="52" r="23" fill="none" stroke="#8B654A" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="2 4" />
            <line x1="410" y1="52" x2="422" y2="46" stroke="#263B35" strokeWidth="2.2" strokeLinecap="round" />
            <line
              x1="410"
              y1="52"
              x2="410"
              y2="33"
              stroke="#A86514"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="animate-workshop-clock-min"
            />
            <circle cx="410" cy="52" r="3" fill="#9E6B12" />

            {/* Three Interlocking Brass & Copper Gears */}
            <g className="animate-workshop-gear-cw" opacity="0.78">
              <circle cx="476" cy="56" r="20" fill="#F4CA54" fillOpacity="0.15" stroke="#B87C16" strokeWidth="5.5" strokeDasharray="6 4" />
              <circle cx="476" cy="56" r="8" fill="#FAF6EE" fillOpacity="0.78" stroke="#8B654A" strokeWidth="1.5" />
            </g>
            <g className="animate-workshop-gear-ccw" opacity="0.72">
              <circle cx="508" cy="80" r="14" fill="#D8B995" fillOpacity="0.22" stroke="#9C5D2A" strokeWidth="4.5" strokeDasharray="4.5 3.5" />
              <circle cx="508" cy="80" r="5" fill="#C98A1E" fillOpacity="0.68" />
            </g>
            <g className="animate-workshop-gear-cw" opacity="0.65">
              <circle cx="474" cy="98" r="11" fill="none" stroke="#8B654A" strokeWidth="3.8" strokeDasharray="4 3" />
              <circle cx="474" cy="98" r="3.5" fill="#E5A93B" />
            </g>

            {/* Right-end Calipers, Gauge & Warm Brass Lamp beside Utility Buttons */}
            <circle cx="814" cy="44" r="15" fill="#FAF6EE" fillOpacity="0.86" stroke="#8B654A" strokeWidth="2" />
            <line
              x1="814"
              y1="44"
              x2="814"
              y2="33"
              stroke="#C66D51"
              strokeWidth="1.6"
              strokeLinecap="round"
              className="animate-workshop-needle"
              style={{ transformOrigin: '814px 44px' }}
            />
            <circle cx="814" cy="44" r="2" fill="#263B35" />

            <path d="M846 152 V112 Q846 96 830 94" stroke="#6B4D36" strokeOpacity="0.72" strokeWidth="2.6" fill="none" strokeLinecap="round" />
            <path d="M814 96 L836 85 L843 102 L819 107 Z" fill="#C98A1E" fillOpacity="0.85" stroke="#6B4D36" strokeOpacity="0.65" strokeWidth="1.3" />
            <ellipse cx="818" cy="132" rx="38" ry="20" fill="#F4CA54" fillOpacity="0.2" />
          </g>

          {/* Foreground Oak Workbench Timber Plank */}
          <rect x="0" y="152" width="880" height="32" fill="#8B654A" fillOpacity="0.22" />
          <line x1="0" y1="152" x2="880" y2="152" stroke="#8B654A" strokeOpacity="0.45" strokeWidth="1.8" />
        </svg>

        {/* Readable contrast scrim leaving center clockwork showcase bright & clear */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FAF6EE]/95 via-[#FAF6EE]/65 to-[#FAF6EE]/25 lg:from-[#FAF6EE]/92 lg:via-[#FAF6EE]/12 lg:to-[#FAF6EE]/78 dark:from-[#161E21]/95 dark:via-[#161E21]/70 dark:to-[#161E21]/30 dark:lg:from-[#161E21]/92 dark:lg:via-[#161E21]/18 dark:lg:to-[#161E21]/78"
        />

        {/* Foreground Content Strip */}
        <div className="relative z-10 px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Authentic Rara Mascot + Clockwork Workshop Title */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#FAF6EE]/95 dark:bg-[#1D272A] border border-[#8B654A]/55 dark:border-[#3A4A44] flex items-center justify-center p-1 shadow-xs"
              aria-hidden="true"
            >
              <div className="scale-90">
                <CapybaraMascot
                  expression="coding"
                  size="sm"
                  animation="breathing"
                  interactive={false}
                />
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#6B4D36] dark:text-[#D8B995]">
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3 h-3 text-[#C98A1E]" />
                  <span>Knowledge Kingdom · Bengkel Mekanik</span>
                </span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="text-[#4B6B4D] dark:text-[#9FC0A1]">
                  {activeDesk.kingdomLink}
                </span>
              </div>

              <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#263B35] dark:text-[#F7F0E4] leading-tight mt-0.5">
                Rara&apos;s Clockwork Workshop
              </h1>

              <p className="text-xs sm:text-[13px] text-[#5C493A] dark:text-slate-300 mt-0.5 max-w-md">
                Yuk, coba ide barumu. Tulis kode, jalankan, dan lihat hasilnya di sini.
              </p>
            </div>
          </div>

          {/* Right: Compact Workshop Utility Controls */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onOpenSeals}
              className="workshop-tactile-btn min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FAF6EE]/95 dark:bg-[#1B2428]/95 border border-[#8B654A]/50 dark:border-[#34443F] hover:border-[#C98A1E] text-xs font-semibold text-[#263B35] dark:text-[#F7F0E4] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              title="Lihat Segel Penemuan Workshop"
            >
              <Award className="w-3.5 h-3.5 text-[#C98A1E]" />
              <span>Segel Penemuan</span>
              <span className="font-mono tabular-nums text-[11px] text-[#8B654A] dark:text-[#E9B98F]">
                {unlockedSealsCount}/{totalSealsCount}
              </span>
            </motion.button>

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onToggleNotebook}
              aria-expanded={isNotebookOpen}
              className={`workshop-tactile-btn min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
                isNotebookOpen
                  ? 'bg-[#263B35] text-[#F7F0E4] border-[#263B35] dark:bg-[#78977A] dark:text-[#111827] dark:border-[#78977A]'
                  : 'bg-[#FAF6EE]/95 dark:bg-[#1B2428]/95 border-[#8B654A]/50 dark:border-[#34443F] hover:border-[#597C5C] text-[#263B35] dark:text-[#F7F0E4]'
              }`}
              title="Buka atau tutup Experiment Notebook"
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Experiment Notebook</span>
            </motion.button>

            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onToggleFocusMode}
              className="workshop-tactile-btn min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FAF6EE]/95 dark:bg-[#1B2428]/95 border border-[#8B654A]/50 dark:border-[#34443F] hover:border-[#263B35] dark:hover:border-[#E5A93B] text-xs font-semibold text-[#263B35] dark:text-[#F7F0E4] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              title="Fokus pada Blueprint Desk dan Testing Chamber"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#597C5C] dark:text-[#E5A93B]" />
              <span>Mode Fokus</span>
            </motion.button>
          </div>
        </div>

        {/* Lower Antique Brass Trim */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-r from-[#8B654A]/45 via-[#C98A1E]/40 to-[#8B654A]/45 border-t border-[#8B654A]/30"
        />
      </div>

      {/* Language Selector Bar — Official Python, HTML5+CSS3 & JavaScript Logos */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 rounded-2xl border border-[#8B654A]/45 dark:border-[#2C3A36] bg-[#FAF6EE]/95 dark:bg-[#151D20] px-2.5 sm:px-3 py-2 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0">
          <span className="text-[11px] font-bold text-[#6B4D36] dark:text-[#D8B995] px-1 whitespace-nowrap shrink-0">
            Mau coba bahasa yang mana?
          </span>

          <div
            role="tablist"
            aria-label="Pilih Bahasa Pemrograman"
            className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 w-full sm:w-auto"
          >
            {WORKSHOP_ENGINE_LIST.map((desk) => {
              const isSelected = activeEngine === desk.id;
              return (
                <button
                  key={desk.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`engine-tab-${desk.id}`}
                  onClick={() => onSelectEngine(desk.id)}
                  className={`relative rounded-xl px-2 sm:px-3 py-1.5 sm:py-2 text-left transition-colors cursor-pointer flex items-center gap-1.5 sm:gap-2.5 shrink-0 ${
                    isSelected
                      ? 'text-[#F7F0E4] dark:text-[#F7F0E4]'
                      : 'text-[#4F3E31] dark:text-slate-300 hover:bg-[#EFE6D5]/80 dark:hover:bg-[#1B2528]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="workshop-desk-active-tab"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-[#263B35] dark:bg-[#1E2C2F] border border-[#263B35] dark:border-[#E5A93B]/45 shadow-xs"
                    />
                  )}

                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full z-10"
                      style={{
                        background:
                          desk.id === 'html-css'
                            ? `linear-gradient(90deg, ${desk.accentHex}, ${desk.secondaryAccentHex})`
                            : desk.accentHex,
                      }}
                    />
                  )}

                  {/* Official SVG Tech Logo Badge */}
                  <span className="relative z-10 h-6 sm:h-7 px-1 sm:px-1.5 rounded-lg bg-white dark:bg-[#12181B] flex items-center justify-center shrink-0 border border-[#D8B995]/65 dark:border-[#303E3A] shadow-2xs">
                    <EngineTechBadge engine={desk.id} size={17} />
                  </span>

                  <span className="relative z-10 min-w-0">
                    <span className="block text-[11px] sm:text-[13px] font-bold whitespace-nowrap">
                      {desk.shortName}
                    </span>
                    <span
                      className={`hidden lg:block text-[10px] whitespace-nowrap ${
                        isSelected ? 'text-[#D8B995]' : 'text-[#8B654A] dark:text-slate-400'
                      }`}
                    >
                      {desk.deskName}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="hidden xl:flex items-center gap-2 pr-2 text-xs text-[#605043] dark:text-slate-300 shrink-0">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: activeDesk.accentHex }}
            aria-hidden="true"
          />
          <span className="font-semibold text-[#263B35] dark:text-[#F7F0E4]">
            {activeDesk.deskName}
          </span>
          <span className="text-[#8B654A]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-[11px]">{activeDesk.runtimeLabel}</span>
        </div>
      </div>
    </section>
  );
}
