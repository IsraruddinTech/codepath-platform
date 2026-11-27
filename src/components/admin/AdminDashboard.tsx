import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  BarChart3,
  FileText,
  Award,
  Users,
  Plus,
  Search,
  CheckCircle2,
  Archive,
  Trash2,
  Edit3,
  Eye,
  Clock,
  Layers,
  Filter,
  Coffee,
  Shield,
  Database,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api-client';
import { Lesson, Module, ContentStatus } from '../../types';
import { Badge } from '../common/Badge';
import { LessonEditorModal } from './LessonEditorModal';
import { ChallengeEditorModal } from './ChallengeEditorModal';
import { AdminShopManager } from './AdminShopManager';
import { AdminCurriculumManager } from './AdminCurriculumManager';
import { AdminManagementTab } from './AdminManagementTab';
import { AdminBackupManager } from './AdminBackupManager';
import { AdminUserActivityTab } from './AdminUserActivityTab';

interface AdminDashboardProps {
  onPreviewLesson: (lessonId: string) => void;
}

export function AdminDashboard({ onPreviewLesson }: AdminDashboardProps) {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<
    | 'lessons'
    | 'curriculum'
    | 'analytics'
    | 'challenges'
    | 'users'
    | 'shop'
    | 'user-activity'
    | 'admin-management'
    | 'backups'
  >('lessons');
  const [analytics, setAnalytics] = useState<any>(null);
  const [lessons, setLessons] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [adminPaths, setAdminPaths] = useState<any[]>([]);
  const [selectedPathFilter, setSelectedPathFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modals state
  const [isLessonModalOpen, setIsLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [isChallengeModalOpen, setIsChallengeModalOpen] = useState(false);
  const [lessonToDelete, setLessonToDelete] = useState<{ id: string; title: string } | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const loadAllAdminData = async () => {
    setLoading(true);
    try {
      const [analyticsData, lessonsData, usersData, pathsData] = await Promise.all([
        api.getAdminAnalytics(),
        api.getAdminLessons(),
        api.getAdminUsers(),
        api.getAdminPaths(),
      ]);

      setAnalytics(analyticsData);
      setLessons(lessonsData);
      setUsersList(usersData);
      setAdminPaths(pathsData);
      const allMods = (pathsData || []).flatMap((p: any) => p.modules || []);
      setModules(allMods);
    } catch (err: any) {
      showNotification(err.message || 'Gagal memuat data admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllAdminData();
  }, []);

  const handlePublish = async (id: string) => {
    try {
      await api.publishLesson(id);
      showNotification('Materi berhasil dipublikasikan dan live di halaman siswa!');
      loadAllAdminData();
    } catch (err: any) {
      showNotification(err.message || 'Gagal mempublikasikan materi');
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await api.archiveLesson(id);
      showNotification('Materi berhasil diarsipkan.');
      loadAllAdminData();
    } catch (err: any) {
      showNotification(err.message || 'Gagal mengarsipkan materi');
    }
  };

  const confirmDeleteLesson = async () => {
    if (!lessonToDelete) return;
    try {
      await api.deleteLesson(lessonToDelete.id);
      showNotification('Materi berhasil dihapus.');
      setLessonToDelete(null);
      loadAllAdminData();
    } catch (err: any) {
      showNotification(err.message || 'Gagal menghapus materi');
    }
  };

  const filteredLessons = lessons.filter((l) => {
    const matchesSearch =
      l.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.moduleTitle && l.moduleTitle.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesStatus = statusFilter === 'ALL' || l.status === statusFilter;
    const matchesPath =
      selectedPathFilter === 'ALL' ||
      adminPaths.some(
        (p) => p.id === selectedPathFilter && (p.modules || []).some((m: any) => m.id === l.moduleId)
      );
    return matchesSearch && matchesStatus && matchesPath;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#D8B995]/30 dark:border-slate-800">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#8B654A]/15 dark:bg-violet-500/10 border border-[#8B654A]/30 dark:border-violet-500/30 text-[#8B654A] dark:text-violet-300 text-xs font-mono font-medium mb-2">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>
              {currentUser?.role === 'SUPER_ADMIN'
                ? 'Super Administrator Control Center'
                : 'Administrator Control Center'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#263B35] dark:text-white tracking-tight">
            CodePath CMS &amp; Manajemen Konten
          </h1>
          <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-400 mt-1">
            Kelola kurikulum, susun blok materi, latihan kuis, dan pantau perkembangan siswa.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsChallengeModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 hover:border-[#78977A] text-[#263B35] dark:text-slate-200 text-xs font-semibold transition flex items-center gap-1.5 shadow-xs"
          >
            <Award className="w-3.5 h-3.5 text-[#78977A] dark:text-teal-400" />
            + Buat Latihan
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingLesson(null);
              setIsLessonModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-[#263B35]/15"
          >
            <Plus className="w-4 h-4" />
            + Buat Materi Baru
          </button>
        </div>
      </div>

      {notification && (
        <div className="p-3 rounded-2xl bg-[#78977A]/15 border border-[#78977A]/40 text-[#263B35] dark:text-teal-300 text-xs font-medium animate-fade-in flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#78977A]" />
          {notification}
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-[#D8B995]/30 dark:border-slate-800 gap-6 text-sm overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('lessons')}
          className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'lessons'
              ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
              : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <FileText className="w-4 h-4" />
          Kelola Materi ({lessons.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('curriculum')}
          className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'curriculum'
              ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
              : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Layers className="w-4 h-4 text-[#78977A] dark:text-teal-400" />
          Jalur &amp; Modul Kurikulum ({adminPaths.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'analytics'
              ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
              : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Statistik &amp; Analitik
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'users'
              ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
              : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          Pengguna ({usersList.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'shop'
              ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
              : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Award className="w-4 h-4 text-amber-500" />
          Toko &amp; Hadiah Rara
        </button>
        {currentUser?.role === 'SUPER_ADMIN' && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('user-activity')}
              className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'user-activity'
                  ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
                  : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Activity className="w-4 h-4 text-[#78977A] dark:text-[#20B8A6]" />
              User Activity
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin-management')}
              className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'admin-management'
                  ? 'border-purple-600 text-purple-700 dark:border-purple-400 dark:text-purple-300'
                  : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              Manajemen Admin (Super Admin)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('backups')}
              className={`pb-3 font-semibold transition border-b-2 flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'backups'
                  ? 'border-rose-600 text-rose-700 dark:border-rose-400 dark:text-rose-300'
                  : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Database className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              Cadangan &amp; Pemulihan (Super Admin)
            </button>
          </>
        )}
      </div>

      {/* TAB 1: LESSONS MANAGEMENT */}
      {activeTab === 'lessons' && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-[#D8B995]/40 dark:border-slate-800 shadow-xs">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari materi atau modul..."
                className="w-full pl-9 pr-3 py-2 bg-[#F7F1E5]/50 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Path Filter */}
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#8B654A] dark:text-slate-400" />
                <select
                  value={selectedPathFilter}
                  onChange={(e) => setSelectedPathFilter(e.target.value)}
                  className="px-3 py-2 bg-[#F7F1E5]/50 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white focus:outline-none focus:border-[#78977A]"
                >
                  <option value="ALL">Semua Jalur Belajar</option>
                  {adminPaths.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#8B654A] dark:text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 bg-[#F7F1E5]/50 dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-white focus:outline-none focus:border-[#78977A]"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="PUBLISHED">PUBLISHED (Aktif)</option>
                  <option value="DRAFT">DRAFT (Konsep)</option>
                  <option value="ARCHIVED">ARCHIVED (Arsip)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F1E5]/80 dark:bg-slate-900/80 text-[#605043] dark:text-slate-400 font-mono uppercase tracking-wider border-b border-[#D8B995]/30 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3.5">Materi</th>
                    <th className="px-5 py-3.5">Modul</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Blok / Kuis</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800/60 text-[#263B35] dark:text-slate-300">
                  {filteredLessons.map((l) => (
                    <tr key={l.id} className="hover:bg-[#F7F1E5]/40 dark:hover:bg-slate-800/40 transition">
                      <td className="px-5 py-4">
                        <div className="font-bold text-[#263B35] dark:text-white text-sm">{l.title}</div>
                        <div className="text-[11px] text-[#8B654A] dark:text-slate-500 font-mono mt-0.5">
                          slug: /{l.slug}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-[#605043] dark:text-slate-400 max-w-xs truncate">
                        {l.moduleTitle}
                      </td>
                      <td className="px-5 py-4">
                        <Badge
                          variant={
                            l.status === 'PUBLISHED'
                              ? 'sage'
                              : l.status === 'DRAFT'
                              ? 'sand'
                              : 'slate'
                          }
                        >
                          {l.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 font-mono text-[11px] text-[#605043] dark:text-slate-400">
                        {l.blocksCount} Blok • {l.challengesCount} Kuis
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPreviewLesson(l.id)}
                            title="Preview Materi Siswa"
                            className="p-1.5 rounded-lg bg-[#F7F1E5] dark:bg-slate-800 hover:bg-[#D8B995]/30 dark:hover:bg-slate-700 text-[#263B35] dark:text-slate-300"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLesson(l);
                              setIsLessonModalOpen(true);
                            }}
                            title="Edit Blok Konten"
                            className="p-1.5 rounded-lg bg-[#F7F1E5] dark:bg-slate-800 hover:bg-[#D8B995]/30 dark:hover:bg-slate-700 text-[#263B35] dark:text-slate-300"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {l.status !== 'PUBLISHED' ? (
                            <button
                              type="button"
                              onClick={() => handlePublish(l.id)}
                              title="Publikasikan ke Siswa"
                              className="px-2.5 py-1 rounded-lg bg-[#78977A]/20 text-[#547356] dark:text-emerald-300 border border-[#78977A]/30 text-[11px] font-semibold"
                            >
                              Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleArchive(l.id)}
                              title="Arsipkan Materi"
                              className="p-1.5 rounded-lg bg-[#F7F1E5] dark:bg-slate-800 hover:bg-[#D8B995]/30 dark:hover:bg-slate-700 text-[#8B654A] hover:text-amber-600"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLessonToDelete({ id: l.id, title: l.title })}
                            title="Hapus Materi"
                            className="p-1.5 rounded-lg bg-[#F7F1E5] dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredLessons.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#605043] dark:text-slate-500">
                        Tidak ada materi yang sesuai dengan pencarian.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: CURRICULUM MANAGEMENT */}
      {activeTab === 'curriculum' && (
        <AdminCurriculumManager
          paths={adminPaths}
          onRefresh={loadAllAdminData}
          onNotify={showNotification}
        />
      )}

      {/* TAB 2: ANALYTICS */}
      {activeTab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="text-xs text-[#605043] dark:text-slate-400 font-medium mb-1">Total Pengguna</div>
              <div className="text-2xl font-black text-[#263B35] dark:text-white">{analytics.totalUsers}</div>
              <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-2 font-mono">
                {analytics.students} Siswa • {analytics.admins} Admin
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="text-xs text-[#605043] dark:text-slate-400 font-medium mb-1">Materi Terpublikasi</div>
              <div className="text-2xl font-black text-[#78977A] dark:text-teal-400">{analytics.publishedLessons}</div>
              <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-2 font-mono">
                {analytics.totalChallenges} Tantangan Aktif
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="text-xs text-[#605043] dark:text-slate-400 font-medium mb-1">Total Submission</div>
              <div className="text-2xl font-black text-[#263B35] dark:text-white">{analytics.totalSubmissions}</div>
              <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-2 font-mono">
                {analytics.acceptedSubmissions} Diterima
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
              <div className="text-xs text-[#605043] dark:text-slate-400 font-medium mb-1">Tingkat Kelulusan</div>
              <div className="text-2xl font-black text-[#547356] dark:text-emerald-400">{analytics.successRate}%</div>
              <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-2 font-mono">Evaluasi otomatis</div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
            <h2 className="font-bold text-[#263B35] dark:text-white text-base mb-3">Informasi Lingkungan &amp; Basis Data</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
              <div className="p-3 bg-[#F7F1E5]/60 dark:bg-slate-800 rounded-xl border border-[#D8B995]/40 dark:border-slate-700">
                <span className="text-[#8B654A] dark:text-slate-400 block mb-1">Penyimpanan Database</span>
                <span className="text-[#263B35] dark:text-teal-400 font-bold">Dual-Driver Repository (JSON / PostgreSQL ACID)</span>
              </div>
              <div className="p-3 bg-[#F7F1E5]/60 dark:bg-slate-800 rounded-xl border border-[#D8B995]/40 dark:border-slate-700">
                <span className="text-[#8B654A] dark:text-slate-400 block mb-1">Backend Server</span>
                <span className="text-[#263B35] dark:text-teal-400 font-bold">Express 4.21 + REST API /api/v1</span>
              </div>
              <div className="p-3 bg-[#F7F1E5]/60 dark:bg-slate-800 rounded-xl border border-[#D8B995]/40 dark:border-slate-700">
                <span className="text-[#8B654A] dark:text-slate-400 block mb-1">Enkripsi Kata Sandi</span>
                <span className="text-[#263B35] dark:text-teal-400 font-bold">bcryptjs (Salt 10 Rounds)</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: USERS LIST */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F1E5]/80 dark:bg-slate-900 text-[#605043] dark:text-slate-400 font-mono uppercase tracking-wider border-b border-[#D8B995]/30 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5">Nama Siswa</th>
                <th className="px-5 py-3.5">Email</th>
                <th className="px-5 py-3.5">Peran</th>
                <th className="px-5 py-3.5">Materi Selesai</th>
                <th className="px-5 py-3.5">Total Latihan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800/60 text-[#263B35] dark:text-slate-300">
              {usersList.map((u) => (
                <tr key={u.id} className="hover:bg-[#F7F1E5]/40 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-4 font-semibold text-[#263B35] dark:text-white">{u.name}</td>
                  <td className="px-5 py-4 font-mono text-[#8B654A] dark:text-slate-400">{u.email}</td>
                  <td className="px-5 py-4">
                    <Badge variant={u.role === 'ADMIN' || u.role === 'SUPER_ADMIN' ? 'violet' : 'sage'}>
                      {u.role}
                    </Badge>
                  </td>
                  <td className="px-5 py-4 font-mono text-[#547356] dark:text-teal-400 font-bold">
                    {u.completedLessons || 0} Materi
                  </td>
                  <td className="px-5 py-4 font-mono text-[#8B654A] dark:text-slate-400">
                    {u.acceptedCount || 0} / {u.submissionsCount || 0} Jawaban
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: SHOP & COIN REWARDS CMS */}
      {activeTab === 'shop' && <AdminShopManager />}

      {/* TAB 5: SUPER ADMIN USER ACTIVITY MONITORING */}
      {activeTab === 'user-activity' && currentUser?.role === 'SUPER_ADMIN' && (
        <AdminUserActivityTab />
      )}

      {/* TAB 6: SUPER ADMIN MANAGEMENT */}
      {activeTab === 'admin-management' && currentUser?.role === 'SUPER_ADMIN' && (
        <AdminManagementTab currentUser={currentUser} />
      )}

      {/* TAB 7: BACKUP & RECOVERY SYSTEM */}
      {activeTab === 'backups' && currentUser?.role === 'SUPER_ADMIN' && (
        <AdminBackupManager />
      )}

      {/* Modal Dialogs */}
      <LessonEditorModal
        isOpen={isLessonModalOpen}
        onClose={() => setIsLessonModalOpen(false)}
        onSaved={loadAllAdminData}
        initialLesson={editingLesson}
        modules={modules}
      />

      <ChallengeEditorModal
        isOpen={isChallengeModalOpen}
        onClose={() => setIsChallengeModalOpen(false)}
        onSaved={loadAllAdminData}
        lessons={lessons}
      />

      {/* Delete Confirmation Modal */}
      {lessonToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-700 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-600 flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-[#263B35] dark:text-white">Hapus Materi Pembelajaran?</h2>
              <p className="text-xs text-[#605043] dark:text-slate-300 leading-relaxed">
                Apakah kamu yakin ingin menghapus materi &quot;<strong className="text-[#263B35] dark:text-white">{lessonToDelete.title}</strong>&quot;?
                Semua blok konten dan tantangan kuis terkait materi ini akan dihapus secara permanen.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setLessonToDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#F7F1E5] dark:bg-slate-800 hover:bg-[#D8B995]/30 text-[#263B35] dark:text-slate-300 text-xs font-semibold transition"
              >
                Batalkan
              </button>
              <button
                type="button"
                onClick={confirmDeleteLesson}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition shadow-sm"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
