'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Lock,
  User,
  ShieldCheck,
  AlertCircle,
  Loader2,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import type { SyncModuleStatus } from '@/lib/types';

interface SyncFormProps {
  defaultStudentId?: string;
  onSuccess: (moduleResults?: SyncModuleStatus[]) => void;
  onClose?: () => void;
  reconnectMode?: boolean;
}

const MODULE_LABELS: Record<SyncModuleStatus['module'], string> = {
  profile: '个人信息',
  plan: '执行计划',
  curriculum: '培养方案',
  enrollments: '选课结果',
  timetable: '学期课表',
  grades: '成绩与绩点',
};

export function SyncForm({
  defaultStudentId = '',
  onSuccess,
  onClose,
  reconnectMode = false,
}: SyncFormProps) {
  const [syncToken, setSyncToken] = useState('');
  const [captchaImage, setCaptchaImage] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [studentId, setStudentId] = useState(defaultStudentId);
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<SyncModuleStatus[] | null>(null);

  async function loadCaptcha() {
    setLoadingCaptcha(true);
    setError('');
    setCaptcha('');
    try {
      const res = await fetch('/api/sync/init', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '获取验证码失败');
      setSyncToken(data.syncToken);
      setCaptchaImage(data.captchaImage);
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法连接教务系统');
    } finally {
      setLoadingCaptcha(false);
    }
  }

  useEffect(() => {
    loadCaptcha();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId.trim() || !password || !captcha.trim()) {
      setError('请完整填写学号、密码和验证码');
      return;
    }
    if (!syncToken) {
      setError('验证码尚未加载完成，请稍后重试');
      return;
    }

    setSubmitting(true);
    setError('');
    setResults(null);
    try {
      const res = await fetch('/api/sync/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          syncToken,
          studentId: studentId.trim(),
          password,
          captcha: captcha.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '登录失败，请检查账号密码或验证码');
        setSubmitting(false);
        await loadCaptcha();
        return;
      }
      setPassword('');
      setResults(data.moduleResults || []);
      setTimeout(() => {
        onSuccess(data.moduleResults);
      }, 650);
    } catch (err) {
      setError(err instanceof Error ? err.message : '网络请求失败');
      await loadCaptcha();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-500">
          学号
        </label>
        <div className="relative">
          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            placeholder="请输入教务系统学号"
            autoComplete="username"
            className="w-full rounded-2xl border border-slate-200/90 bg-white/90 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
          />
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-500">
          教务密码
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="请输入教务系统密码"
            autoComplete="current-password"
            className="w-full rounded-2xl border border-slate-200/90 bg-white/90 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
          />
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-500">
          验证码（点击图片可换一张）
        </label>
        <div className="flex items-center gap-2.5">
          <input
            type="text"
            value={captcha}
            onChange={(e) => setCaptcha(e.target.value)}
            placeholder="输入图片字符"
            maxLength={8}
            className="w-full min-w-0 flex-1 rounded-2xl border border-slate-200/90 bg-white/90 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
          />
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={loadCaptcha}
            disabled={loadingCaptcha || submitting}
            title="点击刷新验证码"
            className="relative flex h-[46px] w-[108px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 transition hover:border-blue-300"
          >
            {loadingCaptcha ? (
              <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
            ) : captchaImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={captchaImage}
                alt="验证码"
                className="h-full w-full object-cover"
              />
            ) : (
              <RefreshCw className="h-4 w-4 text-slate-400" />
            )}
          </motion.button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {error && (
          <motion.div
            key="err"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}

        {results && (
          <motion.div
            key="ok"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-emerald-800"
          >
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              <span>连接成功！已开启 5 分钟后台自动同步</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {results.map((r) => (
                <span
                  key={r.module}
                  className="rounded-lg bg-white/80 px-2 py-0.5 text-[11px] text-emerald-700"
                >
                  {MODULE_LABELS[r.module]} {r.ok ? `${r.count}` : '跳过'}
                </span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-2 pt-1">
        <motion.button
          type="submit"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          disabled={submitting || loadingCaptcha || !syncToken}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow-lg shadow-slate-900/15 transition hover:bg-blue-600 hover:shadow-blue-600/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>正在进入教务工作台…</span>
            </>
          ) : (
            <>
              <span>{reconnectMode ? '恢复自动同步' : '登录进入主页'}</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </motion.button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            取消
          </button>
        )}
      </div>

      <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
        <span>密码仅用于本次官网验证，服务器绝不存储</span>
      </div>
    </form>
  );
}

export function SyncModal({
  open,
  onClose,
  defaultStudentId,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  defaultStudentId?: string;
  onSuccess: () => void;
}) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="重新连接教务会话"
      subtitle="验证后恢复每 5 分钟自动静默同步，无需手动刷新"
    >
      <SyncForm
        reconnectMode
        defaultStudentId={defaultStudentId}
        onClose={onClose}
        onSuccess={() => {
          onSuccess();
          onClose();
        }}
      />
    </BottomSheet>
  );
}
