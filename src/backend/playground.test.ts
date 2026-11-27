import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePlaygroundCode,
  getFriendlyErrorTip,
} from './playground-evaluator';

test('getFriendlyErrorTip provides helpful Indonesian explanations', () => {
  const tip1 = getFriendlyErrorTip('ReferenceError', 'x is not defined');
  assert.ok(tip1.includes('belum dideklarasikan') || tip1.includes('salah ketik'));

  const tip2 = getFriendlyErrorTip('SyntaxError', 'Unexpected token {');
  assert.ok(tip2.includes('simbol sintaks') || tip2.includes('belum tertutup'));

  const tip3 = getFriendlyErrorTip('TypeError', 'foo is not a function');
  assert.ok(tip3.includes('bukan fungsi'));

  const tip4 = getFriendlyErrorTip('TimeoutError', 'timed out');
  assert.ok(tip4.includes('loop tanpa henti') || tip4.includes('Batas waktu'));
});

test('evaluatePlaygroundCode rejects empty code and huge code', () => {
  const emptyRes = evaluatePlaygroundCode('pg-ch-2', '   ');
  assert.equal(emptyRes.status, 'INCORRECT');
  assert.equal(emptyRes.allPassed, false);

  const hugeCode = 'let a = 1;\n'.repeat(3000);
  const hugeRes = evaluatePlaygroundCode('pg-ch-2', hugeCode);
  assert.equal(hugeRes.status, 'ERROR');
  assert.equal(hugeRes.errorDetail?.name, 'CodeLengthError');
});

test('evaluatePlaygroundCode successfully evaluates pg-ch-1 (Cetak Salam)', () => {
  const code = `
    const nama = "Budi";
    console.log(\`Halo, nama saya \${nama}! Selamat belajar JavaScript!\`);
  `;
  const res = evaluatePlaygroundCode('pg-ch-1', code);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.allPassed, true);
  assert.equal(res.score, 10);
});

test('evaluatePlaygroundCode successfully evaluates pg-ch-2 (Luas Persegi Panjang)', () => {
  const code = `
    function hitungLuas(panjang, lebar) {
      return panjang * lebar;
    }
  `;
  const res = evaluatePlaygroundCode('pg-ch-2', code);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.allPassed, true);
  assert.equal(res.score, 15);
  assert.equal(res.testResults.length, 3);
  assert.ok(res.testResults.every((t) => t.passed));
});

test('evaluatePlaygroundCode rejects incorrect logic for pg-ch-2', () => {
  const wrongCode = `
    function hitungLuas(panjang, lebar) {
      return panjang + lebar; // Salah, harusnya kali
    }
  `;
  const res = evaluatePlaygroundCode('pg-ch-2', wrongCode);
  assert.equal(res.status, 'INCORRECT');
  assert.equal(res.allPassed, false);
});

test('evaluatePlaygroundCode catches SyntaxError gracefully', () => {
  const brokenCode = `
    function hitungLuas(panjang, lebar {
      return panjang * lebar;
  `;
  const res = evaluatePlaygroundCode('pg-ch-2', brokenCode);
  assert.equal(res.status, 'ERROR');
  assert.ok(res.errorDetail?.friendlyTip);
});

test('evaluatePlaygroundCode handles infinite loop without hanging the process', () => {
  const infiniteLoopCode = `
    function hitungLuas(panjang, lebar) {
      while (true) {}
      return panjang * lebar;
    }
    hitungLuas(5, 4);
  `;
  const res = evaluatePlaygroundCode('pg-ch-2', infiniteLoopCode);
  assert.ok(res.status === 'TIMEOUT' || res.status === 'ERROR');
  assert.ok(res.feedback.includes('Batas waktu') || res.feedback.includes('Timeout'));
});

test('evaluatePlaygroundCode tests pg-ch-3 (Ganjil Genap)', () => {
  const code = `
    function cekGanjilGenap(angka) {
      return angka % 2 === 0 ? "Genap" : "Ganjil";
    }
  `;
  const res = evaluatePlaygroundCode('pg-ch-3', code);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.allPassed, true);
});
