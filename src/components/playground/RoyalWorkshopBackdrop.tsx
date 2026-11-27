import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { WORKSHOP_ENGINES, WorkshopEngineId } from './workshop-state';

interface RoyalWorkshopBackdropProps {
  activeEngine: WorkshopEngineId;
}

/**
 * Multi-layer Clockwork Workshop atmosphere behind Rara's Clockwork Workshop inside Knowledge Kingdom.
 * Renders warm sunlit stone depth, brass interlocking cogwheels, copper steam pipes,
 * a swinging grandfather clock pendulum, hanging warm lanterns, and blueprint scrolls
 * along the outer workshop margins without competing with code legibility.
 */
export function RoyalWorkshopBackdrop({ activeEngine }: RoyalWorkshopBackdropProps) {
  const framerReducedMotion = useReducedMotion();
  const [mqReducedMotion, setMqReducedMotion] = useState(false);
  const [isDesktopParallax, setIsDesktopParallax] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const widthMq = window.matchMedia('(min-width: 1280px)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncWidth = () => setIsDesktopParallax(widthMq.matches);
    const syncMotion = () => setMqReducedMotion(motionMq.matches);
    syncWidth();
    syncMotion();
    widthMq.addEventListener('change', syncWidth);
    motionMq.addEventListener('change', syncMotion);
    return () => {
      widthMq.removeEventListener('change', syncWidth);
      motionMq.removeEventListener('change', syncMotion);
    };
  }, []);

  const prefersReducedMotion = Boolean(framerReducedMotion || mqReducedMotion);
  const enableParallax = isDesktopParallax && !prefersReducedMotion;
  const { scrollY } = useScroll();

  const farWindowGlowY = useTransform(scrollY, [0, 1600], [0, 64]);
  const midArchitectureY = useTransform(scrollY, [0, 1600], [0, -56]);
  const foreInstrumentsY = useTransform(scrollY, [0, 1600], [0, -92]);

  const engine = WORKSHOP_ENGINES[activeEngine];

  const LayerFarSunbeam = (
    <div className="mx-auto max-w-7xl h-full relative">
      <div
        className="w-full h-full opacity-[0.16] dark:opacity-[0.1] transition-colors duration-700"
        style={{
          background: `radial-gradient(ellipse 64% 52% at 60% 18%, ${engine.accentHex}, rgba(233, 185, 143, 0.28) 44%, transparent 78%)`,
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.22] dark:opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to bottom, transparent 47px, rgba(139,101,74,0.09) 48px), linear-gradient(to right, transparent 95px, rgba(139,101,74,0.06) 96px)',
          backgroundSize: '96px 48px',
        }}
      />
    </div>
  );

  const LayerCastleArchitecture = (
    <>
      {/* Left Wall: Copper Steam Pipes, Valve Wheel, Hanging Lantern & Blueprint Scroll */}
      <svg
        viewBox="0 0 150 420"
        className="w-32 h-[390px] absolute top-[148px] left-[0.5%] text-[#8B654A]/22 dark:text-[#D8B995]/14"
        fill="none"
      >
        {/* Vertical Copper Pipes & Brass Flanges */}
        <path d="M22 0 V310 Q22 332 44 332 H108" stroke="#A86514" strokeOpacity="0.45" strokeWidth="5" />
        <path d="M36 0 V248 Q36 266 54 266 H94" stroke="#8B654A" strokeOpacity="0.35" strokeWidth="3.5" />
        <rect x="15" y="76" width="14" height="5" rx="1.5" fill="#C98A1E" fillOpacity="0.45" />
        <rect x="15" y="210" width="14" height="5" rx="1.5" fill="#C98A1E" fillOpacity="0.45" />

        {/* Brass Valve Wheel */}
        <g className={prefersReducedMotion ? '' : 'animate-workshop-gear-slow'}>
          <circle cx="62" cy="128" r="17" stroke="#C98A1E" strokeOpacity="0.52" strokeWidth="2.4" />
          <circle cx="62" cy="128" r="5" fill="#C98A1E" fillOpacity="0.45" />
          <path d="M62 111 V145 M45 128 H79" stroke="#C98A1E" strokeOpacity="0.52" strokeWidth="2" />
        </g>

        {/* Hanging Warm Brass Lantern */}
        <g className={prefersReducedMotion ? '' : 'animate-workshop-lantern'}>
          <line x1="94" y1="0" x2="94" y2="48" stroke="currentColor" strokeWidth="1.5" />
          <path d="M82 48 H106 L112 68 H76 Z" fill="#C98A1E" fillOpacity="0.22" stroke="#A86514" strokeOpacity="0.55" strokeWidth="1.4" />
          <rect x="81" y="68" width="26" height="24" rx="4" fill="#F4CA54" fillOpacity="0.24" stroke="#A86514" strokeOpacity="0.5" strokeWidth="1.3" />
          <circle cx="94" cy="80" r="24" fill="#F4CA54" fillOpacity="0.12" />
        </g>

        {/* Pinned Mechanical Blueprint Scroll */}
        <g>
          <rect x="46" y="176" width="76" height="96" rx="4" fill="#FAF6EE" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="72" cy="212" r="14" stroke="#4C87A8" strokeOpacity="0.4" strokeWidth="1.2" strokeDasharray="3 3" />
          <path d="M58 242 H108 M58 254 H96" stroke="currentColor" strokeWidth="1.1" />
        </g>
      </svg>

      {/* Right Wall: Clockwork Pendulum Column, Interlocking Brass Gears & Instrument Shelf */}
      <svg
        viewBox="0 0 155 430"
        className="w-32 h-[400px] absolute top-[148px] right-[0.5%] text-[#8B654A]/22 dark:text-[#E9B98F]/14"
        fill="none"
      >
        {/* Tall Clockwork Housing & Swinging Pendulum */}
        <rect x="42" y="18" width="84" height="196" rx="14" stroke="currentColor" strokeWidth="1.6" fill="#D8B995" fillOpacity="0.08" />
        <circle cx="84" cy="64" r="28" stroke="#C98A1E" strokeOpacity="0.52" strokeWidth="2.2" fill="#FAF6EE" fillOpacity="0.22" />
        <circle cx="84" cy="64" r="21" stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" />
        <line x1="84" y1="64" x2="84" y2="47" stroke="#263B35" strokeOpacity="0.65" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="84" y1="64" x2="96" y2="68" stroke="#A86514" strokeOpacity="0.7" strokeWidth="1.5" strokeLinecap="round" />

        {/* Swinging Pendulum */}
        <g className={prefersReducedMotion ? '' : 'animate-workshop-pendulum'}>
          <line x1="84" y1="98" x2="84" y2="178" stroke="#A86514" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="84" cy="184" r="11" fill="#C98A1E" fillOpacity="0.34" stroke="#8B654A" strokeOpacity="0.6" strokeWidth="1.6" />
        </g>

        {/* Interlocking Brass Gears */}
        <g className={prefersReducedMotion ? '' : 'animate-workshop-gear-cw'}>
          <circle cx="62" cy="272" r="26" stroke="#C98A1E" strokeOpacity="0.45" strokeWidth="5" strokeDasharray="7 5" />
          <circle cx="62" cy="272" r="10" stroke="currentColor" strokeWidth="1.8" />
        </g>
        <g className={prefersReducedMotion ? '' : 'animate-workshop-gear-ccw'}>
          <circle cx="102" cy="302" r="18" stroke="#8B654A" strokeOpacity="0.45" strokeWidth="4.5" strokeDasharray="5 4" />
          <circle cx="102" cy="302" r="6" fill="#D8B995" fillOpacity="0.35" />
        </g>

        {/* Wooden Tool & Experiment Tome Shelf */}
        <rect x="28" y="366" width="106" height="8" rx="2" fill="#8B654A" fillOpacity="0.35" />
        <rect x="38" y="336" width="12" height="30" rx="1.5" fill="#597C5C" fillOpacity="0.32" />
        <rect x="52" y="340" width="11" height="26" rx="1.5" fill="#C66D51" fillOpacity="0.32" />
        <rect x="65" y="334" width="12" height="32" rx="1.5" fill="#C98A1E" fillOpacity="0.3" />
        {/* Brass Calipers */}
        <path d="M96 364 L106 334 L116 364" stroke="#A86514" strokeOpacity="0.5" strokeWidth="1.6" />
      </svg>
    </>
  );

  const LayerForeShelfDetails = (
    <>
      <svg
        viewBox="0 0 80 80"
        className={`w-12 h-12 absolute top-[595px] left-[1.4%] text-[#78977A]/26 dark:text-[#78977A]/16 ${
          prefersReducedMotion ? '' : 'animate-workshop-paper'
        }`}
        fill="none"
      >
        <path
          d="M18 14 H56 V62 L37 51 L18 62 Z"
          fill="currentColor"
          stroke="#8B654A"
          strokeOpacity="0.28"
          strokeWidth="1.4"
        />
      </svg>

      <svg
        viewBox="0 0 80 80"
        className={`w-14 h-14 absolute top-[620px] right-[1.4%] text-[#C98A1E]/24 dark:text-[#E9B98F]/16 ${
          prefersReducedMotion ? '' : 'animate-workshop-gear-slow'
        }`}
        fill="none"
      >
        <circle cx="40" cy="40" r="18" stroke="currentColor" strokeWidth="3" strokeDasharray="5 4" />
        <circle cx="40" cy="40" r="7" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    </>
  );

  return (
    <div
      aria-hidden="true"
      data-testid="royal-workshop-backdrop"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {enableParallax ? (
        <motion.div
          style={{ y: farWindowGlowY }}
          className="absolute -top-20 inset-x-0 h-[520px]"
        >
          {LayerFarSunbeam}
        </motion.div>
      ) : (
        <div className="absolute -top-20 inset-x-0 h-[520px]">{LayerFarSunbeam}</div>
      )}

      {enableParallax ? (
        <motion.div
          style={{ y: midArchitectureY }}
          className="hidden 2xl:block absolute inset-0"
        >
          {LayerCastleArchitecture}
        </motion.div>
      ) : (
        <div className="hidden 2xl:block absolute inset-0">{LayerCastleArchitecture}</div>
      )}

      {enableParallax ? (
        <motion.div
          style={{ y: foreInstrumentsY }}
          className="hidden 2xl:block absolute inset-0"
        >
          {LayerForeShelfDetails}
        </motion.div>
      ) : (
        <div className="hidden 2xl:block absolute inset-0">{LayerForeShelfDetails}</div>
      )}
    </div>
  );
}
