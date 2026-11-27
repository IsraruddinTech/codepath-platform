import { getFriendlyErrorTip } from '../playground/friendly-error-tip';

export interface ConsoleMessage {
  id: string;
  type: 'log' | 'info' | 'warn' | 'error';
  args: string[];
  timestamp: string;
}

export interface ClientExecutionResult {
  status: 'SUCCESS' | 'ERROR' | 'TIMEOUT';
  logs: ConsoleMessage[];
  durationMs: number;
  error?: {
    name: string;
    message: string;
    stack?: string;
    friendlyTip: string;
    line?: number;
    column?: number;
  };
  returnValue?: string;
}

export interface ClientTestResult {
  description: string;
  passed: boolean;
  expected: string;
  actual?: string;
  error?: string;
}

export interface ClientTestSuiteResult {
  status: 'SUCCESS' | 'ERROR' | 'TIMEOUT';
  logs: ConsoleMessage[];
  durationMs: number;
  allPassed: boolean;
  testResults: ClientTestResult[];
  error?: {
    name: string;
    message: string;
    friendlyTip: string;
  };
}

/**
 * Worker inline script source. Runs in a dedicated worker thread, completely
 * isolated from window, document, localStorage, cookies, DOM, and network APIs.
 */
const WORKER_SCRIPT = `
self.onmessage = function(e) {
  var data = e.data;
  var action = data.action;
  var code = data.code || '';
  var testCases = data.testCases || [];
  var startTime = performance.now();

  var logs = [];
  var MAX_LOGS = 300;

  function formatValue(val, depth, seen) {
    depth = depth || 0;
    seen = seen || new WeakSet();

    if (val === null) return 'null';
    if (val === undefined) return 'undefined';

    var type = typeof val;
    if (type === 'string') {
      return depth === 0 ? val : JSON.stringify(val);
    }
    if (type === 'number' || type === 'boolean') {
      return String(val);
    }
    if (type === 'bigint') {
      return val.toString() + 'n';
    }
    if (type === 'symbol') {
      return val.toString();
    }
    if (type === 'function') {
      return val.name ? '[Function: ' + val.name + ']' : '[Function (anonymous)]';
    }
    if (val instanceof Error) {
      return val.name + ': ' + val.message;
    }
    if (val instanceof Date) {
      return val.toISOString();
    }
    if (val instanceof RegExp) {
      return val.toString();
    }

    if (type === 'object') {
      if (seen.has(val)) {
        return '[Circular]';
      }
      seen.add(val);

      if (Array.isArray(val)) {
        if (depth > 3) return '[Array]';
        var items = val.slice(0, 50).map(function(item) {
          return formatValue(item, depth + 1, seen);
        });
        if (val.length > 50) items.push('... ' + (val.length - 50) + ' more items');
        return '[' + items.join(', ') + ']';
      }

      if (depth > 3) return '[Object]';
      var keys = Object.keys(val);
      var entries = keys.slice(0, 50).map(function(k) {
        return k + ': ' + formatValue(val[k], depth + 1, seen);
      });
      if (keys.length > 50) entries.push('... ' + (keys.length - 50) + ' more keys');
      return '{ ' + entries.join(', ') + ' }';
    }

    return String(val);
  }

  function addLog(type, args) {
    if (logs.length >= MAX_LOGS) {
      if (logs.length === MAX_LOGS) {
        logs.push({
          type: 'warn',
          args: ['[Peringatan: Output konsol dibatasi maks 300 baris]'],
          time: new Date().toLocaleTimeString('id-ID')
        });
      }
      return;
    }

    var formatted = [];
    for (var i = 0; i < args.length; i++) {
      formatted.push(formatValue(args[i], 0));
    }

    logs.push({
      type: type,
      args: formatted,
      time: new Date().toLocaleTimeString('id-ID')
    });
  }

  var customConsole = {
    log: function() { addLog('log', Array.prototype.slice.call(arguments)); },
    info: function() { addLog('info', Array.prototype.slice.call(arguments)); },
    warn: function() { addLog('warn', Array.prototype.slice.call(arguments)); },
    error: function() { addLog('error', Array.prototype.slice.call(arguments)); },
    dir: function() { addLog('log', Array.prototype.slice.call(arguments)); },
    table: function() { addLog('log', Array.prototype.slice.call(arguments)); }
  };

  // Helper for pg-ch-1 (Cetak Salam)
  var __test_pg_ch_1 = function() {
    var regex = /Halo,\\s*nama saya\\s+.+!\\s*Selamat belajar JavaScript!/i;
    for (var i = 0; i < logs.length; i++) {
      var joined = logs[i].args.join(' ');
      if (regex.test(joined)) return true;
    }
    return false;
  };

  // Shadow sensitive Worker globals so user code cannot access network, storage, or worker messaging
  var shadowedParams = [
    'console',
    '__test_pg_ch_1',
    '__formatValue',
    '__runTests',
    'fetch',
    'XMLHttpRequest',
    'importScripts',
    'WebSocket',
    'EventSource',
    'caches',
    'indexedDB',
    'BroadcastChannel',
    'SharedWorker',
    'Worker',
    'navigator',
    'self',
    'globalThis',
    'postMessage',
    'close'
  ];

  try {
    if (action === 'RUN_CODE') {
      var runnerArgs = shadowedParams.concat(['"use strict";\\n' + code + '\\n;']);
      var runner = Function.apply(null, runnerArgs);
      var rawReturn = runner(customConsole, __test_pg_ch_1, formatValue, undefined);
      var duration = Math.round(performance.now() - startTime);
      self.postMessage({
        type: 'SUCCESS',
        logs: logs,
        durationMs: duration,
        returnValue: rawReturn !== undefined ? formatValue(rawReturn, 0) : undefined
      });
      return;
    }

    if (action === 'RUN_TESTS') {
      // Build test assertions inside the SAME lexical scope as user code so declared functions are visible
      var testHarness = '\\n;var __results = [];\\n';
      for (var t = 0; t < testCases.length; t++) {
        var tc = testCases[t];
        testHarness +=
          'try { ' +
          '  var __val_' + t + ' = (' + tc.testCall + '); ' +
          '  __results.push({ ok: true, value: __val_' + t + ', formatted: __formatValue(__val_' + t + ', 0) }); ' +
          '} catch (__e_' + t + ') { ' +
          '  __results.push({ ok: false, error: (__e_' + t + ' && __e_' + t + '.message) ? String(__e_' + t + '.message) : "Error saat menjalankan pengujian" }); ' +
          '}\\n';
      }
      testHarness += 'return __results;\\n';

      var suiteArgs = shadowedParams.concat(['"use strict";\\n' + code + testHarness]);
      var suiteRunner = Function.apply(null, suiteArgs);
      var rawResults = suiteRunner(customConsole, __test_pg_ch_1, formatValue, true) || [];

      var testResults = [];
      var allPassed = true;

      for (var i = 0; i < testCases.length; i++) {
        var currentTc = testCases[i];
        var item = rawResults[i];
        if (!item || !item.ok) {
          allPassed = false;
          testResults.push({
            description: currentTc.description,
            passed: false,
            expected: currentTc.expectedDisplay,
            error: (item && item.error) || 'Error saat menjalankan pengujian'
          });
          continue;
        }

        var actualStr = String(item.formatted || '');
        var passed = false;
        if (currentTc.testCall === '__test_pg_ch_1()') {
          passed = item.value === true;
        } else {
          var expectedClean = currentTc.expectedDisplay.replace(/^["']|["']$/g, '').trim();
          var actualClean = actualStr.replace(/^["']|["']$/g, '').trim();
          passed = actualClean === expectedClean;
        }

        if (!passed) allPassed = false;

        testResults.push({
          description: currentTc.description,
          passed: passed,
          expected: currentTc.expectedDisplay,
          actual: actualStr
        });
      }

      var testDuration = Math.round(performance.now() - startTime);
      self.postMessage({
        type: 'TEST_RESULTS',
        logs: logs,
        durationMs: testDuration,
        allPassed: allPassed,
        testResults: testResults
      });
      return;
    }
  } catch (err) {
    var errDuration = Math.round(performance.now() - startTime);
    self.postMessage({
      type: 'ERROR',
      logs: logs,
      durationMs: errDuration,
      error: {
        name: err.name || 'RuntimeError',
        message: err.message || 'Terjadi kesalahan eksekusi',
        stack: err.stack
      }
    });
  }
};
`;

/**
 * Creates a sandboxed Web Worker instance safely from an in-memory blob.
 */
function createSandboxWorker(): { worker: Worker; cleanup: () => void } {
  const blob = new Blob([WORKER_SCRIPT], { type: 'application/javascript' });
  const blobUrl = URL.createObjectURL(blob);
  const worker = new Worker(blobUrl);

  const cleanup = () => {
    try {
      worker.terminate();
    } catch (_) {}
    try {
      URL.revokeObjectURL(blobUrl);
    } catch (_) {}
  };

  return { worker, cleanup };
}

/**
 * Executes arbitrary JavaScript in an isolated Web Worker sandbox with timeout.
 */
export async function executeJavaScriptSandbox(
  code: string,
  timeoutMs = 1500
): Promise<ClientExecutionResult> {
  if (!code || code.trim() === '') {
    return {
      status: 'SUCCESS',
      logs: [],
      durationMs: 0,
      returnValue: undefined,
    };
  }

  if (code.length > 25000) {
    return {
      status: 'ERROR',
      logs: [],
      durationMs: 0,
      error: {
        name: 'CodeLengthError',
        message: 'Panjang kode melebihi batas (maksimum 25.000 karakter)',
        friendlyTip: 'Sederhanakan kodemu agar tetap ringkas dan mudah dibaca.',
      },
    };
  }

  return new Promise<ClientExecutionResult>((resolve) => {
    const { worker, cleanup } = createSandboxWorker();
    let hasResolved = false;

    const timer = setTimeout(() => {
      if (hasResolved) return;
      hasResolved = true;
      cleanup();
      resolve({
        status: 'TIMEOUT',
        logs: [],
        durationMs: timeoutMs,
        error: {
          name: 'TimeoutError',
          message: `Batas Waktu Eksekusi Terlampaui (${(timeoutMs / 1000).toFixed(1)} detik)`,
          friendlyTip: getFriendlyErrorTip('TimeoutError', 'timed out'),
        },
      });
    }, timeoutMs);

    worker.onmessage = (event) => {
      if (hasResolved) return;
      hasResolved = true;
      clearTimeout(timer);
      cleanup();

      const data = event.data;
      if (data.type === 'SUCCESS') {
        const mappedLogs: ConsoleMessage[] = (data.logs || []).map(
          (l: any, idx: number) => ({
            id: `log-${Date.now()}-${idx}`,
            type: l.type,
            args: l.args,
            timestamp: l.time,
          })
        );

        resolve({
          status: 'SUCCESS',
          logs: mappedLogs,
          durationMs: data.durationMs || 0,
          returnValue: data.returnValue,
        });
      } else {
        const err = data.error || {};
        const errName = err.name || 'RuntimeError';
        const errMsg = err.message || 'Terjadi kesalahan saat menjalankan kode';

        const mappedLogs: ConsoleMessage[] = (data.logs || []).map(
          (l: any, idx: number) => ({
            id: `log-${Date.now()}-${idx}`,
            type: l.type,
            args: l.args,
            timestamp: l.time,
          })
        );

        resolve({
          status: 'ERROR',
          logs: mappedLogs,
          durationMs: data.durationMs || 0,
          error: {
            name: errName,
            message: errMsg,
            stack: err.stack,
            friendlyTip: getFriendlyErrorTip(errName, errMsg),
          },
        });
      }
    };

    worker.onerror = (err) => {
      if (hasResolved) return;
      hasResolved = true;
      clearTimeout(timer);
      cleanup();

      const errMsg = err.message || 'Worker error';
      resolve({
        status: 'ERROR',
        logs: [],
        durationMs: 0,
        error: {
          name: 'SyntaxOrWorkerError',
          message: errMsg,
          friendlyTip: getFriendlyErrorTip('SyntaxError', errMsg),
        },
      });
    };

    worker.postMessage({
      action: 'RUN_CODE',
      code,
    });
  });
}

/**
 * Runs practice challenge test cases in the sandbox.
 */
export async function executeJavaScriptTests(
  code: string,
  testCases: Array<{ description: string; testCall: string; expectedDisplay: string }>,
  timeoutMs = 2000
): Promise<ClientTestSuiteResult> {
  if (!code || code.trim() === '') {
    return {
      status: 'ERROR',
      logs: [],
      durationMs: 0,
      allPassed: false,
      testResults: [],
      error: {
        name: 'EmptyCodeError',
        message: 'Kode jawaban tidak boleh kosong',
        friendlyTip: 'Tuliskan fungsimu di editor sebelum memeriksa jawaban.',
      },
    };
  }

  return new Promise<ClientTestSuiteResult>((resolve) => {
    const { worker, cleanup } = createSandboxWorker();
    let hasResolved = false;

    const timer = setTimeout(() => {
      if (hasResolved) return;
      hasResolved = true;
      cleanup();
      resolve({
        status: 'TIMEOUT',
        logs: [],
        durationMs: timeoutMs,
        allPassed: false,
        testResults: [],
        error: {
          name: 'TimeoutError',
          message: `Batas Waktu Eksekusi Pengujian Terlampaui (${(timeoutMs / 1000).toFixed(1)} detik)`,
          friendlyTip: getFriendlyErrorTip('TimeoutError', 'timed out'),
        },
      });
    }, timeoutMs);

    worker.onmessage = (event) => {
      if (hasResolved) return;
      hasResolved = true;
      clearTimeout(timer);
      cleanup();

      const data = event.data;
      const mappedLogs: ConsoleMessage[] = (data.logs || []).map(
        (l: any, idx: number) => ({
          id: `log-${Date.now()}-${idx}`,
          type: l.type,
          args: l.args,
          timestamp: l.time,
        })
      );

      if (data.type === 'TEST_RESULTS') {
        resolve({
          status: 'SUCCESS',
          logs: mappedLogs,
          durationMs: data.durationMs || 0,
          allPassed: !!data.allPassed,
          testResults: data.testResults || [],
        });
      } else {
        const err = data.error || {};
        const errName = err.name || 'RuntimeError';
        const errMsg = err.message || 'Error saat menguji solusi';

        resolve({
          status: 'ERROR',
          logs: mappedLogs,
          durationMs: data.durationMs || 0,
          allPassed: false,
          testResults: [],
          error: {
            name: errName,
            message: errMsg,
            friendlyTip: getFriendlyErrorTip(errName, errMsg),
          },
        });
      }
    };

    worker.onerror = (err) => {
      if (hasResolved) return;
      hasResolved = true;
      clearTimeout(timer);
      cleanup();

      const errMsg = err.message || 'Worker syntax error';
      resolve({
        status: 'ERROR',
        logs: [],
        durationMs: 0,
        allPassed: false,
        testResults: [],
        error: {
          name: 'SyntaxError',
          message: errMsg,
          friendlyTip: getFriendlyErrorTip('SyntaxError', errMsg),
        },
      });
    };

    worker.postMessage({
      action: 'RUN_TESTS',
      code,
      testCases,
    });
  });
}
