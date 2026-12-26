'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import { MapPin, User, Loader2, Coffee } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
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
import type { TimetableEntry } from '@/lib/types';

const DAYS = [
  { num: 1, label: '周一', short: '一' },
  { num: 2, label: '周二', short: '二' },
  { num: 3, label: '周三', short: '三' },
  { num: 4, label: '周四', short: '四' },
  { num: 5, label: '周五', short: '五' },
  { num: 6, label: '周六', short: '六' },
  { num: 7, label: '周日', short: '日' },
];

const PALETTE = [
  'bg-sky-50/95 border-sky-200/80 text-sky-900',
  'bg-indigo-50/95 border-indigo-200/80 text-indigo-900',
  'bg-emerald-50/95 border-emerald-200/80 text-emerald-900',
  'bg-amber-50/95 border-amber-200/80 text-amber-900',
  'bg-rose-50/95 border-rose-200/80 text-rose-900',
  'bg-violet-50/95 border-violet-200/80 text-violet-900',
  'bg-teal-50/95 border-teal-200/80 text-teal-900',
  'bg-fuchsia-50/95 border-fuchsia-200/80 text-fuchsia-900',
];

function hashColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PALETTE[h % PALETTE.length];
}

function getPeriodRange(start: number, end: number): string {
  const s = PERIOD_SCHEDULE[start]?.start;
  const e = PERIOD_SCHEDULE[end]?.end;
  return s && e ? `${s}-${e}` : '';
}

export default function TimetablePage() {
  const { snapshot, loadingWeek, loadWeekTimetable } = usePortal();

  const currentWeek = getWeekForDate(
    new Date(),
    snapshot.term,
    snapshot.currentWeek,
    snapshot.weekAnchorDate
  );

  const [selectedWeek, setSelectedWeek] = useState<number>(currentWeek);
  const [activeDay, setActiveDay] = useState<number>(() => getIsoDay(new Date()));
  const [mobileMode, setMobileMode] = useState<'day' | 'grid'>('grid');
  const [detail, setDetail] = useState<TimetableEntry | null>(null);
  const activeWeekRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeWeekRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [selectedWeek]);

  const fullTimetable =
    snapshot.timetablesByTerm?.[snapshot.term] || snapshot.timetable || [];

  const isOfficialWeek =
    selectedWeek > 0 &&
    Array.isArray(
      snapshot.weeklyTimetablesByTerm?.[snapshot.term]?.[String(selectedWeek)]
    );

  const displayed = useMemo(() => {
    if (selectedWeek === 0) return fullTimetable;
    const official =
      snapshot.weeklyTimetablesByTerm?.[snapshot.term]?.[String(selectedWeek)];
    if (Array.isArray(official)) return official;
    return filterTimetableByWeek(fullTimetable, selectedWeek);
  }, [snapshot, fullTimetable, selectedWeek]);

  function handleSelectWeek(w: number) {
    setSelectedWeek(w);
    if (w > 0) loadWeekTimetable(w);
  }

  function handleDaySwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.x < -55 || info.velocity.x < -300) {
      setActiveDay((d) => Math.min(7, d + 1));
    } else if (info.offset.x > 55 || info.velocity.x > 300) {
      setActiveDay((d) => Math.max(1, d - 1));
    }
  }

  function handleWeekSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (selectedWeek === 0) return;
    if (info.offset.x < -65 || info.velocity.x < -350) {
      if (selectedWeek < 20) handleSelectWeek(selectedWeek + 1);
    } else if (info.offset.x > 65 || info.velocity.x > 350) {
      if (selectedWeek > 1) handleSelectWeek(selectedWeek - 1);
    }
  }

  const dayList = displayed
    .filter((t) => t.dayOfWeek === activeDay)
    .sort((a, b) => getNormalizedPeriod(a).start - getNormalizedPeriod(b).start);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            学期理论课表
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            {snapshot.term} ·{' '}
            {selectedWeek === 0
              ? `全部（${fullTimetable.length} 条）`
              : `第 ${selectedWeek} 周${
                  isOfficialWeek ? '（单周课表）' : '（周次匹配）'
                } · ${displayed.length} 条`}
            {loadingWeek === selectedWeek && (
              <Loader2 className="ml-2 inline h-3.5 w-3.5 animate-spin text-blue-500" />
            )}
          </p>
        </div>

        {/* Mobile View Switch: 整周 | 日视图 */}
        <div className="flex shrink-0 rounded-full bg-slate-100/90 p-0.5 md:hidden">
          {([
            ['grid', '整周'],
            ['day', '日视图'],
          ] as const).map(([m, label]) => {
            const active = mobileMode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMobileMode(m)}
                className={`relative rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  active ? 'text-slate-900' : 'text-slate-500'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="kb-mobile-mode"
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

      {/* Scrollable Week Pills (auto-centers active week) */}
      <div className="glass-panel no-scrollbar flex gap-1.5 overflow-x-auto rounded-2xl p-2">
        {[0, ...Array.from({ length: 20 }, (_, i) => i + 1)].map((w) => {
          const active = selectedWeek === w;
          const isCurrent = w === currentWeek;
          return (
            <button
              key={w}
              ref={active ? activeWeekRef : undefined}
              onClick={() => handleSelectWeek(w)}
              className={`relative shrink-0 rounded-xl px-3 py-2 text-xs font-medium tabular-nums transition active:scale-95 ${
                active ? 'text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="week-pill"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  className="absolute inset-0 rounded-xl bg-slate-900 shadow-sm"
                />
              )}
              <span className="relative z-10 flex items-center gap-1">
                {w === 0 ? '全部' : `第${w}周`}
                {isCurrent && !active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* MOBILE VIEWS */}
      <div className="md:hidden">
        {mobileMode === 'grid' ? (
          <motion.div
            drag={selectedWeek > 0 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.14}
            onDragEnd={handleWeekSwipe}
            className="touch-pan-y"
          >
            <div className="glass-panel overflow-hidden rounded-2xl p-1">
              <WeekTimetableGrid
                entries={displayed}
                week={selectedWeek}
                term={snapshot.term}
                syncedWeek={snapshot.currentWeek}
                syncedAnchorDate={snapshot.weekAnchorDate}
                onSelectCourse={setDetail}
              />
            </div>
            <p className="mt-2 text-center text-[10px] text-slate-400">
              {selectedWeek > 0 ? '左右滑动切换周次 · ' : ''}点击课程块查看详情
            </p>
          </motion.div>
        ) : (
          <div className="space-y-3">
            {/* 7-Day Selector Bar */}
            <div className="grid grid-cols-7 gap-1 rounded-2xl bg-white/75 p-1.5 shadow-xs ring-1 ring-slate-200/60">
              {DAYS.map((d) => {
                const active = activeDay === d.num;
                const count = displayed.filter((t) => t.dayOfWeek === d.num).length;
                return (
                  <button
                    key={d.num}
                    type="button"
                    onClick={() => setActiveDay(d.num)}
                    className={`relative flex flex-col items-center justify-center rounded-xl py-2 text-xs font-medium transition active:scale-95 ${
                      active ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobile-day-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        className="absolute inset-0 rounded-xl bg-slate-900 shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{d.short}</span>
                    <span
                      className={`relative z-10 mt-0.5 h-1 w-1 rounded-full ${
                        count > 0
                          ? active
                            ? 'bg-sky-300'
                            : 'bg-blue-500'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Swipeable Day Timeline */}
            <motion.div
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleDaySwipe}
              className="touch-pan-y"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${selectedWeek}-${activeDay}`}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-2.5"
                >
                  {dayList.length === 0 ? (
                    <div className="glass-panel flex flex-col items-center justify-center rounded-2xl py-14 text-slate-400">
                      <Coffee className="mb-2 h-6 w-6 opacity-60" />
                      <span className="text-sm">
                        {DAYS.find((d) => d.num === activeDay)?.label}无课程
                      </span>
                    </div>
                  ) : (
                    dayList.map((item, idx) => {
                      const p = getNormalizedPeriod(item);
                      const wl = cleanWeeksLabel(item.weeksText);
                      const range = getPeriodRange(p.start, p.end);
                      return (
                        <motion.button
                          type="button"
                          key={`${item.courseName}-${idx}`}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setDetail(item)}
                          className={`w-full rounded-2xl border p-4 text-left shadow-xs ${hashColor(item.courseName)}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold leading-snug">
                              {item.courseName}
                            </span>
                            <span className="shrink-0 rounded-lg bg-white/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                              {p.start}-{p.end}节
                            </span>
                          </div>
                          {range && (
                            <div className="mt-1 text-[11px] font-medium tabular-nums opacity-70">
                              {range}
                            </div>
                          )}
                          <div className="mt-2 flex flex-wrap gap-3 text-xs opacity-85">
                            {item.room && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                {item.room}
                              </span>
                            )}
                            {item.teacher && (
                              <span className="inline-flex items-center gap-1">
                                <User className="h-3.5 w-3.5" />
                                {item.teacher}
                              </span>
                            )}
                            {wl && <span>{wl}</span>}
                          </div>
                        </motion.button>
                      );
                    })
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
            <p className="text-center text-[10px] text-slate-400">
              左右滑动切换星期 · 点击课程查看详情
            </p>
          </div>
        )}
      </div>

      {/* DESKTOP Week Grid */}
      {displayed.length === 0 ? (
        <div className="glass-panel hidden rounded-[24px] p-12 text-center text-sm text-slate-400 md:block">
          {selectedWeek === 0
            ? '当前学期暂无课表数据，可在顶部切换学期查看。'
            : `第 ${selectedWeek} 周暂无排课记录。`}
        </div>
      ) : (
        <div className="glass-panel hidden overflow-hidden rounded-[24px] p-2 md:block">
          <WeekTimetableGrid
            entries={displayed}
            week={selectedWeek}
            term={snapshot.term}
            syncedWeek={snapshot.currentWeek}
            syncedAnchorDate={snapshot.weekAnchorDate}
            onSelectCourse={setDetail}
          />
        </div>
      )}

      {/* Draggable Course Detail BottomSheet */}
      <BottomSheet
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.courseName}
        subtitle={
          detail
            ? (() => {
                const p = getNormalizedPeriod(detail);
                const range = getPeriodRange(p.start, p.end);
                return `${DAYS.find((d) => d.num === detail.dayOfWeek)?.label} 第 ${p.start}-${p.end} 节${range ? ` · ${range}` : ''}`;
              })()
            : undefined
        }
      >
        {detail && (
          <div className="space-y-3 pb-2 text-sm text-slate-600">
            <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-400">教室</span>
              <span className="font-medium text-slate-800">
                {detail.room || '未填写'}
              </span>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-400">教师</span>
              <span className="font-medium text-slate-800">
                {detail.teacher || '未填写'}
              </span>
            </div>
            <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-400">周次</span>
              <span className="font-medium text-slate-800">
                {cleanWeeksLabel(detail.weeksText) || '全部周次'}
              </span>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
