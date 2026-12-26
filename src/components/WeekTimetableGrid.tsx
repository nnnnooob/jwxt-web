'use client';

import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { PERIOD_SCHEDULE, getNormalizedPeriod, getWeekDates } from '@/lib/week';
import type { TimetableEntry } from '@/lib/types';

const SHORT_DAYS = ['一', '二', '三', '四', '五', '六', '日'];
const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// Soft high-contrast course block palette with white text
const COURSE_COLORS = [
  '#3b82c4', // ocean blue
  '#eb6b88', // rose pink
  '#a57bf0', // soft lavender
  '#efa13a', // warm amber
  '#4cd5a9', // mint green
  '#4aa3df', // sky blue
  '#e85b78', // coral red
  '#36b5a8', // teal
];

function getCourseColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return COURSE_COLORS[h % COURSE_COLORS.length];
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

interface PositionedEntry {
  entry: TimetableEntry;
  start: number;
  end: number;
  lane: number;
  laneCount: number;
}

/**
 * Computes side-by-side layout lanes for overlapping entries on the same day.
 */
function layoutDayEntries(entries: TimetableEntry[]): PositionedEntry[] {
  const items = entries
    .map((entry) => {
      const p = getNormalizedPeriod(entry);
      const start = Math.max(1, Math.min(10, p.start));
      const end = Math.max(start, Math.min(10, p.end));
      return { entry, start, end };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const result: PositionedEntry[] = [];
  let cluster: typeof items = [];
  let clusterEnd = -1;

  function flushCluster() {
    if (cluster.length === 0) return;
    // Greedy lane assignment within overlapping cluster
    const laneEnds: number[] = [];
    const assigned: { item: (typeof items)[number]; lane: number }[] = [];
    for (const item of cluster) {
      let lane = laneEnds.findIndex((e) => e < item.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.end);
      } else {
        laneEnds[lane] = item.end;
      }
      assigned.push({ item, lane });
    }
    const laneCount = Math.max(1, laneEnds.length);
    for (const a of assigned) {
      result.push({
        entry: a.item.entry,
        start: a.item.start,
        end: a.item.end,
        lane: a.lane,
        laneCount,
      });
    }
    cluster = [];
    clusterEnd = -1;
  }

  for (const item of items) {
    if (cluster.length > 0 && item.start > clusterEnd) {
      flushCluster();
    }
    cluster.push(item);
    if (item.end > clusterEnd) clusterEnd = item.end;
  }
  flushCluster();

  return result;
}

export function WeekTimetableGrid({
  entries,
  week,
  term,
  syncedWeek,
  syncedAnchorDate,
  compact = false,
  onSelectCourse,
}: {
  entries: TimetableEntry[];
  week: number;
  term: string;
  syncedWeek?: number;
  syncedAnchorDate?: string;
  compact?: boolean;
  onSelectCourse: (entry: TimetableEntry) => void;
}) {
  const today = useMemo(() => new Date(), []);
  const weekDates = useMemo(
    () =>
      week > 0
        ? getWeekDates(week, term, syncedWeek, syncedAnchorDate)
        : null,
    [week, term, syncedWeek, syncedAnchorDate]
  );

  const dayColumns = useMemo(() => {
    return [1, 2, 3, 4, 5, 6, 7].map((dayNum) =>
      layoutDayEntries(entries.filter((e) => e.dayOfWeek === dayNum))
    );
  }, [entries]);

  const rowHeight = compact ? 44 : 54;
  const totalHeight = rowHeight * PERIODS.length;
  const monthNum = weekDates ? weekDates[0].getMonth() + 1 : null;

  return (
    <div className="w-full select-none overflow-hidden rounded-2xl bg-gradient-to-b from-slate-50/70 via-white/80 to-blue-50/40">
      {/* Header Row: Month badge + 7 Days */}
      <div className="grid grid-cols-[40px_repeat(7,minmax(0,1fr))] items-center border-b border-slate-200/45 py-2 sm:grid-cols-[48px_repeat(7,minmax(0,1fr))]">
        <div className="flex flex-col items-center justify-center leading-tight text-slate-700">
          {monthNum !== null ? (
            <>
              <span className="text-xs font-bold tabular-nums">{monthNum}</span>
              <span className="text-[10px] font-medium text-slate-500">月</span>
            </>
          ) : (
            <span className="text-[10px] font-semibold text-slate-500">节次</span>
          )}
        </div>

        {SHORT_DAYS.map((label, idx) => {
          const d = weekDates ? weekDates[idx] : null;
          const isToday = d ? isSameDay(d, today) : idx + 1 === (today.getDay() === 0 ? 7 : today.getDay());
          return (
            <div
              key={label}
              className="flex flex-col items-center justify-center gap-0.5"
            >
              <span
                className={`text-[11px] font-semibold ${
                  isToday ? 'text-slate-900' : 'text-slate-500'
                }`}
              >
                {label}
              </span>
              {d ? (
                <span
                  className={`inline-flex h-5 min-w-[22px] items-center justify-center rounded-md px-1 text-[10px] font-bold tabular-nums ${
                    isToday
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-400'
                  }`}
                >
                  {d.getDate()}
                </span>
              ) : (
                isToday && (
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-900" />
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Main Grid Body */}
      <div
        className="relative grid grid-cols-[40px_repeat(7,minmax(0,1fr))] sm:grid-cols-[48px_repeat(7,minmax(0,1fr))]"
        style={{ height: totalHeight }}
      >
        {/* Whisper-subtle horizontal period lines (no vertical grid lines!) */}
        <div className="pointer-events-none absolute inset-0 left-[40px] sm:left-[48px]">
          {PERIODS.map((p, i) => (
            <div
              key={p}
              style={{ top: i * rowHeight, height: rowHeight }}
              className={`border-b border-slate-200/30 ${
                p === 4 || p === 8 ? 'border-b-slate-300/45' : ''
              }`}
            />
          ))}
        </div>

        {/* Left Time Column */}
        <div className="relative flex flex-col">
          {PERIODS.map((p) => {
            const time = PERIOD_SCHEDULE[p];
            return (
              <div
                key={p}
                style={{ height: rowHeight }}
                className="flex flex-col items-center justify-center leading-none"
              >
                <span className="text-[11px] font-bold tabular-nums text-slate-700">
                  {p}
                </span>
                {time && (
                  <div className="mt-0.5 flex flex-col items-center text-[8.5px] leading-[1.15] tabular-nums text-slate-400">
                    <span>{time.start}</span>
                    <span>{time.end}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 7 Day Columns */}
        {dayColumns.map((positioned, dayIdx) => (
          <div key={dayIdx} className="relative h-full">
            {positioned.map((item, idx) => {
              const top = (item.start - 1) * rowHeight + 2;
              const height = (item.end - item.start + 1) * rowHeight - 4;
              const widthPct = 100 / Math.min(item.laneCount, 2);
              const isOverflow = item.laneCount > 2 && item.lane >= 1;
              if (item.lane >= 2) return null;

              const leftPct = item.lane * widthPct;
              const bg = getCourseColor(item.entry.courseName);
              const roomText = item.entry.room?.trim();

              return (
                <motion.button
                  key={`${item.entry.courseName}-${item.start}-${idx}`}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  whileHover={{ scale: 1.02, zIndex: 20 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                  onClick={() => onSelectCourse(item.entry)}
                  style={{
                    top,
                    height,
                    left: `calc(${leftPct}% + 1.5px)`,
                    width: `calc(${widthPct}% - 3px)`,
                    backgroundColor: bg,
                  }}
                  className="absolute z-10 flex flex-col items-start justify-start overflow-hidden rounded-[8px] px-1 py-1.5 text-left text-white shadow-sm ring-1 ring-white/25"
                >
                  <span
                    className={`w-full break-words font-semibold leading-[1.2] tracking-tight ${
                      compact
                        ? 'text-[9.5px] sm:text-[10.5px]'
                        : 'text-[10px] sm:text-[11.5px]'
                    }`}
                  >
                    {item.entry.courseName}
                  </span>
                  {roomText && (
                    <span
                      className={`mt-1 w-full break-words font-medium leading-[1.15] text-white/90 ${
                        compact
                          ? 'text-[8.5px] sm:text-[9.5px]'
                          : 'text-[9px] sm:text-[10px]'
                      }`}
                    >
                      @{roomText}
                    </span>
                  )}
                  {isOverflow && (
                    <span className="mt-auto self-end rounded bg-black/25 px-1 text-[8px] font-bold">
                      +{item.laneCount - 1}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
