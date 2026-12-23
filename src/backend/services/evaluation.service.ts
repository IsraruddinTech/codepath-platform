import { PLAYGROUND_CHALLENGES } from '../../lib/playground/playground-data';
import {
  HTML_CSS_PRACTICE_CHALLENGES,
  HTML_CSS_PRESET_EXAMPLES,
} from '../../lib/playground/html-css-playground-data';
import { evaluateChallenge } from '../evaluator';
import { evaluateHtmlCssChallenge } from '../html-css-evaluator';
import { domainHttpError } from '../infrastructure/error-classifier';
import {
  assertNonEmptyTrimmedString,
  VARCHAR_LIMITS,
} from '../infrastructure/validation';
import {
  evaluatePlaygroundCode,
  type PlaygroundClientVerification,
} from '../playground-evaluator';
import type { RepositoryBundle } from '../repositories/interfaces';
import type { User } from '../repositories/types';
import { isAdminOrSuperAdmin } from './auth.service';

const MAX_SUBMISSION_ANSWER_LENGTH = 32_000;
const MAX_PLAYGROUND_DRAFT_LENGTH = 64_000;

export class EvaluationService {
  constructor(private readonly getRepos: () => RepositoryBundle) {}

  async submitChallenge(input: {
    userId: string;
    challengeId: string;
    answer: unknown;
    user?: User | null;
  }) {
    const { userId, answer, user } = input;
    const challengeId = assertNonEmptyTrimmedString(
      input.challengeId,
      VARCHAR_LIMITS.ID,
      'ID tantangan'
    );
    const answerStr = String(answer ?? '');
    if (answerStr.length > MAX_SUBMISSION_ANSWER_LENGTH) {
      throw domainHttpError(400, `Jawaban terlalu panjang (maksimal ${MAX_SUBMISSION_ANSWER_LENGTH} karakter).`);
    }
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);

    const challenge = await repos.challenges.getChallengeById(challengeId);
    if (!challenge) {
      throw domainHttpError(404, 'Tantangan tidak ditemukan.');
    }
    if (!challenge.published && !isAdmin) {
      throw domainHttpError(403, 'Latihan ini belum dipublikasikan.');
    }
    if (challenge.lessonId && !isAdmin) {
      const parentLesson = await repos.curriculum.getLessonById(challenge.lessonId);
      if (parentLesson && parentLesson.status !== 'PUBLISHED') {
        throw domainHttpError(403, 'Materi untuk latihan ini belum dipublikasikan.');
      }
    }

    const answerDoc = await repos.challenges.getChallengeAnswerForEvaluation(challenge.id);
    if (!answerDoc) {
      throw domainHttpError(500, 'Konfigurasi evaluasi latihan belum lengkap.');
    }

    const evalResult = evaluateChallenge(challenge.type, answerStr, answerDoc, challenge.points);

    return repos.runInTransaction('CHALLENGE_EVALUATION', async (txRepos) => {
      const priorSubmissions = await txRepos.challenges.getSubmissionsByUserId(userId);
      const wasAlreadyAccepted = priorSubmissions.some(
        (s) => s.challengeId === challenge.id && s.status === 'ACCEPTED'
      );

      const submission = await txRepos.challenges.recordSubmission({
        userId,
        challengeId: challenge.id,
        answer: String(answer || ''),
        status: evalResult.status,
        score: evalResult.score,
        feedback: evalResult.feedback,
      });

      let coinsEarned = 0;
      if (evalResult.status === 'ACCEPTED' && !wasAlreadyAccepted) {
        const rewardConfig = await txRepos.companion.getRewardConfig();
        const rewardAmount = rewardConfig.quizCorrectFirstTime ?? 10;
        if (rewardAmount > 0) {
          const awardRes = await txRepos.companion.awardCoins(
            userId,
            rewardAmount,
            'EARN_QUIZ',
            challenge.id,
            'challenge',
            `Hadiah jawaban benar pertama: ${challenge.title}`,
            `reward:quiz:${challenge.id}:${userId}`
          );
          if (awardRes.success) {
            coinsEarned = rewardAmount;
          }
        }
      }

      let lessonCompleted = false;
      if (challenge.lessonId) {
        const lessonChallenges = await txRepos.challenges.getChallengesByLessonId(
          challenge.lessonId,
          true
        );
        const userSubmissions = await txRepos.challenges.getSubmissionsByUserId(userId);

        const allPassed = lessonChallenges.every((c) => {
          if (c.id === challenge.id && evalResult.status === 'ACCEPTED') return true;
          return userSubmissions.some((s) => s.challengeId === c.id && s.status === 'ACCEPTED');
        });

        if (allPassed) {
          await txRepos.progress.upsertLessonProgress(userId, challenge.lessonId, 'COMPLETED');
          lessonCompleted = true;
        } else {
          await txRepos.progress.upsertLessonProgress(userId, challenge.lessonId, 'IN_PROGRESS');
        }
      }

      const currentWallet = await txRepos.companion.getOrCreateCoinWallet(userId);

      return {
        submission,
        evaluation: {
          status: evalResult.status,
          score: evalResult.score,
          feedback: evalResult.feedback,
          explanation: evalResult.explanation,
        },
        lessonCompleted,
        coinsEarned,
        coinsAwarded:
          coinsEarned > 0
            ? {
                amount: coinsEarned,
                newBalance: currentWallet.balance,
              }
            : undefined,
        wallet: currentWallet,
      };
    });
  }

  async submitModuleQuiz(input: {
    userId: string;
    moduleId: string;
    answers: Record<string, string> | undefined;
    user?: User | null;
  }) {
    const { userId, answers, user } = input;
    const moduleId = assertNonEmptyTrimmedString(
      input.moduleId,
      VARCHAR_LIMITS.ID,
      'ID modul'
    );
    const repos = this.getRepos();
    const isAdmin = isAdminOrSuperAdmin(user);

    const mod = await repos.curriculum.getModuleById(moduleId);
    if (!mod) {
      throw domainHttpError(404, 'Modul tidak ditemukan.');
    }
    if (mod.status !== 'PUBLISHED' && !isAdmin) {
      throw domainHttpError(403, 'Modul ini belum dipublikasikan.');
    }

    const questions = await repos.challenges.getQuestionsByModuleId(moduleId, true);
    if (questions.length === 0) {
      throw domainHttpError(400, 'Bank soal untuk modul ini belum tersedia.');
    }

    const passingScore = mod.passingScore ?? 70;
    const studentAnswersMap =
      answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : {};

    return repos.runInTransaction('QUIZ_EVALUATION', async (txRepos) => {
      let correctCount = 0;
      const evaluationResults = [];

      for (const q of questions) {
        const rawAns = studentAnswersMap[q.id];
        const studentAns = typeof rawAns === 'string' ? rawAns : String(rawAns || '');
        if (studentAns.length > MAX_SUBMISSION_ANSWER_LENGTH) {
          throw domainHttpError(
            400,
            `Jawaban kuis terlalu panjang (maksimal ${MAX_SUBMISSION_ANSWER_LENGTH} karakter).`
          );
        }
        const ansDoc = await txRepos.challenges.getChallengeAnswerForEvaluation(q.id);
        if (!ansDoc) {
          evaluationResults.push({
            challengeId: q.id,
            title: q.title,
            studentAnswer: studentAns,
            isCorrect: false,
            feedback: 'Konfigurasi kunci jawaban belum lengkap.',
          });
          continue;
        }

        const evalRes = evaluateChallenge(q.type, studentAns, ansDoc, q.points);
        const isCorrect = evalRes.status === 'ACCEPTED';
        if (isCorrect) correctCount++;

        await txRepos.challenges.recordSubmission({
          userId,
          challengeId: q.id,
          answer: studentAns,
          status: evalRes.status,
          score: evalRes.score,
          feedback: evalRes.feedback,
        });

        evaluationResults.push({
          challengeId: q.id,
          title: q.title,
          studentAnswer: studentAns,
          isCorrect,
          feedback: evalRes.feedback,
          explanation: ansDoc.explanation,
        });
      }

      const scorePercentage = Math.round((correctCount / questions.length) * 100);
      const passed = scorePercentage >= passingScore;

      const priorAttempts = await txRepos.challenges.getQuizAttemptsByUserId(userId);
      const wasAlreadyPassed = priorAttempts.some((a) => a.moduleId === mod.id && a.passed);

      const attempt = await txRepos.challenges.recordQuizAttempt({
        userId,
        moduleId: mod.id,
        totalQuestions: questions.length,
        correctAnswersCount: correctCount,
        scorePercentage,
        passed,
        answers: evaluationResults,
      });

      let moduleBonusCoins = 0;
      if (passed && !wasAlreadyPassed) {
        const rewardConfig = await txRepos.companion.getRewardConfig();
        const bonusAmount = rewardConfig.moduleCompletionBonus ?? 25;
        if (bonusAmount > 0) {
          const awardRes = await txRepos.companion.awardCoins(
            userId,
            bonusAmount,
            'EARN_MODULE',
            mod.id,
            'module',
            `Bonus kelulusan pertama ${mod.title}`,
            `reward:module:${mod.id}:${userId}`
          );
          if (awardRes.success) {
            moduleBonusCoins = bonusAmount;
          }
        }
      }

      const newlyUnlockedBadges: string[] = [];
      if (passed) {
        if (mod.id === 'mod-2') {
          if (await txRepos.progress.unlockBadge(userId, 'VARIABLE_MASTER')) {
            newlyUnlockedBadges.push('Penguasa Variabel');
          }
        } else if (mod.id === 'mod-4' || mod.id === 'mod-5') {
          if (await txRepos.progress.unlockBadge(userId, 'LOGIC_WIZARD')) {
            newlyUnlockedBadges.push('Ahli Logika & Percabangan');
          }
        } else if (mod.id === 'mod-6') {
          if (await txRepos.progress.unlockBadge(userId, 'LOOP_CHAMPION')) {
            newlyUnlockedBadges.push('Penakluk Perulangan');
          }
        } else if (mod.id === 'mod-7') {
          if (await txRepos.progress.unlockBadge(userId, 'FUNCTION_ARCHITECT')) {
            newlyUnlockedBadges.push('Master Fungsi');
          }
        } else if (mod.id === 'mod-9') {
          if (await txRepos.progress.unlockBadge(userId, 'DOM_TAMER')) {
            newlyUnlockedBadges.push('Penakluk DOM & Web');
          }
        } else if (mod.id === 'mod-10') {
          if (await txRepos.progress.unlockBadge(userId, 'CAPSTONE_HERO')) {
            newlyUnlockedBadges.push('Kelulusan Proyek Akhir');
          }
        } else if (mod.id === 'mod-html-5' || mod.id === 'mod-html-10') {
          if (await txRepos.progress.unlockBadge(userId, 'HTML_SEMANTICS_HERO')) {
            newlyUnlockedBadges.push('Arsitek Web HTML5');
          }
        } else if (mod.id === 'mod-css-6' || mod.id === 'mod-css-7') {
          if (await txRepos.progress.unlockBadge(userId, 'CSS_FLEXBOX_GRID_MASTER')) {
            newlyUnlockedBadges.push('Master Tata Letak Modern');
          }
        } else if (mod.id === 'mod-css-8' || mod.id === 'mod-css-10') {
          if (await txRepos.progress.unlockBadge(userId, 'RESPONSIVE_DESIGNER')) {
            newlyUnlockedBadges.push('Arsitek Web Responsif');
          }
        }
      }

      const allSubs = await txRepos.challenges.getSubmissionsByUserId(userId);
      const bestScoreByChallenge = new Map<string, number>();
      for (const s of allSubs) {
        if (s.status !== 'ACCEPTED') continue;
        const prev = bestScoreByChallenge.get(s.challengeId) ?? 0;
        if (s.score > prev) {
          bestScoreByChallenge.set(s.challengeId, s.score);
        } else if (!bestScoreByChallenge.has(s.challengeId)) {
          bestScoreByChallenge.set(s.challengeId, s.score);
        }
      }
      let totalPoints = 0;
      for (const score of bestScoreByChallenge.values()) {
        totalPoints += score;
      }
      if (totalPoints >= 100) {
        if (await txRepos.progress.unlockBadge(userId, 'XP_CENTURION')) {
          newlyUnlockedBadges.push('Centurion Kode (100+ XP)');
        }
      }

      const currentWallet = await txRepos.companion.getOrCreateCoinWallet(userId);

      return {
        attempt,
        passed,
        passingScore,
        scorePercentage,
        correctCount,
        totalCount: questions.length,
        results: evaluationResults,
        newlyUnlockedBadges,
        moduleBonusCoins,
        coinsAwarded:
          moduleBonusCoins > 0
            ? {
                amount: moduleBonusCoins,
                newBalance: currentWallet.balance,
              }
            : undefined,
        wallet: currentWallet,
      };
    });
  }

  getPlaygroundChallenges() {
    return PLAYGROUND_CHALLENGES;
  }

  getHtmlCssPlaygroundData() {
    return {
      challenges: HTML_CSS_PRACTICE_CHALLENGES,
      examples: HTML_CSS_PRESET_EXAMPLES,
    };
  }

  async evaluatePlayground(input: {
    userId?: string;
    challengeId?: unknown;
    code?: unknown;
    clientVerification?: unknown;
  }) {
    const { userId, challengeId, code, clientVerification } = input;
    if (!challengeId || typeof challengeId !== 'string') {
      throw domainHttpError(400, 'ID latihan (challengeId) wajib disertakan.');
    }
    const cleanChallengeId = assertNonEmptyTrimmedString(
      challengeId,
      VARCHAR_LIMITS.PLAYGROUND_CHALLENGE_ID,
      'ID latihan (challengeId)'
    );

    const challenge = PLAYGROUND_CHALLENGES.find((c) => c.id === cleanChallengeId);
    if (!challenge) {
      throw domainHttpError(404, 'Tantangan latihan tidak ditemukan.');
    }

    let sanitizedClientVerification: PlaygroundClientVerification | undefined;
    if (
      clientVerification &&
      typeof clientVerification === 'object' &&
      !Array.isArray(clientVerification)
    ) {
      const rawCv = clientVerification as Record<string, unknown>;
      sanitizedClientVerification = {
        allPassed: Boolean(rawCv.allPassed),
        status:
          rawCv.status === 'SUCCESS' || rawCv.status === 'ERROR' || rawCv.status === 'TIMEOUT'
            ? rawCv.status
            : undefined,
        errorName: typeof rawCv.errorName === 'string' ? rawCv.errorName.slice(0, 80) : undefined,
        errorMessage:
          typeof rawCv.errorMessage === 'string' ? rawCv.errorMessage.slice(0, 400) : undefined,
        consoleOutputs: Array.isArray(rawCv.consoleOutputs)
          ? rawCv.consoleOutputs.slice(0, 50).map((o) => String(o).slice(0, 300))
          : undefined,
        testResults: Array.isArray(rawCv.testResults)
          ? rawCv.testResults.slice(0, 20).map((item) => {
              const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
              return {
                description: typeof r.description === 'string' ? r.description.slice(0, 200) : '',
                passed: Boolean(r.passed),
                actual: typeof r.actual === 'string' ? r.actual.slice(0, 300) : undefined,
                error: typeof r.error === 'string' ? r.error.slice(0, 300) : undefined,
              };
            })
          : undefined,
      };
    }

    const evaluation = evaluatePlaygroundCode(
      cleanChallengeId,
      typeof code === 'string' ? code : String(code || ''),
      sanitizedClientVerification
    );
    const repos = this.getRepos();

    let coinsAwarded = 0;
    let isFirstTime = false;
    let currentWallet = userId ? await repos.companion.getOrCreateCoinWallet(userId) : null;

    if (evaluation.status === 'ACCEPTED' && userId) {
      const outcome = await repos.runInTransaction('COIN_AWARD_IDEMPOTENT', async (txRepos) => {
        const alreadyCompleted = await txRepos.progress.isPlaygroundChallengeCompleted(
          userId,
          challenge.id
        );

        let awarded = 0;
        let firstTime = false;
        let latestWallet = await txRepos.companion.getOrCreateCoinWallet(userId);

        if (!alreadyCompleted) {
          firstTime = true;
          const rewardAmount = challenge.coinReward ?? 15;
          if (rewardAmount > 0) {
            const awardRes = await txRepos.companion.awardCoins(
              userId,
              rewardAmount,
              'EARN_PLAYGROUND',
              challenge.id,
              'playground',
              `Hadiah latihan coding: ${challenge.title}`,
              `reward:playground:${challenge.id}:${userId}`
            );
            if (awardRes.success) {
              awarded = rewardAmount;
              latestWallet = awardRes.wallet;
            }
          }
        }

        await txRepos.progress.recordPlaygroundCompletion(
          userId,
          challenge.id,
          String(code || '')
        );

        return { awarded, firstTime, latestWallet };
      });

      coinsAwarded = outcome.awarded;
      isFirstTime = outcome.firstTime;
      currentWallet = outcome.latestWallet;
    }

    return {
      evaluation,
      coinsAwarded,
      isFirstTime,
      wallet: currentWallet,
    };
  }

  async evaluateHtmlCssPlayground(input: {
    userId?: string;
    challengeId?: unknown;
    htmlCode?: unknown;
    cssCode?: unknown;
  }) {
    const { userId, challengeId, htmlCode, cssCode } = input;
    if (!challengeId || typeof challengeId !== 'string') {
      throw domainHttpError(400, 'ID tantangan (challengeId) wajib disertakan.');
    }
    const cleanChallengeId = assertNonEmptyTrimmedString(
      challengeId,
      VARCHAR_LIMITS.PLAYGROUND_CHALLENGE_ID,
      'ID tantangan (challengeId)'
    );

    const challenge = HTML_CSS_PRACTICE_CHALLENGES.find((c) => c.id === cleanChallengeId);
    if (!challenge) {
      throw domainHttpError(404, 'Tantangan latihan HTML/CSS tidak ditemukan.');
    }

    const evaluation = evaluateHtmlCssChallenge(
      challengeId,
      String(htmlCode || ''),
      String(cssCode || '')
    );
    const repos = this.getRepos();

    let coinsAwarded = 0;
    let isFirstTime = false;
    let currentWallet = userId ? await repos.companion.getOrCreateCoinWallet(userId) : null;

    if (evaluation.status === 'ACCEPTED' && userId) {
      const outcome = await repos.runInTransaction('COIN_AWARD_IDEMPOTENT', async (txRepos) => {
        const alreadyCompleted = await txRepos.progress.isPlaygroundChallengeCompleted(
          userId,
          challenge.id
        );

        let awarded = 0;
        let firstTime = false;
        let latestWallet = await txRepos.companion.getOrCreateCoinWallet(userId);

        if (!alreadyCompleted) {
          firstTime = true;
          const rewardAmount = challenge.coinReward ?? 20;
          if (rewardAmount > 0) {
            const awardRes = await txRepos.companion.awardCoins(
              userId,
              rewardAmount,
              'EARN_PLAYGROUND',
              challenge.id,
              'playground',
              `Hadiah latihan HTML/CSS: ${challenge.title}`,
              `reward:htmlcss-playground:${challenge.id}:${userId}`
            );
            if (awardRes.success) {
              awarded = rewardAmount;
              latestWallet = awardRes.wallet;
            }
          }
        }

        await txRepos.progress.recordPlaygroundCompletion(
          userId,
          challenge.id,
          JSON.stringify({ html: htmlCode, css: cssCode })
        );

        return { awarded, firstTime, latestWallet };
      });

      coinsAwarded = outcome.awarded;
      isFirstTime = outcome.firstTime;
      currentWallet = outcome.latestWallet;
    }

    return {
      evaluation,
      coinsAwarded,
      isFirstTime,
      wallet: currentWallet,
    };
  }

  async getPlaygroundProgress(userId?: string) {
    if (!userId) {
      return { completedChallengeIds: [] as string[] };
    }
    const progressList = await this.getRepos().progress.getPlaygroundProgress(userId);
    return {
      completedChallengeIds: progressList.map((p) => p.challengeId),
      progressList,
    };
  }

  async savePlaygroundDraft(userId: string, key: unknown, code: unknown) {
    if (!key || typeof key !== 'string') {
      throw domainHttpError(400, 'Draft key wajib diisi.');
    }
    const cleanKey = assertNonEmptyTrimmedString(
      key,
      VARCHAR_LIMITS.PLAYGROUND_DRAFT_KEY,
      'Draft key'
    );
    const codeStr = typeof code === 'string' ? code : String(code || '');
    if (codeStr.length > MAX_PLAYGROUND_DRAFT_LENGTH) {
      throw domainHttpError(
        400,
        `Ukuran draf kode melebihi batas maksimum (${MAX_PLAYGROUND_DRAFT_LENGTH} karakter).`
      );
    }
    return this.getRepos().progress.savePlaygroundDraft(userId, cleanKey, codeStr);
  }

  async getPlaygroundDraft(userId: string, key: string) {
    const cleanKey = assertNonEmptyTrimmedString(
      key,
      VARCHAR_LIMITS.PLAYGROUND_DRAFT_KEY,
      'Draft key'
    );
    const draft = await this.getRepos().progress.getPlaygroundDraft(userId, cleanKey);
    return draft || null;
  }
}
