import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import type { KingdomRegionConfig } from './knowledge-kingdom-data';

interface KingdomScrollBackdropProps {
  region: KingdomRegionConfig;
}

/**
 * Subtle multi-layer scroll parallax backdrop framing Rara's Knowledge Kingdom.
 * Uses GPU compositor translateY across 3 depths on wide desktops (>=1280px)
 * and renders calm static storybook washes on tablet/mobile or reduced-motion.
 */
export function KingdomScrollBackdrop({ region }: KingdomScrollBackdropProps) {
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

  const farSkyY = useTransform(scrollY, [0, 2000], [0, 96]);
  const midCloudY = useTransform(scrollY, [0, 2000], [0, -110]);
  const foreFloraY = useTransform(scrollY, [0, 2000], [0, -172]);

  const LayerSky = (
    <div
      className="mx-auto max-w-7xl h-full opacity-[0.11] dark:opacity-[0.08] transition-colors duration-700"
      style={{
        background: `radial-gradient(ellipse 68% 55% at 50% 24%, ${region.accentHex}, transparent 75%)`,
      }}
    />
  );

  const LayerClouds = (
    <>
      {/* Outer Left Margin Drifting Storybook Cloud */}
      <svg
        viewBox="0 0 110 48"
        className={`w-24 h-11 absolute top-[620px] left-[1%] text-[#FFFDF8]/75 dark:text-slate-700/35 ${
          prefersReducedMotion ? '' : 'animate-kingdom-cloud'
        }`}
        fill="currentColor"
      >
        <path d="M18 36 C10 36 8 25 16 23 C18 13 33 10 41 18 C48 11 65 13 68 23 C78 23 80 36 70 36 Z" />
      </svg>

      {/* Outer Right Margin Storybook Banner Ribbon */}
      <svg
        viewBox="0 0 64 72"
        className={`w-10 h-11 absolute top-[760px] right-[1.2%] text-[#D8B995]/40 dark:text-slate-700/45 ${
          prefersReducedMotion ? '' : 'animate-studio-paper'
        }`}
        fill="none"
      >
        <path
          d="M16 10 H48 V56 L32 45 L16 56 Z"
          fill="currentColor"
          stroke="#8B654A"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />
      </svg>
    </>
  );

  const LayerFlora = (
    <>
      <svg
        viewBox="0 0 64 64"
        className={`w-9 h-9 absolute top-[1060px] left-[1.4%] text-[#78977A]/26 dark:text-[#78977A]/16 ${
          prefersReducedMotion ? '' : 'animate-hp-leaf'
        }`}
        fill="currentColor"
      >
        <path d="M14 48 C14 26 30 12 52 12 C52 34 38 48 14 48 Z" />
        <path d="M14 48 L44 20" stroke="#FAF6EE" strokeOpacity="0.45" strokeWidth="1.5" />
      </svg>

      <svg
        viewBox="0 0 64 64"
        className={`w-9 h-9 absolute top-[1210px] right-[1.5%] text-[#8B654A]/22 dark:text-slate-600/30 ${
          prefersReducedMotion ? '' : 'animate-sprout'
        }`}
        fill="none"
      >
        <path d="M18 52 C22 36 32 24 46 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M27 36 C20 30 22 22 30 26 C32 30 30 34 27 36 Z" fill="#78977A" fillOpacity="0.26" />
        <path d="M36 25 C43 22 46 28 40 32 C36 31 35 28 36 25 Z" fill="#78977A" fillOpacity="0.24" />
      </svg>
    </>
  );

  return (
    <div
      aria-hidden="true"
      data-testid="kingdom-scroll-backdrop"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {enableParallax ? (
        <motion.div
          key="kingdom-layer1-parallax"
          style={{ y: farSkyY }}
          className="absolute -top-24 inset-x-0 h-[540px]"
        >
          {LayerSky}
        </motion.div>
      ) : (
        <div key="kingdom-layer1-static" className="absolute -top-24 inset-x-0 h-[540px]">
          {LayerSky}
        </div>
      )}

      {enableParallax ? (
        <motion.div
          key="kingdom-layer2-parallax"
          style={{ y: midCloudY }}
          className="hidden 2xl:block absolute inset-0"
        >
          {LayerClouds}
        </motion.div>
      ) : (
        <div key="kingdom-layer2-static" className="hidden 2xl:block absolute inset-0">
          {LayerClouds}
        </div>
      )}

      {enableParallax ? (
        <motion.div
          key="kingdom-layer3-parallax"
          style={{ y: foreFloraY }}
          className="hidden 2xl:block absolute inset-0"
        >
          {LayerFlora}
        </motion.div>
      ) : (
        <div key="kingdom-layer3-static" className="hidden 2xl:block absolute inset-0">
          {LayerFlora}
        </div>
      )}
    </div>
  );
}
