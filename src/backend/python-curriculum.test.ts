import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PYTHON_PATH_ID,
  PYTHON_LEARNING_PATH,
  PYTHON_MODULES,
  PYTHON_LESSONS,
  PYTHON_LESSON_BLOCKS,
  PYTHON_CHALLENGES,
  PYTHON_QUESTIONS,
} from './python-curriculum';
import { db } from './db';

test('Python Curriculum: Learning path metadata is valid', () => {
  assert.equal(PYTHON_LEARNING_PATH.id, PYTHON_PATH_ID);
  assert.equal(PYTHON_LEARNING_PATH.slug, 'python-dasar');
  assert.equal(PYTHON_LEARNING_PATH.title, 'Python Dasar');
  assert.equal(PYTHON_LEARNING_PATH.language, 'Python');
  assert.equal(PYTHON_LEARNING_PATH.status, 'PUBLISHED');
});

test('Python Curriculum: Exactly 10 modules in correct order', () => {
  assert.equal(PYTHON_MODULES.length, 10);
  for (let i = 0; i < 10; i++) {
    const mod = PYTHON_MODULES[i];
    assert.equal(mod.orderIndex, i + 1);
    assert.equal(mod.learningPathId, PYTHON_PATH_ID);
    assert.ok(mod.title.includes(`Modul ${i + 1}`));
  }
});

test('Python Curriculum: Exactly 10 lessons with educational blocks', () => {
  assert.equal(PYTHON_LESSONS.length, 10);
  for (let i = 0; i < 10; i++) {
    const lesson = PYTHON_LESSONS[i];
    assert.equal(lesson.moduleId, `mod-py-${i + 1}`);
    assert.ok(lesson.objectives.length >= 3);
    assert.ok(lesson.estimatedMinutes >= 15);

    // Verify educational blocks exist
    const blocks = PYTHON_LESSON_BLOCKS[lesson.id];
    assert.ok(blocks && blocks.length >= 3, `Lesson ${lesson.id} must have content blocks`);
  }
});

test('Python Curriculum: In-lesson challenges defined for all 10 modules', () => {
  assert.equal(PYTHON_CHALLENGES.length, 10);
  PYTHON_CHALLENGES.forEach((item, idx) => {
    assert.equal(item.challenge.lessonId, `les-py-${idx + 1}`);
    assert.ok(item.answer.correctAnswer);
    assert.ok(item.answer.explanation);
  });
});

test('Python Curriculum: Comprehensive question bank with 8+ questions per module', () => {
  assert.ok(PYTHON_QUESTIONS.length >= 80, `Expected at least 80 questions, got ${PYTHON_QUESTIONS.length}`);

  for (let i = 1; i <= 10; i++) {
    const modQuestions = PYTHON_QUESTIONS.filter((q) => q.moduleId === `mod-py-${i}`);
    assert.ok(
      modQuestions.length >= 8,
      `Modul ${i} must have at least 8 quiz questions, found ${modQuestions.length}`
    );

    // Check varied question types
    modQuestions.forEach((q) => {
      assert.ok(q.prompt, `Question ${q.id} prompt cannot be empty`);
      assert.ok(q.correctAnswer, `Question ${q.id} must have correct answer`);
      assert.ok(q.explanation, `Question ${q.id} must have explanation`);
    });
  }
});

test('Database integration: Python track loaded into db.getLearningPaths()', () => {
  const paths = db.getLearningPaths();
  const pyPath = paths.find((p) => p.slug === 'python-dasar' || p.id === PYTHON_PATH_ID);
  assert.ok(pyPath, 'Python path must be accessible via database API');

  const modules = db.getModulesByPathId(PYTHON_PATH_ID);
  assert.equal(modules.length, 10, 'Database must return 10 Python modules');

  // Verify SQL track is absent
  const sqlPath = paths.find(
    (p) => (p.slug || '').toLowerCase().includes('sql') || (p.title || '').toLowerCase().includes('sql')
  );
  assert.equal(sqlPath, undefined, 'SQL track must NOT be present in learning paths');
});
