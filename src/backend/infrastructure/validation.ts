import { domainHttpError } from './error-classifier';

export const VARCHAR_LIMITS = {
  ID: 64,
  USER_NAME: 255,
  USER_EMAIL: 255,
  PATH_TITLE: 255,
  PATH_SLUG: 128,
  PATH_LANGUAGE: 64,
  PATH_LEVEL: 64,
  MODULE_TITLE: 255,
  LESSON_TITLE: 255,
  LESSON_SLUG: 128,
  CHALLENGE_TITLE: 255,
  ACCESSORY_NAME: 100,
  ACCESSORY_CATEGORY: 64,
  ACCESSORY_ASSET_REF: 128,
  INVITATION_NAME: 255,
  INVITATION_EMAIL: 255,
  PLAYGROUND_DRAFT_KEY: 128,
  PLAYGROUND_CHALLENGE_ID: 64,
} as const;

export function assertStringMaxLength(
  value: unknown,
  maxLength: number,
  fieldLabel: string
): string {
  if (typeof value !== 'string') {
    throw domainHttpError(400, `${fieldLabel} harus berupa teks.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw domainHttpError(400, `${fieldLabel} maksimal ${maxLength} karakter.`);
  }
  return trimmed;
}

export function assertNonEmptyTrimmedString(
  value: unknown,
  maxLength: number,
  fieldLabel: string
): string {
  const trimmed = assertStringMaxLength(value, maxLength, fieldLabel);
  if (trimmed.length === 0) {
    throw domainHttpError(400, `${fieldLabel} wajib diisi.`);
  }
  return trimmed;
}

export interface FiniteIntOptions {
  min?: number;
  max?: number;
  defaultValue?: number;
}

export function parseFiniteInteger(
  value: unknown,
  fieldLabel: string,
  options: FiniteIntOptions = {}
): number {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (options.defaultValue !== undefined) {
      return options.defaultValue;
    }
    throw domainHttpError(400, `${fieldLabel} wajib berupa bilangan bulat yang valid.`);
  }

  if (typeof value === 'boolean' || typeof value === 'object') {
    throw domainHttpError(400, `${fieldLabel} harus berupa angka yang valid.`);
  }

  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    throw domainHttpError(400, `${fieldLabel} harus berupa bilangan bulat yang valid (bukan NaN/Infinity).`);
  }

  if (options.min !== undefined && parsed < options.min) {
    throw domainHttpError(400, `${fieldLabel} minimal bernilai ${options.min}.`);
  }
  if (options.max !== undefined && parsed > options.max) {
    throw domainHttpError(400, `${fieldLabel} maksimal bernilai ${options.max}.`);
  }

  return parsed;
}

export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
}

export interface PaginationMetadata {
  total: number;
  page: number;
  limit: number;
  offset: number;
  totalPages: number;
  hasMore: boolean;
}

export function parsePaginationQuery(
  query: Record<string, unknown> | undefined,
  options: { defaultLimit?: number; maxLimit?: number } = {}
): PaginationParams {
  const defaultLimit = options.defaultLimit ?? 100;
  const maxLimit = options.maxLimit ?? 200;

  const rawLimit = query?.limit;
  const rawPage = query?.page;
  const rawOffset = query?.offset;

  const limit = parseFiniteInteger(rawLimit, 'Batas halaman (limit)', {
    min: 1,
    max: maxLimit,
    defaultValue: defaultLimit,
  });

  if (rawOffset !== undefined && rawOffset !== null && String(rawOffset).trim() !== '') {
    const offset = parseFiniteInteger(rawOffset, 'Offset halaman (offset)', {
      min: 0,
    });
    const page = Math.floor(offset / limit) + 1;
    return { page, limit, offset };
  }

  const page = parseFiniteInteger(rawPage, 'Nomor halaman (page)', {
    min: 1,
    defaultValue: 1,
  });
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function buildPaginationMeta(total: number, params: PaginationParams): PaginationMetadata {
  const safeTotal = Math.max(0, total);
  const totalPages = safeTotal === 0 ? 1 : Math.ceil(safeTotal / params.limit);
  return {
    total: safeTotal,
    page: params.page,
    limit: params.limit,
    offset: params.offset,
    totalPages,
    hasMore: params.offset + params.limit < safeTotal,
  };
}

