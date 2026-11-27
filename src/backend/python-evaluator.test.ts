import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePythonCode,
  getPythonFriendlyErrorTip,
  evaluatePythonChallengeSubmission,
} from './python-evaluator';

test('analyzePythonCode: detects clean Python code with no issues', () => {
  const cleanCode = `
# Program sapaan ramah
def sapa(nama):
    pesan = f"Halo, {nama}!"
    return pesan

print(sapa("Capybara"))
`;
  const result = analyzePythonCode(cleanCode);
  assert.equal(result.isValid, true);
  assert.equal(result.issues.length, 0);
  assert.ok(result.friendlyTip?.includes('rapi'));
});

test('analyzePythonCode: flags JavaScript style comments and declarations', () => {
  const jsMixedCode = `
// Ini komentar salah
let nama = "Budi"
const umur = 18
`;
  const result = analyzePythonCode(jsMixedCode);
  assert.equal(result.isValid, false);
  assert.ok(result.issues.some((i) => i.message.includes('//')));
  assert.ok(result.issues.some((i) => i.message.includes('let/const/var')));
});

test('analyzePythonCode: catches missing colon in compound statements', () => {
  const missingColonCode = `
if usia >= 17
    print("Boleh ikut")
`;
  const result = analyzePythonCode(missingColonCode);
  assert.equal(result.isValid, false);
  assert.ok(result.issues.some((i) => i.type === 'syntax' && i.message.includes('Titik dua')));
});

test('analyzePythonCode: catches boolean true/false and null slips', () => {
  const slipCode = `
aktif = true
data = null
if aktif == true:
    pass
`;
  const result = analyzePythonCode(slipCode);
  assert.equal(result.isValid, false);
  assert.ok(result.issues.some((i) => i.message.includes('true')));
  assert.ok(result.issues.some((i) => i.message.includes('null')));
});

test('analyzePythonCode: catches JS logical operators && and ||', () => {
  const logicSlip = `
if a > 0 && b > 0:
    print("Keduanya positif")
`;
  const result = analyzePythonCode(logicSlip);
  assert.equal(result.isValid, false);
  assert.ok(result.issues.some((i) => i.suggestion.includes('and')));
});

test('getPythonFriendlyErrorTip: returns accurate Indonesian guidance for common errors', () => {
  const indentTip = getPythonFriendlyErrorTip('IndentationError', 'expected an indented block');
  assert.ok(indentTip.includes('indentasi'));

  const syntaxTip = getPythonFriendlyErrorTip('SyntaxError', 'expected :');
  assert.ok(syntaxTip.includes('titik dua (:)'));

  const typeTip = getPythonFriendlyErrorTip('TypeError', 'can only concatenate str (not "int") to str');
  assert.ok(typeTip.includes('str()'));

  const zeroDivTip = getPythonFriendlyErrorTip('ZeroDivisionError');
  assert.ok(zeroDivTip.includes('nol (0)'));
});

test('evaluatePythonChallengeSubmission: validates Module 1 program print() correctly', () => {
  const validM1 = `
# Program pertama di CodePath
print("Halo, Capybara!")
`;
  const res1 = evaluatePythonChallengeSubmission('py-ch-1', validM1, ['Halo, Capybara!']);
  assert.equal(res1.status, 'ACCEPTED');
  assert.equal(res1.score, 10);

  const invalidM1 = `x = 5`;
  const res2 = evaluatePythonChallengeSubmission('py-ch-1', invalidM1, []);
  assert.equal(res2.status, 'INCORRECT');
});

test('evaluatePythonChallengeSubmission: validates Module 8 function definition and return', () => {
  const validM8 = `
def hitung_luas(panjang, lebar):
    return panjang * lebar

print(hitung_luas(5, 10))
`;
  const res = evaluatePythonChallengeSubmission('py-ch-8', validM8, ['50']);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.score, 10);
});

test('evaluatePythonChallengeSubmission: validates Module 10 final project calculator or game', () => {
  const calcProject = `
def kalkulator(a, b, op):
    if op == '+':
        return a + b
    elif op == '-':
        return a - b
    elif op == '*':
        return a * b
    elif op == '/':
        return a / b if b != 0 else "Error: Dibagi nol"

print(kalkulator(10, 5, '+'))
`;
  const res = evaluatePythonChallengeSubmission('py-ch-10', calcProject, ['15']);
  assert.equal(res.status, 'ACCEPTED');
  assert.equal(res.score, 25);
  assert.ok(res.feedback.includes('SELAMAT'));
});
