import type { TimetableEntry } from './types';
import {
  DEFAULT_TERM_ANCHORS,
  PERIOD_SCHEDULE,
  type PeriodTime,
} from '@/config/school';

export { PERIOD_SCHEDULE, type PeriodTime };

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function getIsoDay(d: Date): number {
  const day = d.getDay();
  return day === 0 ? 7 : day; // 1=Mon .. 7=Sun
}

/**
 * Returns the 7 calendar Date objects (Mon..Sun) for a given 1-based teaching week.
 */
export function getWeekDates(
  week: number,
  term: string,
  syncedWeek?: number,
  syncedAnchorDate?: string
): Date[] {
  let monday: Date | null = null;

  if (syncedWeek && syncedWeek >= 1 && syncedAnchorDate) {
    const anchor = startOfLocalDay(new Date(`${syncedAnchorDate}T00:00:00`));
    if (!Number.isNaN(anchor.getTime())) {
      const anchorMonday = new Date(anchor);
      anchorMonday.setDate(anchor.getDate() - (getIsoDay(anchor) - 1));
      anchorMonday.setDate(anchorMonday.getDate() + (week - syncedWeek) * 7);
      monday = anchorMonday;
    }
  }

  if (!monday) {
    const termStartStr = DEFAULT_TERM_ANCHORS[term];
    if (termStartStr) {
      const start = startOfLocalDay(new Date(`${termStartStr}T00:00:00`));
      start.setDate(start.getDate() + (week - 1) * 7);
      monday = start;
    }
  }

  if (!monday) {
    const today = startOfLocalDay(new Date());
    today.setDate(today.getDate() - (getIsoDay(today) - 1));
    monday = today;
  }

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday!);
    d.setDate(monday!.getDate() + i);
    return d;
  });
}

/**
 * Returns the 1-based teaching week for a given calendar date.
 * Prefers server-synced (currentWeek + weekAnchorDate) when available, else falls back to known term anchors.
 */
export function getWeekForDate(
  targetDate: Date,
  term: string,
  syncedWeek?: number,
  syncedAnchorDate?: string
): number {
  const target = startOfLocalDay(targetDate);

  if (syncedWeek && syncedWeek >= 1 && syncedAnchorDate) {
    const anchor = startOfLocalDay(new Date(`${syncedAnchorDate}T00:00:00`));
    if (!Number.isNaN(anchor.getTime())) {
      // Shift anchor back to Monday of syncedWeek
      const anchorMonday = new Date(anchor);
      anchorMonday.setDate(anchor.getDate() - (getIsoDay(anchor) - 1));
      const diffDays = Math.floor(
        (target.getTime() - anchorMonday.getTime()) / (1000 * 60 * 60 * 24)
      );
      const week = syncedWeek + Math.floor(diffDays / 7);
      if (week >= 1 && week <= 30) return week;
    }
  }

  const termStartStr = DEFAULT_TERM_ANCHORS[term];
  if (termStartStr) {
    const start = startOfLocalDay(new Date(`${termStartStr}T00:00:00`));
    const diffDays = Math.floor(
      (target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
    );
    const week = Math.floor(diffDays / 7) + 1;
    if (week >= 1 && week <= 30) return week;
  }

  return 1;
}

/**
 * Expands week strings like "1-12,15-18(周)", "17(周)[01-02-03节]", "1-8(单周)".
 */
export function parseWeeksFromText(raw: string): number[] {
  if (!raw) return [];
  const weeks = new Set<number>();
  const isOdd = raw.includes('单');
  const isEven = raw.includes('双');
  const cleaned = raw
    .replace(/\[[^\]]*\]/g, '') // strip [01-02-03节]
    .replace(/\([^)]*\)|（[^）]*）|周/g, '')
    .trim();

  for (const part of cleaned.split(/[,，、\s]+/)) {
    if (!part) continue;
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const start = parseInt(range[1], 10);
      const end = parseInt(range[2], 10);
      for (let w = start; w <= end && w <= 30; w++) {
        if (isOdd && w % 2 === 0) continue;
        if (isEven && w % 2 === 1) continue;
        weeks.add(w);
      }
    } else if (/^\d+$/.test(part)) {
      const w = parseInt(part, 10);
      if (w >= 1 && w <= 30) weeks.add(w);
    }
  }

  return Array.from(weeks).sort((a, b) => a - b);
}

/**
 * Normalizes a TimetableEntry's periodStart/periodEnd (guards against legacy 8-50 parse artifacts).
 */
export function getNormalizedPeriod(entry: TimetableEntry): {
  start: number;
  end: number;
} {
  const secMatch = entry.weeksText?.match(/\[([^\]]*?)节\]/);
  if (secMatch) {
    const nums = secMatch[1].match(/\d+/g)?.map((n) => parseInt(n, 10)) || [];
    if (nums.length >= 1) {
      return { start: nums[0], end: nums[nums.length - 1] };
    }
  }
  if (entry.periodStart >= 1 && entry.periodStart <= 12 && entry.periodEnd >= entry.periodStart && entry.periodEnd <= 12) {
    return { start: entry.periodStart, end: entry.periodEnd };
  }
  return { start: 1, end: 2 };
}

export function cleanWeeksLabel(weeksText: string): string {
  return (weeksText || '').replace(/\[[^\]]*\]/g, '').trim();
}

/**
 * Deduplicates timetable entries (e.g. multi-slot courses duplicated across rows).
 * Preserves first-seen order.
 */
export function dedupeTimetableEntries(
  entries: TimetableEntry[]
): TimetableEntry[] {
  const seen = new Set<string>();
  const result: TimetableEntry[] = [];
  for (const e of entries) {
    const p = getNormalizedPeriod(e);
    const key = [
      (e.courseName || '').trim(),
      e.dayOfWeek,
      p.start,
      p.end,
      cleanWeeksLabel(e.weeksText),
      (e.room || '').trim(),
      (e.teacher || '').trim(),
    ].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(e);
  }
  return result;
}

/**
 * Strictly filters timetable entries to a specific teaching week.
 */
export function filterTimetableByWeek(
  entries: TimetableEntry[],
  week: number
): TimetableEntry[] {
  return dedupeTimetableEntries(
    entries.filter((entry) => {
      const effectiveWeeks =
        entry.weeks && entry.weeks.length > 0
          ? entry.weeks
          : parseWeeksFromText(entry.weeksText);
      return effectiveWeeks.includes(week);
    })
  );
}
