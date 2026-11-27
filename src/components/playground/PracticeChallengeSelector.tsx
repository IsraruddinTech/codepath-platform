import React from 'react';
import { CheckCircle2, Circle, Award, ArrowRight } from 'lucide-react';
import { PlaygroundChallengePublic } from '../../lib/playground/playground-data';

interface PracticeChallengeSelectorProps {
  challenges: PlaygroundChallengePublic[];
  selectedChallengeId: string;
  completedIds: string[];
  onSelectChallenge: (challenge: PlaygroundChallengePublic) => void;
}

export function PracticeChallengeSelector({
  challenges,
  selectedChallengeId,
  completedIds,
  onSelectChallenge,
}: PracticeChallengeSelectorProps) {
  return (
    <div className="bg-white/95 dark:bg-[#151D20] border border-[#D8B995]/65 dark:border-[#2C3A36] rounded-2xl p-4 shadow-xs flex flex-col">
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#D8B995]/30 dark:border-[#263339]">
        <div>
          <h3 className="text-sm font-bold text-[#263B35] dark:text-[#F7F0E4] flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#C98A1E]" />
            <span>Daftar Misi Penemuan</span>
          </h3>
          <p className="text-[11px] text-[#5C493A] dark:text-slate-400 tabular-nums mt-0.5">
            Terselesaikan: {completedIds.length} / {challenges.length} misi
          </p>
        </div>
      </div>

      {/* Challenge List Items */}
      <div className="space-y-2 overflow-y-auto max-h-[215px] pr-1">
        {challenges.map((c) => {
          const isSelected = c.id === selectedChallengeId;
          const isCompleted = completedIds.includes(c.id);

          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectChallenge(c)}
              className={`workshop-tactile-btn w-full text-left p-3 rounded-xl border transition flex items-start gap-2.5 cursor-pointer ${
                isSelected
                  ? 'bg-[#263B35] text-[#F7F0E4] border-[#263B35] dark:bg-[#1D2B2F] dark:border-[#78977A]/70'
                  : 'bg-[#FAF6EE] dark:bg-[#101619] border-[#8B654A]/30 dark:border-[#263339] text-[#263B35] dark:text-slate-200 hover:border-[#597C5C]'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isCompleted ? (
                  <CheckCircle2 className="w-4 h-4 text-[#78977A]" />
                ) : (
                  <Circle
                    className={`w-4 h-4 ${
                      isSelected ? 'text-[#D8B995]' : 'text-slate-400'
                    }`}
                  />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="font-bold text-xs truncate">
                  {c.title}
                </div>
                <div
                  className={`flex items-center gap-1.5 text-[11px] mt-0.5 truncate ${
                    isSelected
                      ? 'text-[#D8B995] dark:text-slate-300'
                      : 'text-[#8B654A] dark:text-slate-400'
                  }`}
                >
                  <span>{c.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">+{c.coinReward} Koin</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{c.topic}</span>
                </div>
              </div>

              {isSelected && (
                <div className="shrink-0 self-center">
                  <ArrowRight className="w-4 h-4 text-[#E5A93B]" />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
