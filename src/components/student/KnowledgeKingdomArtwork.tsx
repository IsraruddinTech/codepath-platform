import React from 'react';
import {
  KINGDOM_REGIONS,
  KINGDOM_VIEWBOX,
  buildSmoothTrailSvgPath,
  type KingdomCameraMode,
  type KingdomCheckpoint,
  type KingdomPoint,
  type KingdomRegionKey,
} from './knowledge-kingdom-data';

interface KnowledgeKingdomArtworkProps {
  activeRegionKey: KingdomRegionKey;
  cameraMode: KingdomCameraMode;
  activeCheckpoints: KingdomCheckpoint[];
  selectedCheckpointId: string | null;
  progressAvailable: boolean;
  prefersReducedMotion: boolean;
  cameraPan?: KingdomPoint;
  onSelectRegion: (key: KingdomRegionKey) => void;
}

/**
 * Storybook Illustrated Fantasy Kingdom SVG Map (`1400 x 820`).
 * Peaceful Enchanted Kingdom world with:
 * - Soft pastel morning sky, warm sunrise glow, drifting white clouds, small birds, & distant hot air balloons
 * - Multi-layered sunlit snow-capped northern mountains, foothill mist, & rolling sage-green transition hills
 * - Continuous organic landmass connecting 4 storybook biomes + winding river + 4 arched bridges + northern watchtower
 * - Rich cobblestone/adventure curves synced 1-to-1 with Rara's shared Bezier trail engine
 */
export function KnowledgeKingdomArtwork({
  activeRegionKey,
  cameraMode,
  activeCheckpoints,
  selectedCheckpointId,
  progressAvailable,
  prefersReducedMotion,
  cameraPan = { x: 0, y: 0 },
  onSelectRegion,
}: KnowledgeKingdomArtworkProps) {
  const isOverview = cameraMode === 'overview';
  const regionDimOpacity = (key: KingdomRegionKey) =>
    isOverview || activeRegionKey === key ? 1 : 0.48;

  const activeRegion = KINGDOM_REGIONS[activeRegionKey];
  const activeTrailPath = buildSmoothTrailSvgPath(activeRegion.trailSamples);

  // Subtle background-only & outer-corner micro-parallax so paths, checkpoints, & Rara never drift out of sync
  const skyParallaxX = prefersReducedMotion ? 0 : Number((-cameraPan.x * 0.22).toFixed(2));
  const skyParallaxY = prefersReducedMotion ? 0 : Number((-cameraPan.y * 0.16).toFixed(2));
  const ridgeParallaxX = prefersReducedMotion ? 0 : Number((-cameraPan.x * 0.12).toFixed(2));
  const ridgeParallaxY = prefersReducedMotion ? 0 : Number((-cameraPan.y * 0.08).toFixed(2));
  const fgParallaxX = prefersReducedMotion ? 0 : Number((cameraPan.x * 0.04).toFixed(2));
  const fgParallaxY = prefersReducedMotion ? 0 : Number((cameraPan.y * 0.04).toFixed(2));

  // Compute progress illumination fraction along the active trail from real completed/active checkpoint
  let furthestActiveFraction = 0;
  if (progressAvailable && activeCheckpoints.length > 0) {
    let highestCompletedIdx = -1;
    activeCheckpoints.forEach((cp, idx) => {
      if (cp.status === 'COMPLETED' || cp.status === 'IN_PROGRESS') {
        highestCompletedIdx = idx;
      }
    });
    if (highestCompletedIdx >= 0) {
      furthestActiveFraction = activeCheckpoints[highestCompletedIdx].trailFraction;
    }
  } else if (!isOverview && selectedCheckpointId) {
    const sel = activeCheckpoints.find((c) => c.module.id === selectedCheckpointId);
    if (sel) furthestActiveFraction = sel.trailFraction;
  }

  return (
    <svg
      viewBox={`0 0 ${KINGDOM_VIEWBOX.width} ${KINGDOM_VIEWBOX.height}`}
      preserveAspectRatio="xMidYMid meet"
      className="w-full h-full block select-none"
      role="img"
      aria-label="Peta Dunia Rara's Knowledge Kingdom dengan empat wilayah bahasa pemrograman"
    >
      <defs>
        {/* Peaceful Morning Storybook Sky, Atmospheric Mist & Continuous Biome Washes */}
        <linearGradient id="kk-sky-wash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#DFEAF0" />
          <stop offset="50%" stopColor="#F4ECDB" />
          <stop offset="100%" stopColor="#EFE4CC" />
        </linearGradient>

        <radialGradient id="kk-sun-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF8DF" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#F7DDA0" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#F5DCA0" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="kk-mist-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFDF8" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#EFE6D3" stopOpacity="0" />
        </linearGradient>

        <linearGradient id="kk-unified-meadow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CBD4B2" />
          <stop offset="50%" stopColor="#C1CE9F" />
          <stop offset="100%" stopColor="#A9BC8E" />
        </linearGradient>

        <radialGradient id="kk-valley-glow" cx="35%" cy="62%" r="55%">
          <stop offset="0%" stopColor="#E8CF84" stopOpacity="0.96" />
          <stop offset="62%" stopColor="#D3C884" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#C4C995" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="kk-structure-glow" cx="38%" cy="48%" r="54%">
          <stop offset="0%" stopColor="#DFDBC2" stopOpacity="0.94" />
          <stop offset="68%" stopColor="#C3CBA9" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#B8C79F" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="kk-garden-glow" cx="56%" cy="54%" r="56%">
          <stop offset="0%" stopColor="#CCE1B8" stopOpacity="0.94" />
          <stop offset="68%" stopColor="#B4CFA2" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#AAC298" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="kk-forest-glow" cx="55%" cy="55%" r="56%">
          <stop offset="0%" stopColor="#93AF85" stopOpacity="0.94" />
          <stop offset="68%" stopColor="#819E77" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#93AF87" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="kk-river-water" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#90BAC8" />
          <stop offset="50%" stopColor="#7EA9B8" />
          <stop offset="100%" stopColor="#6D97A6" />
        </linearGradient>

        <filter id="kk-soft-shadow" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#5C4430" floodOpacity="0.16" />
        </filter>
      </defs>

      {/* ============================================================ */}
      {/* 1. PEACEFUL ENCHANTED SKY, MORNING SUN & WHITE CLOUDS        */}
      {/* ============================================================ */}
      <rect width={KINGDOM_VIEWBOX.width} height={KINGDOM_VIEWBOX.height} fill="url(#kk-sky-wash)" />

      {/* Warm Morning Sun & Far Atmospheric Mountain Horizon */}
      <g
        style={{
          transform: `translate3d(${skyParallaxX}px, ${skyParallaxY}px, 0)`,
          transition: 'transform 600ms ease-out',
        }}
      >
        {/* Warm Breathing Morning Halo */}
        <circle
          cx="152"
          cy="46"
          r="128"
          fill="url(#kk-sun-glow)"
          className={prefersReducedMotion ? '' : 'animate-kingdom-sunbeam'}
        />
        {/* Crisp Soft Morning Sun Disc */}
        <circle cx="152" cy="46" r="28" fill="#FFF7D8" fillOpacity="0.58" />
        <circle
          cx="152"
          cy="46"
          r="17"
          fill="#FFFDF0"
          stroke="#F4CA54"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />

        {/* Far Atmospheric Misty Horizon Range (Soft Sage-Blue Perspective) */}
        <path
          d="M-40 124 L65 56 L170 105 L285 38 L405 102 L515 54 L635 104 L760 36 L885 100 L1015 44 L1145 106 L1275 40 L1440 122 L1440 205 L-40 205 Z"
          fill="#C2CBC4"
          fillOpacity="0.6"
        />
      </g>

      {/* ============================================================ */}
      {/* 2. LAYERED SUNLIT MOUNTAINS, SNOW CAPS & ROLLING FOOTHILLS   */}
      {/* ============================================================ */}
      <g
        style={{
          transform: `translate3d(${ridgeParallaxX}px, ${ridgeParallaxY}px, 0)`,
          transition: 'transform 600ms ease-out',
        }}
        opacity="0.96"
      >
        <path
          d="M-30 154 L92 66 L202 126 L325 46 L448 122 L566 62 L682 110 L802 42 L928 112 L1054 52 L1174 114 L1292 48 L1430 142 L1430 212 L-30 212 Z"
          fill="#C4B9A2"
          stroke="#7D6D5B"
          strokeOpacity="0.3"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {/* Golden Morning Sunlit Western Mountain Slopes */}
        <path d="M92 66 L10 128 L76 112 Z" fill="#FFF3D2" fillOpacity="0.45" />
        <path d="M325 46 L235 112 L310 106 Z" fill="#FFF3D2" fillOpacity="0.44" />
        <path d="M566 62 L494 110 L552 106 Z" fill="#FFF3D2" fillOpacity="0.38" />
        <path d="M802 42 L724 102 L788 98 Z" fill="#FFF3D2" fillOpacity="0.4" />
        <path d="M1054 52 L982 104 L1042 98 Z" fill="#FFF3D2" fillOpacity="0.36" />

        {/* Alpine Ridge Shadow Facets */}
        <path d="M325 46 L448 122 L348 134 Z" fill="#A99E89" fillOpacity="0.42" />
        <path d="M566 62 L682 110 L584 124 Z" fill="#A99E89" fillOpacity="0.36" />
        <path d="M802 42 L928 112 L826 126 Z" fill="#A99E89" fillOpacity="0.44" />
        <path d="M1054 52 L1174 114 L1076 126 Z" fill="#A99E89" fillOpacity="0.4" />
        <path d="M1292 48 L1430 142 L1318 138 Z" fill="#A99E89" fillOpacity="0.4" />

        {/* Sun-Kissed Snow Caps */}
        <path d="M92 66 L128 96 L99 100 L76 88 L56 98 Z" fill="#FFFDF8" fillOpacity="0.86" />
        <path d="M325 46 L366 88 L330 92 L302 80 L282 90 Z" fill="#FFFDF8" fillOpacity="0.88" />
        <path d="M566 62 L598 92 L572 95 L548 84 L532 92 Z" fill="#FFFDF8" fillOpacity="0.8" />
        <path d="M802 42 L846 84 L810 88 L780 76 L758 86 Z" fill="#FFFDF8" fillOpacity="0.86" />
        <path d="M1054 52 L1096 90 L1062 94 L1032 82 L1012 92 Z" fill="#FFFDF8" fillOpacity="0.84" />
        <path d="M1292 48 L1336 88 L1302 92 L1272 80 L1252 90 Z" fill="#FFFDF8" fillOpacity="0.84" />

        {/* Rolling Green Foothills Transitioning into the Kingdom Meadow */}
        <path
          d="M-30 132 C108 102, 238 118, 368 104 C505 90, 622 114, 755 98 C895 82, 1022 114, 1168 96 C1288 84, 1368 108, 1430 100 L1430 175 L-30 175 Z"
          fill="#A9BF91"
          fillOpacity="0.72"
        />
        <path
          d="M-30 144 C135 120, 270 136, 420 116 C565 100, 700 124, 845 108 C995 94, 1145 124, 1295 106 L1430 116 L1430 175 L-30 175 Z"
          fill="#BACB9E"
          fillOpacity="0.82"
        />
      </g>

      {/* ============================================================ */}
      {/* 3. DRIFTING WHITE CLOUDS, HOT AIR BALLOONS, MIST & BIRDS     */}
      {/* ============================================================ */}
      {/* Natural Fluffy White Clouds (Varied Lanes & Speeds) */}
      <g
        style={{
          transform: `translate3d(${skyParallaxX}px, ${skyParallaxY}px, 0)`,
          transition: 'transform 600ms ease-out',
        }}
        aria-hidden="true"
      >
        <g className={prefersReducedMotion ? '' : 'animate-kingdom-cloud'}>
          <path
            d="M244 68 C228 68 224 52 238 49 C242 35 264 31 275 42 C285 33 307 36 311 49 C324 49 326 68 312 68 Z"
            fill="#FFFDF8"
            fillOpacity="0.92"
          />
          <path
            d="M808 58 C795 58 792 45 803 42 C807 30 827 26 836 36 C845 28 865 31 868 42 C879 42 881 58 869 58 Z"
            fill="#FFFDF8"
            fillOpacity="0.88"
          />
        </g>

        <g className={prefersReducedMotion ? '' : 'animate-kingdom-cloud-slow'}>
          <path
            d="M472 48 C456 48 452 34 465 31 C470 18 492 16 502 25 C514 18 534 22 537 33 C548 34 550 48 536 48 Z"
            fill="#FFFDF8"
            fillOpacity="0.86"
          />
          <path
            d="M1196 66 C1183 66 1180 54 1190 51 C1194 40 1211 37 1219 45 C1227 38 1244 41 1247 51 C1257 51 1259 66 1248 66 Z"
            fill="#FFFDF8"
            fillOpacity="0.86"
          />
        </g>

        {/* Distant Storybook Hot Air Balloon A (Warm Peach & Ivory, high central-north sky) */}
        <g
          data-testid="kingdom-sky-balloon-a"
          className="pointer-events-none"
          aria-hidden="true"
        >
          <g transform="translate(612, 42)">
            <g className={prefersReducedMotion ? '' : 'animate-kingdom-balloon-a'}>
              {/* Envelope */}
              <path
                d="M0 -18 C11 -18, 16 -8, 12 3 C9 9, 4 13, 3 16 L-3 16 C-4 13, -9 9, -12 3 C-16 -8, -11 -18, 0 -18 Z"
                fill="#E9B98F"
                stroke="#263B35"
                strokeOpacity="0.72"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              {/* Warm Ivory Center Panel */}
              <path
                d="M0 -18 C5.5 -16, 6 -4, 2 16 L-2 16 C-6 -4, -5.5 -16, 0 -18 Z"
                fill="#FAF6EE"
                stroke="#263B35"
                strokeOpacity="0.45"
                strokeWidth="0.9"
              />
              {/* Suspension Ropes & Woven Basket */}
              <line x1="-2.5" y1="16" x2="-2" y2="21.5" stroke="#6B5341" strokeWidth="0.85" />
              <line x1="2.5" y1="16" x2="2" y2="21.5" stroke="#6B5341" strokeWidth="0.85" />
              <rect
                x="-3.2"
                y="21.5"
                width="6.4"
                height="4.4"
                rx="1"
                fill="#A66B38"
                stroke="#263B35"
                strokeWidth="0.9"
              />
            </g>
          </g>
        </g>

        {/* Distant Storybook Hot Air Balloon B (Sage Green & Sunlit Cream, smaller distant eastern sky) */}
        <g
          data-testid="kingdom-sky-balloon-b"
          className="hidden sm:block pointer-events-none"
          aria-hidden="true"
        >
          <g transform="translate(1078, 48) scale(0.84)">
            <g className={prefersReducedMotion ? '' : 'animate-kingdom-balloon-b'}>
              <path
                d="M0 -18 C11 -18, 16 -8, 12 3 C9 9, 4 13, 3 16 L-3 16 C-4 13, -9 9, -12 3 C-16 -8, -11 -18, 0 -18 Z"
                fill="#78977A"
                stroke="#263B35"
                strokeOpacity="0.72"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <path
                d="M0 -18 C5.5 -16, 6 -4, 2 16 L-2 16 C-6 -4, -5.5 -16, 0 -18 Z"
                fill="#F4CA54"
                fillOpacity="0.88"
                stroke="#263B35"
                strokeOpacity="0.4"
                strokeWidth="0.9"
              />
              <line x1="-2.5" y1="16" x2="-2" y2="21.5" stroke="#6B5341" strokeWidth="0.85" />
              <line x1="2.5" y1="16" x2="2" y2="21.5" stroke="#6B5341" strokeWidth="0.85" />
              <rect
                x="-3.2"
                y="21.5"
                width="6.4"
                height="4.4"
                rx="1"
                fill="#8B654A"
                stroke="#263B35"
                strokeWidth="0.9"
              />
            </g>
          </g>
        </g>
      </g>

      {/* Mountain Valley Mist Veil (Soft Foreground Layer in Front of High Ridges) */}
      <g
        className={`hidden md:block ${prefersReducedMotion ? 'opacity-45' : 'animate-kingdom-mist'}`}
        aria-hidden="true"
      >
        <ellipse cx="340" cy="108" rx="185" ry="18" fill="url(#kk-mist-grad)" />
        <ellipse cx="940" cy="104" rx="220" ry="20" fill="url(#kk-mist-grad)" />
      </g>

      {/* Gentle Small Birds Gliding Across the Morning Sky */}
      <g
        className={prefersReducedMotion ? '' : 'animate-kingdom-bird'}
        stroke="#5E5247"
        strokeOpacity="0.46"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
        aria-hidden="true"
      >
        <path d="M402 74 Q407 69 412 74 Q417 69 422 74" />
        <path d="M430 65 Q434 61 438 65 Q442 61 446 65" />
        <path d="M744 64 Q748 60 752 64 Q756 60 760 64" />
      </g>

      {/* ============================================================ */}
      {/* 4. UNIFIED ORGANIC KINGDOM LANDMASS (Zero Rectangular Boxes) */}
      {/* ============================================================ */}
      <path
        d="M-30 160 C195 112, 390 135, 675 118 C920 104, 1180 138, 1430 116 L1430 845 L-30 845 Z"
        fill="url(#kk-unified-meadow)"
      />
      {/* Gentle Rolling Kingdom Elevation Contours */}
      <path
        d="M-30 330 C210 282, 460 355, 725 308 C975 264, 1210 342, 1430 296 L1430 845 L-30 845 Z"
        fill="#BCC99E"
        fillOpacity="0.45"
      />
      <path
        d="M-30 570 C240 520, 490 610, 760 555 C1015 505, 1240 590, 1430 545 L1430 845 L-30 845 Z"
        fill="#B0C293"
        fillOpacity="0.48"
      />

      {/* Organic Painterly Biome Washes (Softly feathered into the unified landscape) */}
      <ellipse
        cx="360"
        cy="255"
        rx="340"
        ry="155"
        fill="url(#kk-structure-glow)"
        opacity={!isOverview && activeRegionKey === 'html' ? 1 : 0.85}
      />
      <ellipse
        cx="1055"
        cy="250"
        rx="335"
        ry="150"
        fill="url(#kk-garden-glow)"
        opacity={!isOverview && activeRegionKey === 'css' ? 1 : 0.85}
      />
      <ellipse
        cx="350"
        cy="605"
        rx="355"
        ry="185"
        fill="url(#kk-valley-glow)"
        opacity={!isOverview && activeRegionKey === 'javascript' ? 1 : 0.85}
      />
      <ellipse
        cx="1045"
        cy="605"
        rx="345"
        ry="185"
        fill="url(#kk-forest-glow)"
        opacity={!isOverview && activeRegionKey === 'python' ? 1 : 0.85}
      />

      {/* Focused Region Gentle Parchment Halo Ring */}
      {!isOverview && (
        <ellipse
          cx={activeRegion.focusCenter.x}
          cy={activeRegion.focusCenter.y}
          rx="278"
          ry="152"
          fill="none"
          stroke={activeRegion.accentHex}
          strokeOpacity="0.28"
          strokeWidth="2.5"
          strokeDasharray="10 10"
        />
      )}

      {/* ============================================================ */}
      {/* 5. FOUR INTERACTIVE BIOMES ON THE UNIFIED LANDSCAPE          */}
      {/* ============================================================ */}

      {/* --- REGION 02: STRUCTURE KINGDOM (NW · HTML) --- */}
      <g
        style={{ opacity: regionDimOpacity('html'), transition: 'opacity 420ms ease' }}
        className="cursor-pointer"
        onClick={() => onSelectRegion('html')}
      >
        <path
          d="M0 110 C260 95, 520 100, 675 112 L675 405 C450 422, 220 395, 0 410 Z"
          fill="transparent"
        />

        {/* Curved Limestone Citadel Plateau, Cobble Plaza & Retaining Wall */}
        <path
          d="M196 254 C215 180, 472 172, 524 246 C474 282, 248 282, 196 254 Z"
          fill="#E4D9BF"
          fillOpacity="0.78"
          stroke="#8B735B"
          strokeOpacity="0.32"
          strokeWidth="1.6"
        />
        <ellipse cx="376" cy="242" rx="78" ry="18" fill="#D8C9AA" fillOpacity="0.6" />

        {/* Rocky Northern Cliff & Animated Waterfall feeding the Kingdom River */}
        <g>
          <path d="M645 104 L690 104 L702 186 L634 186 Z" fill="#988A77" />
          <path d="M636 122 L650 112 L654 184 L628 184 Z" fill="#827462" />
          <path
            d="M658 106 L676 106 L680 184 L654 184 Z"
            fill="#8BB8C6"
            stroke="#FFFDF8"
            strokeWidth="1.5"
            strokeDasharray="6 7"
            className={prefersReducedMotion ? '' : 'animate-kingdom-waterfall'}
          />
          <ellipse cx="668" cy="188" rx="40" ry="13" fill="#7EA9B8" fillOpacity="0.9" />
          <ellipse
            cx="668"
            cy="188"
            rx="24"
            ry="7.5"
            fill="none"
            stroke="#E1F4F9"
            strokeWidth="1.4"
            className={prefersReducedMotion ? '' : 'animate-kingdom-ripple'}
          />
        </g>

        {/* Northern Valley Stone Watchtower (Menara Pengawas) overlooking Foothill Ridge */}
        <g transform="translate(588, 98)" filter="url(#kk-soft-shadow)">
          <rect x="6" y="16" width="18" height="32" rx="2.5" fill="#EDE2CA" stroke="#6B5341" strokeWidth="1.6" />
          <path d="M4 16 H26 V12 H22 V16 H18 V12 H12 V16 H8 V12 H4 Z" fill="#E6D8BE" stroke="#6B5341" strokeWidth="1.3" />
          <polygon points="3,12 15,-1 27,12" fill="#C66D51" stroke="#6B5341" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="12.5" y="22" width="5" height="8" rx="2.5" fill="#FAD77E" stroke="#6B5341" strokeWidth="1.1" />
        </g>

        {/* Grand Royal Stone Citadel & Twin Banners */}
        <g transform="translate(290, 112)" filter="url(#kk-soft-shadow)">
          <rect x="26" y="42" width="118" height="58" rx="4" fill="#EFE4CE" stroke="#6B5341" strokeWidth="2" />
          <path
            d="M26 42 H44 V34 H58 V42 H76 V34 H92 V42 H110 V34 H126 V42 H144"
            fill="#EFE4CE"
            stroke="#6B5341"
            strokeWidth="1.8"
          />
          <rect x="12" y="28" width="28" height="72" rx="3" fill="#E6D8BE" stroke="#6B5341" strokeWidth="2" />
          <polygon points="8,28 26,4 44,28" fill="#C66D51" stroke="#6B5341" strokeWidth="2" strokeLinejoin="round" />
          <rect x="66" y="14" width="38" height="58" rx="3" fill="#F5EBDA" stroke="#6B5341" strokeWidth="2" />
          <polygon points="61,14 85,-12 109,14" fill="#B85D43" stroke="#6B5341" strokeWidth="2" strokeLinejoin="round" />
          <rect x="130" y="28" width="28" height="72" rx="3" fill="#E6D8BE" stroke="#6B5341" strokeWidth="2" />
          <polygon points="126,28 144,4 162,28" fill="#C66D51" stroke="#6B5341" strokeWidth="2" strokeLinejoin="round" />
          {/* Warm Citadel Windows & Gate Arch */}
          <rect x="78" y="34" width="14" height="18" rx="7" fill="#FAD77E" stroke="#6B5341" strokeWidth="1.4" />
          <path d="M70 100 V73 A15 15 0 0 1 100 73 V100 Z" fill="#7A563C" stroke="#4D3726" strokeWidth="2" />
          {/* Tall Flags */}
          <line x1="85" y1="-12" x2="85" y2="-32" stroke="#4D3726" strokeWidth="2" />
          <path
            d="M85 -32 L110 -25 L85 -18 Z"
            fill="#E9B98F"
            stroke="#6B5341"
            strokeWidth="1.3"
            className={prefersReducedMotion ? '' : 'animate-map-flag'}
          />
          <line x1="26" y1="4" x2="26" y2="-10" stroke="#4D3726" strokeWidth="1.6" />
          <path
            d="M26 -10 L42 -5 L26 0 Z"
            fill="#F4CA54"
            stroke="#6B5341"
            strokeWidth="1.1"
            className={prefersReducedMotion ? '' : 'animate-map-flag'}
          />
        </g>

        {/* Kingdom Gatehouse & Town Cottages */}
        <g transform="translate(106, 224)" filter="url(#kk-soft-shadow)">
          <rect x="10" y="22" width="44" height="34" rx="4" fill="#F4EAD4" stroke="#6B5341" strokeWidth="1.8" />
          <polygon points="5,22 32,4 59,22" fill="#C66D51" stroke="#6B5341" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="26" y="37" width="12" height="19" rx="2" fill="#7A563C" />
          <circle cx="20" cy="34" r="4" fill="#F9DB8E" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
        </g>

        <g transform="translate(492, 212)" filter="url(#kk-soft-shadow)">
          <rect x="8" y="24" width="38" height="30" rx="3" fill="#F4EAD4" stroke="#6B5341" strokeWidth="1.8" />
          <polygon points="4,24 27,8 50,24" fill="#C66D51" stroke="#6B5341" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="22" y="37" width="10" height="17" rx="1.5" fill="#7A563C" />
        </g>

        {/* Warm Wooden Trail Lantern & Cozy Courtyard Bushes */}
        <g transform="translate(232, 314)">
          <line x1="6" y1="6" x2="6" y2="26" stroke="#6B4D36" strokeWidth="2.4" />
          <circle cx="6" cy="5" r="3.6" fill="#FAD77E" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
        </g>
        <g opacity="0.88">
          <circle cx="468" cy="248" r="8" fill="#78977A" />
          <circle cx="478" cy="252" r="6" fill="#8EAD87" />
          <circle cx="176" cy="196" r="7.5" fill="#78977A" />
          <circle cx="186" cy="199" r="5.5" fill="#92AE89" />
        </g>

        {/* Swaying Citadel Trees (Varied Speeds) & Mossy Rocks */}
        <g className={prefersReducedMotion ? '' : 'animate-map-tree'}>
          <rect x="76" y="294" width="6" height="18" fill="#7A563C" />
          <ellipse cx="79" cy="282" rx="15" ry="20" fill="#6D8B62" stroke="#263B35" strokeOpacity="0.32" strokeWidth="1.2" />
        </g>
        <g className={prefersReducedMotion ? '' : 'animate-map-tree-alt'}>
          <rect x="572" y="314" width="6" height="18" fill="#7A563C" />
          <ellipse cx="575" cy="302" rx="16" ry="21" fill="#78977A" stroke="#263B35" strokeOpacity="0.32" strokeWidth="1.2" />
        </g>
        <ellipse cx="604" cy="176" rx="12" ry="7" fill="#A69984" />
        <ellipse cx="617" cy="180" rx="8" ry="5" fill="#928571" />
      </g>

      {/* --- REGION 03: COLORFUL GARDEN (NE · CSS) --- */}
      <g
        style={{ opacity: regionDimOpacity('css'), transition: 'opacity 420ms ease' }}
        className="cursor-pointer"
        onClick={() => onSelectRegion('css')}
      >
        <path
          d="M685 110 C920 96, 1180 105, 1400 112 L1400 408 C1180 422, 920 398, 685 408 Z"
          fill="transparent"
        />

        {/* Sculpted Organic Garden Lawns & Terraced Hedge Curves */}
        <path
          d="M785 268 C780 202, 915 170, 1065 182 C1215 194, 1305 232, 1292 288 C1278 345, 1125 362, 965 348 C835 338, 790 315, 785 268 Z"
          fill="#D3E2BF"
          fillOpacity="0.65"
        />
        <path
          d="M845 270 C848 228, 955 204, 1068 214 C1180 224, 1244 252, 1234 292 C1222 330, 1112 340, 984 328 C882 318, 842 298, 845 270 Z"
          fill="none"
          stroke="#78977A"
          strokeOpacity="0.32"
          strokeWidth="4"
          strokeDasharray="8 6"
        />

        {/* Garden Pond & Tiered Stone Fountain */}
        <g transform="translate(968, 214)">
          <ellipse cx="64" cy="54" rx="66" ry="31" fill="#7FA9B8" stroke="#FAF6EE" strokeWidth="2.4" />
          <ellipse
            cx="64"
            cy="54"
            rx="46"
            ry="20"
            fill="none"
            stroke="#DFF1F6"
            strokeWidth="1.6"
            className={prefersReducedMotion ? '' : 'animate-kingdom-fountain'}
          />
          <rect x="55" y="28" width="18" height="24" rx="4" fill="#EFE4CE" stroke="#6B5341" strokeWidth="1.6" />
          <ellipse cx="64" cy="28" rx="22" ry="7" fill="#FAF6EE" stroke="#6B5341" strokeWidth="1.6" />
          <path d="M64 14 Q50 18 46 28" stroke="#CBE6EE" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M64 14 Q78 18 82 28" stroke="#CBE6EE" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>

        {/* Floral Archway & Design Pavilion */}
        <g transform="translate(1162, 166)" filter="url(#kk-soft-shadow)">
          <path d="M10 66 V28 A26 24 0 0 1 62 28 V66" fill="none" stroke="#6B5341" strokeWidth="5" strokeLinecap="round" />
          <path d="M10 66 V28 A26 24 0 0 1 62 28 V66" fill="none" stroke="#78977A" strokeWidth="3.2" strokeDasharray="4 4" />
          <circle cx="14" cy="24" r="6" fill="#E9B98F" />
          <circle cx="36" cy="8" r="6.5" fill="#D98A7C" />
          <circle cx="58" cy="24" r="6" fill="#F4CA54" />
        </g>

        {/* Color Pavilion */}
        <g transform="translate(806, 174)" filter="url(#kk-soft-shadow)">
          <rect x="14" y="28" width="52" height="32" rx="3" fill="#FAF4E6" stroke="#6B5341" strokeWidth="1.8" />
          <path d="M6 28 L40 6 L74 28 Z" fill="#5C8FA8" stroke="#263B35" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M28 60 V39 A12 12 0 0 1 52 39 V60" fill="#7EA8B7" fillOpacity="0.45" stroke="#6B5341" strokeWidth="1.5" />
        </g>

        {/* Blooming Storybook Flower Beds */}
        {[
          { x: 848, y: 298, c: '#E9B98F' },
          { x: 868, y: 310, c: '#D98A7C' },
          { x: 888, y: 295, c: '#F4CA54' },
          { x: 1146, y: 298, c: '#D98A7C' },
          { x: 1166, y: 310, c: '#E9B98F' },
          { x: 1188, y: 294, c: '#F4CA54' },
          { x: 1272, y: 228, c: '#E9B98F' },
          { x: 1288, y: 242, c: '#D98A7C' },
          { x: 924, y: 230, c: '#F4CA54' },
        ].map((fl, i) => (
          <g key={i}>
            <circle cx={fl.x} cy={fl.y} r="6.5" fill={fl.c} />
            <circle cx={fl.x} cy={fl.y} r="2.2" fill="#FFFDF8" />
          </g>
        ))}

        {/* Garden Trees (Varied Sway Timings) & Varied-Timing Grass */}
        <g className={prefersReducedMotion ? '' : 'animate-map-tree'}>
          <rect x="758" y="268" width="6" height="16" fill="#7A563C" />
          <circle cx="761" cy="256" r="17" fill="#78977A" />
          <circle cx="752" cy="250" r="5" fill="#E9B98F" />
        </g>
        <g className={prefersReducedMotion ? '' : 'animate-map-tree-alt'}>
          <rect x="1316" y="256" width="6" height="16" fill="#7A563C" />
          <circle cx="1319" cy="244" r="18" fill="#6D8E6B" />
          <circle cx="1326" cy="238" r="5" fill="#D98A7C" />
        </g>
        <g
          className={prefersReducedMotion ? '' : 'animate-grass-sway-1'}
          stroke="#5D7E5C"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M902 260 Q898 250 894 246 M902 260 Q905 249 908 245" />
          <path d="M1112 252 Q1109 242 1105 239 M1112 252 Q1115 243 1119 240" />
        </g>
      </g>

      {/* --- REGION 01: EMBER VALLEY (SW · JavaScript) --- */}
      <g
        style={{ opacity: regionDimOpacity('javascript'), transition: 'opacity 420ms ease' }}
        className="cursor-pointer"
        onClick={() => onSelectRegion('javascript')}
      >
        <path
          d="M0 412 C220 398, 450 422, 675 408 L675 820 L0 820 Z"
          fill="transparent"
        />

        {/* Golden-Olive Rolling Valley Hills & Sunlit Wheat Fields */}
        <path
          d="M42 642 C145 594, 248 614, 305 662 C252 738, 124 745, 48 708 Z"
          fill="#E5C273"
          fillOpacity="0.7"
        />
        <path
          d="M362 668 C452 622, 548 638, 608 682 C552 754, 434 760, 368 725 Z"
          fill="#D4BE73"
          fillOpacity="0.64"
        />
        {/* Swaying Golden Wheat Tufts */}
        <g
          className={prefersReducedMotion ? '' : 'animate-grass-sway-2'}
          stroke="#A87A24"
          strokeOpacity="0.68"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M120 680 Q116 668 112 664 M126 682 Q125 669 128 665" />
          <path d="M236 694 Q233 682 228 678 M242 695 Q243 683 246 679" />
          <path d="M476 708 Q473 696 469 692 M482 709 Q484 697 487 693" />
          <path d="M532 698 Q528 686 524 682 M538 700 Q540 688 543 684" />
        </g>

        {/* Storybook Valley Cottages */}
        <g transform="translate(148, 526)" filter="url(#kk-soft-shadow)">
          <ellipse cx="30" cy="56" rx="26" ry="5" fill="#5C4430" fillOpacity="0.16" />
          <rect x="8" y="22" width="44" height="32" rx="3" fill="#FAF2DF" stroke="#6B5341" strokeWidth="1.8" />
          <polygon points="3,22 30,3 57,22" fill="#D0794F" stroke="#6B5341" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="24" y="36" width="11" height="18" rx="1.5" fill="#7A563C" />
          <rect x="13" y="29" width="8" height="8" rx="1.5" fill="#FAD77E" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
        </g>

        <g transform="translate(300, 590)" filter="url(#kk-soft-shadow)">
          <ellipse cx="25" cy="50" rx="22" ry="4.5" fill="#5C4430" fillOpacity="0.15" />
          <rect x="6" y="20" width="38" height="28" rx="3" fill="#FAF2DF" stroke="#6B5341" strokeWidth="1.8" />
          <polygon points="2,20 25,4 48,20" fill="#C98A1E" stroke="#6B5341" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="19" y="33" width="10" height="15" rx="1.5" fill="#7A563C" />
          <circle cx="37" cy="32" r="3.8" fill="#FAD77E" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
        </g>

        {/* Spinning Knowledge Windmill */}
        <g transform="translate(462, 504)" filter="url(#kk-soft-shadow)">
          <path d="M16 74 L22 28 H38 L44 74 Z" fill="#F4EAD4" stroke="#6B5341" strokeWidth="1.8" />
          <polygon points="18,28 30,14 42,28" fill="#C66D51" stroke="#6B5341" strokeWidth="1.8" />
          <g className={prefersReducedMotion ? '' : 'animate-kingdom-windmill'}>
            <line x1="30" y1="6" x2="30" y2="50" stroke="#6B5341" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="8" y1="28" x2="52" y2="28" stroke="#6B5341" strokeWidth="2.4" strokeLinecap="round" />
            <rect x="24" y="7" width="6" height="14" rx="1" fill="#FAF6EE" fillOpacity="0.88" />
            <rect x="30" y="35" width="6" height="14" rx="1" fill="#FAF6EE" fillOpacity="0.88" />
          </g>
          <circle cx="30" cy="28" r="3.5" fill="#C98A1E" />
        </g>

        {/* Tower of Knowledge & Cozy Golden Treasure Chest on Valley Ridge */}
        <g transform="translate(566, 474)" filter="url(#kk-soft-shadow)">
          <rect x="10" y="26" width="28" height="48" rx="3" fill="#EFE4CE" stroke="#6B5341" strokeWidth="1.8" />
          <polygon points="5,26 24,4 43,26" fill="#C98A1E" stroke="#6B5341" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="24" cy="40" r="5" fill="#FAD77E" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
        </g>
        <g transform="translate(598, 540)" filter="url(#kk-soft-shadow)">
          <rect x="0" y="7" width="22" height="13" rx="2" fill="#A66B38" stroke="#4D3726" strokeWidth="1.5" />
          <path d="M0 9 Q11 1 22 9 Z" fill="#C98A1E" stroke="#4D3726" strokeWidth="1.5" />
          <rect x="9" y="8" width="4" height="5" rx="1" fill="#FAD77E" />
        </g>

        {/* Valley Cypress, Oak Trees (Varied Timing), Bushes & Boulders */}
        <g className={prefersReducedMotion ? '' : 'animate-map-tree'}>
          <rect x="88" y="592" width="6" height="16" fill="#7A563C" />
          <circle cx="91" cy="580" r="16" fill="#7F9B66" />
        </g>
        <g className={prefersReducedMotion ? '' : 'animate-map-tree-alt'}>
          <rect x="615" y="685" width="6" height="16" fill="#7A563C" />
          <circle cx="618" cy="672" r="17" fill="#78977A" />
        </g>
        <g opacity="0.86">
          <circle cx="348" cy="706" r="7" fill="#78977A" />
          <circle cx="358" cy="709" r="5" fill="#92AE89" />
          <circle cx="110" cy="492" r="6" fill="#78977A" />
          <circle cx="118" cy="495" r="4.5" fill="#E9B98F" />
        </g>
        <ellipse cx="422" cy="744" rx="14" ry="8" fill="#A79B82" />
        <ellipse cx="438" cy="748" rx="9" ry="5" fill="#92866F" />
      </g>

      {/* --- REGION 04: LOGIC FOREST (SE · Python) --- */}
      <g
        style={{ opacity: regionDimOpacity('python'), transition: 'opacity 420ms ease' }}
        className="cursor-pointer"
        onClick={() => onSelectRegion('python')}
      >
        <path
          d="M685 410 C920 396, 1180 422, 1400 408 L1400 820 L685 820 Z"
          fill="transparent"
        />

        {/* Mossy Woodland Clearing */}
        <path
          d="M782 548 C812 490, 990 475, 1142 508 C1265 536, 1320 622, 1272 695 C1218 754, 962 752, 838 712 C772 688, 760 605, 782 548 Z"
          fill="#87A47D"
          fillOpacity="0.5"
        />

        {/* Tranquil Forest Lake & Winding Brook */}
        <ellipse
          cx="1095"
          cy="724"
          rx="62"
          ry="24"
          fill="#75A1B0"
          stroke="#DCE9D5"
          strokeWidth="2"
        />
        <ellipse
          cx="1095"
          cy="724"
          rx="38"
          ry="13"
          fill="none"
          stroke="#D7EEF4"
          strokeOpacity="0.6"
          strokeWidth="1.4"
          className={prefersReducedMotion ? '' : 'animate-kingdom-fountain'}
        />
        <path
          d="M775 702 C855 668, 928 692, 995 724 C1040 745, 1068 742, 1098 726"
          fill="none"
          stroke="#7EA8B7"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <path
          d="M788 700 C855 670, 928 694, 995 724 C1040 744, 1068 740, 1094 726"
          fill="none"
          stroke="#D7EEF4"
          strokeOpacity="0.58"
          strokeWidth="2.2"
          strokeDasharray="18 22"
          strokeLinecap="round"
          className={prefersReducedMotion ? '' : 'animate-map-water'}
        />

        {/* Multi-Scale Layered Forest Pines & Mossy Cliffs */}
        <ellipse cx="1296" cy="492" rx="22" ry="12" fill="#8C8371" />
        <ellipse cx="1316" cy="498" rx="15" ry="9" fill="#787161" />
        <g className={prefersReducedMotion ? '' : 'animate-map-tree'}>
          {[
            { x: 798, y: 492, s: 1.04, c: '#547350' },
            { x: 842, y: 525, s: 0.88, c: '#65855E' },
            { x: 932, y: 502, s: 1.1, c: '#4C6B49' },
            { x: 1094, y: 492, s: 1.02, c: '#5B7C55' },
            { x: 1278, y: 538, s: 1.14, c: '#547350' },
            { x: 1302, y: 635, s: 1.02, c: '#4C6B49' },
            { x: 816, y: 642, s: 0.94, c: '#5D7F58' },
            { x: 974, y: 678, s: 0.86, c: '#547350' },
          ].map((tree, idx) => (
            <g key={idx} transform={`translate(${tree.x}, ${tree.y}) scale(${tree.s})`}>
              <rect x="-3" y="18" width="6" height="14" fill="#6B4D36" />
              <polygon points="0,-14 -16,12 16,12" fill={tree.c} />
              <polygon points="0,-24 -12,-2 12,-2" fill="#6F9067" />
            </g>
          ))}
        </g>

        {/* Swaying Forest Ferns */}
        <g
          className={prefersReducedMotion ? '' : 'animate-grass-sway-1'}
          stroke="#3E5C40"
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M902 582 Q898 572 893 569 M902 582 Q906 571 910 568" />
          <path d="M1142 668 Q1138 658 1134 655 M1142 668 Q1146 657 1150 654" />
        </g>

        {/* Warm Wooden Study Cabin inside Logic Forest */}
        <g transform="translate(992, 578)" filter="url(#kk-soft-shadow)">
          <ellipse cx="31" cy="54" rx="28" ry="5" fill="#263B35" fillOpacity="0.16" />
          <rect x="8" y="20" width="46" height="32" rx="4" fill="#B5845C" stroke="#4D3726" strokeWidth="1.8" />
          <polygon points="2,20 31,2 60,20" fill="#5D7A5F" stroke="#263B35" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="24" y="34" width="12" height="18" rx="2" fill="#6B4D36" />
          <rect x="13" y="28" width="8" height="8" rx="1.5" fill="#FBE08B" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
          <circle cx="44" cy="31" r="4" fill="#FBE08B" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
        </g>

        {/* Hidden Glade Stone Lantern */}
        <g transform="translate(1220, 636)">
          <rect x="6" y="12" width="10" height="16" rx="2" fill="#D5C9B6" stroke="#4D3726" strokeWidth="1.4" />
          <polygon points="3,12 11,4 19,12" fill="#78977A" stroke="#263B35" strokeWidth="1.4" />
          <circle cx="11" cy="18" r="2.6" fill="#FAD77E" className={prefersReducedMotion ? '' : 'animate-kingdom-lantern'} />
        </g>
      </g>

      {/* ============================================================ */}
      {/* 6. GRACEFUL WINDING KINGDOM RIVER & ARCHED BRIDGES           */}
      {/* ============================================================ */}
      <g aria-hidden="true">
        {/* Soft Sandy Riverbank Edges */}
        <path
          d="M668 184 C705 245, 745 298, 695 362 C645 426, 738 492, 704 590 C676 668, 720 742, 684 826"
          fill="none"
          stroke="#C8B692"
          strokeOpacity="0.65"
          strokeWidth="44"
          strokeLinecap="round"
        />
        <path
          d="M-12 396 C150 434, 345 368, 520 412 C622 436, 742 365, 895 408 C1050 450, 1235 376, 1418 416"
          fill="none"
          stroke="#C8B692"
          strokeOpacity="0.65"
          strokeWidth="38"
          strokeLinecap="round"
        />

        {/* Winding River Water */}
        <path
          d="M668 184 C705 245, 745 298, 695 362 C645 426, 738 492, 704 590 C676 668, 720 742, 684 826"
          fill="none"
          stroke="url(#kk-river-water)"
          strokeWidth="32"
          strokeLinecap="round"
        />
        <path
          d="M-12 396 C150 434, 345 368, 520 412 C622 436, 742 365, 895 408 C1050 450, 1235 376, 1418 416"
          fill="none"
          stroke="url(#kk-river-water)"
          strokeWidth="26"
          strokeLinecap="round"
        />

        {/* Gentle Watercolor Current Shimmer & Calm River Ripples */}
        <path
          d="M668 192 C705 245, 745 298, 695 362 C645 426, 738 492, 704 590 C676 668, 720 742, 684 812"
          fill="none"
          stroke="#DCEEF4"
          strokeOpacity="0.52"
          strokeWidth="2.4"
          strokeDasharray="24 30"
          strokeLinecap="round"
          className={prefersReducedMotion ? '' : 'animate-map-water'}
        />
        <path
          d="M20 402 C150 434, 345 368, 520 412 C622 436, 742 365, 895 408 C1050 450, 1235 376, 1390 410"
          fill="none"
          stroke="#DCEEF4"
          strokeOpacity="0.48"
          strokeWidth="2.2"
          strokeDasharray="22 28"
          strokeLinecap="round"
          className={prefersReducedMotion ? '' : 'animate-map-water'}
        />
        <g className="hidden sm:block" fill="none" stroke="#E4F5FA" strokeWidth="1.2" strokeOpacity="0.62">
          <ellipse
            cx="706"
            cy="336"
            rx="10"
            ry="4"
            className={prefersReducedMotion ? '' : 'animate-kingdom-ripple'}
          />
          <ellipse
            cx="706"
            cy="504"
            rx="11"
            ry="4.2"
            className={prefersReducedMotion ? '' : 'animate-kingdom-ripple'}
          />
        </g>

        {/* Bridge 1: Stone Bridge linking Structure Kingdom (NW) & Ember Valley (SW) */}
        <g transform="translate(324, 372)" filter="url(#kk-soft-shadow)">
          <rect x="0" y="6" width="58" height="44" rx="7" fill="#E6D8BE" stroke="#6B5341" strokeWidth="2" />
          <line x1="8" y1="6" x2="8" y2="50" stroke="#A68B70" strokeWidth="2.5" />
          <line x1="50" y1="6" x2="50" y2="50" stroke="#A68B70" strokeWidth="2.5" />
        </g>

        {/* Bridge 2: Arched Garden Bridge linking Structure Kingdom (NW) & Colorful Garden (NE) */}
        <g transform="translate(684, 246)" filter="url(#kk-soft-shadow)">
          <rect x="0" y="0" width="54" height="36" rx="7" fill="#EFE4CE" stroke="#6B5341" strokeWidth="2" />
          <line x1="0" y1="8" x2="54" y2="8" stroke="#A68B70" strokeWidth="2" />
          <line x1="0" y1="28" x2="54" y2="28" stroke="#A68B70" strokeWidth="2" />
        </g>

        {/* Bridge 3: Timber Footbridge linking Ember Valley (SW) & Logic Forest (SE) */}
        <g transform="translate(676, 576)" filter="url(#kk-soft-shadow)">
          <rect x="0" y="0" width="54" height="38" rx="6" fill="#C7966B" stroke="#4D3726" strokeWidth="2" />
          <line x1="14" y1="0" x2="14" y2="38" stroke="#7A563C" strokeWidth="1.5" />
          <line x1="27" y1="0" x2="27" y2="38" stroke="#7A563C" strokeWidth="1.5" />
          <line x1="40" y1="0" x2="40" y2="38" stroke="#7A563C" strokeWidth="1.5" />
        </g>

        {/* Bridge 4: Garden Stone Bridge linking Colorful Garden (NE) & Logic Forest (SE) */}
        <g transform="translate(972, 396)" filter="url(#kk-soft-shadow)">
          <rect x="0" y="6" width="56" height="44" rx="7" fill="#E6D8BE" stroke="#6B5341" strokeWidth="2" />
          <line x1="8" y1="6" x2="8" y2="50" stroke="#A68B70" strokeWidth="2.5" />
          <line x1="48" y1="6" x2="48" y2="50" stroke="#A68B70" strokeWidth="2.5" />
        </g>
      </g>

      {/* ============================================================ */}
      {/* 7. SHARED BEZIER STORYBOOK TRAILS WITH COBBLESTONE UNDERLAY  */}
      {/* ============================================================ */}
      {(['javascript', 'html', 'css', 'python'] as KingdomRegionKey[]).map((key) => {
        const reg = KINGDOM_REGIONS[key];
        const trailD = buildSmoothTrailSvgPath(reg.trailSamples);
        const isCurrent = key === activeRegionKey;

        return (
          <g key={key} opacity={isOverview ? 0.66 : isCurrent ? 1 : 0.25}>
            {/* Earthy Border / Cobble Bedding */}
            <path
              d={trailD}
              fill="none"
              stroke="#B59F7D"
              strokeOpacity={isCurrent && !isOverview ? 0.55 : 0.35}
              strokeWidth={isCurrent && !isOverview ? 16 : 11}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Warm Parchment Trail Surface */}
            <path
              d={trailD}
              fill="none"
              stroke="#FAF4E6"
              strokeWidth={isCurrent && !isOverview ? 11.5 : 7.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Storybook Dotted Adventure Guide */}
            <path
              d={trailD}
              fill="none"
              stroke={reg.accentHex}
              strokeOpacity={isCurrent ? 0.88 : 0.45}
              strokeWidth={isCurrent && !isOverview ? 3.4 : 2.1}
              strokeDasharray="7 8"
              strokeLinecap="round"
              className={
                isCurrent && !isOverview && !prefersReducedMotion ? 'animate-kingdom-trail' : ''
              }
            />
          </g>
        );
      })}

      {/* Illuminated Progress Trail Overlay when active */}
      {!isOverview && furthestActiveFraction > 0 && activeTrailPath && (
        <path
          d={activeTrailPath}
          fill="none"
          stroke="#263B35"
          strokeOpacity="0.68"
          strokeWidth="4.4"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset={Math.max(0, 100 - furthestActiveFraction * 100)}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      )}

      {/* ============================================================ */}
      {/* 8. DECORATIVE STORYBOOK COMPASS ROSE & FOREGROUND MICRO-PARALLAX */}
      {/* ============================================================ */}
      <g transform="translate(68, 756)" opacity="0.72" aria-hidden="true">
        <circle cx="0" cy="0" r="24" fill="#FAF6EE" fillOpacity="0.9" stroke="#8B654A" strokeWidth="1.5" />
        <polygon points="0,-19 4,-4 0,-8 -4,-4" fill="#263B35" />
        <polygon points="0,19 4,4 0,8 -4,4" fill="#C66D51" />
        <polygon points="-19,0 -4,-4 -8,0 -4,4" fill="#8B654A" />
        <polygon points="19,0 4,-4 8,0 4,4" fill="#8B654A" />
        <circle cx="0" cy="0" r="2.8" fill="#E9B98F" stroke="#263B35" strokeWidth="1.2" />
      </g>

      {/* Subtle Outer-Edge Foreground Foliage & Mist Accent (0.04x Micro-Parallax, Never Blocks Map) */}
      <g
        aria-hidden="true"
        className="pointer-events-none"
        style={{
          transform: `translate3d(${fgParallaxX}px, ${fgParallaxY}px, 0)`,
          transition: 'transform 560ms ease-out',
        }}
      >
        <g opacity="0.72" fill="#547350">
          <path d="M-8 824 Q14 786 38 824 Z" />
          <path d="M16 824 Q34 794 52 824 Z" fill="#688860" />
          <path d="M1354 824 Q1372 790 1396 824 Z" />
          <path d="M1376 824 Q1394 796 1412 824 Z" fill="#688860" />
        </g>
        <ellipse cx="1318" cy="792" rx="74" ry="11" fill="url(#kk-mist-grad)" opacity="0.52" />
      </g>
    </svg>
  );
}
