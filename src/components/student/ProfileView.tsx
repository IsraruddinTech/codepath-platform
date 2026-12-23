import React, { useState, useEffect } from 'react';
import { User as UserIcon, Mail, Shield, Calendar, Award, Zap, BookOpen, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOptionalCompanion } from '../../context/CompanionContext';
import { api } from '../../lib/api-client';
import { Badge } from '../common/Badge';
import { CapybaraMascot } from '../common/CapybaraMascot';

export function ProfileView({ onNavigate }: { onNavigate: (view: string) => void }) {
  const { user, logout } = useAuth();
  const companionCtx = useOptionalCompanion();
  const companionName = companionCtx?.profile?.name || 'Rara';
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    if (!user) {
      setStats(null);
      return;
    }
    let active = true;
    const loadStats = () => {
      api
        .getMyProgress()
        .then((res) => {
          if (active) setStats(res.stats);
        })
        .catch(() => {});
    };
    loadStats();
    window.addEventListener('codepath:progress-updated', loadStats);
    return () => {
      active = false;
      window.removeEventListener('codepath:progress-updated', loadStats);
    };
  }, [user?.id]);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      onNavigate('landing');
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto py-20 px-4 text-center space-y-4 text-[#605043] dark:text-slate-400">
        <p className="text-sm">Silakan login untuk melihat profil akun kamu.</p>
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition cursor-pointer"
        >
          Kembali ke Beranda
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-[#D8B995]/30 dark:border-slate-800">
          <div className="w-20 h-20 rounded-2xl bg-[#8B654A] dark:bg-[#1F2937] p-1 shadow-md border border-[#D8B995]/40 dark:border-slate-700 flex items-center justify-center">
            <span className="text-3xl font-extrabold text-[#F7F1E5] dark:text-teal-300 font-mono">
              {(user.name || user.email || '?').charAt(0).toUpperCase()}
            </span>
          </div>

          <div className="text-center sm:text-left space-y-1.5 flex-1">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <h1 className="text-2xl font-extrabold text-[#263B35] dark:text-white">{user.name}</h1>
              <Badge variant={user.role === 'ADMIN' || user.role === 'SUPER_ADMIN' ? 'violet' : 'sage'}>
                {user.role}
              </Badge>
              <Badge variant={user.status === 'INACTIVE' ? 'sand' : 'forest'}>
                {user.status === 'INACTIVE' ? 'Akun Nonaktif' : 'Akun Aktif'}
              </Badge>
            </div>
            <p className="text-xs text-[#605043] dark:text-slate-400 font-mono flex items-center justify-center sm:justify-start gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#8B654A]" />
              {user.email}
            </p>
            <p className="text-[11px] text-[#8B654A] dark:text-slate-500 flex items-center justify-center sm:justify-start gap-1">
              <Calendar className="w-3 h-3 text-[#78977A]" /> Terdaftar sejak{' '}
              {new Date(user.createdAt).toLocaleDateString('id-ID', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleLogout();
            }}
            className="px-4 py-2 rounded-xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-[#605043] hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-4 pt-6">
          <div className="bg-[#F7F1E5]/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-[#D8B995]/30 dark:border-slate-800 text-center">
            <div className="w-8 h-8 rounded-xl bg-[#78977A]/20 text-[#547356] dark:text-teal-400 flex items-center justify-center mx-auto mb-2">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="text-xl font-black text-[#263B35] dark:text-white">{stats?.completedLessonsCount || 0}</div>
            <div className="text-[11px] text-[#605043] dark:text-slate-400">Materi Selesai</div>
          </div>

          <div className="bg-[#F7F1E5]/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-[#D8B995]/30 dark:border-slate-800 text-center">
            <div className="w-8 h-8 rounded-xl bg-[#D8B995]/30 text-[#8B654A] flex items-center justify-center mx-auto mb-2">
              <Award className="w-4 h-4" />
            </div>
            <div className="text-xl font-black text-[#263B35] dark:text-white">{stats?.completedChallengesCount || 0}</div>
            <div className="text-[11px] text-[#605043] dark:text-slate-400">Tantangan Sukses</div>
          </div>

          <div className="bg-[#F7F1E5]/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-[#D8B995]/30 dark:border-slate-800 text-center">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-2">
              <Zap className="w-4 h-4" />
            </div>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400">{stats?.totalPoints || 0}</div>
            <div className="text-[11px] text-[#605043] dark:text-slate-400">Poin XP Terkumpul</div>
          </div>
        </div>
        {/* Mascot Achievement Companion Card */}
        <div className="mt-6 p-5 rounded-2xl bg-[#F7F1E5]/70 dark:bg-slate-800/80 border border-[#D8B995]/50 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-center sm:text-left">
            <CapybaraMascot
              mood="achievement"
              size="md"
              speechBubble={`${companionName} bangga melihat progres belajarmu!`}
              bubblePosition="top"
            />
            <div className="space-y-1">
              <div className="text-xs font-mono font-bold text-[#8B654A] dark:text-teal-400 uppercase tracking-wider">
                Catatan Prestasi Meja Belajar
              </div>
              <p className="text-xs text-[#263B35] dark:text-slate-200 leading-relaxed max-w-md">
                Setiap materi dan tantangan yang diselesaikan menumbuhkan bibit pemahaman kodingmu bersama {companionName}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition shrink-0"
          >
            Lanjut Belajar
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
        <h2 className="font-bold text-[#263B35] dark:text-white text-base">Hak Akses &amp; Pengaturan Akun</h2>
        <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
          Akun kamu memiliki hak akses <strong className="text-[#263B35] dark:text-slate-200">{user.role}</strong>. Data
          progres pembelajaran, pengerjaan tantangan, dan kuis tersimpan secara aman di database CodePath.
        </p>

        <div className="pt-2 flex gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition shadow-xs"
          >
            Buka Dashboard Belajar
          </button>
          {(user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-4 py-2 rounded-xl bg-[#8B654A] hover:bg-[#72523B] dark:bg-violet-600 dark:hover:bg-violet-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
            >
              <Shield className="w-3.5 h-3.5" />
              Kelola CMS Admin
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
