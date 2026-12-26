'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { BookOpen } from 'lucide-react';
import { SyncForm } from '@/components/SyncModal';
import { FloatingOrb } from '@/components/MotionPrimitives';
import { SCHOOL_NAME } from '@/config/school';

export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => {
        if (res.ok) router.replace('/');
      })
      .catch(() => {});
  }, [router]);

  return (
    <div className="aurora-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <FloatingOrb
        duration={14}
        className="-left-24 -top-24 h-80 w-80 bg-sky-200/55"
      />
      <FloatingOrb
        duration={16}
        className="-right-24 top-1/4 h-96 w-96 bg-violet-200/50"
      />
      <FloatingOrb
        duration={18}
        className="-bottom-28 left-1/3 h-80 w-80 bg-emerald-200/40"
      />

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 240, damping: 22 }}
        className="glass-panel relative z-10 w-full max-w-[400px] rounded-[32px] p-7 sm:p-8"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <motion.div
            whileHover={{ rotate: 15, scale: 1.1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 14 }}
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/15"
          >
            <BookOpen className="h-5 w-5" strokeWidth={1.9} />
          </motion.div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {SCHOOL_NAME}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            登录一次，后台每 5 分钟自动静默同步
          </p>
        </div>

        <SyncForm onSuccess={() => router.replace('/')} />
      </motion.div>
    </div>
  );
}
