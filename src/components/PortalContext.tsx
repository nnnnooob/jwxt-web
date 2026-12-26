'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Home,
  CalendarDays,
  ListChecks,
  GraduationCap,
  LogOut,
  Loader2,
  BookOpen,
} from 'lucide-react';
import {
  AVAILABLE_TERMS,
  type LiveSessionStatus,
  type UserSnapshot,
} from '@/lib/types';
import { SyncModal } from './SyncModal';
import { GlassSelect } from './GlassSelect';
import { SCHOOL_NAME } from '@/config/school';

const NAV_ITEMS = [
  { href: '/', label: '主页', short: '主页', icon: Home },
  { href: '/timetable', label: '学期理论课表', short: '课表', icon: CalendarDays },
  { href: '/plan', label: '执行计划', short: '计划', icon: ListChecks },
  { href: '/curriculum', label: '培养方案及完成计划', short: '培养方案', icon: GraduationCap },
];

const TERM_OPTIONS = AVAILABLE_TERMS.map((t) => ({ value: t, label: t }));

export interface PortalContextValue {
  snapshot: UserSnapshot;
  liveSession: LiveSessionStatus;
  switchingTerm: boolean;
  loadingWeek: number | null;
  openReconnect: () => void;
  switchTerm: (term: string) => Promise<void>;
  loadWeekTimetable: (week: number) => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error('usePortal must be used inside PortalProvider');
  }
  return ctx;
}

function formatCountdown(nextSyncAt?: string): string {
  if (!nextSyncAt) return '自动同步中';
  const diffSec = Math.max(0, Math.round((new Date(nextSyncAt).getTime() - Date.now()) / 1000));
  if (diffSec < 60) return `${diffSec}秒后同步`;
  const min = Math.ceil(diffSec / 60);
  return `${min}分后同步`;
}

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<UserSnapshot | null>(null);
  const [liveSession, setLiveSession] = useState<LiveSessionStatus>({
    online: false,
    syncing: false,
    intervalSec: 300,
  });
  const [loading, setLoading] = useState(true);
  const [switchingTerm, setSwitchingTerm] = useState(false);
  const [loadingWeek, setLoadingWeek] = useState<number | null>(null);
  const [reconnectOpen, setReconnectOpen] = useState(false);
  const [tick, setTick] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/data', { cache: 'no-store' });
      if (res.status === 401 || res.status === 404) {
        router.replace('/login');
        return;
      }
      if (!res.ok) throw new Error('加载失败');
      const payload = await res.json();
      if (payload?.snapshot) {
        setSnapshot(payload.snapshot);
        setLiveSession(
          payload.liveSession || {
            online: false,
            syncing: false,
            intervalSec: 300,
          }
        );
      } else if (payload?.profile) {
        setSnapshot(payload as UserSnapshot);
        setLiveSession({
          online: false,
          syncing: false,
          intervalSec: 300,
        });
      } else {
        router.replace('/login');
        return;
      }
    } catch {
      router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Silent background poll every 60s to pick up the 5-minute server auto-sync
  useEffect(() => {
    const poll = setInterval(() => {
      fetch('/api/data', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload) => {
          if (payload?.snapshot) {
            setSnapshot(payload.snapshot);
            if (payload.liveSession) setLiveSession(payload.liveSession);
          }
        })
        .catch(() => {});
    }, 60 * 1000);

    const uiTick = setInterval(() => setTick((t) => t + 1), 15 * 1000);
    return () => {
      clearInterval(poll);
      clearInterval(uiTick);
    };
  }, []);

  const switchTerm = useCallback(async (term: string) => {
    setSwitchingTerm(true);
    try {
      const res = await fetch('/api/term', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ term }),
      });
      if (!res.ok) return;
      const payload = await res.json();
      if (payload?.snapshot) setSnapshot(payload.snapshot);
      if (payload?.liveSession) setLiveSession(payload.liveSession);
    } finally {
      setSwitchingTerm(false);
    }
  }, []);

  const loadWeekTimetable = useCallback(
    async (week: number) => {
      if (!snapshot) return;
      // Already cached as official individual-week timetable?
      const cached = snapshot.weeklyTimetablesByTerm?.[snapshot.term]?.[String(week)];
      if (Array.isArray(cached)) return;

      setLoadingWeek(week);
      try {
        const res = await fetch('/api/timetable/week', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ term: snapshot.term, week }),
        });
        if (!res.ok) return;
        const payload = await res.json();
        if (payload?.snapshot) setSnapshot(payload.snapshot);
        if (payload?.liveSession) setLiveSession(payload.liveSession);
      } finally {
        setLoadingWeek(null);
      }
    },
    [snapshot]
  );

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  if (loading || !snapshot) {
    return (
      <div className="aurora-bg flex min-h-screen flex-col items-center justify-center gap-3 text-slate-500">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
        >
          <Loader2 className="h-7 w-7 text-blue-600" />
        </motion.div>
        <p className="text-sm font-medium">正在准备你的工作台…</p>
      </div>
    );
  }

  void tick;
  const syncLabel = liveSession.syncing
    ? '同步中…'
    : liveSession.online
    ? formatCountdown(liveSession.nextSyncAt)
    : '会话离线';

  return (
    <PortalContext.Provider
      value={{
        snapshot,
        liveSession,
        switchingTerm,
        loadingWeek,
        openReconnect: () => setReconnectOpen(true),
        switchTerm,
        loadWeekTimetable,
      }}
    >
      <div className="aurora-bg min-h-screen">
        {/* Persistent Floating Glass Top Navbar — NEVER unmounts on route change */}
        <header className="sticky top-0 z-30 px-3 pt-safe sm:px-6">
          <div className="glass-panel mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 rounded-full px-3 sm:gap-3 sm:px-4">
            <Link href="/" className="flex shrink-0 items-center gap-2 pl-1">
              <motion.div
                whileHover={{ rotate: 12, scale: 1.08 }}
                transition={{ type: 'spring', stiffness: 400, damping: 16 }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm"
              >
                <BookOpen className="h-4 w-4" strokeWidth={1.9} />
              </motion.div>
              <span className="hidden whitespace-nowrap text-sm font-semibold tracking-tight text-slate-900 sm:inline">
                {SCHOOL_NAME}
              </span>
            </Link>

            <nav className="hidden items-center gap-1 rounded-full bg-slate-100/80 p-1 lg:flex">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active =
                  href === '/' ? pathname === '/' : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`relative flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'text-slate-900'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="active-nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-white shadow-sm"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10 whitespace-nowrap">{label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-2">
              <GlassSelect
                value={snapshot.term}
                options={TERM_OPTIONS}
                onChange={switchTerm}
                loading={switchingTerm}
                ariaLabel="切换学期"
                sheetTitle="选择学期"
                size="sm"
                align="right"
              />

              {/* Compact tappable sync dot on mobile */}
              <button
                type="button"
                onClick={() => {
                  if (!liveSession.online) setReconnectOpen(true);
                }}
                aria-label={syncLabel}
                className={`flex h-8 w-8 items-center justify-center rounded-full border sm:hidden ${
                  liveSession.online
                    ? 'border-emerald-200/80 bg-emerald-50/80'
                    : 'border-amber-200/80 bg-amber-50/80'
                }`}
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      liveSession.online ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                      liveSession.online ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                </span>
              </button>

              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  if (!liveSession.online) setReconnectOpen(true);
                }}
                title={
                  liveSession.online
                    ? '后台每 5 分钟自动静默同步，无需手动刷新'
                    : '教务会话已过期（当前显示本地缓存），点击重连恢复自动同步'
                }
                className={`hidden h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition sm:flex ${
                  liveSession.online
                    ? 'cursor-default border-emerald-200/80 bg-emerald-50/80 text-emerald-700'
                    : 'cursor-pointer border-amber-200/80 bg-amber-50/80 text-amber-700 hover:bg-amber-100/80'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      liveSession.online ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      liveSession.online ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                </span>
                <span className="tabular-nums whitespace-nowrap">{syncLabel}</span>
              </motion.button>

              <button
                onClick={handleLogout}
                title="退出登录"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/80 bg-white/80 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Smooth, flicker-free page content */}
        <main className="mx-auto max-w-6xl px-3.5 pb-28 pt-4 sm:px-6 sm:pt-6 lg:pb-12">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>

        {/* Mobile Floating Glass Bottom Dock (safe-area aware, ≥48px touch targets) */}
        <nav className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 lg:hidden">
          <div className="glass-panel mx-auto flex h-[64px] max-w-md items-center justify-around rounded-full px-1.5 shadow-[0_12px_36px_-10px_rgba(15,23,42,0.18)]">
            {NAV_ITEMS.map(({ href, short, icon: Icon }) => {
              const active =
                href === '/' ? pathname === '/' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`relative flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-medium transition active:scale-95 ${
                    active ? 'text-blue-600' : 'text-slate-400'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="absolute inset-x-1 inset-y-0.5 rounded-full bg-blue-50/95"
                    />
                  )}
                  <Icon className="relative z-10 h-[18px] w-[18px]" />
                  <span className="relative z-10">{short}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        <SyncModal
          open={reconnectOpen}
          onClose={() => setReconnectOpen(false)}
          defaultStudentId={snapshot.profile.studentId}
          onSuccess={loadData}
        />
      </div>
    </PortalContext.Provider>
  );
}
