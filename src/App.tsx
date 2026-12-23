import React, { useState, useEffect } from 'react';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CompanionProvider } from './context/CompanionContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { LandingPage } from './components/landing/LandingPage';
import { StudentDashboard } from './components/student/StudentDashboard';
import { LearningPathsView } from './components/student/LearningPathsView';
import { LessonView } from './components/lesson/LessonView';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ProfileView } from './components/student/ProfileView';
import { ModuleQuizView } from './components/quiz/ModuleQuizView';
import { AuthModal, AuthModalMode } from './components/auth/AuthModal';
import { AdminInviteAcceptanceView } from './components/auth/AdminInviteAcceptanceView';
import { ResetPasswordView } from './components/auth/ResetPasswordView';
import { RarasAdventureGateway } from './components/gateway/RarasAdventureGateway';
import { LoadingScreen } from './components/common/LoadingScreen';
import { shouldShowInitialLoading } from './components/common/loading-screen-logic';

import { CapybaraCompanionView } from './components/companion/CapybaraCompanionView';
import { PlaygroundHub } from './components/playground/PlaygroundHub';

import { ThemeProvider } from './context/ThemeContext';
import { extractValidAuthUser, getPostAuthRedirectView, isAdminRole } from './lib/auth-ui-utils';
import {
  buildLearningPathsUrl,
  parseLearningPathsRouteFromSearch,
} from './components/student/learning-paths-routing';

function AppContent() {
  const { user, isLoading } = useAuth();
  const [currentView, setCurrentView] = useState<string>('landing');
  const [activeLessonId, setActiveLessonId] = useState<string>('les-1-1');
  const [activeQuizModuleId, setActiveQuizModuleId] = useState<string>('mod-1');
  const [activePathSlug, setActivePathSlug] = useState<string | undefined>(undefined);
  const [inviteToken, setInviteToken] = useState<string>('');
  const [resetPasswordToken, setResetPasswordToken] = useState<string>('');

  // Auth modal control
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');

  // Global initial loading lifecycle (synced to real document + AuthContext readiness; zero artificial wait)
  const [isDocumentReady, setIsDocumentReady] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return document.readyState === 'complete';
  });
  const [hasCompletedInitialLoad, setHasCompletedInitialLoad] = useState<boolean>(false);

  useEffect(() => {
    if (isDocumentReady) return;
    const markReady = () => setIsDocumentReady(true);
    window.addEventListener('load', markReady, { once: true });
    if (document.readyState === 'complete') {
      markReady();
    }
    return () => window.removeEventListener('load', markReady);
  }, [isDocumentReady]);

  const isInitialLoading = shouldShowInitialLoading({
    isAuthLoading: isLoading,
    isDocumentReady,
    hasCompletedInitialLoad,
  });

  useEffect(() => {
    if (!isInitialLoading && !hasCompletedInitialLoad) {
      setHasCompletedInitialLoad(true);
    }
  }, [isInitialLoading, hasCompletedInitialLoad]);

  // Handle URL params and browser history
  useEffect(() => {
    const handleUrl = () => {
      const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      const lesson = params.get('lesson');
      const path = params.get('path');
      const module = params.get('module') || params.get('quiz');
      
      // Token can be in query param ?token=... or embedded in pathname (/verify-email/:token, etc.)
      let token = params.get('token') || '';

      const isResetPasswordPath = pathname === '/reset-password' || pathname.startsWith('/reset-password/');
      if (!token && pathname.startsWith('/reset-password/')) {
        token = pathname.replace(/^\/reset-password\//, '').split('/')[0];
      }

      const isVerifyEmailPath = pathname === '/verify-email' || pathname.startsWith('/verify-email/');

      const isAcceptInvitePath = pathname === '/accept-invite' || pathname.startsWith('/accept-invite/');
      if (!token && pathname.startsWith('/accept-invite/')) {
        token = pathname.replace(/^\/accept-invite\//, '').split('/')[0];
      }

      if (isResetPasswordPath || view === 'reset-password') {
        if (token) setResetPasswordToken(token);
        setCurrentView('reset-password');
      } else if (
        isVerifyEmailPath ||
        view === 'verify-email' ||
        view === 'resend-verification' ||
        pathname === '/resend-verification'
      ) {
        // Mandatory email verification is disabled: redirect legacy verification URLs cleanly to login
        setCurrentView('landing');
        setAuthModalMode('login');
        setIsAuthModalOpen(true);
      } else if (isAcceptInvitePath || view === 'accept-invite') {
        if (token) setInviteToken(token);
        setCurrentView('accept-invite');
      } else if (view === 'forgot-password' || pathname === '/forgot-password') {
        setCurrentView('landing');
        setAuthModalMode('forgot-password');
        setIsAuthModalOpen(true);
      } else if (view === 'login' || pathname === '/login') {
        setCurrentView('landing');
        setAuthModalMode('login');
        setIsAuthModalOpen(true);
      } else if (view === 'register' || pathname === '/register') {
        setCurrentView('landing');
        setAuthModalMode('register');
        setIsAuthModalOpen(true);
      } else if (token && !view && !isResetPasswordPath && !isVerifyEmailPath && !lesson && !module && !path) {
        // Fallback for standalone invite tokens
        setInviteToken(token);
        setCurrentView('accept-invite');
      } else if (lesson) {
        setActiveLessonId(lesson);
        setCurrentView('lesson');
      } else if (view === 'quiz' || module) {
        if (module) setActiveQuizModuleId(module);
        setCurrentView('quiz');
      } else if (view === 'learning-paths' || view === 'path-detail' || path) {
        const parsedLp = parseLearningPathsRouteFromSearch(window.location.search);
        setActivePathSlug(parsedLp.slug);
        setCurrentView('learning-paths');
      } else if (view && ['landing', 'dashboard', 'admin', 'profile', 'companion', 'playground'].includes(view)) {
        setCurrentView(view);
      } else {
        setCurrentView('landing');
      }
    };

    handleUrl();
    window.addEventListener('popstate', handleUrl);
    return () => window.removeEventListener('popstate', handleUrl);
  }, []);

  const navigate = (view: string, param?: string) => {
    setCurrentView(view);
    const url = new URL(window.location.href);
    url.pathname = '/'; // Reset pathname to root so subsequent view transitions remain consistent

    if (view === 'accept-invite' && param) {
      setInviteToken(param);
      url.searchParams.set('view', 'accept-invite');
      url.searchParams.set('token', param);
      url.searchParams.delete('lesson');
      url.searchParams.delete('module');
    } else if (view === 'reset-password') {
      if (param) setResetPasswordToken(param);
      url.searchParams.set('view', 'reset-password');
      if (param) url.searchParams.set('token', param);
      url.searchParams.delete('lesson');
      url.searchParams.delete('module');
    } else if (view === 'lesson' && param) {
      setActiveLessonId(param);
      url.searchParams.set('view', 'lesson');
      url.searchParams.set('lesson', param);
      url.searchParams.delete('module');
      url.searchParams.delete('token');
    } else if (view === 'quiz' && param) {
      setActiveQuizModuleId(param);
      url.searchParams.set('view', 'quiz');
      url.searchParams.set('module', param);
      url.searchParams.delete('lesson');
      url.searchParams.delete('token');
    } else if (view === 'learning-paths') {
      const cleanSlug = param?.trim() || undefined;
      setActivePathSlug(cleanSlug);
      const nextUrl = buildLearningPathsUrl(window.location.href, cleanSlug);
      window.history.pushState({}, '', nextUrl);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    } else {
      url.searchParams.set('view', view);
      url.searchParams.delete('path');
      url.searchParams.delete('lesson');
      url.searchParams.delete('module');
      url.searchParams.delete('token');
    }

    window.history.pushState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLesson = (lessonId: string) => {
    navigate('lesson', lessonId);
  };

  const handleOpenQuiz = (moduleId: string) => {
    navigate('quiz', moduleId);
  };

  const handleOpenPath = (slug: string) => {
    navigate('learning-paths', slug);
  };

  const handleOpenAuth = (mode: AuthModalMode = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  const renderAuthLoadingGate = () => (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-4 text-center">
      <Loader2 className="w-7 h-7 text-[#78977A] animate-spin" />
      <p className="text-xs font-medium text-[#605043] dark:text-slate-400">
        Memeriksa sesi autentikasi CodePath...
      </p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F1E5] dark:bg-[#111827] text-[#263B35] dark:text-[#F5EBDD] flex flex-col font-sans transition-colors duration-200 selection:bg-[#78977A]/30 selection:text-[#263B35] dark:selection:text-[#F5EBDD]">
      {/* Rara's Chill Time Global Loading Experience */}
      <LoadingScreen isLoading={isInitialLoading} />

      {/* Rara's Adventure Gateway — Cinematic Website Entry Experience */}
      {hasCompletedInitialLoad && <RarasAdventureGateway />}

      <Navbar
        currentView={currentView}
        onNavigate={navigate}
        onOpenAuth={handleOpenAuth}
      />

      <main className="flex-1 animate-fade-in" key={currentView}>
        {currentView === 'landing' && (
          <LandingPage
            onStartLearning={() => {
              if (user) {
                navigate('dashboard');
              } else {
                handleOpenAuth('register');
              }
            }}
            onExploreModules={() => navigate('learning-paths')}
            onOpenLesson={handleOpenLesson}
            onNavigate={navigate}
          />
        )}

        {currentView === 'dashboard' && (
          isLoading ? (
            renderAuthLoadingGate()
          ) : (
            <StudentDashboard
              onOpenLesson={handleOpenLesson}
              onOpenPath={handleOpenPath}
              onOpenQuiz={handleOpenQuiz}
              onNavigate={navigate}
            />
          )
        )}

        {currentView === 'learning-paths' && (
          <LearningPathsView
            onOpenLesson={handleOpenLesson}
            onOpenQuiz={handleOpenQuiz}
            selectedSlug={activePathSlug}
            onSelectPathSlug={(slug) => navigate('learning-paths', slug)}
          />
        )}

        {currentView === 'quiz' && (
          <ModuleQuizView
            moduleId={activeQuizModuleId}
            onBackToCourse={() => navigate('learning-paths', activePathSlug)}
            onNavigateLesson={handleOpenLesson}
          />
        )}

        {currentView === 'lesson' && (
          <LessonView
            lessonId={activeLessonId}
            onNavigateLesson={handleOpenLesson}
            onOpenQuiz={handleOpenQuiz}
            onBackToCourse={(slug) => navigate('learning-paths', slug || activePathSlug)}
          />
        )}

        {currentView === 'admin' && (
          isLoading ? (
            renderAuthLoadingGate()
          ) : !user ? (
            <div className="max-w-md mx-auto my-16 p-8 bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl text-center space-y-4 shadow-xl">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                Akses CMS Administrator Dibatasi
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
                Halaman ini khusus diperuntukkan bagi Administrator dan Super Admin CodePath. Silakan masuk terlebih dahulu dengan akun administrator Anda.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleOpenAuth('login')}
                  className="px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm cursor-pointer"
                >
                  Masuk ke Akun Administrator
                </button>
              </div>
            </div>
          ) : !isAdminRole(user.role) ? (
            <div className="max-w-md mx-auto my-16 p-8 bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl text-center space-y-4 shadow-xl">
              <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                Akses Ditolak
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
                Akun Anda terdaftar sebagai <strong>Siswa</strong> dan tidak memiliki izin untuk mengelola konten atau mengakses CMS Administrator.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm cursor-pointer"
                >
                  Kembali ke Dashboard Siswa
                </button>
              </div>
            </div>
          ) : (
            <AdminDashboard
              onPreviewLesson={(lessonId) => handleOpenLesson(lessonId)}
            />
          )
        )}

        {currentView === 'accept-invite' && (
          <AdminInviteAcceptanceView
            token={inviteToken}
            onSuccess={() => navigate('admin')}
            onNavigateHome={() => navigate('landing')}
          />
        )}

        {currentView === 'reset-password' && (
          <ResetPasswordView
            token={resetPasswordToken}
            onSuccess={() => {
              navigate('landing');
              handleOpenAuth('login');
            }}
            onNavigateHome={() => navigate('landing')}
            onBackToLogin={() => {
              navigate('landing');
              handleOpenAuth('login');
            }}
            onRequestNewLink={() => {
              navigate('landing');
              handleOpenAuth('forgot-password');
            }}
          />
        )}

        {currentView === 'profile' && (
          isLoading ? renderAuthLoadingGate() : <ProfileView onNavigate={navigate} />
        )}
        {currentView === 'companion' && (
          isLoading ? (
            renderAuthLoadingGate()
          ) : (
            <CapybaraCompanionView
              onNavigate={navigate}
              onOpenLesson={handleOpenLesson}
            />
          )
        )}
        {currentView === 'playground' && (
          <PlaygroundHub
            onNavigate={navigate}
          />
        )}
      </main>

      <Footer onNavigate={navigate} />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        initialMode={authModalMode}
        onSuccess={(loggedInUser) => {
          const validUser = extractValidAuthUser(loggedInUser);
          navigate(getPostAuthRedirectView(validUser));
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CompanionProvider>
          <AppContent />
        </CompanionProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
