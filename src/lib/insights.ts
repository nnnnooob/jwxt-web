import type { GradeItem, TimetableEntry, UserSnapshot } from './types';
import {
  PERIOD_SCHEDULE,
  filterTimetableByWeek,
  getIsoDay,
  getNormalizedPeriod,
  getWeekForDate,
  parseWeeksFromText,
} from './week';

const SHORT_DAYS = ['一', '二', '三', '四', '五', '六', '日'];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return h * 60 + m;
}

export interface LiveClassStatus {
  mode: 'ongoing' | 'upcoming' | 'none';
  courseName?: string;
  room?: string;
  minutesLeft?: number;
  progressPct?: number;
  startTime?: string;
  endTime?: string;
}

export interface LastClassInfo {
  courseName: string;
  week: number;
  dayOfWeek: number;
  dateStr: string;
  daysLeft: number;
}

export interface TermInsights {
  todayWeek: number;
  totalWeeks: number;
  semesterProgressPct: number;
  liveClass: LiveClassStatus;
  weeklyLoad: { week: number; count: number }[];
  remainingClasses: number;
  lastClass: LastClassInfo | null;
  endingSoon: string[];
  early8Count: number;
  eveningCount: number;
  busiestDay: { label: string; count: number } | null;
  freeDays: string[];
}

export function getEffectiveWeeks(entry: TimetableEntry): number[] {
  return entry.weeks && entry.weeks.length > 0
    ? entry.weeks
    : parseWeeksFromText(entry.weeksText);
}

export function findGradeForCourse(
  grades: GradeItem[] | undefined,
  courseCode: string,
  courseName: string
): GradeItem | undefined {
  if (!grades || grades.length === 0) return undefined;
  const code = (courseCode || '').trim();
  const byCode = code
    ? grades.filter((g) => g.courseCode && g.courseCode.trim() === code)
    : [];
  const candidates =
    byCode.length > 0
      ? byCode
      : grades.filter((g) => g.courseName.trim() === courseName.trim());
  if (candidates.length === 0) return undefined;
  return [...candidates].sort(
    (a, b) => (b.numericScore ?? -1) - (a.numericScore ?? -1)
  )[0];
}

export function computeTermInsights(
  snapshot: UserSnapshot,
  now: Date = new Date()
): TermInsights {
  const totalWeeks = snapshot.totalWeeks || 20;
  const todayWeek = getWeekForDate(
    now,
    snapshot.term,
    snapshot.currentWeek,
    snapshot.weekAnchorDate
  );
  const todayIsoDay = getIsoDay(now);
  const fullTimetable =
    snapshot.timetablesByTerm?.[snapshot.term] || snapshot.timetable || [];
  const todayWeekEntries =
    snapshot.weeklyTimetablesByTerm?.[snapshot.term]?.[String(todayWeek)] ||
    filterTimetableByWeek(fullTimetable, todayWeek);

  // 1. Live ongoing / upcoming class today
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todaySorted = todayWeekEntries
    .filter((e) => e.dayOfWeek === todayIsoDay)
    .sort((a, b) => getNormalizedPeriod(a).start - getNormalizedPeriod(b).start);

  let liveClass: LiveClassStatus = { mode: 'none' };
  for (const entry of todaySorted) {
    const p = getNormalizedPeriod(entry);
    const startStr = PERIOD_SCHEDULE[p.start]?.start;
    const endStr = PERIOD_SCHEDULE[p.end]?.end;
    if (!startStr || !endStr) continue;
    const startMin = toMinutes(startStr);
    const endMin = toMinutes(endStr);
    if (nowMin >= startMin && nowMin < endMin) {
      const progressPct = Math.round(
        ((nowMin - startMin) / Math.max(1, endMin - startMin)) * 100
      );
      liveClass = {
        mode: 'ongoing',
        courseName: entry.courseName,
        room: entry.room,
        minutesLeft: endMin - nowMin,
        progressPct,
        startTime: startStr,
        endTime: endStr,
      };
      break;
    }
    if (nowMin < startMin) {
      liveClass = {
        mode: 'upcoming',
        courseName: entry.courseName,
        room: entry.room,
        minutesLeft: startMin - nowMin,
        startTime: startStr,
        endTime: endStr,
      };
      break;
    }
  }

  // 2. 20-week load wave + remaining classes + last class of semester
  const weeklyLoad: { week: number; count: number }[] = [];
  let remainingClasses = 0;
  let lastMeta: { week: number; dayOfWeek: number; courseName: string } | null = null;

  for (let w = 1; w <= totalWeeks; w++) {
    const official = snapshot.weeklyTimetablesByTerm?.[snapshot.term]?.[String(w)];
    const entries = Array.isArray(official)
      ? official
      : filterTimetableByWeek(fullTimetable, w);
    weeklyLoad.push({ week: w, count: entries.length });

    for (const e of entries) {
      const isFuture =
        w > todayWeek || (w === todayWeek && e.dayOfWeek > todayIsoDay);
      const endTime = PERIOD_SCHEDULE[getNormalizedPeriod(e).end]?.end;
      const isLaterToday =
        w === todayWeek &&
        e.dayOfWeek === todayIsoDay &&
        (!endTime || nowMin < toMinutes(endTime));
      if (isFuture || isLaterToday) {
        remainingClasses += 1;
      }
      if (
        !lastMeta ||
        w > lastMeta.week ||
        (w === lastMeta.week && e.dayOfWeek > lastMeta.dayOfWeek)
      ) {
        lastMeta = { week: w, dayOfWeek: e.dayOfWeek, courseName: e.courseName };
      }
    }
  }

  let lastClass: LastClassInfo | null = null;
  if (lastMeta) {
    const todayMonday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - (todayIsoDay - 1)
    );
    const targetDate = new Date(todayMonday);
    targetDate.setDate(
      todayMonday.getDate() + (lastMeta.week - todayWeek) * 7 + (lastMeta.dayOfWeek - 1)
    );
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const daysLeft = Math.round(
      (targetDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
    );
    lastClass = {
      courseName: lastMeta.courseName,
      week: lastMeta.week,
      dayOfWeek: lastMeta.dayOfWeek,
      dateStr: `${targetDate.getMonth() + 1}月${targetDate.getDate()}日`,
      daysLeft,
    };
  }

  // 3. Courses ending soon (max week is todayWeek or todayWeek + 1)
  const courseMaxWeek = new Map<string, number>();
  for (const e of fullTimetable) {
    const ws = getEffectiveWeeks(e);
    if (ws.length === 0) continue;
    const maxW = Math.max(...ws);
    const prev = courseMaxWeek.get(e.courseName) ?? 0;
    if (maxW > prev) courseMaxWeek.set(e.courseName, maxW);
  }
  const endingSoon = Array.from(courseMaxWeek.entries())
    .filter(([, maxW]) => maxW === todayWeek || maxW === todayWeek + 1)
    .map(([name]) => name);

  // 4. Fun stats for current week
  const early8Count = todayWeekEntries.filter(
    (e) => getNormalizedPeriod(e).start === 1
  ).length;
  const eveningCount = todayWeekEntries.filter(
    (e) => getNormalizedPeriod(e).start >= 9
  ).length;

  let busiestDay: { label: string; count: number } | null = null;
  const freeDays: string[] = [];
  for (let d = 1; d <= 7; d++) {
    const count = todayWeekEntries.filter((e) => e.dayOfWeek === d).length;
    if (count === 0) {
      freeDays.push(`周${SHORT_DAYS[d - 1]}`);
    } else if (!busiestDay || count > busiestDay.count) {
      busiestDay = { label: `周${SHORT_DAYS[d - 1]}`, count };
    }
  }

  return {
    todayWeek,
    totalWeeks,
    semesterProgressPct: Math.min(100, Math.round((todayWeek / totalWeeks) * 100)),
    liveClass,
    weeklyLoad,
    remainingClasses,
    lastClass,
    endingSoon,
    early8Count,
    eveningCount,
    busiestDay,
    freeDays,
  };
}
