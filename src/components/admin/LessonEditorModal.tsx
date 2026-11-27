import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  Eye,
  Save,
  CheckCircle2,
  Code,
  Type,
  List,
  AlertTriangle,
  Lightbulb,
  FileText,
  Clock,
} from 'lucide-react';
import { Lesson, LessonBlock, BlockType, ContentStatus, Module } from '../../types';
import { api } from '../../lib/api-client';
import { CodeBlock } from '../common/CodeBlock';
import { Badge } from '../common/Badge';

interface LessonEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialLesson?: Lesson | null;
  modules: Module[];
}

export function LessonEditorModal({
  isOpen,
  onClose,
  onSaved,
  initialLesson,
  modules,
}: LessonEditorModalProps) {
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [summary, setSummary] = useState('');
  const [objectivesText, setObjectivesText] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(15);
  const [status, setStatus] = useState<ContentStatus>('DRAFT');
  const [blocks, setBlocks] = useState<LessonBlock[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialLesson) {
      setTitle(initialLesson.title);
      setSlug(initialLesson.slug);
      setModuleId(initialLesson.moduleId);
      setSummary(initialLesson.summary);
      setObjectivesText(initialLesson.objectives?.join('\n') || '');
      setEstimatedMinutes(initialLesson.estimatedMinutes || 15);
      setStatus(initialLesson.status);
      // Fetch existing blocks
      api.getLesson(initialLesson.id).then((res) => {
        setBlocks(res.blocks || []);
      });
    } else {
      setTitle('');
      setSlug('');
      setModuleId(modules[0]?.id || '');
      setSummary('');
      setObjectivesText('Memahami konsep dasar secara bertahap.\nMenulis contoh kode dengan benar.');
      setEstimatedMinutes(15);
      setStatus('DRAFT');
      setBlocks([
        {
          type: 'heading',
          content: { level: 2, text: 'Pengantar Materi' },
          orderIndex: 1,
        },
        {
          type: 'paragraph',
          content: { text: 'Tulis penjelasan pengantar materi kamu di sini...' },
          orderIndex: 2,
        },
        {
          type: 'code',
          content: {
            code: '// Contoh kode JavaScript\nconsole.log("Halo CodePath!");',
            language: 'javascript',
            caption: 'Contoh baris kode',
          },
          orderIndex: 3,
        },
      ]);
    }
  }, [initialLesson, modules, isOpen]);

  if (!isOpen) return null;

  const handleAddBlock = (type: BlockType) => {
    const newBlock: LessonBlock = {
      type,
      orderIndex: blocks.length + 1,
      content:
        type === 'heading'
          ? { level: 2, text: 'Subjudul Baru' }
          : type === 'paragraph'
          ? { text: 'Paragraf penjelasan materi baru...' }
          : type === 'code'
          ? { code: '// Tulis kode di sini\n', language: 'javascript', caption: 'Contoh kode' }
          : type === 'callout'
          ? { calloutType: 'tip', caption: 'Tips Penting', text: 'Catatan penting untuk dipahami.' }
          : type === 'summary'
          ? { text: 'Rangkuman poin inti dari materi ini.' }
          : { items: ['Poin pertama', 'Poin kedua'] },
    };
    setBlocks([...blocks, newBlock]);
  };

  const handleRemoveBlock = (index: number) => {
    setBlocks(blocks.filter((_, i) => i !== index));
  };

  const handleMoveBlock = (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === blocks.length - 1)
    ) {
      return;
    }
    const newBlocks = [...blocks];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const temp = newBlocks[index];
    newBlocks[index] = newBlocks[targetIndex];
    newBlocks[targetIndex] = temp;
    setBlocks(newBlocks);
  };

  const handleUpdateBlockContent = (index: number, newContent: any) => {
    const newBlocks = [...blocks];
    newBlocks[index].content = { ...newBlocks[index].content, ...newContent };
    setBlocks(newBlocks);
  };

  const handleSave = async (publishImmediate = false) => {
    if (!title.trim() || !moduleId) {
      setError('Judul materi dan Modul wajib dipilih.');
      return;
    }

    setIsSaving(true);
    setError(null);

    const payload = {
      moduleId,
      title: title.trim(),
      slug:
        slug.trim() ||
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, ''),
      summary: summary.trim(),
      objectives: objectivesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      estimatedMinutes: Number(estimatedMinutes) || 15,
      status: publishImmediate ? 'PUBLISHED' : status,
      blocks,
    };

    try {
      if (initialLesson) {
        await api.updateLesson(initialLesson.id, payload);
      } else {
        await api.createLesson(payload);
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan materi');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-[#0f172a] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-500/20 text-teal-400 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {initialLesson ? 'Edit Materi Pembelajaran' : 'Buat Materi Baru (CMS)'}
              </h3>
              <p className="text-xs text-slate-400">
                Konten otomatis tersimpan ke database dan tampil di halaman siswa saat dipublikasikan.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-slate-800 rounded-lg p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`px-3 py-1.5 rounded-md font-semibold transition ${
                  activeTab === 'edit'
                    ? 'bg-teal-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Editor Blok
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-3 py-1.5 rounded-md font-semibold transition flex items-center gap-1 ${
                  activeTab === 'preview'
                    ? 'bg-teal-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Live Preview
              </button>
            </div>

            <button
              onClick={onClose}
              type="button"
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'edit' ? (
            <>
              {/* Metadata Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Judul Materi *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Pengenalan console.log()"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Pilih Modul Terkait *
                  </label>
                  <select
                    value={moduleId}
                    onChange={(e) => setModuleId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-teal-400"
                  >
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Ringkasan Singkat
                  </label>
                  <textarea
                    rows={2}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Penjelasan singkat mengenai materi ini..."
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Estimasi Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(parseInt(e.target.value, 10) || 15)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-teal-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Status Publikasi
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ContentStatus)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-teal-400"
                  >
                    <option value="DRAFT">DRAFT (Hanya terlihat Admin)</option>
                    <option value="PUBLISHED">PUBLISHED (Tampil di Siswa)</option>
                    <option value="ARCHIVED">ARCHIVED (Diarsipkan)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Tujuan Pembelajaran (Satu baris per poin)
                  </label>
                  <textarea
                    rows={3}
                    value={objectivesText}
                    onChange={(e) => setObjectivesText(e.target.value)}
                    placeholder="Contoh:&#10;Memahami fungsi console.log()&#10;Menulis baris kode pertama"
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
                  />
                </div>
              </div>

              {/* Block Builder List */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <List className="w-4 h-4 text-teal-400" />
                    Blok Konten Materi ({blocks.length} Blok)
                  </h4>

                  {/* Add block toolbar */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAddBlock('heading')}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Heading
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock('paragraph')}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Paragraf
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock('code')}
                      className="px-2.5 py-1 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30 hover:bg-teal-500/30 text-xs font-medium flex items-center gap-1"
                    >
                      <Code className="w-3 h-3" /> Blok Kode
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock('callout')}
                      className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 text-xs font-medium flex items-center gap-1"
                    >
                      <Lightbulb className="w-3 h-3" /> Catatan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddBlock('bullet_list')}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Daftar Poin
                    </button>
                  </div>
                </div>

                {blocks.map((block, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3 relative group"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800/80 pb-2">
                      <span className="font-mono text-teal-400 font-semibold uppercase">
                        #{idx + 1} Blok {block.type}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveBlock(idx, 'up')}
                          disabled={idx === 0}
                          title="Geser ke atas"
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveBlock(idx, 'down')}
                          disabled={idx === blocks.length - 1}
                          title="Geser ke bawah"
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveBlock(idx)}
                          title="Hapus blok"
                          className="p-1 text-slate-400 hover:text-rose-400 ml-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Block Content Inputs */}
                    {block.type === 'heading' && (
                      <input
                        type="text"
                        value={block.content.text || ''}
                        onChange={(e) => handleUpdateBlockContent(idx, { text: e.target.value })}
                        placeholder="Judul bagian materi..."
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm font-bold text-white focus:outline-none focus:border-teal-400"
                      />
                    )}

                    {block.type === 'paragraph' && (
                      <textarea
                        rows={3}
                        value={block.content.text || ''}
                        onChange={(e) => handleUpdateBlockContent(idx, { text: e.target.value })}
                        placeholder="Tuliskan isi paragraf..."
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-200 leading-relaxed focus:outline-none focus:border-teal-400"
                      />
                    )}

                    {block.type === 'code' && (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={block.content.caption || ''}
                            onChange={(e) =>
                              handleUpdateBlockContent(idx, { caption: e.target.value })
                            }
                            placeholder="Keterangan / Caption kode..."
                            className="flex-1 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          />
                          <select
                            value={block.content.language || 'javascript'}
                            onChange={(e) =>
                              handleUpdateBlockContent(idx, { language: e.target.value })
                            }
                            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          >
                            <option value="javascript">JavaScript</option>
                            <option value="html">HTML</option>
                            <option value="css">CSS</option>
                            <option value="json">JSON</option>
                          </select>
                        </div>
                        <textarea
                          rows={4}
                          value={block.content.code || ''}
                          onChange={(e) => handleUpdateBlockContent(idx, { code: e.target.value })}
                          placeholder="// Ketik kode di sini..."
                          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg font-mono text-xs text-teal-300 leading-relaxed focus:outline-none focus:border-teal-400"
                        />
                      </div>
                    )}

                    {block.type === 'callout' && (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={block.content.caption || ''}
                            onChange={(e) =>
                              handleUpdateBlockContent(idx, { caption: e.target.value })
                            }
                            placeholder="Judul Catatan..."
                            className="flex-1 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          />
                          <select
                            value={block.content.calloutType || 'tip'}
                            onChange={(e) =>
                              handleUpdateBlockContent(idx, { calloutType: e.target.value })
                            }
                            className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white"
                          >
                            <option value="tip">Tips (Hijau/Teal)</option>
                            <option value="warning">Peringatan (Kuning/Amber)</option>
                            <option value="danger">Bahaya (Merah/Rose)</option>
                            <option value="info">Info (Netral)</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          value={block.content.text || ''}
                          onChange={(e) => handleUpdateBlockContent(idx, { text: e.target.value })}
                          placeholder="Isi catatan..."
                          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                        />
                      </div>
                    )}

                    {block.type === 'bullet_list' && (
                      <textarea
                        rows={3}
                        value={(block.content.items || []).join('\n')}
                        onChange={(e) =>
                          handleUpdateBlockContent(idx, {
                            items: e.target.value.split('\n').filter(Boolean),
                          })
                        }
                        placeholder="Poin 1&#10;Poin 2&#10;Poin 3"
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200 font-mono"
                      />
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            /* Live Preview Tab */
            <div className="bg-[#0b0f19] p-6 rounded-2xl border border-slate-800 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <Badge variant={status === 'PUBLISHED' ? 'teal' : 'amber'}>Status: {status}</Badge>
                <span className="text-xs text-slate-400 font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {estimatedMinutes} Menit
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white">{title || 'Judul Materi Preview'}</h1>
              {summary && <p className="text-sm text-slate-400">{summary}</p>}

              <div className="space-y-4 pt-4 border-t border-slate-800/80">
                {blocks.map((b, i) => {
                  if (b.type === 'heading') {
                    return (
                      <h3 key={i} className="text-lg font-bold text-teal-300">
                        {b.content.text}
                      </h3>
                    );
                  }
                  if (b.type === 'paragraph') {
                    return (
                      <p key={i} className="text-sm text-slate-300 leading-relaxed">
                        {b.content.text}
                      </p>
                    );
                  }
                  if (b.type === 'code') {
                    return (
                      <CodeBlock
                        key={i}
                        code={b.content.code || ''}
                        language={b.content.language}
                        caption={b.content.caption}
                      />
                    );
                  }
                  if (b.type === 'callout') {
                    return (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-teal-950/30 border border-teal-500/30 text-teal-200 text-xs"
                      >
                        <div className="font-bold mb-1">{b.content.caption}</div>
                        <div>{b.content.text}</div>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition"
          >
            Batal
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Draft
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSave(true)}
              className="px-5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-teal-500/20"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isSaving ? 'Menyimpan...' : 'Publikasikan Materi'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
