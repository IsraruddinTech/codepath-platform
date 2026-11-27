import React, { useState } from 'react';
import { X, Award, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { ChallengeType, ChallengeDifficulty, Lesson } from '../../types';
import { api } from '../../lib/api-client';

interface ChallengeEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  lessons: Lesson[];
  defaultLessonId?: string;
}

export function ChallengeEditorModal({
  isOpen,
  onClose,
  onSaved,
  lessons,
  defaultLessonId,
}: ChallengeEditorModalProps) {
  const [lessonId, setLessonId] = useState(defaultLessonId || lessons[0]?.id || '');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [type, setType] = useState<ChallengeType>('MULTIPLE_CHOICE');
  const [starterCode, setStarterCode] = useState('');
  const [difficulty, setDifficulty] = useState<ChallengeDifficulty>('EASY');
  const [points, setPoints] = useState(15);
  const [options, setOptions] = useState<string[]>([
    'Pilihan Pertama',
    'Pilihan Kedua',
    'Pilihan Ketiga',
    'Pilihan Keempat',
  ]);
  const [correctAnswer, setCorrectAnswer] = useState('Pilihan Pertama');
  const [explanation, setExplanation] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleOptionChange = (idx: number, val: string) => {
    const newOpts = [...options];
    newOpts[idx] = val;
    setOptions(newOpts);
  };

  const handleAddOption = () => {
    setOptions([...options, `Pilihan Baru`]);
  };

  const handleRemoveOption = (idx: number) => {
    setOptions(options.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !instructions.trim() || !correctAnswer.trim()) {
      setError('Judul, instruksi, dan jawaban benar wajib diisi.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      await api.createChallenge({
        lessonId,
        title: title.trim(),
        instructions: instructions.trim(),
        type,
        starterCode,
        difficulty,
        points: Number(points) || 10,
        options: type === 'MULTIPLE_CHOICE' ? options : [],
        answer: {
          correctAnswer: correctAnswer.trim(),
          explanation: explanation.trim() || 'Penjelasan untuk latihan ini.',
        },
      });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan tantangan baru.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-[#0f172a] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-500/20 text-teal-400 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Buat Latihan Interaktif Baru</h3>
              <p className="text-xs text-slate-400">
                Latihan otomatis terhubung dengan materi dan dinilai di backend.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Pilih Materi Target *
              </label>
              <select
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-teal-400"
              >
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} ({l.moduleTitle || 'Modul'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Tipe Tantangan *
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ChallengeType)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-teal-400"
              >
                <option value="MULTIPLE_CHOICE">Pilihan Ganda (Multiple Choice)</option>
                <option value="PREDICT_OUTPUT">Prediksi Output (Predict Output)</option>
                <option value="FILL_IN_BLANK">Lengkapi Kode (Fill in the Blank)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Kesulitan</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as ChallengeDifficulty)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white"
                >
                  <option value="EASY">Mudah (Easy)</option>
                  <option value="MEDIUM">Sedang (Medium)</option>
                  <option value="HARD">Sulit (Hard)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Poin XP</label>
                <input
                  type="number"
                  value={points}
                  min={5}
                  max={100}
                  onChange={(e) => setPoints(parseInt(e.target.value, 10) || 10)}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Judul Latihan *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Tantangan: Operator Logika"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Instruksi Pertanyaan *
              </label>
              <textarea
                rows={2}
                required
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Pertanyaan atau panduan pengerjaan..."
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Contoh / Cuplikan Kode Awal (Opsional)
              </label>
              <textarea
                rows={3}
                value={starterCode}
                onChange={(e) => setStarterCode(e.target.value)}
                placeholder="// Baris kode untuk diamati atau dilengkapi siswa"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-teal-300 placeholder-slate-500"
              />
            </div>

            {type === 'MULTIPLE_CHOICE' && (
              <div className="sm:col-span-2 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-300">
                    Opsi Pilihan Ganda
                  </label>
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="text-xs text-teal-400 hover:text-teal-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Opsi
                  </button>
                </div>
                {options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500 w-4">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => handleOptionChange(idx, e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        className="text-slate-500 hover:text-rose-400 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-teal-400 mb-1">
                Kunci Jawaban Benar (Dilindungi di Server) *
              </label>
              {type === 'MULTIPLE_CHOICE' ? (
                <select
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-900 border border-teal-500/50 rounded-lg text-sm text-teal-200 focus:outline-none"
                >
                  {options.map((opt, i) => (
                    <option key={i} value={opt}>
                      {String.fromCharCode(65 + i)}: {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  placeholder="Ketikkan teks / angka jawaban yang benar"
                  className="w-full px-3 py-2 bg-slate-900 border border-teal-500/50 rounded-lg text-sm font-mono text-teal-200 focus:outline-none"
                />
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Penjelasan Solusi (Tampil Setelah Siswa Menjawab)
              </label>
              <textarea
                rows={2}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Jelaskan alasan mengapa jawaban ini benar..."
                className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 placeholder-slate-500"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs transition flex items-center gap-1.5 shadow-md shadow-teal-500/20"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isSaving ? 'Menyimpan...' : 'Simpan Latihan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
