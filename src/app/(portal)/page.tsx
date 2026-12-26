'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import {
  MapPin,
  User,
  ArrowUpRight,
  CalendarDays,
  BookOpenCheck,
  Radio,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Coffee,
  Flag,
  Clock,
  Award,
  TrendingUp,
} from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import {
  AnimatedNumber,
  AnimatedRing,
  BentoCard,
} from '@/components/MotionPrimitives';
import { BottomSheet } from '@/components/BottomSheet';
import { WeekTimetableGrid } from '@/components/WeekTimetableGrid';
import {
  PERIOD_SCHEDULE,
  cleanWeeksLabel,
  filterTimetableByWeek,
  getIsoDay,
  getNormalizedPeriod,
  getWeekForDate,
} from '@/lib/week';
import {
  computeTermInsights,
  findGradeForCourse,
  getEffectiveWeeks,
} from '@/lib/insights';
import { computeGpaStats } from '@/lib/jwxt/parsers/grades';
import type { TimetableEntry } from '@/lib/types';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const SHORT_DAYS = ['一', '二', '三', '四', '五', '六', '日'];

function getGreeting(hour: number): string {
  if (hour < 6) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function formatSyncTime(iso?: string): string {
  if (!iso) return '--';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatDayColumn(
  entries: TimetableEntry[],
  dayNum: number
): TimetableEntry[] {
  return entries
    .filter((t) => t.dayOfWeek === dayNum)
    .sort((a, b) => getNormalizedPeriod(a).start - getNormalizedPeriod(b).start);
}

function DayColumn({
  title,
  subtitle,
  items,
  accent,
  emptyText,
  className = '',
}: {
  title: string;
  subtitle: string;
  items: TimetableEntry[];
  accent: 'blue' | 'indigo';
  emptyText: string;
  className?: string;
}) {
  const badgeCls =
    accent === 'blue'
      ? 'bg-blue-50 text-blue-700'
      : 'bg-indigo-50 text-indigo-700';
  const dotCls = accent === 'blue' ? 'bg-blue-500' : 'bg-indigo-500';

  return (
    <div
      className={`flex min-h-0 flex-col rounded-2xl border border-slate-100/90 bg-white/75 p-3.5 ${className}`}
    >
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${dotCls}`} />
          <span className="text-xs font-bold text-slate-900">{title}</span>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${badgeCls}`}
        >
          {subtitle}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl bg-slate-50/70 py-8 text-center text-slate-400">
          <Coffee className="mb-1.5 h-5 w-5 opacity-60" />
          <span className="text-xs">{emptyText}</span>
        </div>
      ) : (
        <div className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
          {items.map((item, idx) => {
            const period = getNormalizedPeriod(item);
            const weeksLabel = cleanWeeksLabel(item.weeksText);
            return (
              <motion.div
                key={`${item.courseName}-${period.start}-${idx}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.02)]"
              >
                <div
                  className={`flex w-12 shrink-0 flex-col items-center justify-center rounded-lg py-1 text-center ${badgeCls}`}
                >
                  <span className="text-[11px] font-bold tabular-nums leading-tight">
                    {PERIOD_SCHEDULE[period.start]?.start || `${period.start}节`}
                  </span>
                  <span className="text-[9px] tabular-nums opacity-80">
                    {period.start}-{period.end}节
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-900">
                    {item.courseName}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
                    {item.room && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-2.5 w-2.5 text-slate-400" />
                        {item.room}
                      </span>
                    )}
                    {item.teacher && (
                      <span className="inline-flex items-center gap-0.5">
                        <User className="h-2.5 w-2.5 text-slate-400" />
                        {item.teacher}
                      </span>
                    )}
                    {weeksLabel && (
                      <span className="text-slate-400">{weeksLabel}</span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  const { snapshot, liveSession, loadingWeek, openReconnect, loadWeekTimetable } =
    usePortal();
  const router = useRouter();
  const [cardMode, setCardMode] = useState<'daily' | 'week'>('daily');
  const [mobileDayTab, setMobileDayTab] = useState<'today' | 'tomorrow' | 'week'>('today');
  const [chartMode, setChartMode] = useState<'days' | 'weeks'>('days');
  const [gradeTab, setGradeTab] = useState<'recent' | 'top'>('recent');
  const [selectedCourse, setSelectedCourse] = useState<TimetableEntry | null>(null);

  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  const todayIsoDay = getIsoDay(now);
  const tomorrowIsoDay = getIsoDay(tomorrow);

  const insights = useMemo(() => computeTermInsights(snapshot, now), [snapshot]);
  const gpaStats = useMemo(
    () => computeGpaStats(snapshot.grades || []),
    [snapshot.grades]
  );

  const todayWeek = insights.todayWeek;
  const tomorrowWeek = getWeekForDate(
    tomorrow,
    snapshot.term,
    snapshot.currentWeek,
    snapshot.weekAnchorDate
  );

  const [peekWeek, setPeekWeek] = useState<number>(todayWeek);

  const fullTimetable =
    snapshot.timetablesByTerm?.[snapshot.term] || snapshot.timetable || [];

  const getWeekEntries = (w: number): TimetableEntry[] => {
    const official = snapshot.weeklyTimetablesByTerm?.[snapshot.term]?.[String(w)];
    if (Array.isArray(official)) return official;
    return filterTimetableByWeek(fullTimetable, w);
  };

  const todayEntries = useMemo(
    () => formatDayColumn(getWeekEntries(todayWeek), todayIsoDay),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot, todayWeek, todayIsoDay]
  );
  const tomorrowEntries = useMemo(
    () => formatDayColumn(getWeekEntries(tomorrowWeek), tomorrowIsoDay),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot, tomorrowWeek, tomorrowIsoDay]
  );
  const peekWeekEntries = useMemo(
    () => getWeekEntries(peekWeek),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot, peekWeek]
  );
  const currentWeekEntries = useMemo(
    () => getWeekEntries(todayWeek),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot, todayWeek]
  );

  const dayCounts = useMemo(
    () =>
      [1, 2, 3, 4, 5, 6, 7].map((d) => ({
        day: d,
        label: SHORT_DAYS[d - 1],
        count: currentWeekEntries.filter((t) => t.dayOfWeek === d).length,
      })),
    [currentWeekEntries]
  );
  const maxDayCount = Math.max(1, ...dayCounts.map((d) => d.count));
  const maxWeekCount = Math.max(1, ...insights.weeklyLoad.map((w) => w.count));

  const termPlan = snapshot.plan.filter((c) => c.term === snapshot.term);
  const rawActivePlan = termPlan.length > 0 ? termPlan : snapshot.plan;

  // Filter to courses actually taken this term using timetable (preferred) or grades
  const effectiveTermPlan = useMemo(() => {
    if (fullTimetable.length > 0) {
      const ttNames = new Set(fullTimetable.map((t) => t.courseName.trim()));
      const matched = rawActivePlan.filter((c) =>
        ttNames.has(c.courseName.trim())
      );
      if (matched.length > 0) return matched;
    }
    const termGrades = (snapshot.grades || []).filter(
      (g) => g.term === snapshot.term
    );
    if (termGrades.length > 0) {
      const gradeCodes = new Set(
        termGrades.map((g) => g.courseCode.trim()).filter(Boolean)
      );
      const gradeNames = new Set(termGrades.map((g) => g.courseName.trim()));
      const matched = rawActivePlan.filter(
        (c) =>
          (c.courseCode && gradeCodes.has(c.courseCode.trim())) ||
          gradeNames.has(c.courseName.trim())
      );
      if (matched.length > 0) return matched;
    }
    return rawActivePlan;
  }, [rawActivePlan, fullTimetable, snapshot.grades, snapshot.term]);

  const examCourses = useMemo(
    () =>
      effectiveTermPlan
        .filter((c) => c.assessment === '考试')
        .sort(
          (a, b) =>
            (b.credits || 0) - (a.credits || 0) ||
            a.courseName.localeCompare(b.courseName, 'zh-CN')
        ),
    [effectiveTermPlan]
  );
  const inspectCourses = useMemo(
    () => effectiveTermPlan.filter((c) => c.assessment === '考查'),
    [effectiveTermPlan]
  );
  const examTotalCredits = useMemo(
    () =>
      Math.round(
        examCourses.reduce((s, c) => s + (c.credits || 0), 0) * 10
      ) / 10,
    [examCourses]
  );

  // Teacher & max week metadata per course name from current term timetable
  const examCourseMeta = useMemo(() => {
    const map = new Map<string, { teachers: Set<string>; maxWeek: number }>();
    for (const entry of fullTimetable) {
      const key = entry.courseName.trim();
      if (!key) continue;
      const cur = map.get(key) || { teachers: new Set<string>(), maxWeek: 0 };
      if (entry.teacher?.trim()) cur.teachers.add(entry.teacher.trim());
      const ws = getEffectiveWeeks(entry);
      if (ws.length > 0) {
        const mw = Math.max(...ws);
        if (mw > cur.maxWeek) cur.maxWeek = mw;
      }
      map.set(key, cur);
    }
    return map;
  }, [fullTimetable]);

  // Grade overview analytics for right-column card
  const allGrades = snapshot.grades || [];
  const termGpaList = useMemo(() => {
    const grouped = new Map<string, typeof allGrades>();
    for (const g of allGrades) {
      const list = grouped.get(g.term) || [];
      list.push(g);
      grouped.set(g.term, list);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([term, list]) => {
        const withGpa = list.filter((x) => x.gpa !== null && x.credits > 0);
        const totalCr = withGpa.reduce((s, x) => s + x.credits, 0);
        const weightedGpa =
          totalCr > 0
            ? withGpa.reduce((s, x) => s + (x.gpa || 0) * x.credits, 0) / totalCr
            : null;
        const withScore = list.filter(
          (x) => x.numericScore !== null && x.credits > 0
        );
        const scoreCr = withScore.reduce((s, x) => s + x.credits, 0);
        const weightedAvg =
          scoreCr > 0
            ? withScore.reduce((s, x) => s + (x.numericScore || 0) * x.credits, 0) /
              scoreCr
            : null;
        const shortTerm = term.replace(/^20(\d\d)-20(\d\d)-/, '$1-$2-');
        return { term, shortTerm, count: list.length, weightedGpa, weightedAvg };
      });
  }, [allGrades]);

  const scoreBands = useMemo(() => {
    let b90 = 0;
    let b80 = 0;
    let b70 = 0;
    let bLow = 0;
    for (const g of allGrades) {
      if (g.numericScore === null) continue;
      if (g.numericScore >= 90) b90 += 1;
      else if (g.numericScore >= 80) b80 += 1;
      else if (g.numericScore >= 70) b70 += 1;
      else bLow += 1;
    }
    return {
      b90,
      b80,
      b70,
      bLow,
      totalNumeric: b90 + b80 + b70 + bLow,
    };
  }, [allGrades]);

  const sortedGrades = useMemo(() => {
    const copy = [...allGrades];
    if (gradeTab === 'top') {
      return copy.sort(
        (a, b) =>
          (b.numericScore ?? -1) - (a.numericScore ?? -1) ||
          (b.gpa ?? -1) - (a.gpa ?? -1)
      );
    }
    return copy.sort((a, b) => b.term.localeCompare(a.term));
  }, [allGrades, gradeTab]);

  // Curriculum dual-layer credit calculation (fall back to active term plan credits if inProgressCredits=0)
  const curriculum = snapshot.curriculum;
  const curTotal = curriculum?.totalRequiredCredits || 0;
  const curEarned = curriculum?.totalEarnedCredits || 0;
  const curInProg = curriculum?.totalInProgressCredits || 0;
  const curProgress =
    curTotal > 0 ? Math.min(100, (curEarned / curTotal) * 100) : 0;

  const subtitle = [
    snapshot.profile.studentId,
    snapshot.profile.className || snapshot.profile.major,
    snapshot.profile.college,
  ]
    .filter(Boolean)
    .join(' · ');

  async function handleStepWeek(delta: number) {
    const next = Math.max(1, Math.min(20, peekWeek + delta));
    setPeekWeek(next);
    await loadWeekTimetable(next);
  }

  function handleMobileScheduleSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    const order: ('today' | 'tomorrow' | 'week')[] = ['today', 'tomorrow', 'week'];
    const idx = order.indexOf(mobileDayTab);
    if (info.offset.x < -55 || info.velocity.x < -300) {
      if (idx < order.length - 1) {
        const next = order[idx + 1];
        setMobileDayTab(next);
        if (next === 'week') loadWeekTimetable(peekWeek);
      }
    } else if (info.offset.x > 55 || info.velocity.x > 300) {
      if (idx > 0) setMobileDayTab(order[idx - 1]);
    }
  }

  return (
    <div className="space-y-4">
      {/* Greeting Header */}
      <div className="flex flex-col gap-2 px-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {getGreeting(now.getHours())}，{snapshot.profile.name}
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            {subtitle || `当前学期 ${snapshot.term}`}
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/75 px-3 py-1 text-xs font-medium tabular-nums text-slate-600 shadow-xs ring-1 ring-slate-200/60">
          <CalendarDays className="h-3.5 w-3.5 text-blue-500" />
          <span>
            {now.getFullYear()}年{now.getMonth() + 1}月{now.getDate()}日 ·{' '}
            {WEEKDAYS[now.getDay()]} · 第 {todayWeek} 周
          </span>
        </div>
      </div>

      {/* Live Class Countdown / Semester End Countdown Banner */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel flex flex-col gap-3 rounded-[20px] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        {insights.liveClass.mode === 'ongoing' ? (
          <div className="flex flex-1 items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Clock className="h-4 w-4 animate-pulse" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-blue-700">正在上课</span>
                <span className="truncate font-semibold text-slate-900">
                  {insights.liveClass.courseName}
                </span>
                {insights.liveClass.room && (
                  <span className="text-slate-500">@{insights.liveClass.room}</span>
                )}
                <span className="tabular-nums font-medium text-blue-600">
                  距下课 {insights.liveClass.minutesLeft} 分钟
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-blue-100">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${insights.liveClass.progressPct || 0}%` }}
                  className="h-full rounded-full bg-blue-600"
                />
              </div>
            </div>
          </div>
        ) : insights.liveClass.mode === 'upcoming' ? (
          <div className="flex items-center gap-2.5 text-xs">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <Clock className="h-3.5 w-3.5" />
            </span>
            <span className="font-semibold text-slate-900">
              下一节课：{insights.liveClass.courseName}
            </span>
            <span className="text-slate-500">
              {insights.liveClass.startTime}
              {insights.liveClass.room ? ` · ${insights.liveClass.room}` : ''}
            </span>
            <span className="rounded-full bg-sky-50 px-2 py-0.5 font-semibold tabular-nums text-sky-700">
              {insights.liveClass.minutesLeft! >= 60
                ? `${Math.floor(insights.liveClass.minutesLeft! / 60)}小时${insights.liveClass.minutesLeft! % 60}分后`
                : `${insights.liveClass.minutesLeft}分钟后`}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Flag className="h-3.5 w-3.5" />
            </span>
            <span className="font-semibold text-slate-800">
              本学期进度 {insights.todayWeek}/{insights.totalWeeks} 周
            </span>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold tabular-nums text-indigo-700">
              {insights.semesterProgressPct}%
            </span>
            {insights.lastClass && (
              <span className="text-slate-500">
                距收官课《{insights.lastClass.courseName}》
                {insights.lastClass.daysLeft > 0 ? (
                  <strong className="ml-1 tabular-nums text-slate-900">
                    {insights.lastClass.daysLeft} 天
                  </strong>
                ) : (
                  '（已结课）'
                )}
              </span>
            )}
          </div>
        )}

        <div className="flex shrink-0 items-center gap-3 text-[11px] text-slate-500">
          <span className="tabular-nums">
            剩余 <strong className="text-slate-900">{insights.remainingClasses}</strong> 节大课
          </span>
          {insights.lastClass && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 tabular-nums text-slate-600">
              结课 {insights.lastClass.dateStr}
            </span>
          )}
        </div>
      </motion.div>

      {/* Row 1: Today/Tomorrow + Curriculum & GPA */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Card 1: Two-Column Today & Tomorrow + Toggle to Week (7 cols, fixed desktop height) */}
        <BentoCard delay={0.04} className="flex flex-col lg:col-span-7 lg:h-[720px]">
          <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <CalendarDays className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {cardMode === 'daily' ? '今日与明日' : `第 ${peekWeek} 周课表`}
                  </h2>
                  <p className="text-[11px] tabular-nums text-slate-400">
                    {snapshot.term} ·{' '}
                    {cardMode === 'daily'
                      ? `今日 ${todayEntries.length} 节 · 明日 ${tomorrowEntries.length} 节`
                      : `本周共 ${peekWeekEntries.length} 节排课`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden rounded-full bg-slate-100/90 p-0.5 md:flex">
                  {([
                    ['daily', '今 / 明日'],
                    ['week', '本周课表'],
                  ] as const).map(([mode, label]) => {
                    const active = cardMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setCardMode(mode);
                          if (mode === 'week') loadWeekTimetable(peekWeek);
                        }}
                        className={`relative rounded-full px-3 py-1 text-[11px] font-medium transition ${
                          active
                            ? 'text-slate-900'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="home-kb-mode"
                            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                            className="absolute inset-0 rounded-full bg-white shadow-xs"
                          />
                        )}
                        <span className="relative z-10 whitespace-nowrap">{label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/timetable')}
                  title="打开完整学期理论课表"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100/80 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Mobile Dedicated 3-tab Swipeable Schedule (md:hidden) */}
            <div className="md:hidden">
              <div className="mb-3 flex rounded-2xl bg-slate-100/90 p-1">
                {([
                  ['today', `今日 (${todayEntries.length})`],
                  ['tomorrow', `明日 (${tomorrowEntries.length})`],
                  ['week', '本周'],
                ] as const).map(([tab, label]) => {
                  const active = mobileDayTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setMobileDayTab(tab);
                        if (tab === 'week') loadWeekTimetable(peekWeek);
                      }}
                      className={`relative flex-1 rounded-xl py-2 text-xs font-medium transition ${
                        active ? 'text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="mobile-home-sched-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                          className="absolute inset-0 rounded-xl bg-white shadow-xs"
                        />
                      )}
                      <span className="relative z-10 tabular-nums">{label}</span>
                    </button>
                  );
                })}
              </div>

              <motion.div
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={handleMobileScheduleSwipe}
                className="touch-pan-y"
              >
                <AnimatePresence mode="wait">
                  {mobileDayTab === 'today' ? (
                    <motion.div
                      key="mob-today"
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 12 }}
                      transition={{ duration: 0.16 }}
                    >
                      <DayColumn
                        title={`今日 · ${WEEKDAYS[now.getDay()]}`}
                        subtitle={`第${todayWeek}周`}
                        items={todayEntries}
                        accent="blue"
                        emptyText="今天没有课程，好好休息"
                      />
                    </motion.div>
                  ) : mobileDayTab === 'tomorrow' ? (
                    <motion.div
                      key="mob-tomorrow"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.16 }}
                    >
                      <DayColumn
                        title={`明日 · ${WEEKDAYS[tomorrow.getDay()]}`}
                        subtitle={`第${tomorrowWeek}周`}
                        items={tomorrowEntries}
                        accent="indigo"
                        emptyText="明天没有排课"
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="mob-week"
                      initial={{ opacity: 0, x: 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-2.5"
                    >
                      <div className="flex items-center justify-between rounded-xl bg-slate-50/90 px-3 py-2">
                        <button
                          type="button"
                          onClick={() => handleStepWeek(-1)}
                          disabled={peekWeek <= 1}
                          className="rounded-lg p-1.5 text-slate-500 active:bg-white disabled:opacity-30"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums text-slate-700">
                          <span>第 {peekWeek} 周</span>
                          {loadingWeek === peekWeek && (
                            <Loader2 className="h-3 w-3 animate-spin text-blue-500" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStepWeek(1)}
                          disabled={peekWeek >= 20}
                          className="rounded-lg p-1.5 text-slate-500 active:bg-white disabled:opacity-30"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                      {peekWeekEntries.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-50/70 py-8 text-center text-slate-400">
                          <Coffee className="mb-1.5 h-5 w-5 opacity-60" />
                          <span className="text-xs">第 {peekWeek} 周暂无课程安排</span>
                        </div>
                      ) : (
                        <WeekTimetableGrid
                          entries={peekWeekEntries}
                          week={peekWeek}
                          term={snapshot.term}
                          syncedWeek={snapshot.currentWeek}
                          syncedAnchorDate={snapshot.weekAnchorDate}
                          compact
                          onSelectCourse={setSelectedCourse}
                        />
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
              <p className="mt-2 text-center text-[10px] text-slate-400">
                左右滑动可切换 今日 / 明日 / 本周
              </p>
            </div>

            {/* Desktop Two-Column Today & Tomorrow + Week View (hidden md:flex) */}
            <div className="hidden md:flex md:min-h-0 md:flex-1 md:flex-col">
              <AnimatePresence mode="wait">
                {cardMode === 'daily' ? (
                  <motion.div
                    key="daily-view"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="grid h-full min-h-0 grid-cols-1 gap-3 md:grid-cols-2"
                  >
                    <DayColumn
                      title={`今日 · ${WEEKDAYS[now.getDay()]}`}
                      subtitle={`第${todayWeek}周`}
                      items={todayEntries}
                      accent="blue"
                      emptyText="今天没有课程，好好休息"
                      className="h-full"
                    />
                    <DayColumn
                      title={`明日 · ${WEEKDAYS[tomorrow.getDay()]}`}
                      subtitle={`第${tomorrowWeek}周`}
                      items={tomorrowEntries}
                      accent="indigo"
                      emptyText="明天没有排课"
                      className="h-full"
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key="week-view"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="flex h-full min-h-0 flex-col gap-3"
                  >
                    <div className="flex shrink-0 items-center justify-between rounded-xl bg-slate-50/80 px-3 py-1.5">
                      <button
                        type="button"
                        onClick={() => handleStepWeek(-1)}
                        disabled={peekWeek <= 1}
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-white disabled:opacity-30"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums text-slate-700">
                        <span>第 {peekWeek} 周</span>
                        {loadingWeek === peekWeek && (
                          <Loader2 className="h-3 w-3 animate-spin text-blue-500" />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStepWeek(1)}
                        disabled={peekWeek >= 20}
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-white disabled:opacity-30"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    {peekWeekEntries.length === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center rounded-2xl bg-slate-50/70 py-10 text-center text-slate-400">
                        <Coffee className="mb-1.5 h-5 w-5 opacity-60" />
                        <span className="text-xs">第 {peekWeek} 周暂无课程安排</span>
                      </div>
                    ) : (
                      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
                        <WeekTimetableGrid
                          entries={peekWeekEntries}
                          week={peekWeek}
                          term={snapshot.term}
                          syncedWeek={snapshot.currentWeek}
                          syncedAnchorDate={snapshot.weekAnchorDate}
                          compact
                          onSelectCourse={setSelectedCourse}
                        />
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

          {/* Fun Stats & Ending Soon Strip */}
          <div className="mt-3 flex shrink-0 flex-wrap items-center gap-1.5 border-t border-slate-100/80 pt-3 text-[11px]">
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-medium tabular-nums text-amber-700">
              本周早八 {insights.early8Count} 次
            </span>
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 font-medium tabular-nums text-violet-700">
              晚课 {insights.eveningCount} 次
            </span>
            {insights.busiestDay && (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-medium text-rose-700">
                最忙 {insights.busiestDay.label}（{insights.busiestDay.count}节）
              </span>
            )}
            {insights.freeDays.length > 0 && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700">
                摸鱼日 {insights.freeDays.slice(0, 3).join('/')}
                {insights.freeDays.length > 3 ? '…' : ''}
              </span>
            )}
            {insights.endingSoon.length > 0 && (
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-medium text-sky-700">
                即将结课：{insights.endingSoon.slice(0, 2).join('、')}
                {insights.endingSoon.length > 2 ? '…' : ''}
              </span>
            )}
          </div>
        </BentoCard>

        {/* Right Column: Stacked Curriculum Card + Grade Overview Card (5 cols) */}
        <div className="flex flex-col gap-4 lg:col-span-5 lg:h-[720px]">
          {/* Card 2: Curriculum Dual-Layer Progress & GPA */}
          <BentoCard
            delay={0.08}
            onClick={() => router.push('/curriculum')}
            className="flex shrink-0 flex-col justify-between"
          >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Award className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  培养方案 & 绩点
                </h2>
                <p className="text-[11px] text-slate-400">
                  双层进度条：已修 + 本学期在修
                </p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>

          <div className="my-4 flex items-center justify-between gap-4">
            <AnimatedRing
              progress={curProgress}
              size={112}
              strokeWidth={10}
              color="#4f46e5"
              trackColor="#e2e8f0"
            >
              <div className="text-xl font-bold text-slate-900">
                <AnimatedNumber value={Math.round(curProgress)} suffix="%" />
              </div>
              <div className="text-[10px] text-slate-400">
                {curEarned}/{curTotal}
              </div>
            </AnimatedRing>

            <div className="grid flex-1 grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-blue-50/70 p-3">
                <div className="text-[10px] font-medium text-indigo-500">
                  加权绩点 GPA
                </div>
                <div className="mt-0.5 text-2xl font-bold tabular-nums text-indigo-900">
                  {gpaStats.weightedGpa !== null ? (
                    <AnimatedNumber value={gpaStats.weightedGpa} decimals={2} />
                  ) : (
                    <span className="text-base font-medium text-slate-400">待同步</span>
                  )}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3">
                <div className="text-[10px] font-medium text-slate-400">
                  加权均分
                </div>
                <div className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">
                  {gpaStats.averageScore !== null ? (
                    <AnimatedNumber value={gpaStats.averageScore} decimals={1} />
                  ) : (
                    <span className="text-base font-medium text-slate-400">--</span>
                  )}
                </div>
              </div>
              {curInProg > 0 && (
                <div className="col-span-2 rounded-xl bg-sky-50/70 px-3 py-1.5 text-[11px] font-medium text-sky-700">
                  <BookOpenCheck className="mr-1 inline h-3 w-3" />
                  本学期在修 +{curInProg} 学分，修完后总计{' '}
                  {Math.round((curEarned + curInProg) * 10) / 10} 学分
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {(curriculum?.categories || []).map((cat) => {
              const earnedPct =
                cat.requiredCredits > 0
                  ? Math.min(100, (cat.earnedCredits / cat.requiredCredits) * 100)
                  : 0;
              const expectedPct =
                cat.requiredCredits > 0
                  ? Math.min(
                      100,
                      ((cat.earnedCredits + cat.inProgressCredits) /
                        cat.requiredCredits) *
                        100
                    )
                  : 0;
              const gap = Math.max(
                0,
                Math.round((cat.requiredCredits - cat.earnedCredits) * 10) / 10
              );
              return (
                <div key={cat.name}>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="truncate pr-2 font-medium text-slate-700">
                      {cat.name}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                      <span className="text-slate-500">
                        {cat.earnedCredits}/{cat.requiredCredits}
                      </span>
                      {gap > 0 ? (
                        <span className="rounded bg-amber-50 px-1.5 py-0.2 text-[10px] font-semibold text-amber-700">
                          缺{gap}
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700">
                          已满
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="relative h-2 overflow-hidden rounded-full bg-slate-100">
                    {expectedPct > earnedPct && (
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${expectedPct}%` }}
                        transition={{ type: 'spring', stiffness: 70, damping: 18, delay: 0.2 }}
                        className="absolute inset-y-0 left-0 rounded-full bg-sky-200"
                      />
                    )}
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${earnedPct}%` }}
                      transition={{ type: 'spring', stiffness: 80, damping: 18, delay: 0.15 }}
                      className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-indigo-500 to-blue-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>

          {/* Card 2B: Grade Overview Module (fills remaining right column height) */}
          <BentoCard
            delay={0.11}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    成绩概览
                  </h2>
                  <p className="text-[11px] tabular-nums text-slate-400">
                    已出分 {allGrades.length} 门 · 各学期绩点与分数段
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex rounded-full bg-slate-100/90 p-0.5">
                  {([
                    ['recent', '最新'],
                    ['top', '高分'],
                  ] as const).map(([tab, label]) => {
                    const active = gradeTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setGradeTab(tab)}
                        className={`relative rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                          active
                            ? 'text-slate-900'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="home-grade-tab"
                            transition={{
                              type: 'spring',
                              stiffness: 420,
                              damping: 30,
                            }}
                            className="absolute inset-0 rounded-full bg-white shadow-xs"
                          />
                        )}
                        <span className="relative z-10">{label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => router.push('/curriculum')}
                  title="查看完整培养方案与成绩"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100/80 text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-600"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {allGrades.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-2xl bg-slate-50/70 py-8 text-center text-slate-400">
                <TrendingUp className="mb-1.5 h-5 w-5 opacity-60" />
                <span className="text-xs">暂未同步到成绩记录</span>
              </div>
            ) : (
              <>
                {/* Per-term GPA Chips */}
                {termGpaList.length > 0 && (
                  <div className="mb-2.5 flex shrink-0 flex-wrap gap-1.5">
                    {termGpaList.map((tg) => (
                      <div
                        key={tg.term}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 text-[10px] tabular-nums ring-1 ring-slate-200/60"
                      >
                        <span className="font-semibold text-slate-700">
                          {tg.shortTerm}
                        </span>
                        {tg.weightedGpa !== null && (
                          <span className="font-semibold text-indigo-600">
                            GPA {tg.weightedGpa.toFixed(2)}
                          </span>
                        )}
                        {tg.weightedAvg !== null && (
                          <span className="text-slate-400">
                            {tg.weightedAvg.toFixed(1)}分
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Score Band Distribution */}
                {scoreBands.totalNumeric > 0 && (
                  <div className="mb-2.5 shrink-0 space-y-1.5">
                    <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-100">
                      {scoreBands.b90 > 0 && (
                        <div
                          style={{
                            width: `${(scoreBands.b90 / scoreBands.totalNumeric) * 100}%`,
                          }}
                          className="h-full bg-emerald-400"
                        />
                      )}
                      {scoreBands.b80 > 0 && (
                        <div
                          style={{
                            width: `${(scoreBands.b80 / scoreBands.totalNumeric) * 100}%`,
                          }}
                          className="h-full bg-blue-400"
                        />
                      )}
                      {scoreBands.b70 > 0 && (
                        <div
                          style={{
                            width: `${(scoreBands.b70 / scoreBands.totalNumeric) * 100}%`,
                          }}
                          className="h-full bg-amber-400"
                        />
                      )}
                      {scoreBands.bLow > 0 && (
                        <div
                          style={{
                            width: `${(scoreBands.bLow / scoreBands.totalNumeric) * 100}%`,
                          }}
                          className="h-full bg-rose-400"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] tabular-nums text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        90+ {scoreBands.b90}门
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                        80-89 {scoreBands.b80}门
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        70-79 {scoreBands.b70}门
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                        &lt;70 {scoreBands.bLow}门
                      </span>
                    </div>
                  </div>
                )}

                {/* Scrollable Grade Rows */}
                <div className="max-h-[220px] min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 lg:max-h-none">
                  {sortedGrades.map((g, idx) => {
                    const num = g.numericScore;
                    const scoreCls =
                      num === null
                        ? 'bg-slate-100 text-slate-700'
                        : num >= 90
                        ? 'bg-emerald-50 text-emerald-700'
                        : num >= 80
                        ? 'bg-blue-50 text-blue-700'
                        : num >= 70
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-rose-50 text-rose-700';
                    const shortTerm = g.term.replace(/^20(\d\d)-20(\d\d)-/, '$1-$2-');
                    return (
                      <div
                        key={`${g.term}-${g.courseCode}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white/80 px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-semibold text-slate-800">
                            {g.courseName}
                          </div>
                          <div className="text-[10px] tabular-nums text-slate-400">
                            {shortTerm} · {g.credits} 学分
                            {g.gpa !== null ? ` · 绩点 ${g.gpa.toFixed(1)}` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold tabular-nums ${scoreCls}`}
                        >
                          {g.score}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </BentoCard>
        </div>
      </div>

      {/* Row 2: Rhythm + 20-Week Wave (6) | High-Credit GPA Weights + Assessment (6) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Card 3: Weekly Rhythm & 20-Week Load Wave */}
        <BentoCard delay={0.14} className="flex flex-col justify-between lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {chartMode === 'days'
                  ? `第 ${todayWeek} 周课表节奏`
                  : `全学期 ${insights.totalWeeks} 周波动曲线`}
              </h2>
              <p className="text-[11px] text-slate-400">
                {chartMode === 'days'
                  ? `本周共 ${currentWeekEntries.length} 节排课`
                  : '高亮柱条为当前教学周'}
              </p>
            </div>
            <div className="flex rounded-full bg-slate-100/90 p-0.5">
              {([
                ['days', '本周每天'],
                ['weeks', '20周走势'],
              ] as const).map(([m, label]) => {
                const active = chartMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChartMode(m)}
                    className={`relative rounded-full px-3 py-1 text-[11px] font-medium transition ${
                      active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="rhythm-mode"
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        className="absolute inset-0 rounded-full bg-white shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {chartMode === 'days' ? (
            <div className="flex h-36 items-end justify-between gap-2.5 px-1">
              {dayCounts.map((d) => {
                const heightPct =
                  d.count > 0 ? Math.max(22, (d.count / maxDayCount) * 100) : 10;
                const isToday = d.day === todayIsoDay;
                return (
                  <div
                    key={d.day}
                    className="group flex flex-1 flex-col items-center gap-1.5"
                  >
                    <span className="text-[10px] font-semibold tabular-nums text-slate-500">
                      {d.count > 0 ? d.count : ''}
                    </span>
                    <div className="flex h-24 w-full items-end">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${heightPct}%` }}
                        whileHover={{ scaleY: 1.07 }}
                        transition={{
                          type: 'spring',
                          stiffness: 180,
                          damping: 18,
                          delay: d.day * 0.03,
                        }}
                        style={{ originY: 1 }}
                        className={`w-full rounded-xl ${
                          d.count === 0
                            ? 'bg-slate-100'
                            : isToday
                            ? 'bg-gradient-to-t from-blue-600 to-sky-400 shadow-md shadow-blue-500/25'
                            : 'bg-blue-100 group-hover:bg-blue-300'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        isToday ? 'text-blue-600' : 'text-slate-400'
                      }`}
                    >
                      {d.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex h-36 items-end justify-between gap-1 px-0.5">
              {insights.weeklyLoad.map((w) => {
                const heightPct =
                  w.count > 0 ? Math.max(18, (w.count / maxWeekCount) * 100) : 8;
                const isNow = w.week === todayWeek;
                const isPast = w.week < todayWeek;
                return (
                  <div
                    key={w.week}
                    title={`第 ${w.week} 周：${w.count} 节`}
                    className="group flex flex-1 flex-col items-center gap-1"
                  >
                    <div className="flex h-28 w-full items-end">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${heightPct}%` }}
                        whileHover={{ scaleY: 1.12 }}
                        transition={{
                          type: 'spring',
                          stiffness: 200,
                          damping: 20,
                          delay: w.week * 0.015,
                        }}
                        style={{ originY: 1 }}
                        className={`w-full rounded-md transition-colors ${
                          isNow
                            ? 'bg-gradient-to-t from-indigo-600 to-sky-400 shadow-md shadow-indigo-500/30'
                            : isPast
                            ? 'bg-slate-200 group-hover:bg-slate-300'
                            : w.count > 0
                            ? 'bg-blue-200 group-hover:bg-blue-400'
                            : 'bg-slate-100'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[9px] tabular-nums ${
                        isNow ? 'font-bold text-indigo-600' : 'text-slate-400'
                      }`}
                    >
                      {w.week === 1 || w.week === 5 || w.week === 10 || w.week === 15 || w.week === 20 || isNow
                        ? w.week
                        : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </BentoCard>

        {/* Card 4: Exam Subjects for Active Term (no useless bars) */}
        <BentoCard
          delay={0.18}
          onClick={() => router.push('/plan')}
          className="lg:col-span-6"
        >
          <div className="mb-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
                <BookOpenCheck className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  本学期考试科目
                </h2>
                <p className="text-[11px] tabular-nums text-slate-400">
                  {snapshot.term} · 考试 {examCourses.length} 门（{examTotalCredits} 学分）· 考查 {inspectCourses.length} 门
                </p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </div>

          {examCourses.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-50/70 py-10 text-center text-slate-400">
              <BookOpenCheck className="mb-1.5 h-5 w-5 opacity-60" />
              <span className="text-xs">该学期暂无考试科目</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {examCourses.map((c, idx) => {
                const grade = findGradeForCourse(
                  snapshot.grades,
                  c.courseCode,
                  c.courseName
                );
                const meta = examCourseMeta.get(c.courseName.trim());
                const teacherText =
                  meta && meta.teachers.size > 0
                    ? Array.from(meta.teachers).slice(0, 2).join('/')
                    : '';
                const maxWeek = meta?.maxWeek || 0;
                const statusBadge =
                  maxWeek > 0
                    ? maxWeek < todayWeek
                      ? {
                          label: '已结课',
                          cls: 'bg-emerald-50 text-emerald-700',
                        }
                      : maxWeek === todayWeek
                      ? {
                          label: '本周结课',
                          cls: 'bg-amber-50 text-amber-700',
                        }
                      : {
                          label: `第${maxWeek}周结课`,
                          cls: 'bg-sky-50 text-sky-700',
                        }
                    : null;

                return (
                  <div
                    key={`${c.courseCode}-${idx}`}
                    className="flex flex-col gap-1.5 rounded-xl border border-slate-100 bg-white/85 px-3 py-2.5 transition hover:border-slate-200"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {c.courseName}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {grade?.score && (
                          <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-emerald-700">
                            {grade.score}
                            {/^\d+(\.\d+)?$/.test(grade.score) ? '分' : ''}
                          </span>
                        )}
                        <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-rose-700">
                          {c.credits} 学分
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                      <span className="inline-flex min-w-0 items-center gap-1 truncate">
                        {teacherText ? (
                          <>
                            <User className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                            <span className="truncate">{teacherText}</span>
                          </>
                        ) : (
                          <span>
                            {c.totalHours}学时 · {c.courseAttr}
                          </span>
                        )}
                      </span>
                      {statusBadge ? (
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium tabular-nums ${statusBadge.cls}`}
                        >
                          {statusBadge.label}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">
                          {c.courseAttr}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </BentoCard>
      </div>

      {/* Row 3: Compact Auto-Sync Bar */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={!liveSession.online ? openReconnect : undefined}
        className={`glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs ${
          !liveSession.online ? 'cursor-pointer hover:bg-amber-50/40' : ''
        }`}
      >
        <div className="flex items-center gap-2">
          <Radio
            className={`h-3.5 w-3.5 ${
              liveSession.online ? 'text-emerald-500' : 'text-amber-500'
            }`}
          />
          <span className="font-medium text-slate-700">
            {liveSession.online
              ? '后台每 5 分钟自动静默同步中'
              : '教务会话离线（显示本地缓存），点此重连恢复同步'}
          </span>
        </div>
        <div className="flex items-center gap-4 tabular-nums text-[11px] text-slate-500">
          <span>
            上次同步 {formatSyncTime(liveSession.lastSyncedAt || snapshot.lastSyncedAt)}
          </span>
          <span>
            已同步成绩 {snapshot.grades?.length || 0} 门
          </span>
          {liveSession.online && liveSession.nextSyncAt && (
            <span className="font-medium text-emerald-600">
              下次 {formatSyncTime(liveSession.nextSyncAt)}
            </span>
          )}
        </div>
      </motion.div>

      {/* Course Detail BottomSheet */}
      <BottomSheet
        open={Boolean(selectedCourse)}
        onClose={() => setSelectedCourse(null)}
        title={selectedCourse?.courseName}
        subtitle={
          selectedCourse
            ? (() => {
                const p = getNormalizedPeriod(selectedCourse);
                const startT = PERIOD_SCHEDULE[p.start]?.start;
                const endT = PERIOD_SCHEDULE[p.end]?.end;
                const timeRange = startT && endT ? ` · ${startT}-${endT}` : '';
                return `周${SHORT_DAYS[(selectedCourse.dayOfWeek || 1) - 1]} 第 ${p.start}-${p.end} 节${timeRange}`;
              })()
            : undefined
        }
      >
        {selectedCourse && (
          <div className="space-y-3 pb-2 text-sm text-slate-600">
            <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-400">教室</span>
              <span className="font-medium text-slate-800">
                {selectedCourse.room || '未填写'}
              </span>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-400">教师</span>
              <span className="font-medium text-slate-800">
                {selectedCourse.teacher || '未填写'}
              </span>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-400">周次</span>
              <span className="font-medium text-slate-800">
                {cleanWeeksLabel(selectedCourse.weeksText) || '全部周次'}
              </span>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
