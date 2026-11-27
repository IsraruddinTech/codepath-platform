import React, { useState } from 'react';
import courtyardGlowImg from '../../assets/images/gateway_courtyard_glow_1795766681158.jpg';

interface GrandGateStageProps {
  leftDoorRef: React.RefObject<HTMLDivElement | null>;
  rightDoorRef: React.RefObject<HTMLDivElement | null>;
  courtyardGlowRef: React.RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
  /** Children rendered on the cobblestone threshold right in front of the opened archway (Rara + speech bubble) */
  children?: React.ReactNode;
}

/**
 * Scene 02 — The Grand Gate
 * Full-bleed edge-to-edge cozy medieval kingdom gatehouse:
 * - Seamless ground meadow & cobblestone avenue stretching to all bottom/side viewport edges (zero floating box)
 * - Outer stone curtain walls & swaying layered storybook forest flanking left and right
 * - Twin crenelated royal watchtowers with sage-green shingled roofs & waving warm-peach banners
 * - Hand-painted sunlit Knowledge Kingdom courtyard revealed inside the archway
 * - Real 3D-perspective swinging oak & wrought-iron double gate doors
 */
export function GrandGateStage({
  leftDoorRef,
  rightDoorRef,
  courtyardGlowRef,
  reducedMotion,
  children,
}: GrandGateStageProps) {
  const [courtyardError, setCourtyardError] = useState(false);

  return (
    <div className="relative w-full h-full flex flex-col justify-end items-center select-none overflow-hidden">
      {/* ================================================================= */}
      {/* FULL-BLEED GROUND PLANE: EDGE-TO-EDGE MEADOW + COBBLESTONE ROAD   */}
      {/* Extends cleanly across 100vw down to the very bottom edge (0px)   */}
      {/* ================================================================= */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38vh] sm:h-[29vh] md:h-[28vh] z-10 overflow-hidden"
      >
        <svg
          className="w-full h-full block"
          viewBox="0 0 1440 300"
          preserveAspectRatio="none"
          fill="none"
        >
          <defs>
            <linearGradient id="gw-ground-meadow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#89A581" />
              <stop offset="35%" stopColor="#6B8A6C" />
              <stop offset="100%" stopColor="#263B35" />
            </linearGradient>
            <linearGradient id="gw-cobble-road" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E7D4B5" />
              <stop offset="48%" stopColor="#D5BA92" />
              <stop offset="100%" stopColor="#A98C68" />
            </linearGradient>
          </defs>

          {/* Rolling sunlit meadow base */}
          <rect x="0" y="0" width="1440" height="300" fill="url(#gw-ground-meadow)" />
          <path
            d="M0 16 Q320 -4 720 12 Q1120 -4 1440 16 L1440 85 Q1080 58 720 72 Q360 58 0 85 Z"
            fill="#9BB690"
            fillOpacity="0.45"
          />

          {/* Perspective cobblestone avenue emerging from the grand archway */}
          <path
            d="M570 0 L870 0 L1180 300 L260 300 Z"
            fill="url(#gw-cobble-road)"
          />

          {/* Hand-painted cobblestone courses & stone edge curbs */}
          <g stroke="#8B654A" strokeOpacity="0.32" strokeWidth="1.6">
            <path d="M542 36 H898" />
            <path d="M500 84 H940" />
            <path d="M446 142 H994" />
            <path d="M380 212 H1060" />
            <path d="M640 0 L540 300" />
            <path d="M720 0 L720 300" />
            <path d="M800 0 L900 300" />
          </g>
          {/* Warm stone curb highlights */}
          <path d="M570 0 L260 300" stroke="#785E45" strokeWidth="6" strokeOpacity="0.52" />
          <path d="M870 0 L1180 300" stroke="#785E45" strokeWidth="6" strokeOpacity="0.52" />

          {/* Wildflower & grass tufts along road edges */}
          <g fill="#45654D" fillOpacity="0.72">
            <ellipse cx="470" cy="48" rx="42" ry="12" />
            <ellipse cx="970" cy="48" rx="42" ry="12" />
            <ellipse cx="385" cy="128" rx="54" ry="14" />
            <ellipse cx="1055" cy="128" rx="54" ry="14" />
          </g>
          <g fill="#F7F0E4" fillOpacity="0.82">
            <circle cx="448" cy="44" r="3" />
            <circle cx="465" cy="52" r="2.5" />
            <circle cx="984" cy="45" r="3" />
            <circle cx="964" cy="51" r="2.5" />
            <circle cx="364" cy="122" r="3.2" />
            <circle cx="1076" cy="124" r="3.2" />
          </g>
          <g fill="#E9B98F" fillOpacity="0.88">
            <circle cx="484" cy="46" r="2.8" />
            <circle cx="950" cy="46" r="2.8" />
            <circle cx="402" cy="130" r="2.6" />
            <circle cx="1040" cy="128" r="2.6" />
          </g>
        </svg>
      </div>

      {/* ================================================================= */}
      {/* ANCHORED ARCHITECTURAL STAGE: WING WALLS + TREES + GRAND GATE     */}
      {/* Rests seamlessly on top of the full-bleed meadow horizon          */}
      {/* ================================================================= */}
      <div className="relative z-20 w-full flex items-end justify-center mb-[33vh] sm:mb-[25vh] md:mb-[24vh]">
        {/* Left Seamless Stone Curtain Wall & Layered Storybook Pine/Oak Grove */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:block absolute bottom-0 left-0 right-[calc(50%+240px)] md:right-[calc(50%+300px)] h-[240px] md:h-[290px] z-10 overflow-hidden"
        >
          <svg
            className="w-full h-full block"
            viewBox="0 0 420 290"
            preserveAspectRatio="xMaxYMax slice"
            fill="none"
          >
            {/* Swaying distant pine silhouettes behind curtain wall */}
            <g className={reducedMotion ? '' : 'animate-gw-tree-left'} fill="#3C5B4B">
              <polygon points="48,210 88,52 128,210" />
              <polygon points="102,210 138,76 174,210" fill="#4A6B57" />
              <polygon points="175,210 218,38 262,210" fill="#2F4A3E" />
              <polygon points="246,210 284,84 322,210" fill="#4D6E59" />
            </g>
            {/* Extending medieval stone curtain wall */}
            <rect x="0" y="138" width="420" height="152" fill="#D4C0A0" stroke="#5A4636" strokeWidth="2" />
            <g fill="#E5D6BC" stroke="#5A4636" strokeWidth="1.8">
              <rect x="18" y="118" width="34" height="22" />
              <rect x="78" y="118" width="34" height="22" />
              <rect x="138" y="118" width="34" height="22" />
              <rect x="198" y="118" width="34" height="22" />
              <rect x="258" y="118" width="34" height="22" />
              <rect x="318" y="118" width="34" height="22" />
              <rect x="378" y="118" width="34" height="22" />
            </g>
            <g stroke="#8B654A" strokeOpacity="0.26" strokeWidth="1.5">
              <line x1="20" y1="176" x2="120" y2="176" />
              <line x1="180" y1="210" x2="310" y2="210" />
              <line x1="65" y1="248" x2="210" y2="248" />
            </g>
            {/* Foreground lush hedge & foliage bank hiding the wall footing */}
            <path
              d="M0 244 Q54 202 112 228 Q166 192 224 224 Q282 198 344 232 Q384 214 420 236 L420 290 L0 290 Z"
              fill="#55755B"
            />
            <path
              d="M0 262 Q70 236 142 254 Q216 232 296 258 Q360 242 420 264 L420 290 L0 290 Z"
              fill="#78977A"
            />
          </svg>
        </div>

        {/* Right Seamless Stone Curtain Wall & Layered Storybook Pine/Oak Grove */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:block absolute bottom-0 right-0 left-[calc(50%+240px)] md:left-[calc(50%+300px)] h-[240px] md:h-[290px] z-10 overflow-hidden"
        >
          <svg
            className="w-full h-full block"
            viewBox="0 0 420 290"
            preserveAspectRatio="xMinYMax slice"
            fill="none"
          >
            {/* Swaying distant pine silhouettes behind curtain wall */}
            <g className={reducedMotion ? '' : 'animate-gw-tree-right'} fill="#3C5B4B">
              <polygon points="98,210 136,84 174,210" fill="#4D6E59" />
              <polygon points="158,210 202,38 245,210" fill="#2F4A3E" />
              <polygon points="246,210 282,76 318,210" fill="#4A6B57" />
              <polygon points="292,210 332,52 372,210" />
            </g>
            {/* Extending medieval stone curtain wall */}
            <rect x="0" y="138" width="420" height="152" fill="#D4C0A0" stroke="#5A4636" strokeWidth="2" />
            <g fill="#E5D6BC" stroke="#5A4636" strokeWidth="1.8">
              <rect x="8" y="118" width="34" height="22" />
              <rect x="68" y="118" width="34" height="22" />
              <rect x="128" y="118" width="34" height="22" />
              <rect x="188" y="118" width="34" height="22" />
              <rect x="248" y="118" width="34" height="22" />
              <rect x="308" y="118" width="34" height="22" />
              <rect x="368" y="118" width="34" height="22" />
            </g>
            <g stroke="#8B654A" strokeOpacity="0.26" strokeWidth="1.5">
              <line x1="300" y1="176" x2="400" y2="176" />
              <line x1="110" y1="210" x2="240" y2="210" />
              <line x1="210" y1="248" x2="355" y2="248" />
            </g>
            {/* Foreground lush hedge & foliage bank */}
            <path
              d="M0 236 Q40 214 78 232 Q138 198 196 224 Q254 192 308 228 Q366 202 420 244 L420 290 L0 290 Z"
              fill="#55755B"
            />
            <path
              d="M0 264 Q60 242 124 258 Q204 232 278 254 Q350 236 420 262 L420 290 L0 290 Z"
              fill="#78977A"
            />
          </svg>
        </div>

        {/* =============================================================== */}
        {/* CENTER MONUMENTAL GATEHOUSE + TWIN TOWERS + 3D ARCHWAY PORTAL   */}
        {/* =============================================================== */}
        <div className="relative z-20 w-[98vw] sm:w-[86vw] max-w-[780px] aspect-[16/10.5] sm:aspect-[16/10] flex items-end justify-center">
          {/* Storybook Stone Gatehouse, Twin Royal Towers, Shingled Roofs & Waving Banners */}
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full"
            viewBox="0 0 800 500"
            fill="none"
          >
            <defs>
              <linearGradient id="gw-stone-wall" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F2E6D2" />
                <stop offset="52%" stopColor="#DECAA9" />
                <stop offset="100%" stopColor="#C1A882" />
              </linearGradient>
              <linearGradient id="gw-stone-tower" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#C8B08C" />
                <stop offset="42%" stopColor="#F0E3CC" />
                <stop offset="100%" stopColor="#B89E79" />
              </linearGradient>
              <linearGradient id="gw-roof-sage" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8EAD8D" />
                <stop offset="56%" stopColor="#5E7E62" />
                <stop offset="100%" stopColor="#2F4A40" />
              </linearGradient>
            </defs>

            {/* Soft Flanking Organic Oak Foliage Behind Towers */}
            <g className={reducedMotion ? '' : 'animate-gw-tree-left'}>
              <path
                d="M16 498 L16 320 Q28 286 58 292 Q78 258 112 276 L112 498 Z"
                fill="#4D6D56"
              />
              <path
                d="M6 498 L6 355 Q34 328 66 346 Q92 326 112 356 L112 498 Z"
                fill="#69896B"
              />
            </g>
            <g className={reducedMotion ? '' : 'animate-gw-tree-right'}>
              <path
                d="M784 498 L784 320 Q772 286 742 292 Q722 258 688 276 L688 498 Z"
                fill="#4D6D56"
              />
              <path
                d="M794 498 L794 355 Q766 328 734 346 Q708 326 688 356 L688 498 Z"
                fill="#69896B"
              />
            </g>

            {/* LEFT ROYAL WATCHTOWER */}
            <g>
              {/* Waving Peach Flagpole */}
              <line x1="158" y1="26" x2="158" y2="86" stroke="#4D3A2C" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="158" cy="24" r="4" fill="#E9B98F" stroke="#5A4636" strokeWidth="1.4" />
              <g className={reducedMotion ? '' : 'animate-gw-flag'}>
                <path
                  d="M160 30 Q190 22 224 34 Q204 45 220 57 Q188 49 160 55 Z"
                  fill="#E9B98F"
                  stroke="#7D5A3F"
                  strokeWidth="1.6"
                />
                <path d="M168 42 H200" stroke="#263B35" strokeOpacity="0.32" strokeWidth="1.5" />
              </g>

              {/* Conical Shingled Sage Roof */}
              <polygon
                points="86,162 158,72 230,162"
                fill="url(#gw-roof-sage)"
                stroke="#263B35"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Painterly roof shingle courses */}
              <path d="M126 112 Q158 118 190 112" stroke="#F7F0E4" strokeOpacity="0.22" strokeWidth="1.5" />
              <path d="M106 137 Q158 144 210 137" stroke="#F7F0E4" strokeOpacity="0.22" strokeWidth="1.5" />
              <path d="M158 74 L158 160" stroke="#F7F0E4" strokeOpacity="0.18" strokeWidth="1.8" />

              {/* Tower Crenellations */}
              <rect x="96" y="162" width="124" height="22" fill="#D5BE9A" stroke="#5A4636" strokeWidth="2" />
              <rect x="96" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />
              <rect x="130" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />
              <rect x="164" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />
              <rect x="196" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />

              {/* Tower Masonry Body */}
              <rect x="104" y="184" width="108" height="314" fill="url(#gw-stone-tower)" stroke="#5A4636" strokeWidth="2.2" />
              {/* Warm sunlit stone accents */}
              <rect x="114" y="206" width="28" height="13" rx="2" fill="#F5EBDA" fillOpacity="0.45" />
              <rect x="168" y="302" width="32" height="13" rx="2" fill="#B59B76" fillOpacity="0.35" />
              <rect x="116" y="392" width="34" height="14" rx="2" fill="#F5EBDA" fillOpacity="0.38" />
              <rect x="158" y="446" width="38" height="14" rx="2" fill="#B59B76" fillOpacity="0.32" />

              {/* Arched Window */}
              <path d="M145 248 A13 13 0 0 1 171 248 V284 H145 Z" fill="#263B35" stroke="#5A4636" strokeWidth="2" />
              <path d="M158 235 V284 M145 260 H171" stroke="#E9B98F" strokeOpacity="0.48" strokeWidth="1.5" />

              {/* Hanging Royal Sage Pennant */}
              <path
                d="M140 318 H176 V388 L158 372 L140 388 Z"
                fill="#78977A"
                stroke="#263B35"
                strokeWidth="1.8"
              />
              <circle cx="158" cy="348" r="6.5" fill="#E9B98F" />
            </g>

            {/* RIGHT ROYAL WATCHTOWER */}
            <g>
              {/* Waving Peach Flagpole */}
              <line x1="642" y1="26" x2="642" y2="86" stroke="#4D3A2C" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="642" cy="24" r="4" fill="#E9B98F" stroke="#5A4636" strokeWidth="1.4" />
              <g className={reducedMotion ? '' : 'animate-gw-flag-delayed'}>
                <path
                  d="M644 30 Q674 22 708 34 Q688 45 704 57 Q672 49 644 55 Z"
                  fill="#E9B98F"
                  stroke="#7D5A3F"
                  strokeWidth="1.6"
                />
                <path d="M652 42 H684" stroke="#263B35" strokeOpacity="0.32" strokeWidth="1.5" />
              </g>

              {/* Conical Shingled Sage Roof */}
              <polygon
                points="570,162 642,72 714,162"
                fill="url(#gw-roof-sage)"
                stroke="#263B35"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path d="M610 112 Q642 118 674 112" stroke="#F7F0E4" strokeOpacity="0.22" strokeWidth="1.5" />
              <path d="M590 137 Q642 144 694 137" stroke="#F7F0E4" strokeOpacity="0.22" strokeWidth="1.5" />
              <path d="M642 74 L642 160" stroke="#F7F0E4" strokeOpacity="0.18" strokeWidth="1.8" />

              {/* Tower Crenellations */}
              <rect x="580" y="162" width="124" height="22" fill="#D5BE9A" stroke="#5A4636" strokeWidth="2" />
              <rect x="580" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />
              <rect x="614" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />
              <rect x="648" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />
              <rect x="680" y="148" width="24" height="17" fill="#EBE0C9" stroke="#5A4636" strokeWidth="1.8" />

              {/* Tower Masonry Body */}
              <rect x="588" y="184" width="108" height="314" fill="url(#gw-stone-tower)" stroke="#5A4636" strokeWidth="2.2" />
              <rect x="652" y="206" width="28" height="13" rx="2" fill="#F5EBDA" fillOpacity="0.45" />
              <rect x="600" y="302" width="32" height="13" rx="2" fill="#B59B76" fillOpacity="0.35" />
              <rect x="648" y="392" width="34" height="14" rx="2" fill="#F5EBDA" fillOpacity="0.38" />
              <rect x="602" y="446" width="38" height="14" rx="2" fill="#B59B76" fillOpacity="0.32" />

              {/* Arched Window */}
              <path d="M629 248 A13 13 0 0 1 655 248 V284 H629 Z" fill="#263B35" stroke="#5A4636" strokeWidth="2" />
              <path d="M642 235 V284 M629 260 H655" stroke="#E9B98F" strokeOpacity="0.48" strokeWidth="1.5" />

              {/* Hanging Royal Sage Pennant */}
              <path
                d="M624 318 H660 V388 L642 372 L624 388 Z"
                fill="#78977A"
                stroke="#263B35"
                strokeWidth="1.8"
              />
              <circle cx="642" cy="348" r="6.5" fill="#E9B98F" />
            </g>

            {/* CENTRAL STONE GATEHOUSE WALL WITH GRAND ARCH CUTOUT */}
            <path
              d="M212 174 H588 V498 H544 V328 A144 136 0 0 0 256 328 V498 H212 Z"
              fill="url(#gw-stone-wall)"
              stroke="#5A4636"
              strokeWidth="2.4"
            />

            {/* Central Battlement Parapet */}
            <g fill="#EBE0CA" stroke="#5A4636" strokeWidth="2">
              <rect x="220" y="152" width="32" height="22" />
              <rect x="272" y="152" width="32" height="22" />
              <rect x="324" y="152" width="32" height="22" />
              <rect x="376" y="145" width="48" height="29" fill="#F4EAD7" />
              <rect x="444" y="152" width="32" height="22" />
              <rect x="496" y="152" width="32" height="22" />
              <rect x="548" y="152" width="32" height="22" />
            </g>

            {/* Carved Arch Voussoir Ring */}
            <path
              d="M242 498 V328 A158 150 0 0 1 558 328 V498"
              stroke="#A38B69"
              strokeWidth="18"
              fill="none"
            />
            <path
              d="M242 498 V328 A158 150 0 0 1 558 328 V498"
              stroke="#5A4636"
              strokeWidth="2.2"
              fill="none"
            />

            {/* Royal Sprout Keystone Crest */}
            <g transform="translate(400, 178)">
              <path
                d="M-24 -16 H24 L18 22 L0 32 L-18 22 Z"
                fill="#263B35"
                stroke="#E9B98F"
                strokeWidth="2.4"
              />
              <path d="M0 15 V-1" stroke="#F7F0E4" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M0 2 C-10 -6 -14 0 -10 6 C-6 10 -1 5 0 2 Z" fill="#8EAD87" />
              <path d="M0 2 C10 -6 14 0 10 6 C6 10 1 5 0 2 Z" fill="#8EAD87" />
            </g>

            {/* Trailing Climbing Ivy Vines on Stonework */}
            <g fill="#618564" stroke="#263B35" strokeWidth="1.1">
              <ellipse cx="226" cy="210" rx="10" ry="7" transform="rotate(-18 226 210)" />
              <ellipse cx="242" cy="224" rx="8" ry="6" transform="rotate(14 242 224)" />
              <ellipse cx="222" cy="238" rx="9" ry="6" transform="rotate(-12 222 238)" />
              <ellipse cx="236" cy="256" rx="7" ry="5" transform="rotate(20 236 256)" />
              <ellipse cx="574" cy="212" rx="10" ry="7" transform="rotate(18 574 212)" />
              <ellipse cx="558" cy="226" rx="8" ry="6" transform="rotate(-14 558 226)" />
              <ellipse cx="578" cy="240" rx="9" ry="6" transform="rotate(12 578 240)" />
              <ellipse cx="564" cy="258" rx="7" ry="5" transform="rotate(-20 564 258)" />
            </g>

            {/* Warm Glowing Wrought-Iron Sconces */}
            <g>
              <circle cx="232" cy="348" r="18" fill="#E9B98F" fillOpacity="0.34" />
              <rect x="225" y="338" width="14" height="20" rx="4" fill="#FDE6B0" stroke="#3D2B1F" strokeWidth="2" />
              <circle cx="568" cy="348" r="18" fill="#E9B98F" fillOpacity="0.34" />
              <rect x="561" y="338" width="14" height="20" rx="4" fill="#FDE6B0" stroke="#3D2B1F" strokeWidth="2" />
            </g>

            {/* Mossy Stone Footing & Lush Garden Bushes Grounding Towers into Meadow */}
            <g>
              <path
                d="M78 498 Q96 468 128 478 Q154 456 184 476 Q206 468 226 498 Z"
                fill="#5A7B60"
              />
              <path
                d="M574 498 Q594 468 616 476 Q646 456 672 478 Q704 468 722 498 Z"
                fill="#5A7B60"
              />
              <path
                d="M90 498 Q112 480 144 488 Q174 478 206 498 Z"
                fill="#78977A"
              />
              <path
                d="M594 498 Q626 478 656 488 Q688 480 710 498 Z"
                fill="#78977A"
              />
            </g>
          </svg>

          {/* ============================================================= */}
          {/* ARCHWAY PORTAL INTERIOR + REAL 3D SWINGING DOUBLE DOORS       */}
          {/* Coordinates locked precisely to arch opening (x:32%..68%)     */}
          {/* ============================================================= */}
          <div
            className="absolute bottom-[0.4%] left-[32%] w-[36%] h-[61.2%] z-10 overflow-hidden"
            style={{
              borderTopLeftRadius: '50% 45%',
              borderTopRightRadius: '50% 45%',
              perspective: '1100px',
              perspectiveOrigin: '50% 56%',
            }}
          >
            {/* Sunlit Hand-Painted Courtyard Revealed Behind Open Doors */}
            <div
              className="relative w-full h-full overflow-hidden shadow-[inset_0_12px_28px_rgba(38,59,53,0.45)]"
              style={{
                background:
                  'linear-gradient(180deg, #FBF4E4 0%, #F2DCB8 45%, #C9D7B7 74%, #D9C39F 100%)',
              }}
            >
              {/* Resilient SVG Courtyard Fallback */}
              <svg
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover"
                viewBox="0 0 360 380"
                preserveAspectRatio="xMidYMid slice"
                fill="none"
              >
                <rect width="360" height="380" fill="#F7EFE0" />
                <circle cx="180" cy="115" r="95" fill="#F8DDA9" fillOpacity="0.58" />
                <path d="M0 245 Q100 205 180 225 T360 235 L360 380 L0 380 Z" fill="#9BB593" />
                <path d="M128 380 L160 235 H200 L232 380 Z" fill="#E3CCA8" />
              </svg>

              {/* Hand-Painted Watercolor Courtyard Illustration */}
              {!courtyardError && (
                <img
                  src={courtyardGlowImg}
                  alt=""
                  loading="eager"
                  decoding="sync"
                  referrerPolicy="no-referrer"
                  onError={() => setCourtyardError(true)}
                  className="absolute inset-0 w-full h-full object-cover object-center scale-110"
                />
              )}

              {/* Golden Sunbeam Spill Intensifying as Doors Swing Open */}
              <div
                ref={courtyardGlowRef}
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 42%, rgba(255, 250, 232, 0.86) 0%, rgba(233, 185, 143, 0.3) 48%, rgba(38, 59, 53, 0.08) 100%)',
                  opacity: reducedMotion ? 0.6 : 0.1,
                }}
              />
            </div>

            {/* 3D DOOR LAYER (Swings naturally inward into the courtyard depth) */}
            <div
              className="absolute inset-0 flex pointer-events-none"
              style={{
                transformStyle: 'preserve-3d',
              }}
            >
              {/* LEFT OAK & IRON ARCHED GATE DOOR */}
              <div
                ref={leftDoorRef}
                data-testid="gateway-door-left"
                className="relative w-1/2 h-full will-change-transform"
                style={{
                  transformOrigin: 'left center',
                  transformStyle: 'preserve-3d',
                  backfaceVisibility: 'visible',
                  transform: reducedMotion ? 'rotateY(-76deg)' : 'rotateY(0deg)',
                }}
              >
                <div
                  className="w-full h-full relative overflow-hidden border-r-2 border-[#2C1D13] shadow-[inset_-10px_0_18px_rgba(30,18,10,0.5)]"
                  style={{
                    borderTopLeftRadius: '100% 45%',
                    background:
                      'linear-gradient(90deg, #5B3D27 0%, #7F583C 34%, #6D4930 70%, #523522 100%)',
                  }}
                >
                  <div className="absolute inset-0 flex">
                    <div className="flex-1 border-r border-[#3B2518]/55" />
                    <div className="flex-1 border-r border-[#3B2518]/55" />
                    <div className="flex-1" />
                  </div>
                  <div className="absolute top-[28%] inset-x-0 h-[10px] sm:h-[13px] bg-gradient-to-b from-[#3A4A44] via-[#263B35] to-[#1A2824] border-y border-[#E9B98F]/28 flex items-center justify-around px-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                  </div>
                  <div className="absolute bottom-[20%] inset-x-0 h-[10px] sm:h-[13px] bg-gradient-to-b from-[#3A4A44] via-[#263B35] to-[#1A2824] border-y border-[#E9B98F]/28 flex items-center justify-around px-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                  </div>
                  <div className="absolute top-[52%] right-2 sm:right-3 w-4 h-4 sm:w-5 sm:h-5 rounded-full border-[2.5px] border-[#E9B98F] shadow-sm" />
                </div>
              </div>

              {/* RIGHT OAK & IRON ARCHED GATE DOOR */}
              <div
                ref={rightDoorRef}
                data-testid="gateway-door-right"
                className="relative w-1/2 h-full will-change-transform"
                style={{
                  transformOrigin: 'right center',
                  transformStyle: 'preserve-3d',
                  backfaceVisibility: 'visible',
                  transform: reducedMotion ? 'rotateY(76deg)' : 'rotateY(0deg)',
                }}
              >
                <div
                  className="w-full h-full relative overflow-hidden border-l-2 border-[#2C1D13] shadow-[inset_10px_0_18px_rgba(30,18,10,0.5)]"
                  style={{
                    borderTopRightRadius: '100% 45%',
                    background:
                      'linear-gradient(270deg, #5B3D27 0%, #7F583C 34%, #6D4930 70%, #523522 100%)',
                  }}
                >
                  <div className="absolute inset-0 flex">
                    <div className="flex-1 border-r border-[#3B2518]/55" />
                    <div className="flex-1 border-r border-[#3B2518]/55" />
                    <div className="flex-1" />
                  </div>
                  <div className="absolute top-[28%] inset-x-0 h-[10px] sm:h-[13px] bg-gradient-to-b from-[#3A4A44] via-[#263B35] to-[#1A2824] border-y border-[#E9B98F]/28 flex items-center justify-around px-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                  </div>
                  <div className="absolute bottom-[20%] inset-x-0 h-[10px] sm:h-[13px] bg-gradient-to-b from-[#3A4A44] via-[#263B35] to-[#1A2824] border-y border-[#E9B98F]/28 flex items-center justify-around px-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9BC96]" />
                  </div>
                  <div className="absolute top-[52%] left-2 sm:left-3 w-4 h-4 sm:w-5 sm:h-5 rounded-full border-[2.5px] border-[#E9B98F] shadow-sm" />
                </div>
              </div>
            </div>
          </div>

          {/* Rara Threshold Slot — grounded naturally on the cobblestone entrance */}
          {children && (
            <div className="relative z-30 mb-[-8px] sm:mb-[-22px] flex flex-col items-center">
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
