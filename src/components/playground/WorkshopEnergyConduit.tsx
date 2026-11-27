import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { resolveChamberVisualState } from './workshop-state';

interface WorkshopEnergyConduitProps {
  status: 'IDLE' | 'RUNNING' | 'SUCCESS' | 'ERROR' | 'TIMEOUT';
  pulseId?: number;
  accentHex?: string;
}

/**
 * Mechanical copper-and-brass energy pipe linking Blueprint Desk toward The Testing Chamber.
 * - Calm brass schematic pipe when standby
 * - Choreographed GSAP SVG flow pulse when running -> settles cleanly on success/error
 */
export function WorkshopEnergyConduit({
  status,
  pulseId = 0,
  accentHex = '#C98A1E',
}: WorkshopEnergyConduitProps) {
  const pulsePathRef = useRef<SVGPathElement>(null);
  const valveDotRef = useRef<SVGCircleElement>(null);
  const visualState = resolveChamberVisualState(status);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pathEl = pulsePathRef.current;
    const dotEl = valveDotRef.current;
    if (!pathEl || !dotEl) return;

    const length = pathEl.getTotalLength();
    gsap.killTweensOf([pathEl, dotEl]);

    if (reduced) {
      gsap.set(pathEl, {
        strokeDasharray: length,
        strokeDashoffset: visualState === 'standby' ? length : 0,
        opacity: visualState === 'standby' ? 0 : 0.75,
      });
      return;
    }

    if (visualState === 'running') {
      gsap.set(pathEl, { strokeDasharray: `44 ${length}`, strokeDashoffset: 44, opacity: 1 });
      const tl = gsap.timeline({ repeat: -1 });
      tl.to(pathEl, {
        strokeDashoffset: -length,
        duration: 0.9,
        ease: 'power1.inOut',
      });
      gsap.to(dotEl, {
        scale: 1.35,
        transformOrigin: 'center center',
        duration: 0.42,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });
      return () => {
        tl.kill();
      };
    }

    if (visualState === 'success' || visualState === 'error') {
      gsap.set(pathEl, { strokeDasharray: `64 ${length}`, strokeDashoffset: 64, opacity: 0.95 });
      const settleTl = gsap.timeline();
      settleTl
        .to(pathEl, {
          strokeDashoffset: -length,
          duration: 0.65,
          ease: 'power2.out',
        })
        .to(pathEl, {
          opacity: 0.28,
          duration: 0.45,
        });
      gsap.to(dotEl, { scale: 1, duration: 0.25 });
      return () => {
        settleTl.kill();
      };
    }

    gsap.set(pathEl, { strokeDasharray: length, strokeDashoffset: length, opacity: 0 });
    gsap.set(dotEl, { scale: 1 });
  }, [visualState, pulseId]);

  const activeStroke =
    visualState === 'success'
      ? '#597C5C'
      : visualState === 'error'
      ? '#D96B52'
      : visualState === 'running'
      ? '#E5A93B'
      : accentHex;

  const stateLabel =
    visualState === 'running'
      ? 'Menyalurkan daya mekanik ke Testing Chamber...'
      : visualState === 'success'
      ? 'Hasilnya sudah muncul di Testing Chamber!'
      : visualState === 'error'
      ? 'Mesin berhenti — yuk periksa catatannya bersama'
      : 'Yuk, jalankan kodemu dan lihat hasilnya!';

  return (
    <div
      aria-hidden="true"
      className="flex items-center gap-3 px-2 py-0.5 select-none"
    >
      <div className="text-[10px] font-mono tracking-wide text-[#7A5E46] dark:text-slate-400 shrink-0 flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-[#C98A1E]/75" />
        <span>Blueprint Desk</span>
      </div>

      <div className="flex-1 relative h-4 flex items-center">
        <svg viewBox="0 0 400 16" preserveAspectRatio="none" className="w-full h-4 overflow-visible">
          {/* Outer copper pipe casing */}
          <path
            d="M4 8 H156 L166 4 H234 L244 8 H396"
            fill="none"
            stroke="#8B654A"
            strokeOpacity="0.34"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Flange rings */}
          <rect x="86" y="5" width="3" height="6" rx="1" fill="#A86514" fillOpacity="0.55" />
          <rect x="310" y="5" width="3" height="6" rx="1" fill="#A86514" fillOpacity="0.55" />

          {/* Animated execution energy pulse path */}
          <path
            ref={pulsePathRef}
            d="M4 8 H156 L166 4 H234 L244 8 H396"
            fill="none"
            stroke={activeStroke}
            strokeWidth="2.8"
            strokeLinecap="round"
            style={{ opacity: 0 }}
          />
          {/* Junction valve dial */}
          <circle cx="4" cy="8" r="2.8" fill="#8B654A" fillOpacity="0.55" />
          <circle
            ref={valveDotRef}
            cx="200"
            cy="4"
            r="3.4"
            fill={visualState === 'standby' ? '#D8B995' : activeStroke}
            stroke="#6B4D36"
            strokeOpacity="0.55"
            strokeWidth="1"
          />
          <circle cx="396" cy="8" r="2.8" fill={visualState === 'standby' ? '#8B654A' : activeStroke} />
        </svg>
      </div>

      <div className="text-[10px] font-mono tracking-wide text-[#7A5E46] dark:text-slate-400 shrink-0 hidden sm:block">
        {stateLabel}
      </div>
      <div className="text-[10px] font-mono tracking-wide text-[#7A5E46] dark:text-slate-400 shrink-0 sm:hidden">
        Testing Chamber
      </div>
    </div>
  );
}
