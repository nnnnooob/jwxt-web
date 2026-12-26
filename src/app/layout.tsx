import type { Metadata, Viewport } from 'next';
import { SCHOOL_NAME } from '@/config/school';
import './globals.css';

export const metadata: Metadata = {
  title: SCHOOL_NAME,
  description: `${SCHOOL_NAME}系统 — 课表、执行计划、培养方案与绩点`,
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: SCHOOL_NAME,
  },
  icons: {
    icon: '/icon.svg?v=2',
    apple: '/icon.svg?v=2',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#f5f7fc',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#f5f7fc] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
