import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  HomepageTrackCardItem,
  TrackLanguageKey,
} from './homepage-data';

interface LearningPathsSectionProps {
  tracks: HomepageTrackCardItem[];
  onSelectPathToStart: (slug: string) => void;
}

const ACCENT_STYLES: Record<
  HomepageTrackCardItem['accentTone'],
  {
    surfaceTint: string;
    taglineColor: string;
  }
> = {
  peach: {
    surfaceTint: 'bg-[#FCF7EE] dark:bg-[#1B2434]',
    taglineColor: 'text-[#8B5E2E] dark:text-[#F4CCA4]',
  },
  sage: {
    surfaceTint: 'bg-[#F5F9F3] dark:bg-[#18252E]',
    taglineColor: 'text-[#4B6B4E] dark:text-[#A9D4AC]',
  },
  forest: {
    surfaceTint: 'bg-[#F2F7F6] dark:bg-[#162430]',
    taglineColor: 'text-[#263B35] dark:text-[#7CE0D3]',
  },
  cocoa: {
    surfaceTint: 'bg-[#F8F3EC] dark:bg-[#1E2332]',
    taglineColor: 'text-[#6F4C33] dark:text-[#E5C5A1]',
  },
};

/**
 * Clean Programming Language Icons (Zero Rara repetition, zero stars/sparkles, zero code blocks).
 */
function LanguageIcon({ languageKey }: { languageKey: TrackLanguageKey }) {
  switch (languageKey) {
    case 'javascript':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="w-15 h-15"
          fill="none"
        >
          <rect
            x="10"
            y="10"
            width="60"
            height="60"
            rx="16"
            fill="#F4CA54"
            stroke="#263B35"
            strokeWidth="2.6"
          />
          <text
            x="45"
            y="54"
            textAnchor="middle"
            fontSize="26"
            fontWeight="900"
            fill="#263B35"
            fontFamily="var(--font-sans)"
            letterSpacing="-1"
          >
            JS
          </text>
          <path
            d="M19 24 Q25 19 32 22"
            stroke="#263B35"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeOpacity="0.4"
          />
        </svg>
      );

    case 'html':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="w-15 h-15"
          fill="none"
        >
          <path
            d="M14 12 H66 L61 62 L40 70 L19 62 Z"
            fill="#E37B54"
            stroke="#263B35"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M40 17 H60 L56 58 L40 64 Z"
            fill="#EE936E"
            fillOpacity="0.5"
          />
          <path
            d="M32 32 L24 40 L32 48"
            stroke="#FAF6EE"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M48 32 L56 40 L48 48"
            stroke="#FAF6EE"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M43 29 L37 51"
            stroke="#FAF6EE"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'css':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="w-15 h-15"
          fill="none"
        >
          <path
            d="M14 12 H66 L61 62 L40 70 L19 62 Z"
            fill="#3B828D"
            stroke="#263B35"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M40 17 H60 L56 58 L40 64 Z"
            fill="#56A2AC"
            fillOpacity="0.45"
          />
          <path
            d="M27 29 H53 L50 41 H34 M51 41 L48 53 L40 56 L32 53 L31 48"
            stroke="#FAF6EE"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'python':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 80 80"
          className="w-15 h-15"
          fill="none"
        >
          <path
            d="M40 11 C28 11 26 16 26 23 V30 H42 V34 H22 C15 34 11 39 11 48 C11 57 16 61 23 61 H29 V50 C29 44 34 39 41 39 H54 C60 39 63 36 63 30 V22 C63 14 54 11 40 11 Z"
            fill="#3C6B73"
            stroke="#263B35"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M40 69 C52 69 54 64 54 57 V50 H38 V46 H58 C65 46 69 41 69 32 C69 23 64 19 57 19 H51 V30 C51 36 46 41 39 41 H26 C20 41 17 44 17 50 V58 C17 66 26 69 40 69 Z"
            fill="#EBB354"
            stroke="#263B35"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="33" cy="21" r="2.6" fill="#FAF6EE" />
          <circle cx="47" cy="59" r="2.6" fill="#263B35" />
        </svg>
      );
  }
}

interface TrackCardProps {
  track: HomepageTrackCardItem;
  index: number;
  onSelect: (slug: string) => void;
}

function TrackCard({ track, index, onSelect }: TrackCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const style = ACCENT_STYLES[track.accentTone];

  return (
    <motion.article
      data-testid={`track-card-${track.slug}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        duration: 0.48,
        delay: prefersReducedMotion ? 0 : index * 0.07,
        ease: [0.16, 1, 0.3, 1],
      }}
      whileHover={prefersReducedMotion ? undefined : { y: -5 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group rounded-3xl ${style.surfaceTint} border border-[#D8B995]/45 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between gap-6 transition-shadow duration-200 hover:shadow-lg hover:shadow-[#263B35]/8`}
    >
      <div className="space-y-5">
        {/* Top Row: Clean Language Icon + Quiet Unboxed Metadata */}
        <div className="flex items-start justify-between gap-3">
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : hovered
                  ? { y: -4, rotate: -3, scale: 1.05 }
                  : { y: 0, rotate: 0, scale: 1 }
            }
            transition={{ type: 'spring', stiffness: 340, damping: 20 }}
          >
            <LanguageIcon languageKey={track.languageKey} />
          </motion.div>

          <p className="text-xs text-[#6B5A4D] dark:text-slate-400 text-right pt-1 whitespace-nowrap">
            {track.difficulty} · {track.moduleSummary}
          </p>
        </div>

        {/* Title, Subtitle, & Natural Description */}
        <div className="space-y-2">
          <div>
            <h3 className="text-xl font-extrabold text-[#263B35] dark:text-[#F5EBDD] tracking-tight">
              {track.name}
            </h3>
            <p className={`text-xs font-semibold mt-0.5 ${style.taglineColor}`}>
              {track.tagline}
            </p>
          </div>
          <p className="text-sm text-[#56473B] dark:text-slate-300 leading-relaxed">
            {track.description}
          </p>
        </div>
      </div>

      {/* Single Quiet Tactile Action Button */}
      <motion.button
        type="button"
        whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
        onClick={() => onSelect(track.slug)}
        data-testid={`track-cta-${track.slug}`}
        className="w-full inline-flex items-center justify-between px-4 py-3 rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-[#D8B995]/50 dark:border-slate-700/80 text-[#263B35] dark:text-[#F5EBDD] group-hover:bg-[#263B35] group-hover:text-[#F7F0E4] group-hover:border-[#263B35] dark:group-hover:bg-[#20B8A6] dark:group-hover:text-[#0F172A] dark:group-hover:border-[#20B8A6] font-bold text-sm cursor-pointer whitespace-nowrap transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A]"
      >
        <span>Mulai {track.name}</span>
        <ArrowRight className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
      </motion.button>
    </motion.article>
  );
}

export function LearningPathsSection({
  tracks,
  onSelectPathToStart,
}: LearningPathsSectionProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="jalur-belajar"
      className="relative bg-[#FAF6EE] dark:bg-[#151E2E] py-18 sm:py-24 scroll-mt-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Left-Aligned Editorial Header (Breaks Centered Repetition) */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 sm:mb-12"
        >
          <div className="space-y-2 max-w-xl">
            <p className="text-sm font-semibold text-[#5D7A5F] dark:text-[#20B8A6]">
              Pilihan Bahasa
            </p>
            <h2 className="text-balance text-3xl sm:text-4xl font-extrabold tracking-[-0.02em] text-[#263B35] dark:text-[#F5EBDD]">
              Mau Mulai dari Bahasa Apa?
            </h2>
          </div>

          <p className="text-sm sm:text-base text-[#5F5043] dark:text-slate-300 leading-relaxed max-w-[38ch]">
            Empat jalur dasar yang disusun urut. Pilih satu dulu, sisanya bisa
            menyusul.
          </p>
        </motion.div>

        {/* 4 Clean Editorial Language Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {tracks.map((track, idx) => (
            <TrackCard
              key={track.slug}
              track={track}
              index={idx}
              onSelect={onSelectPathToStart}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
