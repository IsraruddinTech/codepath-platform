import React from 'react';

export interface FurColors {
  body: string;
  belly: string;
  snout: string;
  paws: string;
  earsInner: string;
}

export function getFurColors(skinRef?: string): FurColors {
  switch (skinRef) {
    case 'skin_golden':
      return {
        body: '#E5A93C',
        belly: '#FCE09B',
        snout: '#CA8622',
        paws: '#A66614',
        earsInner: '#CA8622',
      };
    case 'skin_mocha':
      return {
        body: '#6F4E37',
        belly: '#8B654A',
        snout: '#543926',
        paws: '#412C1D',
        earsInner: '#543926',
      };
    case 'skin_matcha':
      return {
        body: '#8BA688',
        belly: '#B7CAB5',
        snout: '#6F8A6C',
        paws: '#587055',
        earsInner: '#6F8A6C',
      };
    case 'skin_albino':
      return {
        body: '#F4ECE1',
        belly: '#FFFFFF',
        snout: '#D6C7B2',
        paws: '#B8A590',
        earsInner: '#E5B8B7',
      };
    case 'default':
    default:
      return {
        body: '#E3A871',
        belly: '#E8B584',
        snout: '#BF8255',
        paws: '#A46E4A',
        earsInner: '#A46E4A',
      };
  }
}

// 1. BACK ACCESSORIES (Rendered behind or wrapped over shoulder)
export function BackAccessoryLayer({ assetRef }: { assetRef: string }) {
  switch (assetRef) {
    case 'bag_backpack':
      return (
        <g id="acc-bag-backpack">
          {/* Main backpack body visible on the back left */}
          <rect
            x="24"
            y="82"
            width="22"
            height="36"
            rx="6"
            fill="#8B654A"
            stroke="#301E16"
            strokeWidth="2.2"
          />
          {/* Front pouch */}
          <rect
            x="22"
            y="94"
            width="12"
            height="18"
            rx="3"
            fill="#6E4F39"
            stroke="#301E16"
            strokeWidth="1.8"
          />
          {/* Zipper detail & tag */}
          <line x1="24" y1="92" x2="36" y2="92" stroke="#D8B995" strokeWidth="1.6" />
          <circle cx="26" cy="103" r="1.5" fill="#F7F1E5" />
          {/* Shoulder strap over left shoulder */}
          <path
            d="M48 68 C42 80 40 98 44 116"
            stroke="#78977A"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M49 68 C43 80 41 98 45 116"
            stroke="#301E16"
            strokeWidth="1"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'bag_laptop':
      return (
        <g id="acc-bag-laptop">
          {/* Sleek dev laptop messenger bag on the left side */}
          <rect
            x="20"
            y="88"
            width="26"
            height="32"
            rx="4"
            fill="#3B4F46"
            stroke="#301E16"
            strokeWidth="2.2"
          />
          {/* Flap cover */}
          <path
            d="M20 88 L46 88 L46 102 C46 104 44 106 42 106 L24 106 C22 106 20 104 20 102 Z"
            fill="#263B35"
            stroke="#301E16"
            strokeWidth="1.8"
          />
          {/* Buckle */}
          <rect x="30" y="103" width="6" height="5" rx="1.5" fill="#D8B995" stroke="#301E16" strokeWidth="1.2" />
          {/* Crossbody strap across chest */}
          <path
            d="M106 62 Q75 92 34 108"
            stroke="#605043"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'bag_explorer':
      return (
        <g id="acc-bag-explorer">
          {/* Round scout canteen/pouch */}
          <circle cx="32" cy="102" r="14" fill="#A46E4A" stroke="#301E16" strokeWidth="2.2" />
          <circle cx="32" cy="102" r="10" fill="#BF8255" stroke="#301E16" strokeWidth="1.4" />
          {/* Canteen cap & strap */}
          <rect x="29" y="85" width="6" height="5" rx="1" fill="#78977A" stroke="#301E16" strokeWidth="1.4" />
          <path
            d="M52 64 C42 78 35 90 32 99"
            stroke="#8B654A"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    default:
      return null;
  }
}

// 2. OUTFIT ACCESSORIES (Rendered over the body, under the head/mouth)
export function OutfitAccessoryLayer({ assetRef }: { assetRef: string }) {
  switch (assetRef) {
    case 'outfit_hoodie':
      return (
        <g id="acc-outfit-hoodie">
          {/* Main hoodie body */}
          <path
            d="M50 82 C44 98 42 120 46 138 C54 142 106 142 114 138 C118 120 116 98 110 82 C98 88 62 88 50 82 Z"
            fill="#263B35"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Hoodie Collar Fold */}
          <path
            d="M56 82 C64 96 96 96 104 82 C96 90 64 90 56 82 Z"
            fill="#1A2824"
            stroke="#301E16"
            strokeWidth="2"
          />
          {/* Kangaroo Pocket */}
          <path
            d="M62 114 L98 114 L94 134 L66 134 Z"
            fill="#F7F1E5"
            stroke="#301E16"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M68 118 L72 130" stroke="#78977A" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M92 118 L88 130" stroke="#78977A" strokeWidth="1.6" strokeLinecap="round" />
          {/* Drawstrings */}
          <path d="M72 88 Q70 102 73 108" stroke="#F7F1E5" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M88 88 Q90 102 87 108" stroke="#F7F1E5" strokeWidth="2" strokeLinecap="round" fill="none" />
          <circle cx="73" cy="108" r="1.8" fill="#D8B995" />
          <circle cx="87" cy="108" r="1.8" fill="#D8B995" />
        </g>
      );

    case 'outfit_jacket':
      return (
        <g id="acc-outfit-jacket">
          {/* Bomber jacket base */}
          <path
            d="M48 84 C42 100 40 120 44 138 C54 142 106 142 116 138 C120 120 118 100 112 84 C98 90 62 90 48 84 Z"
            fill="#3B4F46"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Center Zipper */}
          <line x1="80" y1="88" x2="80" y2="138" stroke="#D8B995" strokeWidth="2.2" />
          {/* Git commit badge on left chest */}
          <rect x="58" y="96" width="14" height="10" rx="2.5" fill="#1A2824" stroke="#301E16" strokeWidth="1.2" />
          <circle cx="63" cy="101" r="2" fill="#20B8A6" />
          <line x1="65" y1="101" x2="69" y2="101" stroke="#20B8A6" strokeWidth="1.4" />
          {/* Ribbed Hem at bottom */}
          <path d="M46 135 Q80 144 114 135" stroke="#263B35" strokeWidth="4" strokeLinecap="round" fill="none" />
        </g>
      );

    case 'outfit_sweater':
      return (
        <g id="acc-outfit-sweater">
          {/* Cable knit sweater */}
          <path
            d="M50 84 C44 100 42 120 46 138 C54 142 106 142 114 138 C118 120 116 100 110 84 C98 90 62 90 50 84 Z"
            fill="#8B654A"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Sweater texture stripes */}
          <path d="M64 92 L64 132 M74 92 L74 134 M86 92 L86 134 M96 92 L96 132" stroke="#6E4F39" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="3 3" />
          {/* Cozy ribbed collar */}
          <path
            d="M58 84 Q80 94 102 84"
            stroke="#5A3F2C"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );

    case 'outfit_scientist':
      return (
        <g id="acc-outfit-scientist">
          {/* Scientist Lab Coat */}
          <path
            d="M48 82 C42 100 40 124 44 140 C54 144 106 144 116 140 C120 124 118 100 112 82 C98 88 62 88 48 82 Z"
            fill="#FAF6EE"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Lapel collar */}
          <path d="M60 84 L72 106 L80 90 L88 106 L100 84" stroke="#301E16" strokeWidth="2" fill="#EAE0D0" />
          {/* Center line with buttons */}
          <line x1="80" y1="106" x2="80" y2="140" stroke="#301E16" strokeWidth="1.8" />
          <circle cx="80" cy="116" r="2" fill="#301E16" />
          <circle cx="80" cy="128" r="2" fill="#301E16" />
          {/* Pocket with pen */}
          <rect x="88" y="112" width="14" height="12" rx="2" fill="#FAF6EE" stroke="#301E16" strokeWidth="1.6" />
          <line x1="93" y1="108" x2="93" y2="114" stroke="#263B35" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="97" y1="109" x2="97" y2="114" stroke="#DC2626" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );

    default:
      return null;
  }
}

// 3. EYEWEAR ACCESSORIES (Rendered directly over the eye positions: 54, 62 & 106, 62)
export function EyewearAccessoryLayer({ assetRef }: { assetRef: string }) {
  switch (assetRef) {
    case 'glasses_dev':
      return (
        <g id="acc-glasses-dev">
          {/* Left rectangular lens */}
          <rect
            x="44"
            y="54"
            width="22"
            height="16"
            rx="3"
            fill="#78977A"
            fillOpacity="0.25"
            stroke="#1E293B"
            strokeWidth="2.6"
          />
          {/* Right rectangular lens */}
          <rect
            x="94"
            y="54"
            width="22"
            height="16"
            rx="3"
            fill="#78977A"
            fillOpacity="0.25"
            stroke="#1E293B"
            strokeWidth="2.6"
          />
          {/* Bridge */}
          <path d="M66 61 Q80 58 94 61" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          {/* Temples / Arms */}
          <line x1="44" y1="58" x2="36" y2="54" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="116" y1="58" x2="124" y2="54" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
          {/* Anti-glare reflections */}
          <line x1="48" y1="57" x2="54" y2="67" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
          <line x1="98" y1="57" x2="104" y2="67" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
        </g>
      );

    case 'glasses_cool':
      return (
        <g id="acc-glasses-cool">
          {/* Dark cyber cool sunglasses */}
          <path
            d="M42 56 L68 56 L64 72 L46 72 Z"
            fill="#111827"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M92 56 L118 56 L114 72 L96 72 Z"
            fill="#111827"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Bold bridge */}
          <rect x="67" y="57" width="26" height="4" fill="#111827" stroke="#301E16" strokeWidth="1" rx="1" />
          {/* Neon reflection bar */}
          <line x1="46" y1="60" x2="63" y2="60" stroke="#20B8A6" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="97" y1="60" x2="114" y2="60" stroke="#20B8A6" strokeWidth="1.8" strokeLinecap="round" />
          {/* Side arms */}
          <line x1="42" y1="58" x2="34" y2="54" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="118" y1="58" x2="126" y2="54" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );

    case 'glasses_round':
      return (
        <g id="acc-glasses-round">
          {/* Circular vintage wireframe */}
          <circle
            cx="55"
            cy="62"
            r="11"
            fill="#FAF6EE"
            fillOpacity="0.3"
            stroke="#B45309"
            strokeWidth="2.2"
          />
          <circle
            cx="105"
            cy="62"
            r="11"
            fill="#FAF6EE"
            fillOpacity="0.3"
            stroke="#B45309"
            strokeWidth="2.2"
          />
          {/* Arched bridge */}
          <path d="M66 62 Q80 54 94 62" stroke="#B45309" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* Side arms */}
          <line x1="44" y1="62" x2="36" y2="56" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
          <line x1="116" y1="62" x2="124" y2="56" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
          {/* Soft glint */}
          <path d="M49 57 Q53 54 57 56" stroke="#FFFFFF" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.9" />
          <path d="M99 57 Q103 54 107 56" stroke="#FFFFFF" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.9" />
        </g>
      );

    default:
      return null;
  }
}

// 4. HEAD ACCESSORIES (Rendered atop the head, y=14 to y=42)
export function HeadAccessoryLayer({ assetRef }: { assetRef: string }) {
  switch (assetRef) {
    case 'hat_beanie':
      return (
        <g id="acc-hat-beanie">
          {/* Knitted dome */}
          <path
            d="M52 38 C52 16 108 16 108 38 Z"
            fill="#78977A"
            stroke="#301E16"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Pom pom at top */}
          <circle cx="80" cy="16" r="6" fill="#F7F1E5" stroke="#301E16" strokeWidth="2" />
          {/* Folded rim cuff */}
          <rect
            x="48"
            y="32"
            width="64"
            height="12"
            rx="4"
            fill="#5D7A5F"
            stroke="#301E16"
            strokeWidth="2.2"
          />
          {/* Knit ribbing details */}
          <line x1="60" y1="33" x2="60" y2="43" stroke="#78977A" strokeWidth="1.6" />
          <line x1="72" y1="33" x2="72" y2="43" stroke="#78977A" strokeWidth="1.6" />
          <line x1="88" y1="33" x2="88" y2="43" stroke="#78977A" strokeWidth="1.6" />
          <line x1="100" y1="33" x2="100" y2="43" stroke="#78977A" strokeWidth="1.6" />
        </g>
      );

    case 'hat_bucket':
      return (
        <g id="acc-hat-bucket">
          {/* Crown */}
          <path
            d="M58 36 L64 22 L96 22 L102 36 Z"
            fill="#D8B995"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Flat top */}
          <line x1="64" y1="22" x2="96" y2="22" stroke="#301E16" strokeWidth="2" />
          {/* Wide flared brim */}
          <path
            d="M44 38 Q80 32 116 38 C118 43 42 43 44 38 Z"
            fill="#C29F78"
            stroke="#301E16"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Stitch band */}
          <path d="M60 32 Q80 29 100 32" stroke="#8B654A" strokeWidth="2" fill="none" strokeDasharray="3 2" />
        </g>
      );

    case 'hat_graduation':
      return (
        <g id="acc-hat-graduation">
          {/* Skullcap */}
          <path d="M64 34 L96 34 L92 42 L68 42 Z" fill="#1F2937" stroke="#301E16" strokeWidth="2" />
          {/* Diamond Mortarboard top */}
          <polygon
            points="80,18 122,26 80,34 38,26"
            fill="#111827"
            stroke="#301E16"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Center gold button & hanging tassel */}
          <circle cx="80" cy="26" r="2.8" fill="#F59E0B" stroke="#301E16" strokeWidth="1" />
          <path
            d="M80 26 Q100 28 108 38 L108 46"
            stroke="#F59E0B"
            strokeWidth="2.2"
            fill="none"
            strokeLinecap="round"
          />
          <polygon points="105,46 111,46 108,52" fill="#F59E0B" stroke="#301E16" strokeWidth="1" />
        </g>
      );

    case 'hat_explorer':
      return (
        <g id="acc-hat-explorer">
          {/* Safari explorer dome */}
          <path
            d="M58 36 C58 20 102 20 102 36 Z"
            fill="#D4B483"
            stroke="#301E16"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Leather band */}
          <rect x="58" y="31" width="44" height="6" fill="#8B654A" stroke="#301E16" strokeWidth="1.6" />
          {/* Golden buckle */}
          <rect x="77" y="32" width="6" height="4" rx="1" fill="#F59E0B" stroke="#301E16" strokeWidth="1" />
          {/* Curved wide brim */}
          <path
            d="M40 37 Q80 30 120 37 C122 42 38 42 40 37 Z"
            fill="#BF9B6A"
            stroke="#301E16"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'hat_sprout_leaf':
      return (
        <g id="acc-hat-sprout-leaf">
          {/* Crown band of leaves around head */}
          <path
            d="M48 38 Q80 32 112 38"
            stroke="#4D7C0F"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          {/* Leaf sprigs */}
          <path d="M56 34 Q52 24 60 26 Q64 32 56 34 Z" fill="#84CC16" stroke="#301E16" strokeWidth="1.4" />
          <path d="M72 32 Q72 20 80 22 Q82 30 72 32 Z" fill="#65A30D" stroke="#301E16" strokeWidth="1.4" />
          <path d="M88 32 Q90 20 98 24 Q96 32 88 32 Z" fill="#84CC16" stroke="#301E16" strokeWidth="1.4" />
          <path d="M104 34 Q110 24 104 26 Q100 32 104 34 Z" fill="#65A30D" stroke="#301E16" strokeWidth="1.4" />
          {/* Morning dew sparkles */}
          <circle cx="61" cy="26" r="1.5" fill="#FFFFFF" />
          <circle cx="81" cy="22" r="1.5" fill="#FFFFFF" />
        </g>
      );

    default:
      return null;
  }
}

// 5. HAND ACCESSORIES / PROPS (Rendered in paws or on chest / desk)
export function HandAccessoryLayer({ assetRef }: { assetRef: string }) {
  switch (assetRef) {
    case 'item_headphones':
      return (
        <g id="acc-item-headphones">
          {/* Headband arched over head or neck */}
          <path
            d="M42 54 C42 28 118 28 118 54"
            stroke="#1F2937"
            strokeWidth="4.5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Left ear cup */}
          <rect x="34" y="46" width="12" height="22" rx="6" fill="#263B35" stroke="#301E16" strokeWidth="2.2" />
          <circle cx="40" cy="57" r="3" fill="#20B8A6" />
          {/* Right ear cup */}
          <rect x="114" y="46" width="12" height="22" rx="6" fill="#263B35" stroke="#301E16" strokeWidth="2.2" />
          <circle cx="120" cy="57" r="3" fill="#20B8A6" />
        </g>
      );

    case 'item_coffee_mug':
      return (
        <g id="acc-item-coffee-mug">
          {/* Steaming Coffee Mug in right paw */}
          <rect
            x="96"
            y="98"
            width="20"
            height="22"
            rx="4"
            fill="#FAF6EE"
            stroke="#301E16"
            strokeWidth="2.2"
          />
          {/* Mug handle */}
          <path
            d="M116 102 C122 102 122 114 116 114"
            stroke="#301E16"
            strokeWidth="2.2"
            fill="none"
          />
          {/* Capybara face stamp on mug */}
          <ellipse cx="106" cy="109" rx="4" ry="3" fill="#8B654A" />
          {/* Hot steam curls */}
          <path
            d="M102 94 Q100 88 104 84"
            stroke="#78977A"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
            opacity="0.8"
          />
          <path
            d="M108 93 Q110 87 107 83"
            stroke="#78977A"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
            opacity="0.8"
          />
        </g>
      );

    case 'item_js_book':
      return (
        <g id="acc-item-js-book">
          {/* JavaScript Book held in front */}
          <path
            d="M58 104 L102 104 L98 128 L54 128 Z"
            fill="#F7DF1E"
            stroke="#301E16"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Book spine & pages */}
          <line x1="58" y1="104" x2="54" y2="128" stroke="#301E16" strokeWidth="3" />
          <rect x="74" y="110" width="16" height="12" fill="#111827" rx="1.5" />
          <text x="76" y="120" fontSize="9" fontWeight="bold" fill="#F7DF1E" fontFamily="monospace">JS</text>
          {/* Bookmark ribbon */}
          <path d="M88 104 L88 116 L91 113 L94 116 L94 104" fill="#DC2626" />
        </g>
      );

    case 'item_code_pin':
      return (
        <g id="acc-item-code-pin">
          {/* Golden Code Pin on left chest */}
          <circle cx="64" cy="98" r="9" fill="#F59E0B" stroke="#301E16" strokeWidth="1.8" />
          <circle cx="64" cy="98" r="7" fill="#FCD34D" />
          <text
            x="64"
            y="101"
            textAnchor="middle"
            fontSize="7"
            fontWeight="900"
            fill="#78350F"
            fontFamily="monospace"
          >
            {'</>'}
          </text>
        </g>
      );

    case 'item_trophy':
      return (
        <g id="acc-item-trophy">
          {/* Gold Championship Cup held in paws */}
          <path d="M72 104 L88 104 L84 120 L76 120 Z" fill="#F59E0B" stroke="#301E16" strokeWidth="2" />
          <path d="M68 94 L92 94 L88 110 L72 110 Z" fill="#FBBF24" stroke="#301E16" strokeWidth="2" />
          <path d="M68 98 C62 98 60 106 68 108" stroke="#301E16" strokeWidth="1.8" fill="none" />
          <path d="M92 98 C98 98 100 106 92 108" stroke="#301E16" strokeWidth="1.8" fill="none" />
          <rect x="74" y="120" width="12" height="6" fill="#D97706" stroke="#301E16" strokeWidth="1.8" />
        </g>
      );

    case 'item_compass':
      return (
        <g id="acc-item-compass">
          {/* Explorer Golden Compass held in right paw */}
          <circle cx="106" cy="108" r="11.5" fill="#F59E0B" stroke="#301E16" strokeWidth="2.2" />
          <circle cx="106" cy="108" r="8" fill="#FAF6EE" stroke="#8B654A" strokeWidth="1.2" />
          {/* Top loop ring */}
          <circle cx="106" cy="94" r="2.6" fill="none" stroke="#301E16" strokeWidth="1.8" />
          {/* Compass needle (north warm terracotta, south forest green) */}
          <polygon points="106,101 108.5,108 103.5,108" fill="#D95D39" />
          <polygon points="106,115 108.5,108 103.5,108" fill="#263B35" />
          <circle cx="106" cy="108" r="1.5" fill="#301E16" />
        </g>
      );

    default:
      return null;
  }
}
