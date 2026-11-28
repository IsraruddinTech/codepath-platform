import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Award, Coins } from 'lucide-react';
import {
  buildExplorerCollection,
  type ExplorerSealItem,
  type KingdomRegionConfig,
  type LearningMilestonesSummary,
} from './knowledge-kingdom-data';

interface ExplorersCollectionProps {
  region: KingdomRegionConfig;
  isAuthenticated: boolean;
  progressLoaded: boolean;
  milestonesSummary: LearningMilestonesSummary;
  coinBalance: number | null;
}

/**
 * Bespoke illustrated royal artifact / medallion / wax seal per achievement tier.
 * Unlocked items glow with warm brass/sage hues; locked items show quiet parchment linework.
 */
function RoyalArtifactEmblem({
  item,
  accentHex,
}: {
  item: ExplorerSealItem;
  accentHex: string;
}) {
  const unlocked = item.unlocked;
  const stroke = unlocked ? '#263B35' : '#967D62';
  const rimFill = unlocked ? '#F4CA54' : '#EFE5D0';
  const innerFill = unlocked ? '#FFFDF8' : '#F6EEDF';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 72 68"
      className="w-16 h-15 shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5"
      fill="none"
    >
      {/* Velvet Ribbon Backing on Unlocked Artifacts */}
      {unlocked && (
        <>
          <path
            d="M25 46 L20 63 L29 58 L36 63 V46"
            fill="#5D7A5F"
            stroke="#263B35"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M47 46 L52 63 L43 58 L36 63 V46"
            fill="#476349"
            stroke="#263B35"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </>
      )}

      {/* Medallion / Wax Seal Outer Rim */}
      <circle
        cx="36"
        cy="30"
        r="22"
        fill={unlocked ? accentHex : '#EDE2CC'}
        fillOpacity={unlocked ? 0.22 : 0.72}
        stroke={stroke}
        strokeWidth={unlocked ? '1.8' : '1.3'}
        strokeDasharray={unlocked ? undefined : '4 3'}
      />
      <circle
        cx="36"
        cy="30"
        r="17"
        fill={innerFill}
        stroke={unlocked ? rimFill : stroke}
        strokeWidth={unlocked ? '2.2' : '1.2'}
        strokeOpacity={unlocked ? 0.95 : 0.45}
      />

      {/* Individual Royal Emblem */}
      {item.id === 'first_lesson' && (
        <path
          d="M25 24 Q35 21 36 26 Q37 21 47 24 L46 37 Q36 33 36 39 Q36 33 26 37 Z"
          fill={unlocked ? '#E9B98F' : 'none'}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}

      {item.id === 'first_module' && (
        <>
          <rect
            x="27"
            y="21"
            width="18"
            height="18"
            rx="2.5"
            fill={unlocked ? '#78977A' : 'none'}
            fillOpacity={unlocked ? 0.35 : 0}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <path
            d="M31 27 H41 M31 32 H39"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </>
      )}

      {item.id === 'five_lessons' && (
        <path
          d="M29 21 H43 V39 L36 34.5 L29 39 Z"
          fill={unlocked ? '#E9B98F' : 'none'}
          fillOpacity={unlocked ? 0.65 : 0}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}

      {item.id === 'complete_station' && (
        <path
          d="M24 36 L27 23 L32 29 L36 21 L40 29 L45 23 L48 36 Z"
          fill={unlocked ? '#F4CA54' : 'none'}
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/**
 * THE ROYAL TROPHY ROOM
 * Warm wooden display shelf & parchment showcase for genuine learning milestones, badges, and coins.
 * Zero duplicated progress bars, zero fabricated unlocks, zero identical SaaS stat cards.
 */
export function ExplorersCollection({
  region,
  isAuthenticated,
  progressLoaded,
  milestonesSummary,
  coinBalance,
}: ExplorersCollectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const canEvaluate = isAuthenticated && progressLoaded;
  const seals = buildExplorerCollection(milestonesSummary, canEvaluate);
  const unlockedCount = seals.filter((s) => s.unlocked).length;

  return (
    <motion.section
      aria-label="The Royal Trophy Room"
      data-testid="explorers-collection"
      initial={prefersReducedMotion ? false : { opacity: 0.94, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      className="relative"
    >
      <div
        data-testid="royal-trophy-room"
        className="relative rounded-[26px] border border-[#B89265]/75 dark:border-slate-700 bg-gradient-to-b from-[#FAF2E1] via-[#F5EAD3] to-[#EFE0C3] dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 shadow-[0_14px_34px_-22px_rgba(78,56,34,0.28)] dark:shadow-none overflow-hidden"
      >
        {/* Top Carved Oak Cornice Strip */}
        <div
          aria-hidden="true"
          className="h-2.5 w-full bg-gradient-to-r from-[#8B654A] via-[#A47958] to-[#8B654A] dark:from-slate-800 dark:via-slate-700 dark:to-slate-800"
        />

        <div className="px-4 py-4 sm:px-8 sm:py-6 space-y-5">
          {/* Trophy Room Header */}
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[#C9AD84]/55 dark:border-slate-800 pb-3.5">
            <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-1">
              <Award className={`w-4 h-4 shrink-0 ${region.accentTextClass}`} aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#263B35] dark:text-[#F7F0E4] tracking-tight">
                The Royal Trophy Room
              </h2>
              <span aria-hidden="true" className="text-[#C9A47C] dark:text-slate-600">
                ·
              </span>
              <span className="text-xs font-medium text-[#605043] dark:text-slate-400">
                Lemari Lencana &amp; Penemuan Kerajaan ({region.regionName})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#605043] dark:text-slate-400">
              {canEvaluate ? (
                <>
                  <span className="tabular-nums font-semibold text-[#263B35] dark:text-slate-200">
                    {unlockedCount} dari {seals.length} trofi terpasang
                  </span>
                  {milestonesSummary.recentUnlockedBadgeTitle && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Lencana terbaru: {milestonesSummary.recentUnlockedBadgeTitle}</span>
                    </>
                  )}
                  {coinBalance !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-[#8B654A] dark:text-[#E9B98F]">
                        <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {coinBalance} Koin
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span>Masuk ke akunmu untuk mengumpulkan trofi &amp; lencana asli</span>
              )}
            </div>
          </div>

          {/* Warm Wooden Display Shelf & Parchment Name Plaques */}
          <div className="relative">
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pb-3">
              {seals.map((seal) => (
                <div
                  key={seal.id}
                  data-testid={`collection-seal-${seal.id}`}
                  data-unlocked={seal.unlocked ? 'true' : 'false'}
                  className="group flex flex-col items-center text-center"
                >
                  {/* Artifact Resting on Shelf */}
                  <div className="relative flex flex-col items-center">
                    <RoyalArtifactEmblem item={seal} accentHex={region.accentHex} />
                    {/* Small Brass Shelf Pedestal */}
                    <span
                      aria-hidden="true"
                      className={`mt-1 w-14 h-1.5 rounded-t-sm border-t ${
                        seal.unlocked
                          ? 'bg-[#C99B4E]/90 border-[#E9B98F]'
                          : 'bg-[#B99E7D]/70 border-[#D8B995]'
                      }`}
                    />
                  </div>

                  {/* Parchment Display Plaque Below Shelf Edge */}
                  <div className="mt-3 space-y-0.5 max-w-[210px]">
                    <h3
                      className={`text-sm font-bold leading-snug ${
                        seal.unlocked
                          ? 'text-[#263B35] dark:text-[#F7F0E4]'
                          : 'text-[#605043] dark:text-slate-300'
                      }`}
                    >
                      {seal.title}
                    </h3>
                    <p className="text-xs text-[#605043] dark:text-slate-400 leading-snug">
                      {seal.subtitle}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-[#8B654A] dark:text-slate-500 pt-0.5">
                      {seal.unlocked ? 'Terpasang di lemari' : seal.progressText}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Horizontal Oak Wood Shelf Ledge Sitting Beneath Brass Pedestals */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-[67px] inset-x-0 h-2.5 rounded-full bg-gradient-to-b from-[#9E7554] via-[#835E40] to-[#6B4A31] dark:from-slate-700 dark:to-slate-800 shadow-[0_4px_10px_-2px_rgba(77,55,38,0.35)] z-0 pointer-events-none opacity-90"
            />
          </div>

          {(!canEvaluate || unlockedCount === 0) && (
            <p
              data-testid="collection-empty-note"
              className="text-xs italic text-[#8B654A] dark:text-slate-400 pt-1 text-center sm:text-left"
            >
              Lemari trofi masih menanti penemuan pertamamu — setiap materi dan bab yang kamu selesaikan akan memajang trofi dan lencana asli di rak ini.
            </p>
          )}
        </div>
      </div>
    </motion.section>
  );
}
