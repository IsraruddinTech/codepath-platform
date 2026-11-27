import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Users,
  UserPlus,
  LogIn,
  AlertTriangle,
  Search,
  RefreshCw,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Globe,
  X,
  RotateCcw,
} from 'lucide-react';
import { api } from '../../lib/api-client';
import type {
  AuthActivityStatus,
  AuthActivityType,
  UserActivityRecord,
  UserActivitySummary,
} from '../../types';

const ACTIVITY_LABELS: Record<AuthActivityType, string> = {
  REGISTER_SUCCESS: 'Registrasi Berhasil',
  REGISTER_FAILED: 'Registrasi Gagal',
  LOGIN_SUCCESS: 'Login Berhasil',
  LOGIN_FAILED: 'Login Gagal',
  LOGOUT: 'Logout',
};

const REASON_LABELS: Record<string, string> = {
  VALIDATION_ERROR: 'Validasi input tidak valid',
  DUPLICATE_EMAIL: 'Email sudah terdaftar',
  INVALID_CREDENTIALS: 'Email atau kata sandi salah',
  ACCOUNT_INACTIVE: 'Akun nonaktif',
  ACCOUNT_LOCKED: 'Akun terkunci sementara',
};

const EMPTY_SUMMARY: UserActivitySummary = {
  totalRegisteredUsers: 0,
  registrationsToday: 0,
  successfulLoginsToday: 0,
  failedLoginsToday: 0,
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function AdminUserActivityTab() {
  const [activities, setActivities] = useState<UserActivityRecord[]>([]);
  const [summary, setSummary] = useState<UserActivitySummary>(EMPTY_SUMMARY);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    offset: 0,
    total: 0,
    totalPages: 1,
    hasMore: false,
  });

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState<AuthActivityType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<AuthActivityStatus | 'ALL'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounce search input to keep filtering smooth without spamming requests
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadActivities = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await api.getAdminUserActivities({
          search: debouncedSearch || undefined,
          activity: activityFilter,
          status: statusFilter,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          page,
          limit: 20,
        });
        setActivities(res.activities || []);
        setSummary(res.summary || EMPTY_SUMMARY);
        setPagination(
          res.pagination || {
            page,
            limit: 20,
            offset: (page - 1) * 20,
            total: 0,
            totalPages: 1,
            hasMore: false,
          }
        );
      } catch (err: any) {
        setError(err?.message || 'Gagal memuat riwayat aktivitas pengguna.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedSearch, activityFilter, statusFilter, dateFrom, dateTo, page]
  );

  useEffect(() => {
    loadActivities(false);
  }, [loadActivities]);

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      activityFilter !== 'ALL' ||
      statusFilter !== 'ALL' ||
      dateFrom ||
      dateTo
  );

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setActivityFilter('ALL');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const rangeStart = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#263B35] dark:text-[#20B8A6]" />
            <h2 className="text-lg sm:text-xl font-extrabold text-[#263B35] dark:text-white tracking-tight">
              User Activity Monitoring
            </h2>
          </div>
          <p className="text-xs text-[#605043] dark:text-slate-400 mt-1">
            Pemantauan eksklusif Super Admin untuk seluruh aktivitas registrasi, login berhasil, percobaan gagal, dan logout pengguna.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadActivities(true)}
          disabled={loading || refreshing}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-700 hover:border-[#78977A] text-[#263B35] dark:text-slate-200 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Memuat...' : 'Muat Ulang'}</span>
        </button>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#605043] dark:text-slate-400">
              Total Registered Users
            </p>
            <p className="text-2xl font-extrabold text-[#263B35] dark:text-white mt-1.5 tabular-nums font-mono">
              {summary.totalRegisteredUsers.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
              Seluruh akun terdaftar
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#78977A]/15 dark:bg-teal-500/15 text-[#263B35] dark:text-[#20B8A6] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#605043] dark:text-slate-400">
              Registrations Today
            </p>
            <p className="text-2xl font-extrabold text-[#263B35] dark:text-white mt-1.5 tabular-nums font-mono">
              {summary.registrationsToday.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
              Akun baru hari ini (UTC)
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#263B35]/10 dark:bg-sky-500/15 text-[#263B35] dark:text-sky-400 flex items-center justify-center shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#605043] dark:text-slate-400">
              Successful Logins Today
            </p>
            <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums font-mono">
              {summary.successfulLoginsToday.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
              Login valid hari ini
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <LogIn className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#605043] dark:text-slate-400">
              Failed Login Attempts Today
            </p>
            <p className="text-2xl font-extrabold text-rose-700 dark:text-rose-400 mt-1.5 tabular-nums font-mono">
              {summary.failedLoginsToday.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
              Percobaan login gagal hari ini
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="relative md:col-span-4">
            <Search className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama atau email..."
              aria-label="Cari aktivitas berdasarkan nama atau email"
              className="w-full pl-9 pr-8 py-2 bg-[#F7F1E5]/60 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white placeholder-[#8B654A]/60 focus:outline-none focus:border-[#78977A]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Hapus kata kunci pencarian"
                className="absolute right-2.5 top-2.5 text-[#8B654A] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Activity Filter */}
          <div className="md:col-span-2">
            <select
              value={activityFilter}
              onChange={(e) => {
                setActivityFilter(e.target.value as AuthActivityType | 'ALL');
                setPage(1);
              }}
              aria-label="Filter jenis aktivitas"
              className="w-full px-3 py-2 bg-[#F7F1E5]/60 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white focus:outline-none focus:border-[#78977A]"
            >
              <option value="ALL">Semua Aktivitas</option>
              <option value="REGISTER_SUCCESS">Registrasi Berhasil</option>
              <option value="REGISTER_FAILED">Registrasi Gagal</option>
              <option value="LOGIN_SUCCESS">Login Berhasil</option>
              <option value="LOGIN_FAILED">Login Gagal</option>
              <option value="LOGOUT">Logout</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AuthActivityStatus | 'ALL');
                setPage(1);
              }}
              aria-label="Filter status aktivitas"
              className="w-full px-3 py-2 bg-[#F7F1E5]/60 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white focus:outline-none focus:border-[#78977A]"
            >
              <option value="ALL">Semua Status</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="FAILED">FAILED</option>
            </select>
          </div>

          {/* Date From */}
          <div className="md:col-span-2 relative">
            <Calendar className="w-3.5 h-3.5 text-[#8B654A] dark:text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Tanggal awal"
              title="Dari tanggal"
              className="w-full pl-8 pr-2.5 py-2 bg-[#F7F1E5]/60 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white focus:outline-none focus:border-[#78977A] tabular-nums"
            />
          </div>

          {/* Date To */}
          <div className="md:col-span-2 relative">
            <Calendar className="w-3.5 h-3.5 text-[#8B654A] dark:text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Tanggal akhir"
              title="Sampai tanggal"
              className="w-full pl-8 pr-2.5 py-2 bg-[#F7F1E5]/60 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white focus:outline-none focus:border-[#78977A] tabular-nums"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-1 border-t border-[#D8B995]/20 dark:border-slate-800 text-xs">
            <span className="text-[#605043] dark:text-slate-400 tabular-nums">
              Menampilkan hasil terfilter ({pagination.total.toLocaleString('id-ID')} entri)
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="text-[#8B654A] hover:text-[#263B35] dark:text-teal-400 dark:hover:text-teal-300 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Filter
            </button>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadActivities(true)}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Activity Data Container */}
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl overflow-hidden">
        {loading ? (
          /* Loading Skeleton State */
          <div className="divide-y divide-[#D8B995]/20 dark:divide-slate-800/70">
            <div className="px-5 py-3.5 bg-[#F7F1E5]/70 dark:bg-slate-900/90 text-[11px] font-mono uppercase tracking-wider text-[#605043] dark:text-slate-400">
              Memuat catatan aktivitas pengguna...
            </div>
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-36 bg-[#D8B995]/30 dark:bg-slate-800 rounded" />
                  <div className="h-3 w-48 bg-[#D8B995]/20 dark:bg-slate-800/70 rounded" />
                </div>
                <div className="h-3.5 w-28 bg-[#D8B995]/25 dark:bg-slate-800 rounded hidden sm:block" />
                <div className="h-3.5 w-20 bg-[#D8B995]/25 dark:bg-slate-800 rounded" />
              </div>
            ))}
          </div>
        ) : activities.length === 0 ? (
          /* Empty State */
          <div className="px-6 py-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/40 dark:border-slate-700 text-[#8B654A] dark:text-slate-400 flex items-center justify-center mx-auto">
              <Activity className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[#263B35] dark:text-white">
                {hasActiveFilters ? 'Tidak ada aktivitas yang cocok' : 'Belum ada catatan aktivitas'}
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400 max-w-sm mx-auto">
                {hasActiveFilters
                  ? 'Ubah kata kunci pencarian, jenis aktivitas, status, atau rentang tanggal untuk melihat catatan lainnya.'
                  : 'Aktivitas registrasi, login, percobaan gagal, dan logout pengguna akan tercatat otomatis di sini.'}
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] dark:bg-[#20B8A6] dark:text-[#111827] text-white text-xs font-semibold transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Semua Filter
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[980px] table-fixed text-left text-xs">
                <thead className="bg-[#F7F1E5]/80 dark:bg-slate-900 text-[#605043] dark:text-slate-400 font-mono text-[11px] uppercase tracking-wider border-b border-[#D8B995]/30 dark:border-slate-800">
                  <tr>
                    <th className="w-[14%] pl-4 pr-3 py-3.5 whitespace-nowrap">User</th>
                    <th className="w-[18%] px-3 py-3.5 whitespace-nowrap">Email</th>
                    <th className="w-[22%] px-3 py-3.5 whitespace-nowrap">Activity</th>
                    <th className="w-[9%] px-3 py-3.5 whitespace-nowrap">Status</th>
                    <th className="w-[11%] px-3 py-3.5 whitespace-nowrap">IP Address</th>
                    <th className="w-[12%] px-3 py-3.5 whitespace-nowrap">Device</th>
                    <th className="w-[14%] pl-3 pr-4 py-3.5 text-right whitespace-nowrap">Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800/60 text-[#263B35] dark:text-slate-200">
                  {activities.map((item) => {
                    const isFailed = item.status === 'FAILED';
                    const reasonText =
                      item.reason && REASON_LABELS[item.reason] ? REASON_LABELS[item.reason] : null;
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[#F7F1E5]/40 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td
                          className="pl-4 pr-3 py-3.5 font-semibold text-[#263B35] dark:text-white truncate"
                          title={item.userName || undefined}
                        >
                          {item.userName || (
                            <span className="text-[#8B654A] dark:text-slate-500 font-normal italic">
                              Tidak dikenal
                            </span>
                          )}
                        </td>
                        <td
                          className="px-3 py-3.5 font-mono text-[11px] text-[#605043] dark:text-slate-300 truncate"
                          title={item.email || undefined}
                        >
                          {item.email || '—'}
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="font-semibold text-[#263B35] dark:text-slate-100 truncate">
                            {ACTIVITY_LABELS[item.activity] || item.activity}
                          </div>
                          <div
                            className="text-[11px] font-mono text-[#8B654A] dark:text-slate-500 truncate"
                            title={reasonText ? `${item.activity} · ${reasonText}` : item.activity}
                          >
                            {item.activity}
                            {reasonText ? ` · ${reasonText}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-mono font-bold text-[11px] ${
                              isFailed
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isFailed ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                            {item.status}
                          </span>
                        </td>
                        <td
                          className="px-3 py-3.5 font-mono text-[11px] tabular-nums text-[#605043] dark:text-slate-400 truncate"
                          title={item.ip || undefined}
                        >
                          {item.ip || '—'}
                        </td>
                        <td
                          className="px-3 py-3.5 text-[#605043] dark:text-slate-300 truncate"
                          title={item.userAgent || item.device}
                        >
                          {item.device || 'Unknown Device'}
                        </td>
                        <td className="pl-3 pr-4 py-3.5 text-right font-mono text-[11px] tabular-nums text-[#605043] dark:text-slate-400 whitespace-nowrap">
                          {formatDateTime(item.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (Zero Horizontal Overflow at 390px) */}
            <div className="md:hidden divide-y divide-[#D8B995]/25 dark:divide-slate-800">
              {activities.map((item) => {
                const isFailed = item.status === 'FAILED';
                return (
                  <div key={item.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[#263B35] dark:text-white truncate">
                          {item.userName || 'Tidak dikenal'}
                        </div>
                        <div className="font-mono text-[11px] text-[#8B654A] dark:text-slate-400 truncate">
                          {item.email || '—'}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono font-bold text-[11px] shrink-0 ${
                          isFailed
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isFailed ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                        />
                        {item.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#263B35] dark:text-slate-200">
                        {ACTIVITY_LABELS[item.activity] || item.activity}
                        {item.reason && REASON_LABELS[item.reason]
                          ? ` (${REASON_LABELS[item.reason]})`
                          : ''}
                      </span>
                      <span className="font-mono tabular-nums text-[#8B654A] dark:text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#605043] dark:text-slate-400 pt-1 border-t border-[#D8B995]/15 dark:border-slate-800/70">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Globe className="w-3 h-3 text-[#8B654A]" />
                        {item.ip || '—'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Monitor className="w-3 h-3 text-[#8B654A]" />
                        {item.device || 'Unknown Device'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="px-4 sm:px-5 py-3.5 bg-[#F7F1E5]/50 dark:bg-slate-900/90 border-t border-[#D8B995]/30 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <p className="text-[#605043] dark:text-slate-400 tabular-nums">
                Menampilkan{' '}
                <strong className="text-[#263B35] dark:text-white">
                  {rangeStart}–{rangeEnd}
                </strong>{' '}
                dari{' '}
                <strong className="text-[#263B35] dark:text-white">
                  {pagination.total.toLocaleString('id-ID')}
                </strong>{' '}
                aktivitas
              </p>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 text-[#263B35] dark:text-slate-200 font-semibold transition hover:border-[#78977A] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Sebelumnya</span>
                </button>
                <span className="px-2 font-mono tabular-nums text-[#605043] dark:text-slate-300">
                  {pagination.page} / {Math.max(1, pagination.totalPages)}
                </span>
                <button
                  type="button"
                  disabled={!pagination.hasMore || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 text-[#263B35] dark:text-slate-200 font-semibold transition hover:border-[#78977A] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
