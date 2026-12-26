export interface PeriodTime {
  start: string;
  end: string;
}

function buildDefaultTerms(): string[] {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  // Academic year typically starts in September (month >= 8)
  const startYear = month >= 8 ? year : year - 1;
  return [
    `${startYear}-${startYear + 1}-2`,
    `${startYear}-${startYear + 1}-1`,
    `${startYear - 1}-${startYear}-2`,
    `${startYear - 1}-${startYear}-1`,
  ];
}

function parseJsonRecord<T>(raw: string | undefined): Record<string, T> {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, T>;
    }
  } catch {
    // ignore invalid JSON env value
  }
  return {};
}

/**
 * Generic Qiangzhi (/jsxsd/) school configuration.
 * No school-specific defaults are bundled — configure via environment variables.
 */
export const SCHOOL_NAME = process.env.NEXT_PUBLIC_SCHOOL_NAME || '教务系统';

export const SCHOOL_SHORT_NAME =
  process.env.NEXT_PUBLIC_SCHOOL_SHORT_NAME || '教务';

const envTerms = (process.env.NEXT_PUBLIC_AVAILABLE_TERMS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const AVAILABLE_TERMS =
  envTerms.length > 0 ? envTerms : buildDefaultTerms();

export const DEFAULT_TERM =
  process.env.NEXT_PUBLIC_DEFAULT_TERM?.trim() ||
  AVAILABLE_TERMS[1] ||
  AVAILABLE_TERMS[0];

/**
 * Optional semester Monday-of-Week-1 anchors (local date YYYY-MM-DD).
 * Provided via NEXT_PUBLIC_TERM_ANCHORS JSON env var, e.g.
 * {"2026-2027-1":"2026-09-07"}
 */
export const DEFAULT_TERM_ANCHORS: Record<string, string> = parseJsonRecord<string>(
  process.env.NEXT_PUBLIC_TERM_ANCHORS
);

/**
 * Optional campus bell schedule (periods 1-10).
 * Provided via NEXT_PUBLIC_PERIOD_SCHEDULE JSON env var, e.g.
 * {"1":{"start":"08:00","end":"08:45"},"2":{"start":"08:55","end":"09:40"}}
 */
export const PERIOD_SCHEDULE: Record<number, PeriodTime> = parseJsonRecord<PeriodTime>(
  process.env.NEXT_PUBLIC_PERIOD_SCHEDULE
);
