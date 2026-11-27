import React from 'react';
import { motion } from 'motion/react';
import {
  MAP_TRAIL_SVG_PATH,
  MAP_VIEWBOX,
  TREASURE_CHECKPOINTS,
  TreasureCheckpoint,
  TreasureCheckpointId,
  computeTrailDashOffset,
} from './treasure-map-data';

interface TreasureMapArtworkProps {
  activeCheckpointId: TreasureCheckpointId | null;
  trailProgress: number;
  prefersReducedMotion: boolean;
  onSelectCheckpoint: (id: TreasureCheckpointId) => void;
}

const ESTIMATED_TRAIL_LENGTH = 1380;

export function TreasureMapArtwork({
  activeCheckpointId,
  trailProgress,
  prefersReducedMotion,
  onSelectCheckpoint,
}: TreasureMapArtworkProps) {
  const isTreasureOpen = activeCheckpointId === 'treasure-island';
  const dashOffset = computeTrailDashOffset(ESTIMATED_TRAIL_LENGTH, trailProgress);

  return (
    <svg
      viewBox={`0 0 ${MAP_VIEWBOX.width} ${MAP_VIEWBOX.height}`}
      className="w-full h-full block select-none"
      role="img"
      aria-label="Peta Harta Karun Interaktif CodePath dengan lima checkpoint petualangan"
    >
      <defs>
        {/* Warm parchment ocean gradient */}
        <linearGradient id="cp-map-sea" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DDECE6" />
          <stop offset="55%" stopColor="#CBE1DA" />
          <stop offset="100%" stopColor="#B8D5CC" />
        </linearGradient>

        {/* Warm main island parchment-meadow gradient */}
        <linearGradient id="cp-map-land" x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#F6EEDB" />
          <stop offset="55%" stopColor="#EFE4CA" />
          <stop offset="100%" stopColor="#E6D7B7" />
        </linearGradient>

        {/* Sandy beach gradient for Treasure Island */}
        <linearGradient id="cp-map-sand" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F8E7C3" />
          <stop offset="100%" stopColor="#EAC696" />
        </linearGradient>

        {/* River stream gradient */}
        <linearGradient id="cp-map-river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7BB7B2" />
          <stop offset="100%" stopColor="#5D9EA0" />
        </linearGradient>

        {/* Illuminated golden-forest route gradient */}
        <linearGradient id="cp-map-trail-glow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#5D7A5F" />
          <stop offset="55%" stopColor="#D6954B" />
          <stop offset="100%" stopColor="#E5A93C" />
        </linearGradient>
      </defs>

      {/* 1. SEA / PARCHMENT OCEAN BACKDROP */}
      <rect
        x="0"
        y="0"
        width={MAP_VIEWBOX.width}
        height={MAP_VIEWBOX.height}
        fill="url(#cp-map-sea)"
      />

      {/* Subtle ocean current wave ripples */}
      <g
        stroke="#7BA9A1"
        strokeOpacity="0.4"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      >
        <path
          d="M45 96 Q70 88 95 96 T145 96"
          strokeDasharray="12 12"
          className="animate-map-water"
        />
        <path
          d="M950 92 Q980 84 1010 92 T1070 92"
          strokeDasharray="10 14"
          className="animate-map-water"
        />
        <path
          d="M845 572 Q885 562 925 572 T1005 572"
          strokeDasharray="14 10"
          className="animate-map-water"
        />
        <path
          d="M1085 280 Q1115 272 1145 280"
          strokeDasharray="10 10"
          className="animate-map-water"
        />
      </g>

      {/* Ornamental Parchment Compass Rose (Bottom-Left) */}
      <g transform="translate(86, 602)" opacity="0.58">
        <circle cx="0" cy="0" r="34" fill="none" stroke="#263B35" strokeWidth="1.5" strokeDasharray="3 4" />
        <circle cx="0" cy="0" r="26" fill="#F7F0E4" fillOpacity="0.45" stroke="#263B35" strokeWidth="1.2" />
        <polygon points="0,-24 5,-5 0,-9 -5,-5" fill="#263B35" />
        <polygon points="0,24 5,5 0,9 -5,5" fill="#78977A" />
        <polygon points="-24,0 -5,-5 -9,0 -5,5" fill="#8B654A" />
        <polygon points="24,0 5,-5 9,0 5,5" fill="#8B654A" />
        <text x="0" y="-29" textAnchor="middle" fontSize="9" fontWeight="800" fill="#263B35">
          N
        </text>
      </g>

      {/* 2. MAIN ADVENTURE CONTINENT (Starting Village -> Forest -> Bridge -> Mountain) */}
      <g>
        {/* Shoreline shadow */}
        <path
          d="M 74 445 C 62 320, 128 190, 265 135 C 405 78, 565 112, 695 102 C 815 92, 922 128, 938 225 C 950 302, 872 372, 818 455 C 765 538, 635 584, 495 578 C 345 572, 232 588, 138 545 C 88 522, 78 485, 74 445 Z"
          fill="#96BEB3"
          transform="translate(0, 10)"
        />
        {/* Warm main landmass */}
        <path
          d="M 74 445 C 62 320, 128 190, 265 135 C 405 78, 565 112, 695 102 C 815 92, 922 128, 938 225 C 950 302, 872 372, 818 455 C 765 538, 635 584, 495 578 C 345 572, 232 588, 138 545 C 88 522, 78 485, 74 445 Z"
          fill="url(#cp-map-land)"
          stroke="#BFA886"
          strokeWidth="3.5"
        />
        {/* Rolling meadow green patches */}
        <ellipse cx="210" cy="462" rx="115" ry="62" fill="#DCE8D4" opacity="0.85" />
        <ellipse cx="395" cy="248" rx="140" ry="84" fill="#CBE0C5" opacity="0.85" />
        <ellipse cx="818" cy="228" rx="110" ry="70" fill="#D5E3CE" opacity="0.7" />

        {/* Subtle grass tufts & capybara trail footprints */}
        <g stroke="#6D8B70" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.6">
          <path d="M275 495 Q272 486 268 484 M278 495 Q280 485 284 484" />
          <path d="M498 182 Q495 174 491 172 M501 182 Q504 173 508 172" />
          <path d="M718 446 Q715 438 711 436 M721 446 Q724 437 728 436" />
        </g>
        <g fill="#9E825E" opacity="0.45">
          <ellipse cx="242" cy="368" rx="3.2" ry="2.2" transform="rotate(-38 242 368)" />
          <ellipse cx="256" cy="354" rx="3.2" ry="2.2" transform="rotate(-38 256 354)" />
          <ellipse cx="536" cy="352" rx="3.2" ry="2.2" transform="rotate(42 536 352)" />
          <ellipse cx="550" cy="366" rx="3.2" ry="2.2" transform="rotate(42 550 366)" />
          <ellipse cx="760" cy="284" rx="3.2" ry="2.2" transform="rotate(-48 760 284)" />
          <ellipse cx="772" cy="268" rx="3.2" ry="2.2" transform="rotate(-48 772 268)" />
        </g>
      </g>

      {/* 3. WINDING ANIMATED RIVER THROUGH THE VALLEY (Crossed at Challenge Bridge) */}
      <g>
        <path
          d="M 590 100 C 570 185, 650 250, 622 335 C 594 420, 658 495, 610 582"
          stroke="#6AA8A6"
          strokeWidth="36"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 590 100 C 570 185, 650 250, 622 335 C 594 420, 658 495, 610 582"
          stroke="url(#cp-map-river)"
          strokeWidth="26"
          strokeLinecap="round"
          fill="none"
        />
        {/* Moving sparkling river stream */}
        <path
          d="M 590 100 C 570 185, 650 250, 622 335 C 594 420, 658 495, 610 582"
          stroke="#EAF8F5"
          strokeOpacity="0.65"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="16 20"
          fill="none"
          className="animate-map-water"
        />
      </g>

      {/* 4. TREASURE ISLAND (Separated by a Cozy Lagoon with Stepping Stones) */}
      <g>
        {/* Stepping stones / wooden pier connecting across shallow turquoise lagoon */}
        <ellipse cx="944" cy="368" rx="16" ry="9" fill="#E6D5B8" stroke="#A68B64" strokeWidth="2" />
        <ellipse cx="972" cy="390" rx="14" ry="8" fill="#E6D5B8" stroke="#A68B64" strokeWidth="2" />

        {/* Island lagoon glow */}
        <ellipse cx="1042" cy="436" rx="134" ry="98" fill="#9BCAC1" fillOpacity="0.55" />
        {/* Island sand beach */}
        <path
          d="M 936 420 C 930 356, 1006 318, 1074 336 C 1142 354, 1172 414, 1148 476 C 1126 534, 1034 552, 974 514 C 940 492, 938 456, 936 420 Z"
          fill="url(#cp-map-sand)"
          stroke="#C99E67"
          strokeWidth="3.5"
        />
        {/* Inner lush green oasis */}
        <ellipse cx="1048" cy="426" rx="76" ry="52" fill="#C9DFBD" opacity="0.82" />
      </g>

      {/* 5. LANDMARK ILLUSTRATIONS */}

      {/* 5A. STARTING VILLAGE (Cottages, Chimney & Meadow) */}
      <g transform="translate(112, 396)">
        {/* Cottage 1 */}
        <rect x="6" y="34" width="38" height="28" rx="3" fill="#FAF4E6" stroke="#301E16" strokeWidth="2.2" />
        <polygon points="0,36 25,14 50,36" fill="#D98A63" stroke="#301E16" strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="19" y="44" width="12" height="18" rx="2" fill="#8B654A" stroke="#301E16" strokeWidth="1.8" />
        <circle cx="13" cy="45" r="3" fill="#F4CA54" stroke="#301E16" strokeWidth="1.2" />
        {/* Chimney + gentle smoke */}
        <rect x="34" y="16" width="7" height="12" fill="#8B654A" stroke="#301E16" strokeWidth="1.6" />
        <circle cx="38" cy="9" r="3.5" fill="#FFFFFF" fillOpacity="0.7" className="animate-hp-float-slow" />

        {/* Cottage 2 (smaller) */}
        <rect x="66" y="42" width="32" height="24" rx="3" fill="#FAF4E6" stroke="#301E16" strokeWidth="2" />
        <polygon points="61,44 82,25 103,44" fill="#78977A" stroke="#301E16" strokeWidth="2" strokeLinejoin="round" />
        <rect x="77" y="51" width="10" height="15" rx="1.5" fill="#8B654A" stroke="#301E16" strokeWidth="1.6" />

        {/* Swaying village pine */}
        <g className="animate-map-tree">
          <rect x="108" y="46" width="5" height="14" fill="#7C563B" />
          <polygon points="98,48 110.5,24 123,48" fill="#5D7A5F" stroke="#263B35" strokeWidth="1.8" strokeLinejoin="round" />
        </g>
      </g>

      {/* 5B. FOREST OF KNOWLEDGE (Swaying Layered Pines + Glowing Lanterns) */}
      <g transform="translate(310, 152)">
        {/* Back trees */}
        <g className="animate-map-tree">
          <rect x="30" y="64" width="6" height="18" fill="#6F4C33" />
          <polygon points="14,68 33,30 52,68" fill="#5D7A5F" stroke="#263B35" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="18,48 33,18 48,48" fill="#78977A" stroke="#263B35" strokeWidth="1.8" strokeLinejoin="round" />
        </g>
        <g className="animate-map-tree" style={{ animationDelay: '0.8s' }}>
          <rect x="116" y="60" width="6" height="18" fill="#6F4C33" />
          <polygon points="100,64 119,24 138,64" fill="#4A674E" stroke="#263B35" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="105,44 119,14 133,44" fill="#6E8F70" stroke="#263B35" strokeWidth="1.8" strokeLinejoin="round" />
        </g>
        <g className="animate-map-tree" style={{ animationDelay: '1.4s' }}>
          <rect x="74" y="44" width="6" height="16" fill="#6F4C33" />
          <polygon points="58,48 77,10 96,48" fill="#527256" stroke="#263B35" strokeWidth="2" strokeLinejoin="round" />
        </g>
        {/* Cozy lantern signpost */}
        <line x1="152" y1="88" x2="152" y2="56" stroke="#6F4C33" strokeWidth="3" strokeLinecap="round" />
        <line x1="152" y1="58" x2="164" y2="58" stroke="#6F4C33" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="164" cy="64" r="5" fill="#F4CA54" stroke="#301E16" strokeWidth="1.5" />
      </g>

      {/* 5C. CHALLENGE BRIDGE (Arched Timber Adventure Bridge Over River) */}
      <g transform="translate(574, 376)">
        {/* Bridge arch deck */}
        <path
          d="M 4 46 Q 48 18 92 46"
          stroke="#8B654A"
          strokeWidth="14"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 4 46 Q 48 18 92 46"
          stroke="#D8B995"
          strokeWidth="8"
          strokeDasharray="6 5"
          fill="none"
        />
        {/* Wooden railings & rope */}
        <path d="M 10 35 Q 48 10 86 35" stroke="#5A3F2C" strokeWidth="2.4" fill="none" />
        <line x1="12" y1="34" x2="12" y2="48" stroke="#301E16" strokeWidth="3" strokeLinecap="round" />
        <line x1="48" y1="20" x2="48" y2="34" stroke="#301E16" strokeWidth="3" strokeLinecap="round" />
        <line x1="84" y1="34" x2="84" y2="48" stroke="#301E16" strokeWidth="3" strokeLinecap="round" />
      </g>

      {/* 5D. BADGE MOUNTAIN (Twin Cozy Peaks + Fluttering Pennant + Golden Crest) */}
      <g transform="translate(744, 102)">
        {/* Rear peak */}
        <polygon
          points="72,118 126,34 176,118"
          fill="#6E8A78"
          stroke="#263B35"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <polygon points="111,58 126,34 141,58 131,52 126,58 120,52" fill="#FAF6EE" />
        {/* Main peak */}
        <polygon
          points="14,122 86,18 152,122"
          fill="#557263"
          stroke="#263B35"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        {/* Cozy snowcap */}
        <polygon points="65,48 86,18 106,48 96,42 86,50 76,42" fill="#FAF6EE" />
        {/* Summit flag */}
        <line x1="86" y1="18" x2="86" y2="-6" stroke="#301E16" strokeWidth="2.5" strokeLinecap="round" />
        <polygon
          points="86,-6 112,2 86,10"
          fill="#E9B98F"
          stroke="#301E16"
          strokeWidth="1.8"
          className="animate-map-flag"
        />
      </g>

      {/* 5E. TREASURE ISLAND PALMS & ANIMATED TREASURE CHEST */}
      <g transform="translate(1062, 348)">
        {/* Swaying island palm tree */}
        <g className="animate-map-tree">
          <path d="M 38 66 Q 46 38 34 14" stroke="#8B654A" strokeWidth="6" strokeLinecap="round" fill="none" />
          <path d="M 34 14 Q 12 6 6 20 Q 22 18 34 14 Z" fill="#6F946E" stroke="#263B35" strokeWidth="1.6" />
          <path d="M 34 14 Q 56 4 64 18 Q 48 18 34 14 Z" fill="#78977A" stroke="#263B35" strokeWidth="1.6" />
          <path d="M 34 14 Q 36 -4 52 2 Q 44 10 34 14 Z" fill="#89AC88" stroke="#263B35" strokeWidth="1.6" />
        </g>
      </g>

      {/* Animated Treasure Chest beside Treasure Island checkpoint */}
      <g transform="translate(1056, 424)" data-testid="treasure-chest-svg" data-open={isTreasureOpen ? 'true' : 'false'}>
        {/* Warm golden ground halo when opened */}
        {isTreasureOpen && (
          <circle
            cx="26"
            cy="24"
            r="32"
            fill="#F6CA5E"
            fillOpacity="0.28"
          />
        )}
        {/* Chest base */}
        <rect
          x="6"
          y="22"
          width="40"
          height="24"
          rx="4"
          fill="#8B5A3C"
          stroke="#301E16"
          strokeWidth="2.4"
        />
        <rect x="6" y="30" width="40" height="5" fill="#E5A93C" stroke="#301E16" strokeWidth="1.4" />
        {/* Chest lid (tilts open on arrival at Treasure Island!) */}
        <motion.g
          animate={
            isTreasureOpen
              ? { rotate: -34, y: -6 }
              : { rotate: 0, y: 0 }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 260, damping: 16 }
          }
          style={{ transformOrigin: '6px 22px' }}
        >
          <path
            d="M 4 22 C 4 10, 48 10, 48 22 Z"
            fill="#A66D49"
            stroke="#301E16"
            strokeWidth="2.4"
          />
          <rect x="21" y="18" width="10" height="8" rx="2" fill="#F4CA54" stroke="#301E16" strokeWidth="1.6" />
        </motion.g>
        {/* Floating golden coins when chest opens */}
        {isTreasureOpen && (
          <g>
            <circle cx="16" cy="4" r="5" fill="#F4CA54" stroke="#8B5A12" strokeWidth="1.5" className="animate-hp-coin" />
            <circle cx="34" cy="-2" r="6" fill="#F8D874" stroke="#8B5A12" strokeWidth="1.5" className="animate-hp-coin" style={{ animationDelay: '0.4s' }} />
            <circle cx="48" cy="10" r="4.5" fill="#E9B98F" stroke="#8B5A12" strokeWidth="1.4" className="animate-hp-coin" style={{ animationDelay: '0.9s' }} />
          </g>
        )}
      </g>

      {/* 6. WINDING ADVENTURE TRAIL PATH (Dashed Parchment + Animated Glowing Trail) */}
      <g>
        {/* Base dotted adventure trail */}
        <path
          d={MAP_TRAIL_SVG_PATH}
          fill="none"
          stroke="#B59B78"
          strokeOpacity="0.65"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray="10 12"
        />

        {/* Animated illuminated route following Rara's journey */}
        <motion.path
          d={MAP_TRAIL_SVG_PATH}
          fill="none"
          stroke="url(#cp-map-trail-glow)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={ESTIMATED_TRAIL_LENGTH}
          initial={false}
          animate={{ strokeDashoffset: dashOffset }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.9, ease: [0.22, 1, 0.36, 1] }
          }
        />
      </g>

      {/* 7. DRIFTING AMBIENT CLOUDS OVER MAP */}
      <g opacity="0.68" className="pointer-events-none">
        <path
          d="M 220 74 H 316 C 326 74 333 67 333 58 C 333 50 326 44 318 44 C 313 36 303 32 294 34 C 285 26 271 24 260 32 C 248 33 239 42 237 54 C 228 54 220 62 220 74 Z"
          fill="#FFFFFF"
          className="animate-hp-cloud"
        />
        <path
          d="M 960 158 H 1042 C 1051 158 1057 152 1057 144 C 1057 137 1051 132 1044 132 C 1039 125 1030 122 1022 124 C 1015 117 1003 116 994 123 C 984 124 976 132 974 142 C 966 142 960 149 960 158 Z"
          fill="#FFFFFF"
          className="animate-hp-cloud-reverse"
        />
      </g>

      {/* 8. FIVE INTERACTIVE CHECKPOINT MARKERS */}
      {TREASURE_CHECKPOINTS.map((cp: TreasureCheckpoint) => {
        const isActive = activeCheckpointId === cp.id;
        const isReached = trailProgress >= cp.trailFraction - 0.02;

        return (
          <g
            key={cp.id}
            transform={`translate(${cp.point.x}, ${cp.point.y})`}
            role="button"
            tabIndex={0}
            aria-label={`Buka checkpoint ${cp.name}: ${cp.subtitle}`}
            aria-pressed={isActive}
            data-testid={`map-checkpoint-${cp.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectCheckpoint(cp.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectCheckpoint(cp.id);
              }
            }}
            className="cursor-pointer focus:outline-none"
          >
            {/* Glowing beacon ring on active checkpoint */}
            {isActive && (
              <circle
                cx="0"
                cy="0"
                r="28"
                fill={cp.accentColor}
                fillOpacity="0.35"
                className="animate-map-beacon"
              />
            )}

            {/* Outer interactive hit target */}
            <circle cx="0" cy="0" r="24" fill="transparent" />

            {/* Marker Medallion */}
            <circle
              cx="0"
              cy="0"
              r={isActive ? 18 : 15}
              fill={isActive ? '#263B35' : isReached ? '#E9B98F' : '#FAF6EE'}
              stroke="#263B35"
              strokeWidth="3"
            />
            <text
              x="0"
              y="5"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill={isActive ? '#FAF6EE' : '#263B35'}
              fontFamily="var(--font-mono)"
            >
              {cp.code}
            </text>

            {/* Readable Checkpoint Name Banner */}
            <g transform="translate(0, 32)">
              <rect
                x="-68"
                y="-11"
                width="136"
                height="24"
                rx="12"
                fill={isActive ? '#263B35' : '#FAF6EE'}
                fillOpacity={isActive ? '0.96' : '0.94'}
                stroke={isActive ? '#E9B98F' : '#BFA886'}
                strokeWidth={isActive ? '2' : '1.5'}
              />
              <text
                x="0"
                y="4"
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="800"
                fill={isActive ? '#FAF6EE' : '#263B35'}
                fontFamily="var(--font-sans)"
              >
                {cp.name}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
