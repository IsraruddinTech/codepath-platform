import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  Code2,
  LayoutDashboard,
  Home,
  User as UserIcon,
  Heart,
  Settings,
  ShieldAlert,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOptionalCompanion } from '../../context/CompanionContext';
import { CoinBalanceWidget } from '../companion/CoinBalanceWidget';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { api } from '../../lib/api-client';
import { getRoleDisplayLabel, isProtectedView } from '../../lib/auth-ui-utils';
import { stopRaraVoice, useRaraVoice } from '../../lib/rara-voice';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string, param?: string) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

export function Navbar({ currentView, onNavigate, onOpenAuth }: NavbarProps) {
  const { user, logout } = useAuth();
  const companionCtx = useOptionalCompanion();
  const {
    enabled: isRaraVoiceEnabled,
    isPlaying: isRaraVoicePlaying,
    toggle: toggleRaraVoice,
  } = useRaraVoice();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [fallbackCoinBalance, setFallbackCoinBalance] = useState<number>(0);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleToggleRaraVoice = () => {
    const nextEnabled = toggleRaraVoice();
    if (!nextEnabled) {
      stopRaraVoice();
    }
  };

  // Sync coin balance from CompanionContext or wallet endpoint, resetting cleanly on logout
  useEffect(() => {
    if (!user) {
      setFallbackCoinBalance(0);
      return;
    }
    let active = true;
    const fetchBalance = () => {
      api.getCoinWallet()
        .then((res) => {
          if (active && typeof res.wallet?.balance === 'number') {
            setFallbackCoinBalance(res.wallet.balance);
          }
        })
        .catch(() => {});
    };
    fetchBalance();

    const handleCoinUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ balance?: number }>;
      if (typeof custom.detail?.balance === 'number') {
        setFallbackCoinBalance(custom.detail.balance);
      } else {
        fetchBalance();
      }
    };

    window.addEventListener('codepath:coins-updated', handleCoinUpdate);
    return () => {
      active = false;
      window.removeEventListener('codepath:coins-updated', handleCoinUpdate);
    };
  }, [user?.id, currentView]);

  const coinBalance =
    typeof companionCtx?.wallet?.balance === 'number'
      ? companionCtx.wallet.balance
      : fallbackCoinBalance;
  const companionName = companionCtx?.profile?.name || 'Rara';

  // Click outside and escape key handling for user dropdown and mobile drawer
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleNavClick = (view: string, param?: string) => {
    setUserDropdownOpen(false);
    setMobileMenuOpen(false);
    onNavigate(view, param);
  };

  const handleLogout = async () => {
    setUserDropdownOpen(false);
    setMobileMenuOpen(false);
    try {
      await logout();
    } finally {
      if (isProtectedView(currentView)) {
        onNavigate('landing');
      }
    }
  };

  const navItems = [
    {
      id: 'landing',
      label: 'Beranda',
      icon: Home,
      isActive: currentView === 'landing',
    },
    {
      id: 'learning-paths',
      label: 'Jalur Belajar',
      icon: BookOpen,
      isActive: currentView === 'learning-paths' || currentView === 'path-detail',
    },
    {
      id: 'playground',
      label: 'Playground',
      icon: Code2,
      isActive: currentView === 'playground',
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      isActive: currentView === 'dashboard',
      requiresAuth: true,
    },
  ];

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#D8B995]/30 dark:border-slate-800/80 bg-[#F7F1E5]/95 dark:bg-[#111827]/95 backdrop-blur-md transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        
        {/* ========================================================
            BAGIAN KIRI: Logo Capybara, Nama CodePath, Tagline
           ======================================================== */}
        <div className="flex items-center shrink-0 min-w-0">
          <button
            type="button"
            onClick={() => handleNavClick('landing')}
            className="flex items-center gap-2 sm:gap-3 group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] rounded-xl py-1 px-1 sm:px-1.5 -ml-1 sm:-ml-1.5 transition-colors"
            title="CodePath - Beranda"
          >
            {/* Logo Container: Rounded Square, Cream / Ivory Background, Subtle Border & Soft Shadow */}
            <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FAF6EE] dark:bg-[#1F2937] p-1.5 shadow-[0_2px_8px_rgba(139,101,74,0.08)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)] border border-[#D8B995]/50 dark:border-slate-700/80 group-hover:border-[#78977A] group-hover:shadow-[0_4px_12px_rgba(120,151,122,0.15)] group-hover:scale-[1.03] transition-all flex items-center justify-center overflow-hidden shrink-0">
              <img
                src="/assets/mascot/capybara-sidebar-logo.png"
                alt="CodePath Logo"
                className="w-full h-full object-contain pointer-events-none select-none transition-transform duration-200 group-hover:scale-105"
                loading="eager"
              />
            </div>
            {/* Brand Title & Tagline */}
            <div className="flex flex-col">
              <span className="font-extrabold text-[17px] sm:text-xl tracking-tight text-[#263B35] dark:text-[#F5EBDD] leading-none flex items-center">
                Code<span className="text-[#78977A] dark:text-[#20B8A6]">Path</span>
              </span>
              <span className="text-[10px] sm:text-[11px] text-[#8B654A] dark:text-slate-400 font-medium tracking-tight mt-0.5 leading-none hidden xs:block">
                Cozy Capybara Workspace
              </span>
            </div>
          </button>
        </div>

        {/* ========================================================
            BAGIAN TENGAH: Menu Navigasi Utama (Desktop & Tablet)
           ======================================================== */}
        <nav
          aria-label="Navigasi Utama"
          className="hidden lg:flex items-center justify-center gap-1 lg:gap-1.5 text-sm font-medium"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.requiresAuth && !user) {
                    onOpenAuth('login');
                  } else {
                    handleNavClick(item.id);
                  }
                }}
                className={`px-3 py-1.5 lg:px-3.5 lg:py-2 rounded-xl transition-all duration-150 flex items-center gap-1.5 whitespace-nowrap text-xs lg:text-sm font-medium ${
                  item.isActive
                    ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-emerald-950/80 dark:text-[#20B8A6] dark:border dark:border-emerald-800/40 shadow-xs'
                    : 'text-[#605043] hover:text-[#263B35] hover:bg-[#D8B995]/20 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    item.isActive
                      ? 'text-[#F7F1E5] dark:text-[#20B8A6]'
                      : 'text-[#78977A] dark:text-slate-400'
                  }`}
                  strokeWidth={item.isActive ? 2.2 : 1.8}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* ========================================================
            BAGIAN KANAN: Suara Rara, Saldo Coin, Avatar Pengguna, Menu Akun
           ======================================================== */}
        <div className="hidden lg:flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={handleToggleRaraVoice}
            aria-label={isRaraVoiceEnabled ? 'Matikan suara Rara' : 'Aktifkan suara Rara'}
            aria-pressed={isRaraVoiceEnabled}
            title={isRaraVoiceEnabled ? 'Matikan suara Rara' : 'Aktifkan suara Rara'}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
              isRaraVoiceEnabled
                ? 'bg-white/75 dark:bg-slate-900/75 border-[#78977A]/50 dark:border-[#78977A]/45 text-[#263B35] dark:text-[#F5EBDD] hover:border-[#78977A] hover:bg-white dark:hover:bg-slate-800'
                : 'bg-white/50 dark:bg-slate-900/50 border-[#D8B995]/40 dark:border-slate-700/80 text-[#8B654A] dark:text-slate-400 hover:border-[#78977A]/60 hover:text-[#263B35] dark:hover:text-[#F5EBDD]'
            }`}
          >
            {isRaraVoiceEnabled ? (
              <Volume2
                className={`w-4 h-4 text-[#78977A] dark:text-[#78977A] ${
                  isRaraVoicePlaying ? 'animate-pulse' : ''
                }`}
              />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-2.5">
              {/* Compact Coin Balance Badge */}
              <CoinBalanceWidget
                balance={coinBalance}
                size="sm"
                onClick={() => handleNavClick('companion')}
                className="hover:shadow-xs"
              />

              {/* User Avatar & Dropdown Trigger */}
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  id="user-menu-button"
                  aria-haspopup="true"
                  aria-expanded={userDropdownOpen}
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className={`flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border transition-all duration-150 text-left ${
                    userDropdownOpen
                      ? 'bg-white dark:bg-slate-900 border-[#78977A] shadow-sm'
                      : 'bg-white/70 dark:bg-slate-900/70 border-[#D8B995]/40 dark:border-slate-700/80 hover:border-[#78977A]/70 hover:bg-white dark:hover:bg-slate-900'
                  }`}
                >
                  {/* Avatar with Equipped Capybara */}
                  <div className="w-7 h-7 rounded-lg bg-amber-100/70 dark:bg-emerald-950/50 border border-amber-300/40 dark:border-emerald-800/50 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                    <div className="w-8 h-8 flex items-center justify-center -mb-0.5">
                      <CapybaraMascot size="xs" animation="none" interactive={false} />
                    </div>
                  </div>

                  {/* User Label (Desktop) */}
                  <div className="hidden lg:block text-left text-xs leading-tight max-w-[110px]">
                    <div className="font-semibold text-[#263B35] dark:text-slate-200 truncate">
                      {user.name}
                    </div>
                    <div className="text-[10px] text-[#8B654A] dark:text-slate-400">
                      {getRoleDisplayLabel(user.role)}
                    </div>
                  </div>

                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#8B654A] dark:text-slate-400 transition-transform duration-200 ${
                      userDropdownOpen ? 'rotate-180 text-[#263B35] dark:text-slate-200' : ''
                    }`}
                  />
                </button>

                {/* Account Dropdown Menu */}
                {userDropdownOpen && (
                  <div
                    role="menu"
                    aria-orientation="vertical"
                    aria-labelledby="user-menu-button"
                    className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 shadow-xl shadow-[#263B35]/10 dark:shadow-black/40 py-2 z-50 animate-fade-in divide-y divide-[#D8B995]/20 dark:divide-slate-800/80"
                  >
                    {/* User Summary Header */}
                    <div className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-100/80 dark:bg-emerald-950/60 border border-amber-300/50 dark:border-emerald-800/50 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                          <div className="w-12 h-12 flex items-center justify-center -mb-1">
                            <CapybaraMascot size="xs" animation="none" interactive={false} />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#263B35] dark:text-slate-100 truncate">
                            {user.name}
                          </p>
                          <p className="text-[11px] text-[#8B654A] dark:text-slate-400 truncate mt-0.5">
                            {user.email}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            isSuperAdmin
                              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-300 dark:border-purple-700/50'
                              : isAdmin
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700/50'
                              : 'bg-[#78977A]/15 text-[#263B35] dark:bg-emerald-950/40 dark:text-emerald-300 border border-[#78977A]/30'
                          }`}
                        >
                          {isSuperAdmin ? 'Super Administrator' : isAdmin ? 'CMS Administrator' : 'Siswa CodePath'}
                        </span>
                        <span className="text-[11px] font-mono font-medium text-amber-700 dark:text-amber-400">
                          {coinBalance} 🪙
                        </span>
                      </div>
                    </div>

                    {/* Navigation Links inside Dropdown */}
                    <div className="py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavClick('profile')}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-[#263B35] dark:text-slate-200 hover:bg-[#F7F1E5] dark:hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors"
                      >
                        <UserIcon className="w-4 h-4 text-[#78977A]" />
                        <span>Profil Siswa</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavClick('companion')}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-[#263B35] dark:text-slate-200 hover:bg-[#F7F1E5] dark:hover:bg-slate-800/80 flex items-center justify-between transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <Heart className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span>Teman Belajar {companionName}</span>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono">
                          Toko
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavClick('profile')}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-[#263B35] dark:text-slate-200 hover:bg-[#F7F1E5] dark:hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors"
                      >
                        <Settings className="w-4 h-4 text-[#78977A]" />
                        <span>Pengaturan Akun</span>
                      </button>
                    </div>

                    {/* Admin section: Strictly visible only if user.role === 'ADMIN' */}
                    {isAdmin && (
                      <div className="py-1 bg-amber-500/5 dark:bg-amber-950/20">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick('admin')}
                          className="w-full text-left px-4 py-2 text-xs font-semibold text-amber-900 dark:text-amber-300 hover:bg-amber-100/60 dark:hover:bg-amber-950/40 flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center gap-2.5">
                            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            <span>CMS Admin Panel</span>
                          </div>
                          <span className="text-[9px] font-bold uppercase tracking-wide bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 px-1.5 py-0.5 rounded">
                            Admin
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Logout Option */}
                    <div className="py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          void handleLogout();
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30 flex items-center gap-2.5 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Keluar dari Akun</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#263B35] hover:bg-[#D8B995]/25 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800 transition"
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] transition shadow-xs"
              >
                Mulai Belajar
              </button>
            </div>
          )}
        </div>

        {/* ========================================================
            TRIGGER MOBILE: Hamburger & Coin/User Quick Indicator
           ======================================================== */}
        <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleRaraVoice}
            aria-label={isRaraVoiceEnabled ? 'Matikan suara Rara' : 'Aktifkan suara Rara'}
            aria-pressed={isRaraVoiceEnabled}
            title={isRaraVoiceEnabled ? 'Matikan suara Rara' : 'Aktifkan suara Rara'}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] ${
              isRaraVoiceEnabled
                ? 'bg-white/75 dark:bg-slate-900/75 border-[#78977A]/50 dark:border-[#78977A]/45 text-[#263B35] dark:text-[#F5EBDD] hover:border-[#78977A]'
                : 'bg-white/50 dark:bg-slate-900/50 border-[#D8B995]/40 dark:border-slate-700/80 text-[#8B654A] dark:text-slate-400 hover:border-[#78977A]/60'
            }`}
          >
            {isRaraVoiceEnabled ? (
              <Volume2
                className={`w-4 h-4 text-[#78977A] ${
                  isRaraVoicePlaying ? 'animate-pulse' : ''
                }`}
              />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>

          {user && (
            <>
              <CoinBalanceWidget
                balance={coinBalance}
                size="sm"
                onClick={() => handleNavClick('companion')}
                className="px-2 sm:px-2.5"
              />
              <button
                type="button"
                onClick={() => handleNavClick('profile')}
                aria-label="Profil Siswa"
                title={user.name}
                className="w-9 h-9 rounded-xl bg-amber-100/70 dark:bg-emerald-950/50 border border-amber-300/40 dark:border-emerald-800/50 flex items-center justify-center overflow-hidden shrink-0 shadow-xs hover:border-[#78977A] transition-colors"
              >
                <div className="w-8 h-8 flex items-center justify-center -mb-0.5">
                  <CapybaraMascot size="xs" animation="none" interactive={false} />
                </div>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            className="p-2 min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl text-[#263B35] dark:text-slate-200 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* ========================================================
          MOBILE DRAWER / MENU
         ======================================================== */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-[#D8B995]/30 dark:border-slate-800 bg-[#F7F1E5] dark:bg-[#111827] px-4 pt-3 pb-6 space-y-3 animate-fade-in shadow-xl">
          {/* Mobile Drawer Header with Logo & Brand */}
          <div className="flex items-center justify-between pb-3 border-b border-[#D8B995]/20 dark:border-slate-800">
            <button
              type="button"
              onClick={() => handleNavClick('landing')}
              className="flex items-center gap-2.5 text-left focus:outline-none"
            >
              <div className="relative w-8 h-8 rounded-xl bg-[#FAF6EE] dark:bg-[#1F2937] p-1 shadow-[0_2px_6px_rgba(139,101,74,0.08)] border border-[#D8B995]/50 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src="/assets/mascot/capybara-sidebar-logo.png"
                  alt="CodePath Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-base tracking-tight text-[#263B35] dark:text-[#F5EBDD] leading-none">
                  Code<span className="text-[#78977A] dark:text-[#20B8A6]">Path</span>
                </span>
                <span className="text-[10px] text-[#8B654A] dark:text-slate-400 font-medium tracking-tight mt-0.5 leading-none">
                  Cozy Capybara Workspace
                </span>
              </div>
            </button>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#78977A]/15 text-[#263B35] dark:text-[#20B8A6] font-medium">
              Menu Navigasi
            </span>
          </div>

          {/* Main Navigation Links */}
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.requiresAuth && !user) {
                      setMobileMenuOpen(false);
                      onOpenAuth('login');
                    } else {
                      handleNavClick(item.id);
                    }
                  }}
                  className={`w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium flex items-center gap-2.5 transition-colors ${
                    item.isActive
                      ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-emerald-950 dark:text-[#20B8A6]'
                      : 'text-[#605043] hover:text-[#263B35] hover:bg-[#D8B995]/20 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#78977A]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Teman Belajar Rara link for Mobile */}
          <div className="pt-2 border-t border-[#D8B995]/25 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                if (user) {
                  handleNavClick('companion');
                } else {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }
              }}
              className="w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-[#263B35] dark:text-slate-200 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 flex items-center justify-between"
            >
              <div className="flex items-center gap-2.5">
                <Heart className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Teman Belajar {companionName} &amp; Toko</span>
              </div>
              {user && (
                <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-md">
                  {coinBalance} 🪙
                </span>
              )}
            </button>
          </div>

          {/* CMS Admin Link (Mobile) - strictly shown only if user is admin */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              className="w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-amber-900 dark:text-amber-300 bg-amber-500/10 dark:bg-amber-950/30 hover:bg-amber-500/20 flex items-center justify-between"
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>CMS Admin Panel</span>
              </div>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                Admin
              </span>
            </button>
          )}

          {/* Profile / Auth Controls */}
          <div className="pt-2 border-t border-[#D8B995]/25 dark:border-slate-800">
            {user ? (
              <div className="space-y-1">
                <div className="px-3.5 py-2.5 rounded-xl bg-white/60 dark:bg-slate-900/60 mb-2 flex items-center gap-3 border border-[#D8B995]/30">
                  <div className="w-10 h-10 rounded-xl bg-amber-100/70 dark:bg-emerald-950/50 border border-amber-300/40 flex items-center justify-center overflow-hidden shrink-0">
                    <div className="w-12 h-12 flex items-center justify-center -mb-1">
                      <CapybaraMascot size="xs" animation="none" interactive={false} />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#263B35] dark:text-slate-200 truncate">
                      {user.name}
                    </div>
                    <div className="text-[10px] text-[#8B654A] dark:text-slate-400 truncate">
                      {user.email} • {isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Siswa'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('profile')}
                  className="w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-[#263B35] dark:text-slate-200 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 flex items-center gap-2.5"
                >
                  <UserIcon className="w-4 h-4 text-[#78977A]" />
                  Profil &amp; Pengaturan
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void handleLogout();
                  }}
                  className="w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 flex items-center gap-2.5"
                >
                  <LogOut className="w-4 h-4" />
                  Keluar Akun
                </button>
              </div>
            ) : (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('login');
                  }}
                  className="flex-1 py-2.5 min-h-[44px] flex items-center justify-center rounded-xl text-xs font-semibold border border-[#D8B995] text-[#263B35] dark:text-white dark:border-slate-700 hover:bg-[#D8B995]/20 transition"
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth('register');
                  }}
                  className="flex-1 py-2.5 min-h-[44px] flex items-center justify-center rounded-xl text-xs font-semibold bg-[#263B35] text-[#F7F1E5] dark:bg-[#20B8A6] dark:text-[#111827] hover:bg-[#1A2824] transition shadow-xs"
                >
                  Mulai Belajar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
