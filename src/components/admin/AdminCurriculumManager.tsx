import React, { useState } from 'react';
import {
  BookOpen,
  Plus,
  Edit3,
  CheckCircle2,
  Archive,
  Layers,
  Clock,
  Save,
  Trash2,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { LearningPath, Module, ContentStatus } from '../../types';
import { Badge } from '../common/Badge';
import { api } from '../../lib/api-client';
import { getTrackIcon } from '../../lib/track-icons';

interface AdminCurriculumManagerProps {
  paths: (LearningPath & { modulesCount?: number; lessonsCount?: number; modules?: Module[] })[];
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

export function AdminCurriculumManager({
  paths,
  onRefresh,
  onNotify,
}: AdminCurriculumManagerProps) {
  const [selectedPathId, setSelectedPathId] = useState<string>(paths[0]?.id || '');
  const [editingPath, setEditingPath] = useState<LearningPath | null>(null);
  const [editingModule, setEditingModule] = useState<Module | null>(null);
  const [isCreatingPath, setIsCreatingPath] = useState(false);
  const [isCreatingModule, setIsCreatingModule] = useState(false);

  // Form states
  const [pathForm, setPathForm] = useState({
    title: '',
    slug: '',
    description: '',
    language: 'HTML',
    level: 'Pemula',
    orderIndex: 1,
    status: 'PUBLISHED' as ContentStatus,
  });

  const [moduleForm, setModuleForm] = useState({
    title: '',
    description: '',
    orderIndex: 1,
    status: 'PUBLISHED' as ContentStatus,
    passingScore: 70,
  });

  const activePath = paths.find((p) => p.id === selectedPathId) || paths[0];

  const handleOpenEditPath = (p: LearningPath) => {
    setEditingPath(p);
    setPathForm({
      title: p.title,
      slug: p.slug,
      description: p.description,
      language: p.language,
      level: p.level,
      orderIndex: p.orderIndex,
      status: p.status,
    });
  };

  const handleSavePath = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingPath) {
        await api.updateAdminPath(editingPath.id, pathForm);
        onNotify('Jalur pembelajaran berhasil diperbarui!');
      } else if (isCreatingPath) {
        await api.createAdminPath(pathForm);
        onNotify('Jalur pembelajaran baru berhasil dibuat!');
      }
      setEditingPath(null);
      setIsCreatingPath(false);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Gagal menyimpan jalur pembelajaran.');
    }
  };

  const handleOpenEditModule = (m: Module) => {
    setEditingModule(m);
    setModuleForm({
      title: m.title,
      description: m.description,
      orderIndex: m.orderIndex,
      status: m.status,
      passingScore: m.passingScore || 70,
    });
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePath) return;
    try {
      if (editingModule) {
        await api.updateAdminModule(editingModule.id, moduleForm);
        onNotify('Modul berhasil diperbarui!');
      } else if (isCreatingModule) {
        await api.createAdminModule({
          ...moduleForm,
          learningPathId: activePath.id,
        });
        onNotify('Modul baru berhasil ditambahkan ke jalur belajar!');
      }
      setEditingModule(null);
      setIsCreatingModule(false);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Gagal menyimpan modul.');
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    if (!window.confirm('Yakin ingin menghapus modul ini? Seluruh materi di dalamnya akan terpengaruh.')) {
      return;
    }
    try {
      await api.deleteAdminModule(moduleId);
      onNotify('Modul berhasil dihapus.');
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Gagal menghapus modul.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Bar with Paths Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#263B35] dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#78977A]" />
              Manajemen Jalur Pembelajaran &amp; Modul
            </h2>
            <p className="text-xs text-[#605043] dark:text-slate-400 mt-0.5">
              Kelola kurikulum HTML Fundamentals, Modern CSS, dan JavaScript secara terpusat.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingPath(null);
              setIsCreatingPath(true);
              setPathForm({
                title: '',
                slug: '',
                description: '',
                language: 'Web',
                level: 'Pemula',
                orderIndex: paths.length + 1,
                status: 'PUBLISHED',
              });
            }}
            className="px-3.5 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            + Jalur Belajar Baru
          </button>
        </div>

        {/* Path Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {paths.map((p) => {
            const isSelected = (activePath?.id === p.id);
            return (
              <div
                key={p.id}
                onClick={() => setSelectedPathId(p.id)}
                className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-[#FAF6EE] dark:bg-slate-800 border-[#78977A] dark:border-teal-400 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-[#D8B995]/40 dark:border-slate-800 hover:border-[#D8B995]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Badge variant={p.language === 'HTML' ? 'forest' : p.language === 'CSS' ? 'sage' : 'sand'}>
                    <img
                      src={getTrackIcon(p.language || p.slug)}
                      alt={p.language}
                      className="w-4 h-4 object-contain inline-block mr-1.5 -ml-0.5"
                    />
                    {p.language}
                  </Badge>
                  <Badge variant={p.status === 'PUBLISHED' ? 'sage' : 'sand'}>{p.status}</Badge>
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#263B35] dark:text-white">{p.title}</h3>
                  <p className="text-xs text-[#605043] dark:text-slate-400 mt-1 line-clamp-2">
                    {p.description}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#D8B995]/30 flex items-center justify-between text-xs text-[#605043] dark:text-slate-400">
                  <span>{p.modules?.length || p.modulesCount || 0} Modul</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEditPath(p);
                    }}
                    className="p-1 text-slate-500 hover:text-[#263B35] dark:hover:text-white"
                    title="Edit Detail Jalur Belajar"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Path Edit / Create Modal Form */}
      {(editingPath || isCreatingPath) && (
        <div className="bg-white dark:bg-slate-900 border border-[#78977A] rounded-3xl p-6 shadow-md space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#263B35] dark:text-white">
              {editingPath ? `Edit Jalur: ${editingPath.title}` : 'Buat Jalur Pembelajaran Baru'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingPath(null);
                setIsCreatingPath(false);
              }}
              className="text-xs font-bold text-slate-400 hover:text-slate-600"
            >
              ✕ Batal
            </button>
          </div>

          <form onSubmit={handleSavePath} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#263B35] dark:text-slate-200 mb-1">Judul Jalur:</label>
              <input
                type="text"
                value={pathForm.title}
                onChange={(e) => setPathForm({ ...pathForm, title: e.target.value })}
                required
                className="w-full bg-[#FAF6EE] dark:bg-slate-800 border border-[#D8B995] rounded-xl p-2.5"
              />
            </div>
            <div>
              <label className="block font-bold text-[#263B35] dark:text-slate-200 mb-1">Slug URL:</label>
              <input
                type="text"
                value={pathForm.slug}
                onChange={(e) => setPathForm({ ...pathForm, slug: e.target.value })}
                className="w-full bg-[#FAF6EE] dark:bg-slate-800 border border-[#D8B995] rounded-xl p-2.5"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-[#263B35] dark:text-slate-200 mb-1">Deskripsi:</label>
              <textarea
                value={pathForm.description}
                onChange={(e) => setPathForm({ ...pathForm, description: e.target.value })}
                rows={3}
                className="w-full bg-[#FAF6EE] dark:bg-slate-800 border border-[#D8B995] rounded-xl p-2.5"
              />
            </div>
            <div>
              <label className="block font-bold text-[#263B35] dark:text-slate-200 mb-1">Bahasa / Topik:</label>
              <input
                type="text"
                value={pathForm.language}
                onChange={(e) => setPathForm({ ...pathForm, language: e.target.value })}
                className="w-full bg-[#FAF6EE] dark:bg-slate-800 border border-[#D8B995] rounded-xl p-2.5"
              />
            </div>
            <div>
              <label className="block font-bold text-[#263B35] dark:text-slate-200 mb-1">Status Publikasi:</label>
              <select
                value={pathForm.status}
                onChange={(e) => setPathForm({ ...pathForm, status: e.target.value as ContentStatus })}
                className="w-full bg-[#FAF6EE] dark:bg-slate-800 border border-[#D8B995] rounded-xl p-2.5 font-bold"
              >
                <option value="PUBLISHED">PUBLISHED (Diterbitkan)</option>
                <option value="DRAFT">DRAFT (Konsep)</option>
                <option value="ARCHIVED">ARCHIVED (Diarsipkan)</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-bold text-xs transition flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Jalur
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modules Table for Active Path */}
      {activePath && (
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#263B35] dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#78977A]" />
                Modul Pembelajaran: {activePath.title} ({activePath.modules?.length || 0})
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400 mt-0.5">
                Urutkan modul, tentukan passing score kelulusan kuis, dan kelola status tayang.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingModule(null);
                setIsCreatingModule(true);
                setModuleForm({
                  title: '',
                  description: '',
                  orderIndex: (activePath.modules?.length || 0) + 1,
                  status: 'PUBLISHED',
                  passingScore: 70,
                });
              }}
              className="px-3.5 py-2 rounded-xl bg-[#FAF6EE] hover:bg-[#EFE6D5] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#D8B995]/50 dark:border-slate-700 text-[#263B35] dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#78977A]" />
              + Tambah Modul
            </button>
          </div>

          {/* Module Form Modal */}
          {(editingModule || isCreatingModule) && (
            <div className="p-4 rounded-2xl bg-[#FAF6EE] dark:bg-slate-800/80 border border-[#78977A] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs text-[#263B35] dark:text-white">
                  {editingModule ? `Edit Modul: ${editingModule.title}` : 'Tambah Modul Baru'}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setEditingModule(null);
                    setIsCreatingModule(false);
                  }}
                  className="text-xs text-slate-400 hover:text-slate-600 font-bold"
                >
                  ✕ Batal
                </button>
              </div>

              <form onSubmit={handleSaveModule} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1">Judul Modul:</label>
                  <input
                    type="text"
                    value={moduleForm.title}
                    onChange={(e) => setModuleForm({ ...moduleForm, title: e.target.value })}
                    required
                    className="w-full bg-white dark:bg-slate-900 border border-[#D8B995] rounded-xl p-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Urutan (Order Index):</label>
                  <input
                    type="number"
                    value={moduleForm.orderIndex}
                    onChange={(e) => setModuleForm({ ...moduleForm, orderIndex: Number(e.target.value) })}
                    className="w-full bg-white dark:bg-slate-900 border border-[#D8B995] rounded-xl p-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1">Deskripsi Ringkas:</label>
                  <input
                    type="text"
                    value={moduleForm.description}
                    onChange={(e) => setModuleForm({ ...moduleForm, description: e.target.value })}
                    className="w-full bg-white dark:bg-slate-900 border border-[#D8B995] rounded-xl p-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Passing Score Kuis (%):</label>
                  <input
                    type="number"
                    value={moduleForm.passingScore}
                    onChange={(e) => setModuleForm({ ...moduleForm, passingScore: Number(e.target.value) })}
                    className="w-full bg-white dark:bg-slate-900 border border-[#D8B995] rounded-xl p-2"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-bold text-xs transition"
                  >
                    Simpan Modul
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Modules List Table */}
          <div className="divide-y divide-[#D8B995]/20">
            {(activePath.modules || []).map((m, idx) => (
              <div
                key={m.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#8B654A] dark:text-slate-400">
                      #{m.orderIndex || idx + 1}
                    </span>
                    <h4 className="font-bold text-sm text-[#263B35] dark:text-white">{m.title}</h4>
                    <Badge variant={m.status === 'PUBLISHED' ? 'sage' : 'sand'}>{m.status}</Badge>
                  </div>
                  <p className="text-[#605043] dark:text-slate-400 text-xs">{m.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded-lg bg-[#FAF6EE] dark:bg-slate-800 border border-[#D8B995]/30 text-[11px] text-[#605043] dark:text-slate-400 font-mono">
                    Pass: {m.passingScore || 70}%
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenEditModule(m)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-[#263B35] dark:hover:text-white"
                    title="Edit Modul"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteModule(m.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                    title="Hapus Modul"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
