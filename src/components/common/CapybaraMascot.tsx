import React, { useState } from 'react';
import { CapybaraProfile, EquippedAccessory } from '../../types';
import { useOptionalCompanion } from '../../context/CompanionContext';
import { playRaraVoice, type RaraVoiceKey } from '../../lib/rara-voice';
import {
  getFurColors,
  BackAccessoryLayer,
  OutfitAccessoryLayer,
  EyewearAccessoryLayer,
  HeadAccessoryLayer,
  HandAccessoryLayer,
} from '../companion/CapybaraAccessoryLayers';

export type CapybaraExpression =
  | 'idle'
  | 'greeting'
  | 'happy'
  | 'thinking'
  | 'coding'
  | 'reading'
  | 'celebrating'
  | 'achievement'
  | 'confused'
  | 'loading'
  | 'motivation'
  | 'studying'
  | 'empty'
  | 'sleepy'
  | 'coin'
  | 'code'
  | 'hint'
  | 'study'
  | 'celebration';

export type CapybaraAnimation =
  | 'auto'
  | 'none'
  | 'breathing'
  | 'floating'
  | 'bounce'
  | 'jump'
  | 'walk'
  | 'look'
  | 'wave'
  | 'tilt'
  | 'celebrate';

export interface CapybaraMascotProps {
  /** Mood/Pose of the mascot aligned with user activity (mood alias supported) */
  expression?: CapybaraExpression;
  /** Mood alias for expression */
  mood?: CapybaraExpression;
  /** Primary CSS animation loop */
  animation?: CapybaraAnimation;
  /** Size preset */
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'hero';
  /** Extra CSS classes */
  className?: string;
  /** Optional speech bubble text */
  speechBubble?: string;
  /** Speech bubble placement */
  bubblePosition?: 'top' | 'right' | 'bottom' | 'left';
  /** Enables hover perk and click cheer reactions */
  interactive?: boolean;
  /** Use direct PNG asset for resting greeting if requested */
  preferImage?: boolean;
  /** Custom click handler */
  onClick?: () => void;
  /** Companion profile if available */
  profile?: CapybaraProfile | null;
  /** Active equipped accessories (supports both array and record by slot) */
  equippedAccessories?: any;
  /** Optional active skin override */
  activeSkin?: string;
  /** Optional accessory asset references override */
  overrideItemRefs?: string[];
  /** Optional Rara voice key played on interactive click (pass null to silence) */
  voiceKey?: RaraVoiceKey | null;
}

const CHEER_MESSAGES = [
  'Semangat belajarnya!',
  'Pelan-pelan aja ya, satu konsep demi satu konsep. Rara siap menemanimu!',
  'Fokus satu baris demi satu baris!',
  'Kamu pasti bisa!',
  'Santai dan nikmati prosesnya bersama Rara~',
  'Coding itu seru, pelan-pelan saja!',
  'Rara bangga sama progresmu!',
  'Setiap error adalah kesempatan belajar!',
  'Yuk lanjutkan sedikit lagi!',
];

export function CapybaraMascot({
  expression,
  mood,
  animation = 'auto',
  size = 'md',
  className = '',
  speechBubble,
  bubblePosition = 'top',
  interactive = true,
  preferImage = false,
  onClick,
  profile,
  equippedAccessories,
  activeSkin,
  overrideItemRefs,
  voiceKey = 'greeting',
}: CapybaraMascotProps) {
  const companion = useOptionalCompanion();
  const [clicked, setClicked] = useState(false);
  const [clickCheer, setClickCheer] = useState<string | null>(null);

  const sizeMap = {
    xs: { w: 38, h: 38, px: 'w-[38px] h-[38px]' },
    sm: { w: 58, h: 58, px: 'w-[58px] h-[58px]' },
    md: { w: 92, h: 92, px: 'w-[92px] h-[92px]' },
    lg: { w: 132, h: 132, px: 'w-[132px] h-[132px]' },
    xl: { w: 168, h: 168, px: 'w-[168px] h-[168px]' },
    '2xl': { w: 210, h: 210, px: 'w-[210px] h-[210px]' },
    hero: {
      w: 280,
      h: 280,
      px: 'w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] lg:w-[296px] lg:h-[296px]',
    },
  };

  const { w, h, px } = sizeMap[size];

  // Resolve effective profile and equipped items:
  // If explicitly passed as props (e.g. in shop preview or custom modals), use props.
  // Otherwise, automatically inherit the active user's equipped outfit from CompanionContext!
  const effectiveProfile = profile !== undefined ? profile : companion?.profile;
  const effectiveEquipped = equippedAccessories !== undefined ? equippedAccessories : companion?.equipped;

  // Resolve fur color scheme from activeSkin or profile
  const resolvedSkinRef =
    activeSkin ||
    (effectiveProfile?.appearanceSettings as any)?.skinId ||
    (effectiveProfile?.appearanceSettings as any)?.color ||
    (effectiveProfile?.appearanceSettings as any)?.furColor ||
    'default';
  const fur = getFurColors(resolvedSkinRef);

  // Collect equipped accessories
  const equippedList: { slot: string; assetRef: string }[] = [];
  if (overrideItemRefs && overrideItemRefs.length > 0) {
    overrideItemRefs.forEach((ref) => {
      let slot = 'hand';
      if (ref.startsWith('hat_')) slot = 'head';
      else if (ref.startsWith('glasses_')) slot = 'eyewear';
      else if (ref.startsWith('outfit_')) slot = 'outfit';
      else if (ref.startsWith('bag_')) slot = 'back';
      else if (ref.startsWith('skin_')) slot = 'skin';
      equippedList.push({ slot, assetRef: ref });
    });
  } else if (effectiveEquipped) {
    if (Array.isArray(effectiveEquipped)) {
      effectiveEquipped.forEach((eq: any) => {
        const ref =
          eq.accessory?.assetReference ||
          eq.item?.assetReference ||
          eq.assetReference ||
          (typeof eq === 'string' ? eq : '');
        if (ref) equippedList.push({ slot: eq.slot || 'hand', assetRef: ref });
      });
    } else if (typeof effectiveEquipped === 'object') {
      Object.entries(effectiveEquipped).forEach(([slot, item]: [string, any]) => {
        if (!item) return;
        const ref =
          typeof item === 'string'
            ? item
            : item.assetReference ||
              item.accessory?.assetReference ||
              item.item?.assetReference ||
              '';
        if (ref) {
          equippedList.push({ slot, assetRef: ref });
        }
      });
    }
  }

  const backAsset = equippedList.find((i) => i.slot === 'back')?.assetRef;
  const outfitAsset = equippedList.find((i) => i.slot === 'outfit')?.assetRef;
  const eyewearAsset = equippedList.find((i) => i.slot === 'eyewear')?.assetRef;
  const headAsset = equippedList.find((i) => i.slot === 'head')?.assetRef;
  const handAsset = equippedList.find((i) => i.slot === 'hand')?.assetRef;

  // Resolve raw expression from expression or mood prop or profile default
  const rawExpression =
    mood ||
    expression ||
    (effectiveProfile as any)?.defaultExpression ||
    (effectiveProfile as any)?.defaultMood ||
    'idle';

  // Normalize expression aliases
  const activeExpression: CapybaraExpression = (() => {
    if (rawExpression === 'code') return 'coding';
    if (rawExpression === 'study') return 'reading';
    if (rawExpression === 'hint') return 'thinking';
    if (rawExpression === 'celebration') return 'celebrating';
    if (rawExpression === 'sleepy') return 'empty';
    return rawExpression;
  })();

  // Resolve active animation class
  const getAnimationClass = () => {
    // Respect user profile animation preference
    const animPref =
      (profile as any)?.animationPreference ||
      (profile as any)?.animationSetting;
    if (animPref === 'none' || animPref === 'reduced') return '';
    if (animation === 'none') return '';
    if (animation === 'floating') return 'animate-capy-float';
    if (animation === 'wave') return 'animate-capy-breathe';
    if (animation === 'jump') return 'animate-capy-jump';
    if (animation === 'walk') return 'animate-capy-walk';
    if (animation === 'look') return 'animate-capy-look';
    if (animation === 'bounce' || animation === 'celebrate') return 'animate-capy-celebrate';
    if (animation === 'breathing') return 'animate-capy-breathe';
    if (animation === 'tilt') return 'animate-capy-tilt';

    // Auto behavior based on user activity state:
    switch (activeExpression) {
      case 'celebrating':
        return 'animate-capy-celebrate';
      case 'studying':
      case 'reading':
        return 'animate-capy-breathe';
      case 'loading':
        return 'animate-pulse';
      case 'thinking':
      case 'confused':
        return 'animate-capy-breathe';
      case 'idle':
      default:
        return 'animate-capy-breathe';
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (onClick) onClick();
    if (!interactive) return;

    if (voiceKey !== null) {
      playRaraVoice(voiceKey);
    }

    setClicked(true);
    const randomMsg =
      CHEER_MESSAGES[Math.floor(Math.random() * CHEER_MESSAGES.length)];
    setClickCheer(randomMsg);

    setTimeout(() => {
      setClicked(false);
      setClickCheer(null);
    }, 2500);
  };

  // Determine current speech bubble
  const activeBubble = clickCheer || speechBubble;

  // Direct PNG asset fallback when explicitly enabled for hero/greeting and no accessories equipped
  if (
    preferImage &&
    equippedList.length === 0 &&
    resolvedSkinRef === 'default' &&
    (activeExpression === 'greeting' || activeExpression === 'idle')
  ) {
    return (
      <div
        onClick={handleClick}
        className={`relative inline-flex flex-col items-center select-none ${
          interactive ? 'capy-interactive group' : ''
        } ${className}`}
      >
        {activeBubble && (
          <div className="relative z-20 mb-2 px-3 py-1.5 rounded-xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/80 dark:border-[#78977A]/40 text-[#263B35] dark:text-[#F5EBDD] text-xs font-semibold shadow-xs max-w-xs text-center animate-capy-entry">
            {activeBubble}
            <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#F7F1E5] dark:bg-slate-800 border-b border-r border-[#D8B995]/80 dark:border-[#78977A]/40 rotate-45" />
          </div>
        )}
        <div
          className={`${px} ${getAnimationClass()} ${clicked ? 'animate-capy-click' : ''}`}
        >
          <img
            src="/assets/mascot/capybara-sprout-clean.png"
            alt="Rara"
            className="w-full h-full object-contain filter drop-shadow-[0_4px_8px_rgba(48,30,22,0.12)]"
            loading="lazy"
          />
        </div>
      </div>
    );
  }

  const isJoyful =
    activeExpression === 'happy' || activeExpression === 'celebrating' || clicked;

  return (
    <div
      onClick={handleClick}
      className={`relative inline-flex animate-capy-entry select-none ${
        bubblePosition === 'right'
          ? 'flex-row items-center gap-3'
          : bubblePosition === 'left'
          ? 'flex-row-reverse items-center gap-3'
          : bubblePosition === 'bottom'
          ? 'flex-col-reverse items-center gap-1.5'
          : 'flex-col items-center gap-1.5'
      } ${interactive ? 'capy-interactive group' : ''} ${className}`}
      title={interactive ? 'Klik untuk sapa Rara!' : undefined}
    >
      {/* Speech Bubble: Top placement */}
      {activeBubble && bubblePosition === 'top' && (
        <div className="relative z-20 px-3.5 py-1.5 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/80 dark:border-[#78977A]/40 text-[#263B35] dark:text-[#F5EBDD] text-xs font-semibold shadow-xs max-w-xs text-center animate-capy-entry flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#78977A] animate-ping" />
          <span>{activeBubble}</span>
          <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#F7F1E5] dark:bg-slate-800 border-b border-r border-[#D8B995]/80 dark:border-[#78977A]/40 rotate-45" />
        </div>
      )}

      {/* Main SVG Character with Individual Animated Groups & Accessory Layers */}
      <div
        className={`relative ${size === 'hero' ? px : ''} ${getAnimationClass()} ${clicked ? 'animate-capy-click' : ''}`}
      >
        <svg
          width={size === 'hero' ? undefined : w}
          height={size === 'hero' ? undefined : h}
          className={size === 'hero' ? 'w-full h-full' : undefined}
          viewBox="0 0 160 160"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label={`Rara - ${activeExpression}`}
        >
          {/* Ground Ambient Shadow */}
          <ellipse cx="80" cy="144" rx="52" ry="9" fill="#301E16" fillOpacity="0.14" />

          {/* 1. TAIL WITH GENTLE CALMING WAG */}
          <g className="animate-capy-tail">
            <path
              d="M32 122 C26 124 24 130 28 133 C32 135 36 130 35 125 Z"
              fill={fur.paws}
              stroke="#301E16"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </g>

          {/* 2. BACK ACCESSORY LAYER (E.g. Backpack, Laptop Bag, Canteen) */}
          {backAsset && <BackAccessoryLayer assetRef={backAsset} />}

          {/* 3. EARS WITH NATURAL ASYMMETRIC TWITCH */}
          {/* Left Ear */}
          <g className="animate-capy-ear-left">
            <path
              d="M44 48 C37 42 36 30 44 26 C52 23 57 34 52 48 Z"
              fill={fur.body}
              stroke="#301E16"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <ellipse cx="46" cy="36" rx="4" ry="5.5" fill={fur.earsInner} transform="rotate(-10 46 36)" />
          </g>

          {/* Right Ear */}
          <g className="animate-capy-ear-right">
            <path
              d="M116 48 C123 42 124 30 116 26 C108 23 103 34 108 48 Z"
              fill={fur.body}
              stroke="#301E16"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <ellipse cx="114" cy="36" rx="4" ry="5.5" fill={fur.earsInner} transform="rotate(10 114 36)" />
          </g>

          {/* 4. MAIN BODY (Pear-shaped cozy silhouette with resolved fur color) */}
          <path
            d="M52 48 C42 66 32 90 32 112 C32 136 50 148 80 148 C110 148 128 136 128 112 C128 90 118 66 108 48 C100 34 90 32 80 32 C70 32 60 34 52 48 Z"
            fill={fur.body}
            stroke="#301E16"
            strokeWidth="3"
            strokeLinejoin="round"
          />

          {/* Soft Belly Hue */}
          <path
            d="M60 84 C56 102 52 118 52 132 C52 142 66 146 80 146 C94 146 108 142 108 132 C108 118 104 102 100 84 Z"
            fill={fur.belly}
            opacity="0.45"
          />

          {/* 5. OUTFIT ACCESSORY LAYER (Hoodie, Bomber Jacket, Cozy Sweater, Lab Coat) */}
          {outfitAsset && <OutfitAccessoryLayer assetRef={outfitAsset} />}

          {/* 6. HEAD & SNOUT (Curiosity tilt when thinking/confused) */}
          <g
            className={
              activeExpression === 'thinking' || activeExpression === 'confused'
                ? 'animate-capy-tilt'
                : ''
            }
          >
            {/* Snout Muzzle */}
            <ellipse
              cx="80"
              cy="75"
              rx="21"
              ry="17.5"
              fill={fur.snout}
              stroke="#301E16"
              strokeWidth="2.6"
            />

            {/* Nostrils */}
            <ellipse cx="73" cy="71" rx="2.5" ry="3.5" fill="#301E16" />
            <ellipse cx="87" cy="71" rx="2.5" ry="3.5" fill="#301E16" />

            {/* Mouth Expressions */}
            {isJoyful ? (
              <path
                d="M73 81 Q80 92 87 81"
                stroke="#301E16"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="#E28B78"
              />
            ) : activeExpression === 'confused' ? (
              <path
                d="M74 84 Q78 80 82 84 Q86 88 88 83"
                stroke="#301E16"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <path
                d="M80 75 L80 83 M73.5 83 Q80 87.5 86.5 83"
                stroke="#301E16"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
            )}

            {/* 7. BLINKING EYES */}
            {isJoyful || activeExpression === 'empty' ? (
              /* Joyful closed curved eyes (^ _ ^) */
              <g>
                <path
                  d="M48 64 Q54 56 60 64"
                  stroke="#301E16"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M100 64 Q106 56 112 64"
                  stroke="#301E16"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            ) : activeExpression === 'confused' ? (
              /* One wide inquisitive eye, one slightly raised */
              <g className="animate-capy-blink">
                <circle cx="54" cy="62" r="5.2" fill="#301E16" />
                <circle cx="55.8" cy="60.2" r="1.8" fill="#FFFFFF" />
                <path
                  d="M100 64 Q106 59 112 64"
                  stroke="#301E16"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            ) : activeExpression === 'thinking' ? (
              /* Thoughtful gaze looking slightly upward */
              <g className="animate-capy-blink">
                <circle cx="54" cy="61" r="5" fill="#301E16" />
                <circle cx="56" cy="59.5" r="1.8" fill="#FFFFFF" />
                <circle cx="106" cy="61" r="5" fill="#301E16" />
                <circle cx="108" cy="59.5" r="1.8" fill="#FFFFFF" />
              </g>
            ) : (
              /* Natural Blinking Button Eyes */
              <g className="animate-capy-blink">
                <circle cx="54" cy="62" r="5" fill="#301E16" />
                <circle cx="55.6" cy="60.4" r="1.8" fill="#FFFFFF" />
                <circle cx="106" cy="62" r="5" fill="#301E16" />
                <circle cx="107.6" cy="60.4" r="1.8" fill="#FFFFFF" />
              </g>
            )}

            {/* Rosy Cheeks */}
            <ellipse cx="44" cy="71" rx="7" ry="5" fill="#F1898A" fillOpacity="0.85" />
            <path
              d="M41 73 L43 69 M44 73 L46 69 M47 73 L49 69"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            <ellipse cx="116" cy="71" rx="7" ry="5" fill="#F1898A" fillOpacity="0.85" />
            <path
              d="M113 73 L115 69 M116 73 L118 69 M119 73 L121 69"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>

          {/* 8. EYEWEAR ACCESSORY LAYER (Dev Glasses, Cool Sunglasses, Round Wire Glasses) */}
          {eyewearAsset && <EyewearAccessoryLayer assetRef={eyewearAsset} />}

          {/* 9. HEAD ACCESSORY LAYER OR SIGNATURE SPROUT */}
          {headAsset ? (
            <HeadAccessoryLayer assetRef={headAsset} />
          ) : (
            /* Signature Sprout when no hat equipped */
            <g id="sprout" className="animate-capy-sprout">
              <path d="M80 32 L80 20" stroke="#301E16" strokeWidth="2.6" strokeLinecap="round" />
              {/* Left Leaf */}
              <path
                d="M80 21 C72 14 68 18 71 24 C74 27 79 23 80 21 Z"
                fill="#84B06A"
                stroke="#301E16"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {/* Right Leaf */}
              <path
                d="M80 21 C88 14 92 18 89 24 C86 27 81 23 80 21 Z"
                fill="#84B06A"
                stroke="#301E16"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* 10. HAND / ACCESSORY LAYER (Mug, Book, Trophy, Pin, Headphones) */}
          {handAsset && <HandAccessoryLayer assetRef={handAsset} />}

          {/* 11. ACTIVITY SPECIFIC ACCESSORIES & PAWS (if no hand accessory override) */}

          {/* A. IDLE / DEFAULT / GREETING */}
          {(activeExpression === 'idle' || activeExpression === 'greeting') && !clicked && (
            <g id="exp-idle">
              {activeExpression === 'greeting' ? (
                /* Waving right paw */
                <g className="animate-capy-wave">
                  <ellipse cx="118" cy="94" rx="9" ry="8" fill={fur.paws} stroke="#301E16" strokeWidth="2.2" />
                  {/* Little motion lines */}
                  <path d="M128 88 Q131 92 130 96" stroke="#8B654A" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M132 84 Q135 90 134 94" stroke="#8B654A" strokeWidth="1.6" strokeLinecap="round" />
                </g>
              ) : (
                <path
                  d="M102 102 C102 116 89 120 87 113 C85 106 93 99 102 102 Z"
                  fill={fur.paws}
                  stroke="#301E16"
                  strokeWidth="2.2"
                />
              )}
              {/* Left resting paw */}
              <path
                d="M58 102 C58 116 71 120 73 113 C75 106 67 99 58 102 Z"
                fill={fur.paws}
                stroke="#301E16"
                strokeWidth="2.2"
              />
              {/* Bottom Feet */}
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* B. READING: Holding study book in paws */}
          {activeExpression === 'reading' && (
            <g id="exp-reading">
              {/* Open Book */}
              <path
                d="M54 116 Q80 110 80 134 Q80 110 106 116 L104 138 Q80 132 80 142 Q80 132 56 138 Z"
                fill="#FAF6EE"
                stroke="#301E16"
                strokeWidth="2.2"
              />
              <path d="M80 114 L80 142" stroke="#301E16" strokeWidth="2" />
              {/* Bookmark Ribbon */}
              <path d="M80 114 Q84 122 83 130" stroke="#78977A" strokeWidth="2" strokeLinecap="round" />
              {/* Text lines */}
              <line x1="59" y1="122" x2="75" y2="120" stroke="#8B654A" strokeWidth="1.4" strokeLinecap="round" />
              <line x1="59" y1="128" x2="73" y2="126" stroke="#D8B995" strokeWidth="1.4" strokeLinecap="round" />
              <line x1="85" y1="120" x2="101" y2="122" stroke="#8B654A" strokeWidth="1.4" strokeLinecap="round" />
              <line x1="87" y1="126" x2="101" y2="128" stroke="#D8B995" strokeWidth="1.4" strokeLinecap="round" />

              {/* Paws holding book sides */}
              <ellipse cx="53" cy="126" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />
              <ellipse cx="107" cy="126" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />

              {/* Bottom Feet */}
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* C. CODING & STUDYING: Typing at mechanical keyboard / laptop */}
          {(activeExpression === 'coding' || activeExpression === 'studying') && (
            <g id="exp-coding">
              {/* Developer Headphones */}
              <path d="M42 54 C42 32, 118 32, 118 54" stroke="#301E16" strokeWidth="4.2" strokeLinecap="round" fill="none" />
              <rect x="36" y="50" width="10" height="18" rx="5" fill="#263B35" stroke="#301E16" strokeWidth="2" />
              <rect x="114" y="50" width="10" height="18" rx="5" fill="#263B35" stroke="#301E16" strokeWidth="2" />

              {/* Laptop screen & base / Mechanical Keyboard */}
              <rect x="46" y="114" width="68" height="24" rx="4" fill="#1F2937" stroke="#301E16" strokeWidth="2" />
              <circle cx="56" cy="121" r="2.5" fill="#20B8A6" />
              <circle cx="66" cy="121" r="2.5" fill="#E3A871" />
              <circle cx="76" cy="121" r="2.5" fill="#E3A871" />
              <circle cx="86" cy="121" r="2.5" fill="#E3A871" />
              <circle cx="96" cy="121" r="2.5" fill="#A78BFA" />

              {/* Typing Paws with Alternating Animation */}
              <g className="animate-capy-type-l">
                <ellipse cx="58" cy="120" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />
              </g>
              <g className="animate-capy-type-r">
                <ellipse cx="102" cy="120" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />
              </g>

              {/* Bottom Feet */}
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* D. THINKING: Paw on chin, tilted gaze */}
          {activeExpression === 'thinking' && (
            <g id="exp-thinking">
              {/* Thinking paw touching chin */}
              <ellipse cx="94" cy="85" rx="8" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2" />
              <path
                d="M58 102 C58 116 71 120 73 113 C75 106 67 99 58 102 Z"
                fill={fur.paws}
                stroke="#301E16"
                strokeWidth="2.2"
              />
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* E. CELEBRATING & HAPPY: Paws raised, confetti leaves */}
          {isJoyful && (
            <g id="exp-celebrating">
              {/* Flying Confetti */}
              <circle cx="34" cy="28" r="3" fill="#20B8A6" />
              <circle cx="126" cy="30" r="3.5" fill="#F59E0B" />
              <path d="M42 22 Q46 16 50 20 Q48 26 42 22 Z" fill="#84B06A" stroke="#301E16" strokeWidth="1.2" />
              <path d="M118 20 Q114 14 110 18 Q112 24 118 20 Z" fill="#84B06A" stroke="#301E16" strokeWidth="1.2" />

              {/* Both Paws Raised in Victory */}
              <ellipse cx="36" cy="74" rx="8.5" ry="7.5" fill={fur.paws} stroke="#301E16" strokeWidth="2.2" transform="rotate(-30 36 74)" />
              <ellipse cx="124" cy="74" rx="8.5" ry="7.5" fill={fur.paws} stroke="#301E16" strokeWidth="2.2" transform="rotate(30 124 74)" />

              {/* Bottom Feet */}
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* F. ACHIEVEMENT: Holding Golden Cup Trophy */}
          {activeExpression === 'achievement' && !clicked && (
            <g id="exp-achievement">
              {/* Gold Trophy */}
              <path d="M72 108 L88 108 L84 126 L76 126 Z" fill="#F59E0B" stroke="#301E16" strokeWidth="1.8" />
              <path d="M68 98 L92 98 L88 114 L72 114 Z" fill="#FBBF24" stroke="#301E16" strokeWidth="1.8" />
              <path d="M68 102 C64 102 62 108 68 110" stroke="#301E16" strokeWidth="1.6" fill="none" />
              <path d="M92 102 C96 102 98 108 92 110" stroke="#301E16" strokeWidth="1.6" fill="none" />
              <rect x="74" y="126" width="12" height="6" fill="#D97706" stroke="#301E16" strokeWidth="1.6" />

              {/* Paws holding trophy */}
              <ellipse cx="68" cy="106" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />
              <ellipse cx="92" cy="106" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />

              {/* Bottom Feet */}
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* G. CONFUSED: Friendly puzzled head-scratch with question mark */}
          {activeExpression === 'confused' && !clicked && (
            <g id="exp-confused">
              {/* Question mark above head */}
              <text x="96" y="28" fontSize="20" fontWeight="900" fill="#E28B78" stroke="#301E16" strokeWidth="1" fontFamily="sans-serif">?</text>
              {/* Paw scratching ear */}
              <ellipse cx="114" cy="54" rx="8" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.2" />
              <path
                d="M58 102 C58 116 71 120 73 113 C75 106 67 99 58 102 Z"
                fill={fur.paws}
                stroke="#301E16"
                strokeWidth="2.2"
              />
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* H. LOADING: Patient spinning clock/pulse beside paws */}
          {activeExpression === 'loading' && !clicked && (
            <g id="exp-loading">
              <circle cx="80" cy="120" r="10" fill="#FAF6EE" stroke="#301E16" strokeWidth="1.8" />
              <path d="M80 114 L80 120 L84 122" stroke="#78977A" strokeWidth="2" strokeLinecap="round" />
              <ellipse cx="60" cy="120" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />
              <ellipse cx="100" cy="120" rx="6.5" ry="5.5" fill={fur.paws} stroke="#301E16" strokeWidth="1.8" />
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* I. MOTIVATION: Thumbs Up */}
          {activeExpression === 'motivation' && !clicked && (
            <g id="exp-motivation">
              <path
                d="M58 102 C58 116 71 120 73 113 C75 106 67 99 58 102 Z"
                fill={fur.paws}
                stroke="#301E16"
                strokeWidth="2.2"
              />
              <ellipse cx="114" cy="98" rx="9" ry="8" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <rect x="111" y="83" width="7" height="15" rx="3.5" fill={fur.paws} stroke="#301E16" strokeWidth="2" transform="rotate(-10 111 83)" />
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}

          {/* J. EMPTY / SLEEPY: Napping with books and yuzu */}
          {activeExpression === 'empty' && !clicked && (
            <g id="exp-empty">
              <rect x="18" y="126" width="46" height="12" rx="2" fill="#263B35" stroke="#301E16" strokeWidth="1.8" />
              <rect x="22" y="128" width="40" height="8" rx="1" fill="#F7F1E5" />
              <rect x="22" y="114" width="40" height="12" rx="2" fill="#8B654A" stroke="#301E16" strokeWidth="1.8" />
              <circle cx="86" cy="22" r="6.5" fill="#F59E0B" stroke="#301E16" strokeWidth="1.8" />
              <text x="98" y="52" fontSize="12" fontWeight="bold" fill="#78977A" opacity="0.8" fontFamily="monospace">z</text>
              <text x="108" y="42" fontSize="15" fontWeight="bold" fill="#78977A" opacity="0.9" fontFamily="monospace">Z</text>
              <text x="120" y="30" fontSize="19" fontWeight="bold" fill="#78977A" fontFamily="monospace">Z</text>
              <ellipse cx="64" cy="116" rx="8" ry="6" fill={fur.paws} stroke="#301E16" strokeWidth="2" />
              <ellipse cx="106" cy="116" rx="8" ry="6" fill={fur.paws} stroke="#301E16" strokeWidth="2" />
            </g>
          )}

          {/* K. COIN: Rara happily holding a golden reward coin */}
          {activeExpression === 'coin' && !clicked && (
            <g id="exp-coin">
              {/* Golden Coin */}
              <circle cx="80" cy="113" r="14" fill="#F59E0B" stroke="#301E16" strokeWidth="2.2" />
              <circle cx="80" cy="113" r="9.5" fill="#FCD34D" stroke="#B45309" strokeWidth="1.4" />
              <path
                d="M80 107.5 L81.8 111.2 L85.8 111.8 L82.9 114.6 L83.6 118.5 L80 116.6 L76.4 118.5 L77.1 114.6 L74.2 111.8 L78.2 111.2 Z"
                fill="#B45309"
              />
              {/* Paws holding the coin */}
              <ellipse cx="63" cy="114" rx="7.5" ry="6" fill={fur.paws} stroke="#301E16" strokeWidth="2" />
              <ellipse cx="97" cy="114" rx="7.5" ry="6" fill={fur.paws} stroke="#301E16" strokeWidth="2" />
              {/* Bottom Feet */}
              <ellipse cx="49" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
              <ellipse cx="111" cy="138" rx="10" ry="7" fill={fur.paws} stroke="#301E16" strokeWidth="2.4" />
            </g>
          )}
        </svg>
      </div>

      {/* Side Speech Bubble: Right, Left, or Bottom */}
      {activeBubble && bubblePosition !== 'top' && (
        <div className="relative z-20 px-3.5 py-1.5 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/80 dark:border-[#78977A]/40 text-[#263B35] dark:text-[#F5EBDD] text-xs font-semibold shadow-xs max-w-xs text-left animate-capy-entry flex items-center gap-1.5">
          {bubblePosition === 'right' && (
            <div className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-[#F7F1E5] dark:bg-slate-800 border-l border-b border-[#D8B995]/80 dark:border-[#78977A]/40 rotate-45" />
          )}
          {bubblePosition === 'left' && (
            <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-[#F7F1E5] dark:bg-slate-800 border-r border-t border-[#D8B995]/80 dark:border-[#78977A]/40 rotate-45" />
          )}
          {bubblePosition === 'bottom' && (
            <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#F7F1E5] dark:bg-slate-800 border-t border-l border-[#D8B995]/80 dark:border-[#78977A]/40 rotate-45" />
          )}
          <span>{activeBubble}</span>
        </div>
      )}
    </div>
  );
}
