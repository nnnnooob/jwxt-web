import { NextResponse } from 'next/server';
import { initJwxtSession } from '@/lib/jwxt/client';
import { createTempSession } from '@/lib/jwxt/session-store';

export async function POST() {
  try {
    const { cookies, captchaDataUrl } = await initJwxtSession();
    const syncToken = createTempSession(cookies);
    return NextResponse.json({
      syncToken,
      captchaImage: captchaDataUrl,
      expiresIn: 300,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '连接教务系统失败';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
