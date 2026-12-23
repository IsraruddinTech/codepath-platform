import { SourceFrozenError } from '../db';

export type SqlStateCode = '23505' | '23503' | '23514' | '22P02' | '22001' | '23502';

export type AppErrorCode =
  | 'UNIQUE_VIOLATION'
  | 'FOREIGN_KEY_VIOLATION'
  | 'CHECK_VIOLATION'
  | 'INVALID_ENUM_VALUE'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'EMAIL_NOT_VERIFIED'
  | 'EMAIL_DELIVERY_FAILED'
  | 'SMTP_NOT_CONFIGURED'
  | 'RESET_TOKEN_INVALID'
  | 'RESET_TOKEN_USED'
  | 'RESET_TOKEN_EXPIRED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'TOO_MANY_REQUESTS'
  | 'RATE_LIMIT_UNAVAILABLE'
  | 'SOURCE_FROZEN_MAINTENANCE'
  | 'DATABASE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface AppErrorOptions {
  statusCode: number;
  appCode: AppErrorCode;
  sqlState?: SqlStateCode;
  constraint?: string;
  detail?: string;
  retryAfterSeconds?: number;
  rateLimitScope?: string;
  cause?: unknown;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly appCode: AppErrorCode;
  public readonly sqlState?: SqlStateCode;
  public readonly constraint?: string;
  public readonly detail?: string;
  public readonly retryAfterSeconds?: number;
  public readonly rateLimitScope?: string;

  constructor(message: string, options: AppErrorOptions) {
    super(message);
    this.name = 'AppError';
    this.statusCode = options.statusCode;
    this.appCode = options.appCode;
    this.sqlState = options.sqlState;
    this.constraint = options.constraint;
    this.detail = options.detail;
    this.rateLimitScope = options.rateLimitScope;
    if (
      typeof options.retryAfterSeconds === 'number' &&
      Number.isFinite(options.retryAfterSeconds) &&
      options.retryAfterSeconds > 0
    ) {
      this.retryAfterSeconds = Math.max(1, Math.ceil(options.retryAfterSeconds));
    }
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}

export function uniqueViolationError(
  message: string,
  constraint?: string,
  detail?: string
): AppError {
  return new AppError(message, {
    statusCode: 409,
    appCode: 'UNIQUE_VIOLATION',
    sqlState: '23505',
    constraint,
    detail,
  });
}

export function foreignKeyViolationError(
  message: string,
  constraint?: string,
  detail?: string
): AppError {
  return new AppError(message, {
    statusCode: 400,
    appCode: 'FOREIGN_KEY_VIOLATION',
    sqlState: '23503',
    constraint,
    detail,
  });
}

export function checkViolationError(
  message: string,
  constraint?: string,
  detail?: string
): AppError {
  return new AppError(message, {
    statusCode: 400,
    appCode: 'CHECK_VIOLATION',
    sqlState: '23514',
    constraint,
    detail,
  });
}

export function invalidEnumValueError(
  message: string,
  constraint?: string,
  detail?: string
): AppError {
  return new AppError(message, {
    statusCode: 400,
    appCode: 'INVALID_ENUM_VALUE',
    sqlState: '22P02',
    constraint,
    detail,
  });
}

export function rateLimitUnavailableError(
  message = 'Layanan keamanan autentikasi sementara tidak tersedia. Silakan coba beberapa saat lagi.',
  cause?: unknown
): AppError {
  return new AppError(message, {
    statusCode: 503,
    appCode: 'RATE_LIMIT_UNAVAILABLE',
    cause,
  });
}

export function domainHttpError(
  statusCode: number,
  message: string,
  appCode?: AppErrorCode,
  extra?: { retryAfterSeconds?: number; rateLimitScope?: string }
): AppError {
  const resolvedCode: AppErrorCode =
    appCode ||
    (statusCode === 400
      ? 'VALIDATION_ERROR'
      : statusCode === 401
        ? 'UNAUTHORIZED'
        : statusCode === 403
          ? 'FORBIDDEN'
          : statusCode === 404
            ? 'NOT_FOUND'
            : statusCode === 409
              ? 'CONFLICT'
              : statusCode === 429
                ? 'TOO_MANY_REQUESTS'
                : 'INTERNAL_ERROR');

  return new AppError(message, {
    statusCode,
    appCode: resolvedCode,
    retryAfterSeconds: extra?.retryAfterSeconds,
    rateLimitScope: extra?.rateLimitScope,
  });
}

interface RawDbErrorLike {
  code?: unknown;
  constraint?: unknown;
  detail?: unknown;
  message?: unknown;
  cause?: RawDbErrorLike;
}

function extractSqlState(err: unknown): {
  code?: string;
  constraint?: string;
  detail?: string;
} {
  if (!err || typeof err !== 'object') return {};
  const obj = err as RawDbErrorLike;
  if (typeof obj.code === 'string') {
    return {
      code: obj.code,
      constraint: typeof obj.constraint === 'string' ? obj.constraint : undefined,
      detail: typeof obj.detail === 'string' ? obj.detail : undefined,
    };
  }
  if (obj.cause && typeof obj.cause === 'object' && typeof obj.cause.code === 'string') {
    return {
      code: obj.cause.code,
      constraint: typeof obj.cause.constraint === 'string' ? obj.cause.constraint : undefined,
      detail: typeof obj.cause.detail === 'string' ? obj.cause.detail : undefined,
    };
  }
  return {};
}

export function classifyDatabaseError(err: unknown): AppError | null {
  if (err instanceof AppError) {
    return err;
  }

  if (
    err instanceof SourceFrozenError ||
    (typeof err === 'object' && err !== null && (err as { name?: string }).name === 'SourceFrozenError')
  ) {
    const message =
      err instanceof Error
        ? err.message
        : 'Sistem sedang dalam mode pemeliharaan baca-saja (Source Freeze aktif).';
    return new AppError(message, {
      statusCode: 503,
      appCode: 'SOURCE_FROZEN_MAINTENANCE',
      cause: err,
    });
  }

  const { code, constraint, detail } = extractSqlState(err);

  switch (code) {
    case '23505': {
      const message =
        constraint === 'uq_admin_invitations_pending_email'
          ? 'Sudah ada undangan administrator berstatus PENDING yang aktif untuk alamat email ini.'
          : 'Data yang dikirimkan sudah terdaftar atau duplikat.';
      return new AppError(message, {
        statusCode: 409,
        appCode: 'UNIQUE_VIOLATION',
        sqlState: '23505',
        constraint,
        detail,
        cause: err,
      });
    }
    case '23503':
      return new AppError('Referensi data terkait tidak ditemukan atau melanggar relasi.', {
        statusCode: 400,
        appCode: 'FOREIGN_KEY_VIOLATION',
        sqlState: '23503',
        constraint,
        detail,
        cause: err,
      });
    case '23514':
      return new AppError('Nilai data tidak memenuhi aturan batasan sistem.', {
        statusCode: 400,
        appCode: 'CHECK_VIOLATION',
        sqlState: '23514',
        constraint,
        detail,
        cause: err,
      });
    case '22P02':
      return new AppError('Format atau pilihan tipe data tidak valid.', {
        statusCode: 400,
        appCode: 'INVALID_ENUM_VALUE',
        sqlState: '22P02',
        constraint,
        detail,
        cause: err,
      });
    case '22001':
      return new AppError('Panjang teks melebihi batas maksimal yang diizinkan.', {
        statusCode: 400,
        appCode: 'VALIDATION_ERROR',
        sqlState: '22001',
        constraint,
        detail,
        cause: err,
      });
    case '23502':
      return new AppError('Data wajib tidak boleh kosong atau bernilai NULL.', {
        statusCode: 400,
        appCode: 'VALIDATION_ERROR',
        sqlState: '23502',
        constraint,
        detail,
        cause: err,
      });
    case '57014': // query_canceled / statement_timeout
    case '53300': // too_many_connections
    case '08001': // sqlclient_unable_to_establish_sqlconnection
    case '08006': // connection_failure
    case '28P01': // invalid_password
    case '3D000': // invalid_catalog_name (database does not exist)
    case '42P01': // undefined_table
    case 'ETIMEDOUT':
    case 'ECONNREFUSED':
    case 'ECONNRESET':
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
    case 'EHOSTUNREACH':
      return new AppError(
        'Layanan database sedang sibuk atau sementara tidak tersedia. Silakan coba beberapa saat lagi.',
        {
          statusCode: 503,
          appCode: 'DATABASE_UNAVAILABLE',
          cause: err,
        }
      );
    case 'EROFS':
      return new AppError(
        'Penyimpanan database server tidak dapat ditulis. Pastikan konfigurasi PostgreSQL produksi sudah aktif.',
        {
          statusCode: 503,
          appCode: 'DATABASE_UNAVAILABLE',
          cause: err,
        }
      );
    default: {
      const rawMsg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && typeof (err as { message?: unknown }).message === 'string'
            ? (err as { message: string }).message
            : '';
      if (
        /timeout exceeded when trying to connect|connection terminated unexpectedly|getaddrinfo|read-only file system|EROFS/i.test(
          rawMsg
        ) ||
        /\[Repository Factory\]|\[Database Error\]|\[Database Config Error\]/i.test(rawMsg)
      ) {
        return new AppError(
          'Layanan database sedang sibuk atau sementara tidak tersedia. Silakan coba beberapa saat lagi.',
          {
            statusCode: 503,
            appCode: 'DATABASE_UNAVAILABLE',
            cause: err,
          }
        );
      }
      return null;
    }
  }
}
