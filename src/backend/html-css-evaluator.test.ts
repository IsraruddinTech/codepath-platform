import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHtmlCssChallenge } from './html-css-evaluator';
import { HTML_MODULES, HTML_LESSONS, HTML_QUESTIONS } from './html-curriculum';
import { CSS_MODULES, CSS_LESSONS, CSS_QUESTIONS } from './css-curriculum';

test('HTML Challenge 1: semantic document structure passes with valid HTML', () => {
  const validHtml = `
    <header>
      <h1>Website Portofolio</h1>
      <nav><a href="#about">Tentang</a></nav>
    </header>
    <main>
      <p>Halo dunia!</p>
    </main>
    <footer>
      <p>&copy; 2026</p>
    </footer>
  `;
  const res = evaluateHtmlCssChallenge('ch-html-1', validHtml, '');
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.score, 100);
  assert.equal(res.checks.every((c) => c.passed), true);
});

test('HTML Challenge 1: rejects when <main> or <h1> is missing', () => {
  const incompleteHtml = `
    <header>
      <h2>Website Portofolio</h2>
      <nav><a href="#about">Tentang</a></nav>
    </header>
    <div>
      <p>Halo dunia!</p>
    </div>
    <footer>
      <p>&copy; 2026</p>
    </footer>
  `;
  const res = evaluateHtmlCssChallenge('ch-html-1', incompleteHtml, '');
  assert.equal(res.status, 'INCORRECT');
  assert.ok(res.checks.some((c) => !c.passed));
});

test('CSS Challenge 2: Flexbox alignment evaluation', () => {
  const validCss = `
    .card-container {
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .card {
      border-radius: 16px;
    }
  `;
  const res = evaluateHtmlCssChallenge('ch-css-2', '<div class="card-container"><div class="card"></div></div>', validCss);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.score, 100);
});

test('HTML Challenge 3: Accessible form requires paired label-input and required email', () => {
  const validHtml = `
    <form>
      <label for="userEmail">Email Anda:</label>
      <input type="email" id="userEmail" required />
      <button type="submit">Kirim</button>
    </form>
  `;
  const res = evaluateHtmlCssChallenge('ch-html-3', validHtml, '');
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.score, 100);
});

test('CSS Challenge 4: CSS Grid gallery validation', () => {
  const validCss = `
    .gallery-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 1.5rem;
    }
  `;
  const res = evaluateHtmlCssChallenge('ch-css-4', '', validCss);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.score, 100);
});

test('CSS Challenge 5: Custom properties and hover evaluation', () => {
  const validCss = `
    :root {
      --primary-color: #263B35;
      --accent: #78977A;
    }
    .btn-theme {
      background-color: var(--primary-color);
      transition: all 0.2s ease;
    }
    .btn-theme:hover {
      background-color: var(--accent);
    }
  `;
  const res = evaluateHtmlCssChallenge('ch-css-5', '', validCss);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.score, 100);
});

test('Curriculum integrity: HTML and CSS paths have 10 modules and lessons each', () => {
  assert.equal(HTML_MODULES.length, 10);
  assert.equal(HTML_LESSONS.length, 10);
  assert.equal(CSS_MODULES.length, 10);
  assert.equal(CSS_LESSONS.length, 10);

  // Ensure each module has questions in question bank
  HTML_MODULES.forEach((mod) => {
    const modQuestions = HTML_QUESTIONS.filter((q) => q.moduleId === mod.id);
    assert.ok(modQuestions.length >= 2, `Module ${mod.id} should have quiz questions`);
  });

  CSS_MODULES.forEach((mod) => {
    const modQuestions = CSS_QUESTIONS.filter((q) => q.moduleId === mod.id);
    assert.ok(modQuestions.length >= 2, `Module ${mod.id} should have quiz questions`);
  });
});
