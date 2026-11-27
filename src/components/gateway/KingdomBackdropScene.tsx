import React, { useState } from 'react';
import kingdomVistaImg from '../../assets/images/gateway_kingdom_vista_1795766681919.jpg';

interface KingdomBackdropSceneProps {
  sunGlowRef: React.RefObject<HTMLDivElement | null>;
  mistRef: React.RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
}

/**
 * Scene 01 — The Kingdom Awakens
 * Hand-painted fantasy storybook vista of Knowledge Kingdom in morning light
 * with a complete illustrated SVG fallback underneath (zero blank/broken frames),
 * animated morning clouds, distant gliding birds, drifting mountain mist,
 * rising warm sunrise glow, and swaying foreground pine silhouettes.
 */
export function KingdomBackdropScene({
  sunGlowRef,
  mistRef,
  reducedMotion,
}: KingdomBackdropSceneProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <div
      className="absolute inset-0 overflow-hidden bg-gradient-to-b from-[#E6EBD9] via-[#F7F0E4] to-[#DCE4CE]"
      aria-hidden="true"
    >
      {/* 1. Resilient Storybook SVG Fallback Landscape (always ready immediately) */}
      <svg
        className="absolute inset-0 w-full h-full object-cover"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="gw-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E4ECE6" />
            <stop offset="48%" stopColor="#F7F0E4" />
            <stop offset="100%" stopColor="#F0D8B8" />
          </linearGradient>
          <radialGradient id="gw-sun-disc" cx="62%" cy="30%" r="36%">
            <stop offset="0%" stopColor="#FFFBF0" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#E9B98F" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#E9B98F" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#gw-sky)" />
        <rect width="1440" height="900" fill="url(#gw-sun-disc)" />

        {/* Distant layered mountains */}
        <path
          d="M0 440 Q210 220 430 350 T890 310 Q1140 230 1440 340 L1440 900 L0 900 Z"
          fill="#B6C6B9"
        />
        <path
          d="M0 510 Q280 340 560 440 T1090 390 Q1280 350 1440 430 L1440 900 L0 900 Z"
          fill="#97AF9B"
        />

        {/* Distant hilltop castle silhouette */}
        <g transform="translate(875, 225)" fill="#78977A">
          <rect x="35" y="95" width="120" height="65" rx="4" fill="#D5C2A3" />
          <rect x="65" y="45" width="58" height="75" fill="#DFCEB2" />
          <polygon points="58,48 94,4 130,48" fill="#638266" />
          <rect x="18" y="68" width="28" height="92" fill="#D9C7A9" />
          <polygon points="12,70 32,36 52,70" fill="#78977A" />
          <rect x="142" y="72" width="28" height="88" fill="#D9C7A9" />
          <polygon points="136,74 156,42 176,74" fill="#78977A" />
        </g>

        {/* Rolling meadows & winding footpath */}
        <path
          d="M0 575 C320 495 620 600 940 530 C1180 478 1340 515 1440 565 L1440 900 L0 900 Z"
          fill="#A6BE96"
        />
        <path
          d="M0 680 C340 615 720 670 1050 620 C1250 590 1370 625 1440 650 L1440 900 L0 900 Z"
          fill="#78977A"
        />
        <path
          d="M660 900 C690 790 765 730 810 660 C845 605 835 565 895 520 L918 522 C875 568 885 612 850 672 C812 738 760 805 742 900 Z"
          fill="#E5CFAF"
        />
      </svg>

      {/* 2. Hand-Painted Watercolor Kingdom Landscape Asset */}
      {!imageError && (
        <img
          src={kingdomVistaImg}
          alt=""
          loading="eager"
          decoding="sync"
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      )}

      {/* 3. Rising Morning Sunlight Glow (animated gradually in Scene 01) */}
      <div
        ref={sunGlowRef}
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[110vw] max-w-[1400px] h-[68vh] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at 56% 36%, rgba(255, 249, 232, 0.85) 0%, rgba(233, 185, 143, 0.36) 40%, rgba(247, 240, 228, 0) 74%)',
          opacity: reducedMotion ? 0.65 : 0.15,
        }}
      />

      {/* 4. Drifting Morning Clouds */}
      <svg
        className={`pointer-events-none absolute top-[6%] left-[5%] w-44 sm:w-64 text-[#FFFDF8]/75 ${
          reducedMotion ? '' : 'animate-gw-cloud-left'
        }`}
        viewBox="0 0 260 90"
        fill="none"
      >
        <path
          d="M36 72H224C240 72 252 60 252 45C252 31 241 20 227 19C220 8 206 2 191 4C179 6 170 12 164 21C156 13 144 9 131 9C109 9 90 24 85 44C79 40 72 39 64 40C47 42 32 54 32 68C32 70 34 72 36 72Z"
          fill="currentColor"
        />
      </svg>

      <svg
        className={`pointer-events-none absolute top-[11%] right-[6%] w-40 sm:w-60 text-[#FFFBF2]/70 ${
          reducedMotion ? '' : 'animate-gw-cloud-right'
        }`}
        viewBox="0 0 240 84"
        fill="none"
      >
        <path
          d="M30 68H206C221 68 232 57 232 43C232 30 222 19 208 18C201 8 188 2 174 4C163 6 154 12 149 20C141 13 130 9 118 9C98 10 81 24 77 42C71 39 64 38 57 40C42 42 29 53 29 65C29 67 29 68 30 68Z"
          fill="currentColor"
        />
      </svg>

      {/* 5. Distant Gliding Birds in Morning Sky */}
      <svg
        className={`pointer-events-none absolute top-[15%] left-[22%] w-32 sm:w-44 text-[#263B35]/55 ${
          reducedMotion ? '' : 'animate-gw-birds'
        }`}
        viewBox="0 0 180 64"
        fill="none"
      >
        <path
          d="M14 34 Q22 24 30 33 Q38 24 46 34"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M66 20 Q72 13 79 19 Q86 13 92 20"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M112 38 Q117 31 123 37 Q129 31 135 38"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>

      {/* 6. Soft Mountain Mist Drifting Across Foothills */}
      <div
        ref={mistRef}
        className={`pointer-events-none absolute inset-x-[-10%] top-[28%] h-[28vh] ${
          reducedMotion ? 'opacity-30' : 'animate-gw-mist'
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 32% 50%, rgba(247, 240, 228, 0.56) 0%, rgba(247, 240, 228, 0) 64%), radial-gradient(ellipse at 72% 58%, rgba(247, 240, 228, 0.48) 0%, rgba(247, 240, 228, 0) 60%)',
        }}
      />

      {/* 7. Subtle Foreground Swaying Foliage Framing Edges for Parallax Depth */}
      <svg
        className={`pointer-events-none hidden sm:block absolute bottom-0 -left-8 w-44 md:w-56 h-[55vh] text-[#263B35]/45 ${
          reducedMotion ? '' : 'animate-gw-tree-left'
        }`}
        viewBox="0 0 200 500"
        preserveAspectRatio="xMinYMax meet"
        fill="currentColor"
      >
        <path d="M0 500 L0 120 Q45 145 78 210 Q112 275 88 335 Q128 380 112 440 Q135 470 125 500 Z" />
        <path
          d="M0 500 L0 215 Q36 240 62 295 Q85 340 68 395 Q92 435 84 500 Z"
          fill="#355147"
          opacity="0.7"
        />
      </svg>

      <svg
        className={`pointer-events-none hidden sm:block absolute bottom-0 -right-8 w-44 md:w-56 h-[55vh] text-[#263B35]/45 ${
          reducedMotion ? '' : 'animate-gw-tree-right'
        }`}
        viewBox="0 0 200 500"
        preserveAspectRatio="xMaxYMax meet"
        fill="currentColor"
      >
        <path d="M200 500 L200 130 Q155 155 122 220 Q88 285 112 345 Q72 390 88 448 Q65 475 75 500 Z" />
        <path
          d="M200 500 L200 225 Q164 248 138 302 Q115 346 132 400 Q108 440 116 500 Z"
          fill="#355147"
          opacity="0.7"
        />
      </svg>

      {/* Soft cinematic edge vignette keeping edges cohesive */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(38, 59, 53, 0) 56%, rgba(38, 59, 53, 0.34) 100%)',
        }}
      />
    </div>
  );
}
