import * as acorn from 'acorn';
import {
  PLAYGROUND_CHALLENGES,
  type PlaygroundChallengePublic,
} from '../lib/playground/playground-data';
import { getFriendlyErrorTip } from '../lib/playground/friendly-error-tip';

export { getFriendlyErrorTip };

export interface PlaygroundTestResult {
  description: string;
  passed: boolean;
  expected: string;
  actual?: string;
  error?: string;
}

export interface PlaygroundClientVerification {
  allPassed: boolean;
  status?: 'SUCCESS' | 'ERROR' | 'TIMEOUT';
  errorMessage?: string;
  errorName?: string;
  consoleOutputs?: string[];
  testResults?: Array<{
    description: string;
    passed: boolean;
    actual?: string;
    error?: string;
  }>;
}

export interface PlaygroundEvaluationResult {
  status: 'ACCEPTED' | 'INCORRECT' | 'ERROR' | 'TIMEOUT';
  score: number;
  allPassed: boolean;
  testResults: PlaygroundTestResult[];
  feedback: string;
  explanation?: string;
  errorDetail?: {
    name: string;
    message: string;
    friendlyTip: string;
  };
}

interface AstNode {
  type: string;
  [key: string]: unknown;
}

const MAX_CODE_LENGTH = 25_000;
const MAX_AST_NODES = 2_500;

const FORBIDDEN_IDENTIFIERS = new Set([
  'process',
  'require',
  'module',
  'exports',
  'global',
  'globalThis',
  'Buffer',
  'eval',
  'Function',
  'AsyncFunction',
  'GeneratorFunction',
  'Reflect',
  'Proxy',
  'WebAssembly',
  'importScripts',
  'child_process',
  'worker_threads',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'caches',
  'navigator',
  'self',
  'postMessage',
]);

const FORBIDDEN_PROPERTIES = new Set([
  '__proto__',
  'prototype',
  'constructor',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
  'mainModule',
]);

const FORBIDDEN_NODE_TYPES = new Set([
  'ImportDeclaration',
  'ImportExpression',
  'ExportNamedDeclaration',
  'ExportDefaultDeclaration',
  'ExportAllDeclaration',
  'WithStatement',
  'DebuggerStatement',
  'MetaProperty',
]);

function isAstNode(value: unknown): value is AstNode {
  return typeof value === 'object' && value !== null && typeof (value as AstNode).type === 'string';
}

function walkAst(
  root: AstNode | null | undefined,
  visitor: (node: AstNode, parent: AstNode | null) => boolean | void
): number {
  let visited = 0;
  function visit(node: AstNode | null | undefined, parent: AstNode | null) {
    if (!node || visited > MAX_AST_NODES) return;
    visited += 1;
    const stop = visitor(node, parent);
    if (stop === false) return;
    for (const key of Object.keys(node)) {
      if (key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (isAstNode(item)) visit(item, node);
        }
      } else if (isAstNode(child)) {
        visit(child, node);
      }
    }
  }
  visit(root, null);
  return visited;
}

function isAlwaysTruthyLiteral(node: AstNode | null | undefined): boolean {
  if (!node) return true;
  if (node.type === 'Literal') {
    return Boolean(node.value);
  }
  if (node.type === 'UnaryExpression' && node.operator === '!' && isAstNode(node.argument)) {
    if (node.argument.type === 'Literal') {
      return !Boolean(node.argument.value);
    }
  }
  return false;
}

function subtreeHasNodeType(root: AstNode | null | undefined, types: Set<string>): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (types.has(node.type)) {
      found = true;
      return false;
    }
  });
  return found;
}

function checkSecurityAndSafetyAst(ast: AstNode): {
  securityError?: string;
  infiniteLoopDetected?: boolean;
} {
  let securityError: string | undefined;
  let infiniteLoopDetected = false;

  const nodeCount = walkAst(ast, (node, parent) => {
    if (FORBIDDEN_NODE_TYPES.has(node.type)) {
      securityError = `Sintaks "${node.type}" dilarang demi keamanan sandbox.`;
      return false;
    }

    if (node.type === 'Identifier' && typeof node.name === 'string') {
      const isPropertyKey =
        parent?.type === 'MemberExpression' &&
        parent.property === node &&
        parent.computed === false;
      const isObjectKey =
        parent?.type === 'Property' &&
        parent.key === node &&
        parent.computed === false;

      if (!isPropertyKey && !isObjectKey && FORBIDDEN_IDENTIFIERS.has(node.name)) {
        securityError = `Penggunaan identifier "${node.name}" dilarang demi keamanan sandbox.`;
        return false;
      }
      if (isPropertyKey && FORBIDDEN_PROPERTIES.has(node.name)) {
        securityError = `Akses properti "${node.name}" dilarang demi keamanan sandbox.`;
        return false;
      }
    }

    if (
      node.type === 'MemberExpression' &&
      node.computed === true &&
      isAstNode(node.property) &&
      node.property.type === 'Literal' &&
      typeof node.property.value === 'string' &&
      (FORBIDDEN_PROPERTIES.has(node.property.value) ||
        FORBIDDEN_IDENTIFIERS.has(node.property.value))
    ) {
      securityError = `Akses properti "${node.property.value}" dilarang demi keamanan sandbox.`;
      return false;
    }

    if (
      node.type === 'Literal' &&
      typeof node.value === 'string' &&
      (node.value === 'child_process' ||
        node.value === 'node:child_process' ||
        node.value === 'node:vm' ||
        node.value === 'node:fs')
    ) {
      securityError = 'Referensi modul sistem dilarang demi keamanan sandbox.';
      return false;
    }

    if (node.type === 'WhileStatement' || node.type === 'DoWhileStatement') {
      const testNode = isAstNode(node.test) ? node.test : null;
      const bodyNode = isAstNode(node.body) ? node.body : null;
      if (
        isAlwaysTruthyLiteral(testNode) &&
        !subtreeHasNodeType(bodyNode, new Set(['BreakStatement', 'ReturnStatement', 'ThrowStatement']))
      ) {
        infiniteLoopDetected = true;
      }
    }

    if (node.type === 'ForStatement') {
      const testNode = isAstNode(node.test) ? node.test : null;
      const bodyNode = isAstNode(node.body) ? node.body : null;
      if (
        (node.test === null || isAlwaysTruthyLiteral(testNode)) &&
        !subtreeHasNodeType(bodyNode, new Set(['BreakStatement', 'ReturnStatement', 'ThrowStatement']))
      ) {
        infiniteLoopDetected = true;
      }
    }
  });

  if (nodeCount > MAX_AST_NODES) {
    return {
      securityError: 'Struktur kode terlalu kompleks untuk dievaluasi secara aman.',
    };
  }

  return { securityError, infiniteLoopDetected };
}

interface DeclaredFunction {
  name: string;
  params: string[];
  destructuredParamKeys: string[];
  body: AstNode;
  expressionArrow: boolean;
}

function extractParamInfo(param: AstNode): { name: string | null; keys: string[] } {
  if (param.type === 'Identifier' && typeof param.name === 'string') {
    return { name: param.name, keys: [] };
  }
  if (param.type === 'ObjectPattern' && Array.isArray(param.properties)) {
    const keys: string[] = [];
    for (const prop of param.properties as AstNode[]) {
      if (prop.type === 'Property' && isAstNode(prop.key) && prop.key.type === 'Identifier' && typeof prop.key.name === 'string') {
        keys.push(prop.key.name);
      }
    }
    return { name: '__destructured__', keys };
  }
  if (
    param.type === 'AssignmentPattern' &&
    isAstNode(param.left)
  ) {
    return extractParamInfo(param.left);
  }
  if (
    param.type === 'RestElement' &&
    isAstNode(param.argument) &&
    param.argument.type === 'Identifier' &&
    typeof param.argument.name === 'string'
  ) {
    return { name: param.argument.name, keys: [] };
  }
  return { name: null, keys: [] };
}

function findDeclaredFunction(ast: AstNode, fnName: string): DeclaredFunction | null {
  let found: DeclaredFunction | null = null;
  walkAst(ast, (node) => {
    if (
      node.type === 'FunctionDeclaration' &&
      isAstNode(node.id) &&
      node.id.type === 'Identifier' &&
      node.id.name === fnName &&
      isAstNode(node.body)
    ) {
      const rawParams = Array.isArray(node.params) ? (node.params as AstNode[]) : [];
      const infos = rawParams.map(extractParamInfo);
      found = {
        name: fnName,
        params: infos.map((i) => i.name).filter((p): p is string => p !== null),
        destructuredParamKeys: infos.flatMap((i) => i.keys),
        body: node.body,
        expressionArrow: false,
      };
      return false;
    }

    if (
      node.type === 'VariableDeclarator' &&
      isAstNode(node.id) &&
      node.id.type === 'Identifier' &&
      node.id.name === fnName &&
      isAstNode(node.init) &&
      (node.init.type === 'FunctionExpression' || node.init.type === 'ArrowFunctionExpression') &&
      isAstNode(node.init.body)
    ) {
      const rawParams = Array.isArray(node.init.params) ? (node.init.params as AstNode[]) : [];
      const infos = rawParams.map(extractParamInfo);
      found = {
        name: fnName,
        params: infos.map((i) => i.name).filter((p): p is string => p !== null),
        destructuredParamKeys: infos.flatMap((i) => i.keys),
        body: node.init.body,
        expressionArrow:
          node.init.type === 'ArrowFunctionExpression' && node.init.body.type !== 'BlockStatement',
      };
      return false;
    }
  });
  return found;
}

function collectLocalBindings(body: AstNode): Map<string, AstNode> {
  const bindings = new Map<string, AstNode>();
  walkAst(body, (node) => {
    if (
      node.type === 'VariableDeclarator' &&
      isAstNode(node.id) &&
      node.id.type === 'Identifier' &&
      typeof node.id.name === 'string' &&
      isAstNode(node.init)
    ) {
      bindings.set(node.id.name, node.init);
    }
    if (
      node.type === 'AssignmentExpression' &&
      node.operator === '=' &&
      isAstNode(node.left) &&
      node.left.type === 'Identifier' &&
      typeof node.left.name === 'string' &&
      isAstNode(node.right)
    ) {
      bindings.set(node.left.name, node.right);
    }
  });
  return bindings;
}

function collectReturnExpressions(fn: DeclaredFunction): AstNode[] {
  if (fn.expressionArrow) return [fn.body];
  const returns: AstNode[] = [];
  walkAst(fn.body, (node) => {
    if (node.type === 'ReturnStatement' && isAstNode(node.argument)) {
      returns.push(node.argument);
    }
    if (
      node !== fn.body &&
      (node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression')
    ) {
      return false;
    }
  });
  return returns;
}

function resolveSimpleExpression(
  expr: AstNode,
  bindings: Map<string, AstNode>,
  depth = 0
): AstNode {
  if (depth > 4) return expr;
  if (expr.type === 'Identifier' && typeof expr.name === 'string') {
    const bound = bindings.get(expr.name);
    if (bound) return resolveSimpleExpression(bound, bindings, depth + 1);
  }
  return expr;
}

function evaluateStaticString(
  node: AstNode,
  bindings: Map<string, AstNode>,
  depth = 0
): string | null {
  if (depth > 8) return null;
  const resolved = resolveSimpleExpression(node, bindings, depth);
  if (resolved.type === 'Literal' && (typeof resolved.value === 'string' || typeof resolved.value === 'number')) {
    return String(resolved.value);
  }
  if (resolved.type === 'TemplateLiteral') {
    const quasis = Array.isArray(resolved.quasis) ? (resolved.quasis as AstNode[]) : [];
    const expressions = Array.isArray(resolved.expressions)
      ? (resolved.expressions as AstNode[])
      : [];
    let out = '';
    for (let i = 0; i < quasis.length; i += 1) {
      const valueObj = quasis[i].value as { cooked?: string; raw?: string } | undefined;
      out += valueObj?.cooked ?? valueObj?.raw ?? '';
      if (i < expressions.length) {
        const part = evaluateStaticString(expressions[i], bindings, depth + 1);
        if (part === null) return null;
        out += part;
      }
    }
    return out;
  }
  if (
    resolved.type === 'BinaryExpression' &&
    resolved.operator === '+' &&
    isAstNode(resolved.left) &&
    isAstNode(resolved.right)
  ) {
    const left = evaluateStaticString(resolved.left, bindings, depth + 1);
    const right = evaluateStaticString(resolved.right, bindings, depth + 1);
    if (left !== null && right !== null) return left + right;
  }
  return null;
}

function evaluateNumericExpression(
  node: AstNode,
  env: Record<string, number>,
  bindings: Map<string, AstNode>,
  depth = 0
): number | null {
  if (depth > 10) return null;
  if (node.type === 'Literal' && typeof node.value === 'number') {
    return node.value;
  }
  if (node.type === 'Identifier' && typeof node.name === 'string') {
    if (Object.prototype.hasOwnProperty.call(env, node.name)) {
      return env[node.name];
    }
    const bound = bindings.get(node.name);
    if (bound) return evaluateNumericExpression(bound, env, bindings, depth + 1);
    return null;
  }
  if (node.type === 'UnaryExpression' && isAstNode(node.argument)) {
    const arg = evaluateNumericExpression(node.argument, env, bindings, depth + 1);
    if (arg === null) return null;
    if (node.operator === '-') return -arg;
    if (node.operator === '+') return +arg;
    return null;
  }
  if (node.type === 'BinaryExpression' && isAstNode(node.left) && isAstNode(node.right)) {
    const l = evaluateNumericExpression(node.left, env, bindings, depth + 1);
    const r = evaluateNumericExpression(node.right, env, bindings, depth + 1);
    if (l === null || r === null) return null;
    switch (node.operator) {
      case '+':
        return l + r;
      case '-':
        return l - r;
      case '*':
        return l * r;
      case '/':
        return r === 0 ? null : l / r;
      case '%':
        return r === 0 ? null : l % r;
      case '**':
        return l ** r;
      default:
        return null;
    }
  }
  return null;
}

function bodyUsesIdentifier(root: AstNode, name: string): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (node.type === 'Identifier' && node.name === name) {
      found = true;
      return false;
    }
  });
  return found;
}

function bodyHasPropertyAccessOrDestructure(root: AstNode, propName: string): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (
      node.type === 'MemberExpression' &&
      isAstNode(node.property) &&
      ((node.computed === false && node.property.type === 'Identifier' && node.property.name === propName) ||
        (node.computed === true && node.property.type === 'Literal' && node.property.value === propName))
    ) {
      found = true;
      return false;
    }
    if (
      node.type === 'Property' &&
      isAstNode(node.key) &&
      node.key.type === 'Identifier' &&
      node.key.name === propName
    ) {
      found = true;
      return false;
    }
  });
  return found;
}

function bodyHasMethodCall(root: AstNode, methodName: string): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (
      node.type === 'CallExpression' &&
      isAstNode(node.callee) &&
      node.callee.type === 'MemberExpression' &&
      isAstNode(node.callee.property) &&
      node.callee.property.type === 'Identifier' &&
      node.callee.property.name === methodName
    ) {
      found = true;
      return false;
    }
  });
  return found;
}

function bodyHasLoop(root: AstNode): boolean {
  return subtreeHasNodeType(
    root,
    new Set(['ForStatement', 'ForOfStatement', 'ForInStatement', 'WhileStatement', 'DoWhileStatement'])
  );
}

function bodyHasOperator(root: AstNode, operators: Set<string>): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (
      (node.type === 'BinaryExpression' ||
        node.type === 'AssignmentExpression' ||
        node.type === 'UpdateExpression') &&
      typeof node.operator === 'string' &&
      operators.has(node.operator)
    ) {
      found = true;
      return false;
    }
  });
  return found;
}

function bodyContainsNumericLiteral(root: AstNode, target: number): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (node.type === 'Literal' && node.value === target) {
      found = true;
      return false;
    }
  });
  return found;
}

function bodyContainsStringSubstring(root: AstNode, target: string): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (node.type === 'Literal' && typeof node.value === 'string' && node.value.includes(target)) {
      found = true;
      return false;
    }
    if (node.type === 'TemplateLiteral' && Array.isArray(node.quasis)) {
      const joined = (node.quasis as AstNode[])
        .map((q) => {
          const val = q.value as { cooked?: string; raw?: string } | undefined;
          return val?.cooked ?? val?.raw ?? '';
        })
        .join('');
      if (joined.includes(target)) {
        found = true;
        return false;
      }
    }
  });
  return found;
}

function bodyContainsExactString(root: AstNode, target: string): boolean {
  let found = false;
  walkAst(root, (node) => {
    if (node.type === 'Literal' && node.value === target) {
      found = true;
      return false;
    }
    if (node.type === 'TemplateLiteral' && Array.isArray(node.quasis) && node.quasis.length === 1) {
      const q = node.quasis[0] as AstNode;
      const val = q.value as { cooked?: string; raw?: string } | undefined;
      if ((val?.cooked ?? val?.raw) === target) {
        found = true;
        return false;
      }
    }
  });
  return found;
}

interface AstChallengeVerification {
  passed: boolean;
  reason?: string;
  perTestActuals?: Map<number, { passed: boolean; actual: string }>;
}

function verifyChallengeAst(
  challenge: PlaygroundChallengePublic,
  ast: AstNode
): AstChallengeVerification {
  const topBindings = collectLocalBindings(ast);
  const consoleOutputs: string[] = [];

  walkAst(ast, (node) => {
    if (
      node.type === 'CallExpression' &&
      isAstNode(node.callee) &&
      node.callee.type === 'MemberExpression' &&
      isAstNode(node.callee.object) &&
      node.callee.object.type === 'Identifier' &&
      node.callee.object.name === 'console' &&
      isAstNode(node.callee.property) &&
      node.callee.property.type === 'Identifier' &&
      node.callee.property.name === 'log' &&
      Array.isArray(node.arguments)
    ) {
      const renderedArgs = (node.arguments as AstNode[]).map((arg) => {
        const str = evaluateStaticString(arg, topBindings);
        if (str !== null) return str;
        if (arg.type === 'Literal') return String(arg.value);
        return '[ekspresi]';
      });
      consoleOutputs.push(renderedArgs.join(' '));
    }
  });

  switch (challenge.id) {
    case 'pg-ch-1': {
      const greetingRegex = /Halo,\s*nama saya\s+.+!\s*Selamat belajar JavaScript!/i;
      const matchedLine = consoleOutputs.find((line) => greetingRegex.test(line));
      const matched = Boolean(matchedLine);
      const map = new Map<number, { passed: boolean; actual: string }>();
      map.set(0, {
        passed: matched,
        actual: matchedLine || consoleOutputs.join(' | ') || '(tidak ada output console.log)',
      });
      return {
        passed: matched,
        reason: matched
          ? undefined
          : 'Pastikan kamu mencetak kalimat dengan format: Halo, nama saya [nama]! Selamat belajar JavaScript!',
        perTestActuals: map,
      };
    }

    case 'pg-ch-2': {
      const fn = findDeclaredFunction(ast, 'hitungLuas');
      if (!fn || fn.params.length < 2) {
        return {
          passed: false,
          reason: 'Fungsi hitungLuas(panjang, lebar) dengan 2 parameter belum ditemukan.',
        };
      }
      const returns = collectReturnExpressions(fn);
      if (returns.length === 0) {
        return {
          passed: false,
          reason: 'Fungsi hitungLuas harus mengembalikan (return) hasil panjang * lebar.',
        };
      }
      const bindings = collectLocalBindings(fn.body);
      const [p0, p1] = fn.params;
      const samples = [
        { idx: 0, a: 5, b: 4, expected: 20 },
        { idx: 1, a: 10, b: 3, expected: 30 },
        { idx: 2, a: 7, b: 7, expected: 49 },
      ];
      const map = new Map<number, { passed: boolean; actual: string }>();
      let allPassed = true;
      for (const s of samples) {
        const val = evaluateNumericExpression(returns[0], { [p0]: s.a, [p1]: s.b }, bindings);
        const passed = val === s.expected;
        if (!passed) allPassed = false;
        map.set(s.idx, {
          passed,
          actual: val === null ? '(tidak dapat diverifikasi)' : String(val),
        });
      }
      return {
        passed: allPassed,
        reason: allPassed
          ? undefined
          : 'Rumus pada hitungLuas belum menghasilkan panjang * lebar.',
        perTestActuals: map,
      };
    }

    case 'pg-ch-3': {
      const fn = findDeclaredFunction(ast, 'cekGanjilGenap');
      if (!fn || fn.params.length < 1) {
        return {
          passed: false,
          reason: 'Fungsi cekGanjilGenap(angka) dengan 1 parameter belum ditemukan.',
        };
      }
      const returns = collectReturnExpressions(fn);
      const usesParam = bodyUsesIdentifier(fn.body, fn.params[0]);
      const hasParityOp =
        bodyHasOperator(fn.body, new Set(['%', '&'])) &&
        (bodyContainsNumericLiteral(fn.body, 2) || bodyContainsNumericLiteral(fn.body, 1));
      const hasBranching = subtreeHasNodeType(
        fn.body,
        new Set(['IfStatement', 'ConditionalExpression', 'SwitchStatement'])
      );
      const hasGenap = bodyContainsExactString(fn.body, 'Genap');
      const hasGanjil = bodyContainsExactString(fn.body, 'Ganjil');

      const passed =
        returns.length > 0 && usesParam && hasParityOp && hasBranching && hasGenap && hasGanjil;
      return {
        passed,
        reason: passed
          ? undefined
          : 'Pastikan cekGanjilGenap memeriksa angka % 2 === 0 dan mengembalikan "Genap" atau "Ganjil".',
      };
    }

    case 'pg-ch-4': {
      const fn = findDeclaredFunction(ast, 'jumlahkanHingga');
      if (!fn || fn.params.length < 1) {
        return {
          passed: false,
          reason: 'Fungsi jumlahkanHingga(n) dengan 1 parameter belum ditemukan.',
        };
      }
      const returns = collectReturnExpressions(fn);
      const usesParam = bodyUsesIdentifier(fn.body, fn.params[0]);
      const hasLoopAccumulation =
        bodyHasLoop(fn.body) && bodyHasOperator(fn.body, new Set(['+', '+=']));

      // Also support closed-form arithmetic series n * (n + 1) / 2
      let closedFormMatches = false;
      if (returns.length > 0 && !hasLoopAccumulation) {
        const bindings = collectLocalBindings(fn.body);
        const p0 = fn.params[0];
        const v3 = evaluateNumericExpression(returns[0], { [p0]: 3 }, bindings);
        const v5 = evaluateNumericExpression(returns[0], { [p0]: 5 }, bindings);
        const v10 = evaluateNumericExpression(returns[0], { [p0]: 10 }, bindings);
        closedFormMatches = v3 === 6 && v5 === 15 && v10 === 55;
      }

      const passed = returns.length > 0 && usesParam && (hasLoopAccumulation || closedFormMatches);
      return {
        passed,
        reason: passed
          ? undefined
          : 'Pastikan jumlahkanHingga menjumlahkan bilangan dari 1 sampai n menggunakan loop dan mengembalikan totalnya.',
      };
    }

    case 'pg-ch-5': {
      const fn = findDeclaredFunction(ast, 'celsiusKeFahrenheit');
      if (!fn || fn.params.length < 1) {
        return {
          passed: false,
          reason: 'Fungsi celsiusKeFahrenheit(celsius) dengan 1 parameter belum ditemukan.',
        };
      }
      const returns = collectReturnExpressions(fn);
      if (returns.length === 0) {
        return {
          passed: false,
          reason: 'Fungsi celsiusKeFahrenheit harus mengembalikan hasil konversi suhu.',
        };
      }
      const bindings = collectLocalBindings(fn.body);
      const p0 = fn.params[0];
      const samples = [
        { idx: 0, c: 0, expected: 32 },
        { idx: 1, c: 100, expected: 212 },
        { idx: 2, c: 25, expected: 77 },
      ];
      const map = new Map<number, { passed: boolean; actual: string }>();
      let allPassed = true;
      for (const s of samples) {
        const val = evaluateNumericExpression(returns[0], { [p0]: s.c }, bindings);
        const passed = val !== null && Math.abs(val - s.expected) < 1e-9;
        if (!passed) allPassed = false;
        map.set(s.idx, {
          passed,
          actual: val === null ? '(tidak dapat diverifikasi)' : String(val),
        });
      }
      return {
        passed: allPassed,
        reason: allPassed
          ? undefined
          : 'Rumus konversi belum menghasilkan (celsius * 9 / 5) + 32.',
        perTestActuals: map,
      };
    }

    case 'pg-ch-6': {
      const fn = findDeclaredFunction(ast, 'saringNilaiLulus');
      if (!fn || fn.params.length < 2) {
        return {
          passed: false,
          reason: 'Fungsi saringNilaiLulus(daftarNilai, batasMinimal) dengan 2 parameter belum ditemukan.',
        };
      }
      const returns = collectReturnExpressions(fn);
      const usesArr = bodyUsesIdentifier(fn.body, fn.params[0]);
      const usesThreshold = bodyUsesIdentifier(fn.body, fn.params[1]);
      const usesFilterOrLoop =
        bodyHasMethodCall(fn.body, 'filter') ||
        (bodyHasLoop(fn.body) && bodyHasMethodCall(fn.body, 'push'));
      const hasComparison = bodyHasOperator(fn.body, new Set(['>=', '<=']));

      const passed =
        returns.length > 0 && usesArr && usesThreshold && usesFilterOrLoop && hasComparison;
      return {
        passed,
        reason: passed
          ? undefined
          : 'Pastikan saringNilaiLulus menyaring elemen >= batasMinimal menggunakan .filter() atau loop + push.',
      };
    }

    case 'pg-ch-7': {
      const fn = findDeclaredFunction(ast, 'formatMahasiswa');
      if (!fn || fn.params.length < 1) {
        return {
          passed: false,
          reason: 'Fungsi formatMahasiswa(mhs) dengan 1 parameter belum ditemukan.',
        };
      }
      const returns = collectReturnExpressions(fn);
      const hasNama =
        fn.destructuredParamKeys.includes('nama') || bodyHasPropertyAccessOrDestructure(fn.body, 'nama');
      const hasJurusan =
        fn.destructuredParamKeys.includes('jurusan') ||
        bodyHasPropertyAccessOrDestructure(fn.body, 'jurusan');
      const hasIpk =
        fn.destructuredParamKeys.includes('ipk') || bodyHasPropertyAccessOrDestructure(fn.body, 'ipk');
      const hasIpkLabel = bodyContainsStringSubstring(fn.body, 'IPK:');
      const hasParens =
        bodyContainsStringSubstring(fn.body, '(') && bodyContainsStringSubstring(fn.body, ')');

      const passed = returns.length > 0 && hasNama && hasJurusan && hasIpk && hasIpkLabel && hasParens;
      return {
        passed,
        reason: passed
          ? undefined
          : 'Pastikan formatMahasiswa mengakses nama, jurusan, dan ipk serta memformat "[nama] ([jurusan]) - IPK: [ipk]".',
      };
    }

    case 'pg-ch-8': {
      const fn = findDeclaredFunction(ast, 'balikKata');
      if (!fn || fn.params.length < 1) {
        return {
          passed: false,
          reason: 'Fungsi balikKata(kata) dengan 1 parameter belum ditemukan.',
        };
      }
      const returns = collectReturnExpressions(fn);
      const usesParam = bodyUsesIdentifier(fn.body, fn.params[0]);
      const usesReverseChain =
        bodyHasMethodCall(fn.body, 'reverse') && bodyHasMethodCall(fn.body, 'join');
      const usesLoopReverse =
        bodyHasLoop(fn.body) && bodyHasOperator(fn.body, new Set(['+', '+=', '--', '-']));

      const passed = returns.length > 0 && usesParam && (usesReverseChain || usesLoopReverse);
      return {
        passed,
        reason: passed
          ? undefined
          : 'Pastikan balikKata membalik urutan karakter string (misal split/reverse/join atau loop mundur) dan mengembalikannya.',
      };
    }

    default:
      return {
        passed: false,
        reason: 'Tantangan tidak dikenali oleh validator AST.',
      };
  }
}

/**
 * Evaluates a user's JavaScript Playground submission using ZERO server-side code execution.
 * Parses JavaScript into an AST via Acorn, blocks unsafe constructs & static infinite loops,
 * verifies challenge structural correctness independently on the server, and combines with
 * optional client-side Web Worker sandbox test results.
 */
export function evaluatePlaygroundCode(
  challengeId: string,
  code: string,
  clientVerification?: PlaygroundClientVerification
): PlaygroundEvaluationResult {
  const challenge = PLAYGROUND_CHALLENGES.find((c) => c.id === challengeId);

  if (!challenge) {
    return {
      status: 'ERROR',
      score: 0,
      allPassed: false,
      testResults: [],
      feedback: 'Tantangan latihan tidak ditemukan.',
      errorDetail: {
        name: 'NotFoundError',
        message: 'Tantangan latihan tidak ditemukan.',
        friendlyTip: 'Pilih tantangan yang tersedia dari daftar.',
      },
    };
  }

  if (typeof code !== 'string' || !code.trim()) {
    return {
      status: 'INCORRECT',
      score: 0,
      allPassed: false,
      testResults: [],
      feedback: 'Kode tidak boleh kosong. Silakan tulis solusimu terlebih dahulu.',
    };
  }

  if (code.length > MAX_CODE_LENGTH) {
    return {
      status: 'ERROR',
      score: 0,
      allPassed: false,
      testResults: [],
      feedback: 'Panjang kode melebihi batas maksimum (25.000 karakter).',
      errorDetail: {
        name: 'CodeLengthError',
        message: 'Panjang kode melebihi batas maksimum (25.000 karakter).',
        friendlyTip: 'Ringkas kodemu agar lebih mudah dibaca dan dievaluasi.',
      },
    };
  }

  // 1. Parse JavaScript into AST with ZERO execution on server
  let ast: AstNode;
  try {
    ast = acorn.parse(code, {
      ecmaVersion: 'latest',
      sourceType: 'script',
    }) as unknown as AstNode;
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return {
      status: 'ERROR',
      score: 0,
      allPassed: false,
      testResults: challenge.testCases.map((tc) => ({
        description: tc.description,
        passed: false,
        expected: tc.expectedDisplay,
        error: `SyntaxError: ${rawMsg}`,
      })),
      feedback: `Terdapat kesalahan penulisan sintaks (SyntaxError): ${rawMsg}`,
      errorDetail: {
        name: 'SyntaxError',
        message: rawMsg,
        friendlyTip: getFriendlyErrorTip('SyntaxError', rawMsg),
      },
    };
  }

  // 2. AST Security Policy & Static Infinite-Loop Detection
  const safety = checkSecurityAndSafetyAst(ast);
  if (safety.securityError) {
    return {
      status: 'ERROR',
      score: 0,
      allPassed: false,
      testResults: challenge.testCases.map((tc) => ({
        description: tc.description,
        passed: false,
        expected: tc.expectedDisplay,
        error: safety.securityError,
      })),
      feedback: safety.securityError,
      errorDetail: {
        name: 'SecurityError',
        message: safety.securityError,
        friendlyTip: getFriendlyErrorTip('SecurityError', safety.securityError),
      },
    };
  }

  if (safety.infiniteLoopDetected || clientVerification?.status === 'TIMEOUT') {
    const timeoutMsg =
      'Batas waktu eksekusi habis! Kemungkinan ada loop tanpa henti (infinite loop) pada kode kamu.';
    return {
      status: 'TIMEOUT',
      score: 0,
      allPassed: false,
      testResults: challenge.testCases.map((tc) => ({
        description: tc.description,
        passed: false,
        expected: tc.expectedDisplay,
        error: 'TimeoutError: Batas waktu terlampaui',
      })),
      feedback: timeoutMsg,
      errorDetail: {
        name: 'TimeoutError',
        message: 'Script execution timed out',
        friendlyTip: getFriendlyErrorTip('TimeoutError', 'timed out'),
      },
    };
  }

  // 3. Honor client sandbox runtime errors
  if (clientVerification?.status === 'ERROR' && clientVerification.errorMessage) {
    const errName = String(clientVerification.errorName || 'RuntimeError').slice(0, 80);
    const errMsg = String(clientVerification.errorMessage).slice(0, 400);
    return {
      status: 'ERROR',
      score: 0,
      allPassed: false,
      testResults: challenge.testCases.map((tc) => ({
        description: tc.description,
        passed: false,
        expected: tc.expectedDisplay,
        error: `${errName}: ${errMsg}`,
      })),
      feedback: `Terjadi kesalahan saat eksekusi sandbox: ${errMsg}`,
      errorDetail: {
        name: errName,
        message: errMsg,
        friendlyTip: getFriendlyErrorTip(errName, errMsg),
      },
    };
  }

  // 4. Independent server-side AST structural validation
  const astCheck = verifyChallengeAst(challenge, ast);
  const hasClientTests = Boolean(
    clientVerification &&
      Array.isArray(clientVerification.testResults) &&
      clientVerification.testResults.length === challenge.testCases.length
  );

  const testResults: PlaygroundTestResult[] = challenge.testCases.map((tc, idx) => {
    const astItem = astCheck.perTestActuals?.get(idx);
    const clientItem = hasClientTests ? clientVerification!.testResults![idx] : undefined;

    if (clientItem) {
      // Both client sandbox test AND independent server AST validation must succeed
      const passed =
        Boolean(clientItem.passed) && astCheck.passed && (astItem ? astItem.passed : true);
      return {
        description: tc.description,
        passed,
        expected: tc.expectedDisplay,
        actual:
          typeof clientItem.actual === 'string'
            ? clientItem.actual.slice(0, 300)
            : astItem?.actual ?? (passed ? tc.expectedDisplay : undefined),
        error: clientItem.error
          ? String(clientItem.error).slice(0, 300)
          : !astCheck.passed
          ? astCheck.reason
          : undefined,
      };
    }

    const passed = astItem ? astItem.passed : astCheck.passed;
    return {
      description: tc.description,
      passed,
      expected: tc.expectedDisplay,
      actual: astItem ? astItem.actual : passed ? tc.expectedDisplay : '(belum sesuai)',
      error: !passed ? astCheck.reason : undefined,
    };
  });

  const allPassed =
    testResults.length > 0 &&
    testResults.every((r) => r.passed) &&
    astCheck.passed &&
    (!hasClientTests || Boolean(clientVerification?.allPassed));

  return {
    status: allPassed ? 'ACCEPTED' : 'INCORRECT',
    score: allPassed ? challenge.points : 0,
    allPassed,
    testResults,
    feedback: allPassed
      ? `Mantap! Semua ${testResults.length} pengujian lulus dengan sempurna!`
      : astCheck.reason ||
        'Masih ada kasus uji yang belum lulus. Periksa kembali logika fungsimu ya.',
    explanation: challenge.hints[0],
  };
}
