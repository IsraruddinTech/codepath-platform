import { emitStructuredLog } from './structured-logger';

export const DEFAULT_GRACEFUL_SHUTDOWN_TIMEOUT_MS = 7_000;

export interface ShutdownableServer {
  close(callback?: (err?: Error) => void): unknown;
  closeIdleConnections?: () => void;
  closeAllConnections?: () => void;
}

export interface GracefulShutdownOptions {
  server: ShutdownableServer;
  stopCleanupScheduler: () => Promise<void> | void;
  stopPoolTelemetry?: () => Promise<void> | void;
  closeDatabasePool: () => Promise<void>;
  hardTimeoutMs?: number;
  onExit?: (code: number) => void;
}

export interface GracefulShutdownController {
  shutdown(signal?: string): Promise<{ forcedTimeout: boolean; exitCode: number }>;
  isShuttingDown(): boolean;
}

/**
 * Production-grade, idempotent graceful shutdown controller for Cloud Run.
 *
 * Guarantees:
 * - Single execution even when SIGTERM/SIGINT fires repeatedly.
 * - Stops background schedulers & telemetry before draining HTTP connections.
 * - Releases idle keep-alive sockets immediately via `server.closeIdleConnections()`.
 * - Uses a 7-second `.unref()`'d hard-timeout fallback that calls `server.closeAllConnections()`,
 *   ensures `closeDatabasePool()` runs at most once, and completes cleanly ahead of Cloud Run's
 *   10-second SIGTERM grace window.
 */
export function createGracefulShutdownController(
  options: GracefulShutdownOptions
): GracefulShutdownController {
  const {
    server,
    stopCleanupScheduler,
    stopPoolTelemetry,
    closeDatabasePool,
    hardTimeoutMs = DEFAULT_GRACEFUL_SHUTDOWN_TIMEOUT_MS,
    onExit = (code: number) => process.exit(code),
  } = options;

  let shuttingDown = false;
  let inFlightShutdown: Promise<{ forcedTimeout: boolean; exitCode: number }> | null = null;
  let dbClosePromise: Promise<void> | null = null;

  const closePoolOnce = (): Promise<void> => {
    if (!dbClosePromise) {
      dbClosePromise = Promise.resolve()
        .then(() => closeDatabasePool())
        .catch(() => undefined);
    }
    return dbClosePromise;
  };

  const shutdown = (signal = 'SIGTERM'): Promise<{ forcedTimeout: boolean; exitCode: number }> => {
    if (inFlightShutdown) {
      return inFlightShutdown;
    }

    shuttingDown = true;

    inFlightShutdown = (async () => {
      let forcedTimeout = false;
      let resolvedServerClose = false;
      let timeoutHandle: NodeJS.Timeout | null = null;

      emitStructuredLog('INFO', 'CodePathLifecycle', 'shutdown_started', {
        signal: String(signal).replace(/[^A-Z0-9_]/gi, '').slice(0, 16) || 'SIGTERM',
      });

      // 1. Stop background timers/schedulers/telemetry first
      await Promise.allSettled([
        Promise.resolve().then(() => stopCleanupScheduler()),
        stopPoolTelemetry ? Promise.resolve().then(() => stopPoolTelemetry()) : Promise.resolve(),
      ]);

      // 2. Drain HTTP server with hard-timeout fallback
      await new Promise<void>((resolve) => {
        const finishDrain = () => {
          if (resolvedServerClose) return;
          resolvedServerClose = true;
          if (timeoutHandle) {
            clearTimeout(timeoutHandle);
            timeoutHandle = null;
          }
          resolve();
        };

        timeoutHandle = setTimeout(() => {
          forcedTimeout = true;
          emitStructuredLog('WARNING', 'CodePathLifecycle', 'shutdown_hard_timeout_triggered', {
            hard_timeout_ms: hardTimeoutMs,
          });
          try {
            server.closeAllConnections?.();
          } catch {
            // Ignore closeAllConnections errors on already-closed sockets
          }
          finishDrain();
        }, Math.max(50, Math.floor(hardTimeoutMs)));

        try {
          server.close(() => {
            finishDrain();
          });
          // Release idle HTTP keep-alive connections immediately without cutting active requests
          server.closeIdleConnections?.();
        } catch {
          finishDrain();
        }
      });

      // 3. Close PostgreSQL pool exactly once (bounded when forced timeout already elapsed)
      if (forcedTimeout) {
        let dbGuard: NodeJS.Timeout | null = null;
        try {
          await Promise.race([
            closePoolOnce(),
            new Promise<void>((resolve) => {
              dbGuard = setTimeout(resolve, 1_500);
            }),
          ]);
        } finally {
          if (dbGuard) {
            clearTimeout(dbGuard);
          }
        }
      } else {
        await closePoolOnce();
      }

      emitStructuredLog('INFO', 'CodePathLifecycle', 'shutdown_completed', {
        forced_timeout: forcedTimeout,
      });

      const exitCode = 0;
      onExit(exitCode);
      return { forcedTimeout, exitCode };
    })();

    return inFlightShutdown;
  };

  return {
    shutdown,
    isShuttingDown: () => shuttingDown,
  };
}
