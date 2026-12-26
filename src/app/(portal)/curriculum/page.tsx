'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Search, BookOpen, CheckCircle2, Clock, Circle } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { BottomSheet } from '@/components/BottomSheet';
import {
  AnimatedNumber,
  AnimatedRing,
  BentoCard,
} from '@/components/MotionPrimitives';
import { computeGpaStats } from '@/lib/jwxt/parsers/grades';
import { findGradeForCourse } from '@/lib/insights';
import type { CurriculumStatus } from '@/lib/types';

function StatusBadge({
  status,
  score,
  gpa,
}: {
  status: CurriculumStatus;
  score?: string;
  gpa?: number | null;
}) {
  if (status === 'passed') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700 ring-1 ring-emerald-200/70">
        <CheckCircle2 className="h-3 w-3" />
        <span>{score ? `${score}${/^\d/.test(score) ? '分' : ''}` : '已修'}</span>
        {gpa !== null && gpa !== undefined && (
          <span className="ml-0.5 text-[10px] font-medium text-emerald-600/80">
            · {gpa.toFixed(1)}
          </span>
        )}
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70">
        <Clock className="h-3 w-3" />
        <span>修读中</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
      <Circle className="h-2.5 w-2.5" />
      <span>未修</span>
    </span>
  );
}

export default function CurriculumPage() {
  const { snapshot } = usePortal();
  const curriculum = snapshot.curriculum || {
    totalRequiredCredits: 0,
    totalEarnedCredits: 0,
    totalInProgressCredits: 0,
    categories: [],
    courses: [],
  };

  const gpaStats = useMemo(
    () => computeGpaStats(snapshot.grades || []),
    [snapshot.grades]
  );

  const [statusFilter, setStatusFilter] = useState<'all' | CurriculumStatus>('all');
  const [query, setQuery] = useState('');
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({});
  const [showObjectives, setShowObjectives] = useState(false);

  const enrichedCourses = useMemo(
    () =>
      curriculum.courses.map((c) => {
        const g = findGradeForCourse(snapshot.grades, c.courseCode, c.courseName);
        return {
          ...c,
          score: c.score || g?.score,
          gpa: c.gpa !== undefined ? c.gpa : g?.gpa,
        };
      }),
    [curriculum.courses, snapshot.grades]
  );

  const filteredCourses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedCourses.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (
        q &&
        !c.courseName.toLowerCase().includes(q) &&
        !c.courseCode.toLowerCase().includes(q) &&
        !c.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [enrichedCourses, statusFilter, query]);

  const progress =
    curriculum.totalRequiredCredits > 0
      ? Math.min(100, (curriculum.totalEarnedCredits / curriculum.totalRequiredCredits) * 100)
      : 0;

  const passedCount = enrichedCourses.filter((c) => c.status === 'passed').length;
  const inProgCount = enrichedCourses.filter((c) => c.status === 'in_progress').length;
  const remainCount = enrichedCourses.filter((c) => c.status === 'unstarted').length;

  function isCatOpen(name: string, idx: number): boolean {
    if (openCats[name] !== undefined) return openCats[name];
    return idx < 2;
  }

  return (
    <div className="space-y-5">
      <div className="px-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          培养方案及完成计划
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          已自动关联成绩单分数与绩点 · 双层进度条展示在修预计学分
        </p>
      </div>

      <BentoCard delay={0.05} className="p-6">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
          <div className="flex items-center gap-5">
            <AnimatedRing
              progress={progress}
              size={112}
              strokeWidth={10}
              color="#4f46e5"
              trackColor="#e2e8f0"
            >
              <div className="text-xl font-bold text-slate-900">
                <AnimatedNumber value={Math.round(progress)} suffix="%" />
              </div>
              <div className="text-[10px] text-slate-400">总进度</div>
            </AnimatedRing>

            <div className="space-y-1">
              <div className="text-xs text-slate-400">已完成学分 / 总学分</div>
              <div className="text-2xl font-bold tabular-nums text-slate-900">
                <AnimatedNumber value={curriculum.totalEarnedCredits} decimals={1} />
                <span className="mx-1.5 text-base font-normal text-slate-300">/</span>
                <span className="text-base font-semibold text-slate-500">
                  {curriculum.totalRequiredCredits}
                </span>
              </div>
              {curriculum.totalInProgressCredits > 0 && (
                <div className="text-xs text-blue-600">
                  修读中 +{curriculum.totalInProgressCredits} 学分
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
            <div className="rounded-2xl bg-indigo-50/85 px-3.5 py-2.5">
              <div className="text-lg font-bold tabular-nums text-indigo-700">
                {gpaStats.weightedGpa !== null ? (
                  <AnimatedNumber value={gpaStats.weightedGpa} decimals={2} />
                ) : (
                  '--'
                )}
              </div>
              <div className="text-[11px] text-indigo-600/80">加权 GPA</div>
            </div>
            <div className="rounded-2xl bg-emerald-50/80 px-3.5 py-2.5">
              <div className="text-lg font-bold tabular-nums text-emerald-700">
                <AnimatedNumber value={passedCount} />
              </div>
              <div className="text-[11px] text-emerald-600/80">已通过</div>
            </div>
            <div className="rounded-2xl bg-blue-50/80 px-3.5 py-2.5">
              <div className="text-lg font-bold tabular-nums text-blue-700">
                <AnimatedNumber value={inProgCount} />
              </div>
              <div className="text-[11px] text-blue-600/80">修读中</div>
            </div>
            <div className="rounded-2xl bg-slate-100/90 px-3.5 py-2.5">
              <div className="text-lg font-bold tabular-nums text-slate-700">
                <AnimatedNumber value={remainCount} />
              </div>
              <div className="text-[11px] text-slate-500">未修读</div>
            </div>
          </div>
        </div>

        {(curriculum.objectives || curriculum.graduationNotes) && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <button
              onClick={() => setShowObjectives(true)}
              className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700 hover:text-blue-600"
            >
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5" />
                查看培养目标与毕业要求说明
              </span>
              <ChevronDown className="h-4 w-4 -rotate-90 text-slate-400" />
            </button>
          </div>
        )}
      </BentoCard>

      <div className="glass-panel flex flex-col gap-3 rounded-[22px] p-3.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索课程名、编号或模块…"
            className="w-full rounded-xl border border-slate-200/80 bg-white/90 py-2 pl-10 pr-3 text-sm outline-none focus:border-blue-400"
          />
        </div>
        <div className="flex rounded-xl bg-slate-100/90 p-1">
          {([
            ['all', '全部'],
            ['passed', '已修'],
            ['in_progress', '在读'],
            ['unstarted', '未修'],
          ] as const).map(([val, label]) => {
            const active = statusFilter === val;
            return (
              <button
                key={val}
                onClick={() => setStatusFilter(val)}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="cur-status-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                    className="absolute inset-0 rounded-lg bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {curriculum.categories.length === 0 ? (
        <div className="glass-panel rounded-[24px] p-12 text-center text-sm text-slate-400">
          暂未同步到培养方案明细数据，待后台自动同步或重新连接教务会话后即可查看。
        </div>
      ) : (
        <div className="space-y-3">
          {curriculum.categories.map((cat, idx) => {
            const catCourses = filteredCourses.filter(
              (c) => c.category === cat.name
            );
            if (catCourses.length === 0 && (query || statusFilter !== 'all')) {
              return null;
            }
            const expanded = isCatOpen(cat.name, idx);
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
              <div
                key={cat.name}
                className="glass-panel overflow-hidden rounded-[22px]"
              >
                <button
                  onClick={() =>
                    setOpenCats((prev) => ({ ...prev, [cat.name]: !expanded }))
                  }
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-white/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {cat.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium tabular-nums text-slate-500">
                        {cat.completedCount}/{cat.totalCount} 门
                      </span>
                      {gap > 0 ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-amber-700">
                          还缺 {gap} 学分
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          已修满
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="relative h-2 flex-1 max-w-xs overflow-hidden rounded-full bg-slate-100">
                        {expectedPct > earnedPct && (
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${expectedPct}%` }}
                            transition={{ type: 'spring', stiffness: 75, damping: 20 }}
                            className="absolute inset-y-0 left-0 rounded-full bg-sky-200"
                          />
                        )}
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${earnedPct}%` }}
                          transition={{ type: 'spring', stiffness: 90, damping: 20 }}
                          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-indigo-500 to-sky-400"
                        />
                      </div>
                      <span className="text-[11px] tabular-nums text-slate-400">
                        {cat.earnedCredits} / {cat.requiredCredits} 学分
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden border-t border-slate-100/80"
                    >
                      <div className="divide-y divide-slate-100/80 px-5">
                        {catCourses.map((c) => (
                          <div
                            key={c.id}
                            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-slate-900">
                                  {c.courseName}
                                </span>
                                {c.courseCode && (
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {c.courseCode}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] tabular-nums text-slate-400">
                                {c.credits} 学分
                                {c.totalHours > 0 ? ` · ${c.totalHours} 学时` : ''}
                                {c.term && c.term !== '0' ? ` · ${c.term}` : ''}
                                {c.assessment ? ` · ${c.assessment}` : ''}
                              </div>
                            </div>
                            <StatusBadge
                              status={c.status}
                              score={c.score}
                              gpa={c.gpa}
                            />
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
      <BottomSheet
        open={showObjectives}
        onClose={() => setShowObjectives(false)}
        title="培养目标与毕业要求"
      >
        <div className="space-y-4 whitespace-pre-line pb-2 text-xs leading-relaxed text-slate-600">
          {curriculum.objectives && <div>{curriculum.objectives}</div>}
          {curriculum.graduationNotes && <div>{curriculum.graduationNotes}</div>}
        </div>
      </BottomSheet>
    </div>
  );
}
