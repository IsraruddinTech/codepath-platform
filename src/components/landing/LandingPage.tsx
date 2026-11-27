import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api-client';
import type { LearningPath } from '../../types';
import { HeroSection } from './HeroSection';
import { LearningPathsSection } from './LearningPathsSection';
import { TreasureMapSection } from './TreasureMapSection';
import { RaraExperienceSection } from './RaraExperienceSection';
import { FaqAndCtaSection } from './FaqAndCtaSection';
import { mergeLivePathsWithTracks } from './homepage-data';

interface LandingPageProps {
  onStartLearning: () => void;
  onExploreModules: () => void;
  onOpenLesson: (lessonId: string) => void;
  onNavigate?: (view: string, param?: string) => void;
}

export function LandingPage({
  onStartLearning,
  onExploreModules,
  onNavigate,
}: LandingPageProps) {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const [livePaths, setLivePaths] = useState<LearningPath[]>([]);

  const { scrollYProgress } = useScroll();
  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    restDelta: 0.001,
  });

  useEffect(() => {
    let active = true;
    api
      .getLearningPaths()
      .then((paths) => {
        if (active && Array.isArray(paths) && paths.length > 0) {
          setLivePaths(paths);
        }
      })
      .catch(() => {
        // Gracefully keep curated homepage defaults if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const tracks = mergeLivePathsWithTracks(livePaths);

  const handleSelectPathToStart = (slug: string) => {
    if (onNavigate) {
      onNavigate('learning-paths', slug);
      return;
    }
    onExploreModules();
  };

  const handleOpenLearningPaths = () => {
    if (onNavigate) {
      onNavigate('learning-paths');
      return;
    }
    onExploreModules();
  };

  const handleOpenPlayground = () => {
    if (onNavigate) {
      onNavigate('playground');
      return;
    }
    onStartLearning();
  };

  const handleJumpToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleExploreCompanion = () => {
    if (user && onNavigate) {
      onNavigate('companion');
      return;
    }
    onStartLearning();
  };

  return (
    <div className="w-full overflow-x-clip">
      {/* Subtle Top Scroll Progress Bar */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          data-testid="homepage-scroll-progress"
          style={{ scaleX: smoothScrollProgress }}
          className="fixed top-0 left-0 right-0 h-[3px] z-50 origin-left bg-gradient-to-r from-[#78977A] via-[#E9B98F] to-[#263B35] dark:from-[#20B8A6] dark:via-[#E9B98F] dark:to-[#78977A] pointer-events-none"
        />
      )}

      {/* SECTION 1 — HERO: CODEPATH ADVENTURE WITH RARA */}
      <HeroSection
        isAuthenticated={Boolean(user)}
        onStartLearning={onStartLearning}
        onExploreCodePath={() => handleJumpToSection('treasure-map')}
      />

      {/* SECTION 2 — JALUR BELAJAR (Clean Language Emblems, Zero Rara Repetition) */}
      <LearningPathsSection
        tracks={tracks}
        onSelectPathToStart={handleSelectPathToStart}
      />

      {/* SECTION 3 — THE CODEPATH TREASURE MAP (Interactive Adventure Highlight) */}
      <TreasureMapSection
        isAuthenticated={Boolean(user)}
        onStartLearning={onStartLearning}
        onOpenLearningPaths={handleOpenLearningPaths}
        onOpenPlayground={handleOpenPlayground}
        onExploreCompanion={handleExploreCompanion}
      />

      {/* SECTION 4 — MEET RARA: YOUR LEARNING COMPANION (id="tentang-codepath") */}
      <RaraExperienceSection />

      {/* SECTION 5 — FAQ & FINAL CTA */}
      <FaqAndCtaSection
        isAuthenticated={Boolean(user)}
        onPrimaryCta={onStartLearning}
      />
    </div>
  );
}
