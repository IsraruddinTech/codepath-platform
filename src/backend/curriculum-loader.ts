import { DatabaseSchema, LessonBlock, Challenge, ChallengeOption, ChallengeAnswer } from './types';
import {
  HTML_PATH_ID,
  HTML_LEARNING_PATH,
  HTML_MODULES,
  HTML_LESSONS,
  HTML_LESSON_BLOCKS,
  HTML_CHALLENGES,
  HTML_QUESTIONS,
} from './html-curriculum';
import {
  CSS_PATH_ID,
  CSS_LEARNING_PATH,
  CSS_MODULES,
  CSS_LESSONS,
  CSS_LESSON_BLOCKS,
  CSS_CHALLENGES,
  CSS_QUESTIONS,
} from './css-curriculum';
import {
  PYTHON_PATH_ID,
  PYTHON_LEARNING_PATH,
  PYTHON_MODULES,
  PYTHON_LESSONS,
  PYTHON_LESSON_BLOCKS,
  PYTHON_CHALLENGES,
  PYTHON_QUESTIONS,
} from './python-curriculum';

export function ensureCurriculumPresent(data: DatabaseSchema): boolean {
  let changed = false;

  data.learningPaths = data.learningPaths || [];
  data.modules = data.modules || [];
  data.lessons = data.lessons || [];
  data.lessonBlocks = data.lessonBlocks || [];
  data.challenges = data.challenges || [];
  data.challengeOptions = data.challengeOptions || [];
  data.challengeAnswers = data.challengeAnswers || [];

  const now = new Date().toISOString();

  // 0. Remove any inactive SQL / Relational DB tracks from catalog
  const originalPathCount = data.learningPaths.length;
  data.learningPaths = data.learningPaths.filter((p) => {
    const slug = (p.slug || '').toLowerCase();
    const title = (p.title || '').toLowerCase();
    return !slug.includes('sql') && !title.includes('sql') && !title.includes('relational');
  });
  if (data.learningPaths.length !== originalPathCount) {
    changed = true;
  }

  // 1. Ensure HTML Fundamentals Path
  const hasHtml = data.learningPaths.some((p) => p.id === HTML_PATH_ID || p.slug === 'html-fundamentals');
  if (!hasHtml) {
    data.learningPaths.push(HTML_LEARNING_PATH);
    changed = true;
  }

  // 2. Ensure Modern CSS Path
  const hasCss = data.learningPaths.some((p) => p.id === CSS_PATH_ID || p.slug === 'modern-css');
  if (!hasCss) {
    data.learningPaths.push(CSS_LEARNING_PATH);
    changed = true;
  }

  // 3. Ensure Python Dasar Path
  const hasPython = data.learningPaths.some((p) => p.id === PYTHON_PATH_ID || p.slug === 'python-dasar');
  if (!hasPython) {
    data.learningPaths.push(PYTHON_LEARNING_PATH);
    changed = true;
  }

  // 4. Ensure HTML Modules
  for (const m of HTML_MODULES) {
    if (!data.modules.some((existing) => existing.id === m.id)) {
      data.modules.push(m);
      changed = true;
    }
  }

  // 5. Ensure CSS Modules
  for (const m of CSS_MODULES) {
    if (!data.modules.some((existing) => existing.id === m.id)) {
      data.modules.push(m);
      changed = true;
    }
  }

  // 6. Ensure Python Modules
  for (const m of PYTHON_MODULES) {
    if (!data.modules.some((existing) => existing.id === m.id)) {
      data.modules.push(m);
      changed = true;
    }
  }

  // 7. Ensure HTML Lessons
  for (const l of HTML_LESSONS) {
    if (!data.lessons.some((existing) => existing.id === l.id)) {
      data.lessons.push(l);
      changed = true;
    }
  }

  // 8. Ensure CSS Lessons
  for (const l of CSS_LESSONS) {
    if (!data.lessons.some((existing) => existing.id === l.id)) {
      data.lessons.push(l);
      changed = true;
    }
  }

  // 9. Ensure Python Lessons
  for (const l of PYTHON_LESSONS) {
    if (!data.lessons.some((existing) => existing.id === l.id)) {
      data.lessons.push(l);
      changed = true;
    }
  }

  // 10. Ensure HTML Lesson Blocks
  for (const [lessonId, blocks] of Object.entries(HTML_LESSON_BLOCKS)) {
    const existingBlocks = data.lessonBlocks.filter((b) => b.lessonId === lessonId);
    if (existingBlocks.length === 0) {
      blocks.forEach((b, idx) => {
        data.lessonBlocks.push({
          id: `blk-${lessonId}-${idx + 1}`,
          lessonId,
          type: b.type,
          content: b.content,
          orderIndex: b.orderIndex || idx + 1,
          createdAt: now,
          updatedAt: now,
        });
      });
      changed = true;
    }
  }

  // 11. Ensure CSS Lesson Blocks
  for (const [lessonId, blocks] of Object.entries(CSS_LESSON_BLOCKS)) {
    const existingBlocks = data.lessonBlocks.filter((b) => b.lessonId === lessonId);
    if (existingBlocks.length === 0) {
      blocks.forEach((b, idx) => {
        data.lessonBlocks.push({
          id: `blk-${lessonId}-${idx + 1}`,
          lessonId,
          type: b.type,
          content: b.content,
          orderIndex: b.orderIndex || idx + 1,
          createdAt: now,
          updatedAt: now,
        });
      });
      changed = true;
    }
  }

  // 12. Ensure Python Lesson Blocks
  for (const [lessonId, blocks] of Object.entries(PYTHON_LESSON_BLOCKS)) {
    const existingBlocks = data.lessonBlocks.filter((b) => b.lessonId === lessonId);
    if (existingBlocks.length === 0) {
      blocks.forEach((b, idx) => {
        data.lessonBlocks.push({
          id: `blk-${lessonId}-${idx + 1}`,
          lessonId,
          type: b.type,
          content: b.content,
          orderIndex: b.orderIndex || idx + 1,
          createdAt: now,
          updatedAt: now,
        });
      });
      changed = true;
    }
  }

  // 13. Ensure HTML In-lesson Challenges
  for (const item of HTML_CHALLENGES) {
    const existingChallenge = data.challenges.find(
      (c) => c.lessonId === item.challenge.lessonId && c.title === item.challenge.title
    );
    if (!existingChallenge) {
      const challengeId = `ch-html-${item.challenge.lessonId}`;
      data.challenges.push({
        ...item.challenge,
        id: challengeId,
        createdAt: now,
        updatedAt: now,
      });

      item.options.forEach((optText, oIdx) => {
        data.challengeOptions.push({
          id: `opt-${challengeId}-${oIdx + 1}`,
          challengeId,
          optionText: optText,
          orderIndex: oIdx + 1,
        });
      });

      data.challengeAnswers.push({
        id: `ans-${challengeId}`,
        challengeId,
        correctAnswer: item.answer.correctAnswer,
        explanation: item.answer.explanation,
        evaluationConfig: item.answer.evaluationConfig,
        updatedAt: now,
      });

      changed = true;
    }
  }

  // 14. Ensure CSS In-lesson Challenges
  for (const item of CSS_CHALLENGES) {
    const existingChallenge = data.challenges.find(
      (c) => c.lessonId === item.challenge.lessonId && c.title === item.challenge.title
    );
    if (!existingChallenge) {
      const challengeId = `ch-css-${item.challenge.lessonId}`;
      data.challenges.push({
        ...item.challenge,
        id: challengeId,
        createdAt: now,
        updatedAt: now,
      });

      item.options.forEach((optText, oIdx) => {
        data.challengeOptions.push({
          id: `opt-${challengeId}-${oIdx + 1}`,
          challengeId,
          optionText: optText,
          orderIndex: oIdx + 1,
        });
      });

      data.challengeAnswers.push({
        id: `ans-${challengeId}`,
        challengeId,
        correctAnswer: item.answer.correctAnswer,
        explanation: item.answer.explanation,
        evaluationConfig: item.answer.evaluationConfig,
        updatedAt: now,
      });

      changed = true;
    }
  }

  // 15. Ensure Python In-lesson Challenges
  for (const item of PYTHON_CHALLENGES) {
    const existingChallenge = data.challenges.find(
      (c) => c.lessonId === item.challenge.lessonId && c.title === item.challenge.title
    );
    if (!existingChallenge) {
      const challengeId = `ch-py-${item.challenge.lessonId}`;
      data.challenges.push({
        ...item.challenge,
        id: challengeId,
        createdAt: now,
        updatedAt: now,
      });

      item.options.forEach((optText, oIdx) => {
        data.challengeOptions.push({
          id: `opt-${challengeId}-${oIdx + 1}`,
          challengeId,
          optionText: optText,
          orderIndex: oIdx + 1,
        });
      });

      data.challengeAnswers.push({
        id: `ans-${challengeId}`,
        challengeId,
        correctAnswer: item.answer.correctAnswer,
        explanation: item.answer.explanation,
        evaluationConfig: item.answer.evaluationConfig,
        updatedAt: now,
      });

      changed = true;
    }
  }

  // 16. Ensure HTML Module Quizzes (from HTML_QUESTIONS)
  for (const q of HTML_QUESTIONS) {
    if (!data.challenges.some((c) => c.id === q.id)) {
      data.challenges.push({
        id: q.id,
        moduleId: q.moduleId,
        lessonId: q.lessonId,
        title: q.title,
        instructions: q.prompt,
        type: q.type,
        difficulty: q.difficulty,
        points: q.points,
        orderIndex: q.orderIndex,
        published: true,
        createdAt: now,
        updatedAt: now,
      });

      q.options.forEach((opt, oIdx) => {
        data.challengeOptions.push({
          id: `opt-${q.id}-${oIdx + 1}`,
          challengeId: q.id,
          optionText: opt,
          orderIndex: oIdx + 1,
        });
      });

      data.challengeAnswers.push({
        id: `ans-${q.id}`,
        challengeId: q.id,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        evaluationConfig: q.evaluationConfig,
        updatedAt: now,
      });

      changed = true;
    }
  }

  // 17. Ensure CSS Module Quizzes (from CSS_QUESTIONS)
  for (const q of CSS_QUESTIONS) {
    if (!data.challenges.some((c) => c.id === q.id)) {
      data.challenges.push({
        id: q.id,
        moduleId: q.moduleId,
        lessonId: q.lessonId,
        title: q.title,
        instructions: q.prompt,
        type: q.type,
        difficulty: q.difficulty,
        points: q.points,
        orderIndex: q.orderIndex,
        published: true,
        createdAt: now,
        updatedAt: now,
      });

      q.options.forEach((opt, oIdx) => {
        data.challengeOptions.push({
          id: `opt-${q.id}-${oIdx + 1}`,
          challengeId: q.id,
          optionText: opt,
          orderIndex: oIdx + 1,
        });
      });

      data.challengeAnswers.push({
        id: `ans-${q.id}`,
        challengeId: q.id,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        evaluationConfig: q.evaluationConfig,
        updatedAt: now,
      });

      changed = true;
    }
  }

  // 18. Ensure Python Module Quizzes (from PYTHON_QUESTIONS)
  for (const q of PYTHON_QUESTIONS) {
    if (!data.challenges.some((c) => c.id === q.id)) {
      data.challenges.push({
        id: q.id,
        moduleId: q.moduleId,
        lessonId: q.lessonId,
        title: q.title,
        instructions: q.prompt,
        type: q.type,
        difficulty: q.difficulty,
        points: q.points,
        orderIndex: q.orderIndex,
        published: true,
        createdAt: now,
        updatedAt: now,
      });

      q.options.forEach((opt, oIdx) => {
        data.challengeOptions.push({
          id: `opt-${q.id}-${oIdx + 1}`,
          challengeId: q.id,
          optionText: opt,
          orderIndex: oIdx + 1,
        });
      });

      data.challengeAnswers.push({
        id: `ans-${q.id}`,
        challengeId: q.id,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        evaluationConfig: q.evaluationConfig,
        updatedAt: now,
      });

      changed = true;
    }
  }

  return changed;
}
