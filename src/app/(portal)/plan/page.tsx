'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { GlassSelect } from '@/components/GlassSelect';
import { AnimatedNumber, BentoCard } from '@/components/MotionPrimitives';
import { findGradeForCourse } from '@/lib/insights';

export default function PlanPage() {
  const { snapshot } = usePortal();
  const [termFilter, setTermFilter] = useState<string>('all');
  const [assessFilter, setAssessFilter] = useState<'all' | '考试' | '考查'>('all');
  const [query, setQuery] = useState('');

  const termOptions = useMemo(() => {
    const s = new Set<string>();
    snapshot.plan.forEach((c) => c.term && s.add(c.term));
    return [
      { value: 'all', label: '全部学期' },
      ...Array.from(s)
        .sort()
        .map((t) => ({ value: t, label: t })),
    ];
  }, [snapshot.plan]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.plan.filter((c) => {
      if (termFilter !== 'all' && c.term !== termFilter) return false;
      if (assessFilter !== 'all' && c.assessment !== assessFilter) return false;
      if (
        q &&
        !c.courseName.toLowerCase().includes(q) &&
        !c.courseCode.toLowerCase().includes(q) &&
        !c.department.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.plan, termFilter, assessFilter, query]);

  const examCount = filtered.filter((c) => c.assessment === '考试').length;
  const inspectCount = filtered.filter((c) => c.assessment === '考查').length;
  const totalCredits = filtered.reduce((acc, c) => acc + c.credits, 0);

  return (
    <div className="space-y-5">
      <div className="px-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          执行计划
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          按学期与考核方式筛选全部 {snapshot.plan.length} 门课程
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <BentoCard delay={0.04} className="p-4">
          <div className="text-xs text-slate-400">当前筛选课程</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            <AnimatedNumber value={filtered.length} />
            <span className="ml-1 text-xs font-normal text-slate-400">门</span>
          </div>
        </BentoCard>
        <BentoCard delay={0.08} className="p-4">
          <div className="text-xs text-slate-400">考试科目</div>
          <div className="mt-1 text-2xl font-bold text-rose-600">
            <AnimatedNumber value={examCount} />
            <span className="ml-1 text-xs font-normal text-slate-400">门</span>
          </div>
        </BentoCard>
        <BentoCard delay={0.12} className="p-4">
          <div className="text-xs text-slate-400">考查科目</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            <AnimatedNumber value={inspectCount} />
            <span className="ml-1 text-xs font-normal text-slate-400">门</span>
          </div>
        </BentoCard>
        <BentoCard delay={0.16} className="p-4">
          <div className="text-xs text-slate-400">合计学分</div>
          <div className="mt-1 text-2xl font-bold text-blue-600">
            <AnimatedNumber value={totalCredits} decimals={1} />
          </div>
        </BentoCard>
      </div>

      <div className="glass-panel flex flex-col gap-3 rounded-[22px] p-3.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索课程名、编号或开课学院…"
            className="w-full rounded-xl border border-slate-200/80 bg-white/90 py-2 pl-10 pr-3 text-sm outline-none transition focus:border-blue-400"
          />
        </div>

        <GlassSelect
          value={termFilter}
          options={termOptions}
          onChange={setTermFilter}
          size="md"
          align="right"
          ariaLabel="筛选学期"
        />

        <div className="flex rounded-xl bg-slate-100/90 p-1">
          {(['all', '考试', '考查'] as const).map((val) => {
            const active = assessFilter === val;
            return (
              <button
                key={val}
                onClick={() => setAssessFilter(val)}
                className={`relative rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="plan-assess-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                    className="absolute inset-0 rounded-lg bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">
                  {val === 'all' ? '全部' : val}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Card List (zero horizontal scroll) */}
      <div className="space-y-2.5 md:hidden">
        {filtered.map((c) => {
          const g = findGradeForCourse(snapshot.grades, c.courseCode, c.courseName);
          return (
            <div
              key={`${c.index}-${c.courseCode}-${c.term}`}
              className="glass-panel rounded-2xl p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold leading-snug text-slate-900">
                    {c.courseName}
                  </div>
                  {c.department && (
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {c.department}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      c.assessment === '考试'
                        ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80'
                        : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
                    }`}
                  >
                    {c.assessment || '未知'}
                  </span>
                  {g && (
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-indigo-700">
                      {g.score}
                      {g.gpa !== null ? ` · ${g.gpa.toFixed(1)}` : ''}
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums text-slate-500">
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  {c.term}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {c.courseCode}
                </span>
                <span>
                  {c.credits}学分 / {c.totalHours}学时
                </span>
                <span>
                  {c.courseType}
                  {c.courseAttr ? ` · ${c.courseAttr}` : ''}
                </span>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="glass-panel rounded-2xl py-12 text-center text-sm text-slate-400">
            没有匹配的课程记录
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="glass-panel hidden overflow-x-auto rounded-[24px] md:block">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-200/60 bg-slate-50/50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3.5 font-medium">序号</th>
              <th className="px-4 py-3.5 font-medium">开课学期</th>
              <th className="px-4 py-3.5 font-medium">课程编号</th>
              <th className="px-4 py-3.5 font-medium">课程名称</th>
              <th className="px-4 py-3.5 font-medium">学分 / 学时</th>
              <th className="px-4 py-3.5 font-medium">课程性质</th>
              <th className="px-4 py-3.5 font-medium">考核方式</th>
              <th className="px-4 py-3.5 font-medium">成绩</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100/90">
            {filtered.map((c) => {
              const g = findGradeForCourse(snapshot.grades, c.courseCode, c.courseName);
              return (
                <tr
                  key={`${c.index}-${c.courseCode}-${c.term}`}
                  className="transition hover:bg-blue-50/25"
                >
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-400">
                    {c.index}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                    {c.term}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {c.courseCode}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <div>{c.courseName}</div>
                    {c.department && (
                      <div className="text-[11px] font-normal text-slate-400">
                        {c.department}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                    {c.credits} 学分 / {c.totalHours} 学时
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {c.courseType}
                    {c.courseAttr ? ` · ${c.courseAttr}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        c.assessment === '考试'
                          ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80'
                          : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
                      }`}
                    >
                      {c.assessment || '未知'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums">
                    {g ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700 ring-1 ring-indigo-200/70">
                        {g.score}
                        {g.gpa !== null && (
                          <span className="text-[10px] font-normal text-indigo-500">
                            /{g.gpa.toFixed(1)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-12 text-center text-sm text-slate-400"
                >
                  没有匹配的课程记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
