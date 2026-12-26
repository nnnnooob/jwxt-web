'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check, Loader2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

export interface GlassSelectOption {
  value: string;
  label: string;
}

export function GlassSelect({
  value,
  options,
  onChange,
  disabled = false,
  loading = false,
  size = 'sm',
  align = 'right',
  ariaLabel,
  sheetTitle = '请选择',
}: {
  value: string;
  options: GlassSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  loading?: boolean;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  ariaLabel?: string;
  sheetTitle?: string;
}) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedLabel =
    options.find((o) => o.value === value)?.label || value;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!open || isMobile) return;
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, isMobile]);

  const triggerClass =
    size === 'sm'
      ? 'h-8 rounded-full px-3 text-[11px] font-semibold gap-1.5'
      : 'h-10 rounded-xl px-3.5 text-sm font-medium gap-2';

  return (
    <div ref={rootRef} className="relative inline-block">
      <motion.button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        disabled={disabled || loading}
        whileTap={{ scale: 0.96 }}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center justify-between border border-slate-200/80 bg-white/90 tabular-nums text-slate-700 shadow-xs outline-none backdrop-blur transition hover:border-blue-300/80 hover:bg-white focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10 disabled:opacity-60 ${triggerClass} ${
          open ? 'border-blue-400 ring-4 ring-blue-500/10' : ''
        }`}
      >
        <span className="whitespace-nowrap">{selectedLabel}</span>
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
        ) : (
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180 text-blue-500' : ''
            }`}
          />
        )}
      </motion.button>

      {/* Mobile: native-feeling draggable BottomSheet */}
      {isMobile ? (
        <BottomSheet
          open={open}
          onClose={() => setOpen(false)}
          title={sheetTitle || ariaLabel || '请选择'}
        >
          <div className="space-y-1 pb-2">
            {options.map((opt) => {
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (opt.value !== value) onChange(opt.value);
                  }}
                  className={`flex h-12 w-full items-center justify-between rounded-2xl px-4 text-left text-sm tabular-nums transition active:scale-[0.98] ${
                    active
                      ? 'bg-blue-50 font-semibold text-blue-700'
                      : 'font-medium text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{opt.label}</span>
                  {active && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
                </button>
              );
            })}
          </div>
        </BottomSheet>
      ) : (
        /* Desktop: sleek floating popover */
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className={`absolute z-50 mt-2 min-w-[152px] overflow-hidden rounded-2xl border border-white/90 bg-white/95 p-1.5 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.18)] backdrop-blur-xl ${
                align === 'right' ? 'right-0' : 'left-0'
              }`}
            >
              {options.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (opt.value !== value) onChange(opt.value);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs tabular-nums transition ${
                      active
                        ? 'bg-blue-50 font-semibold text-blue-700'
                        : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    <span className="whitespace-nowrap">{opt.label}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
