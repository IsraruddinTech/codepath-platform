import { ChallengeAnswer, ChallengeType, SubmissionStatus } from './types';

export interface EvaluationResult {
  status: SubmissionStatus;
  score: number;
  feedback: string;
  explanation?: string;
}

export function normalizeString(str: string, trim = true): string {
  if (typeof str !== 'string') return '';
  let res = str.replace(/\r\n/g, '\n');
  if (trim) {
    res = res.trim();
  }
  return res;
}

/**
 * Evaluates a student's answer against the protected challenge answer.
 * Handles MULTIPLE_CHOICE, TRUE_FALSE, PREDICT_OUTPUT, FILL_IN_BLANK, FIND_ERROR, CODING_CHALLENGE.
 */
export function evaluateChallenge(
  type: ChallengeType,
  studentAnswer: string,
  answerDoc: ChallengeAnswer,
  points: number
): EvaluationResult {
  if (!studentAnswer || typeof studentAnswer !== 'string' || studentAnswer.trim() === '') {
    return {
      status: 'INCORRECT',
      score: 0,
      feedback: 'Jawaban tidak boleh kosong. Silakan tulis atau pilih jawabanmu terlebih dahulu.',
    };
  }

  const normalizedStudent = normalizeString(studentAnswer);
  const normalizedCorrect = normalizeString(answerDoc.correctAnswer);
  const cfg = answerDoc.evaluationConfig || {};

  let isCorrect = false;

  if (type === 'MULTIPLE_CHOICE' || type === 'FIND_ERROR') {
    isCorrect = normalizedStudent === normalizedCorrect;
  } else if (type === 'TRUE_FALSE') {
    const cleanStudent = normalizedStudent.toLowerCase();
    const cleanCorrect = normalizedCorrect.toLowerCase();

    // Map true/false/benar/salah
    const mapBool = (s: string) => {
      if (s === 'benar' || s === 'true' || s === '1') return 'true';
      if (s === 'salah' || s === 'false' || s === '0') return 'false';
      return s;
    };

    isCorrect = mapBool(cleanStudent) === mapBool(cleanCorrect);
  } else if (type === 'PREDICT_OUTPUT') {
    // Tolerant comparison of string outputs (stripping outer quotes if provided)
    const stripQuotes = (s: string) => s.replace(/^["']|["']$/g, '').trim();

    if (cfg.caseSensitive === false) {
      isCorrect =
        stripQuotes(normalizedStudent).toLowerCase() ===
        stripQuotes(normalizedCorrect).toLowerCase();
    } else {
      isCorrect = stripQuotes(normalizedStudent) === stripQuotes(normalizedCorrect);
    }

    if (!isCorrect && cfg.acceptedAlternatives && Array.isArray(cfg.acceptedAlternatives)) {
      isCorrect = cfg.acceptedAlternatives.some(
        (alt) =>
          stripQuotes(normalizeString(alt)).toLowerCase() ===
          stripQuotes(normalizedStudent).toLowerCase()
      );
    }
  } else if (type === 'FILL_IN_BLANK' || type === 'CODING_CHALLENGE') {
    const stripSuperfluous = (s: string) =>
      s
        .replace(/\s+/g, ' ')
        .replace(/\s*;\s*$/, '')
        .trim();

    const cleanStudent = stripSuperfluous(normalizedStudent);
    const cleanCorrect = stripSuperfluous(normalizedCorrect);

    if (cleanStudent === cleanCorrect) {
      isCorrect = true;
    } else if (cfg.acceptedAlternatives && Array.isArray(cfg.acceptedAlternatives)) {
      isCorrect = cfg.acceptedAlternatives.some(
        (alt) => stripSuperfluous(normalizeString(alt)) === cleanStudent
      );
    }
  }

  if (isCorrect) {
    return {
      status: 'ACCEPTED',
      score: points,
      feedback: 'Hebat! Jawabanmu tepat sekali.',
      explanation: answerDoc.explanation,
    };
  }

  return {
    status: 'INCORRECT',
    score: 0,
    feedback: 'Jawabanmu masih belum tepat. Coba periksa kembali konsep atau petunjuk yang diberikan!',
    explanation: answerDoc.explanation,
  };
}

export function calculateProgressPercentage(completedCount: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  const pct = Math.round((completedCount / totalCount) * 100);
  return Math.min(100, Math.max(0, pct));
}
