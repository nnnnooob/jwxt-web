import { NextRequest, NextResponse } from 'next/server';
import { loginJwxt } from '@/lib/jwxt/client';
import {
  deleteTempSession,
  getTempSession,
} from '@/lib/jwxt/session-store';
import {
  getLiveSessionStatus,
  registerActiveSession,
  runFullSync,
} from '@/lib/jwxt/auto-sync';
import { isValidStudentId, readUserSnapshot } from '@/lib/storage';
import { setSessionCookie, signSession } from '@/lib/auth';
import { DEFAULT_TERM } from '@/lib/types';

interface SyncRunBody {
  syncToken?: string;
  studentId?: string;
  password?: string;
  captcha?: string;
}

export async function POST(req: NextRequest) {
  let body: SyncRunBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }

  const syncToken = (body.syncToken || '').trim();
  const studentId = (body.studentId || '').trim();
  const password = body.password || '';
  const captcha = (body.captcha || '').trim();

  if (!syncToken || !studentId || !password || !captcha) {
    return NextResponse.json(
      { error: '请填写完整的学号、密码和验证码' },
      { status: 400 }
    );
  }

  if (!isValidStudentId(studentId)) {
    return NextResponse.json({ error: '学号格式不正确' }, { status: 400 });
  }

  const tempSession = getTempSession(syncToken);
  if (!tempSession) {
    return NextResponse.json(
      { error: '验证码会话已过期，请刷新验证码后重试' },
      { status: 410 }
    );
  }

  const cookies = { ...tempSession.cookies };
  deleteTempSession(syncToken);

  try {
    const loginRes = await loginJwxt(cookies, studentId, password, captcha);
    if (!loginRes.ok) {
      return NextResponse.json(
        { error: loginRes.error || '登录失败' },
        { status: 400 }
      );
    }

    const existing = readUserSnapshot(studentId);
    const activeTerm = existing?.term || DEFAULT_TERM;

    // Run full sync immediately; password is NEVER stored
    const snapshot = await runFullSync(
      studentId,
      cookies,
      activeTerm,
      loginRes.mainHtml
    );

    // Register active session in memory for 5-minute background auto-sync
    registerActiveSession(
      studentId,
      cookies,
      activeTerm,
      snapshot.lastSyncedAt
    );

    const jwt = await signSession(studentId);
    const res = NextResponse.json({
      ok: true,
      profile: snapshot.profile,
      term: snapshot.term,
      lastSyncedAt: snapshot.lastSyncedAt,
      liveSession: getLiveSessionStatus(studentId),
      moduleResults: snapshot.moduleResults,
    });
    setSessionCookie(res, jwt);
    return res;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : '同步教务数据时发生错误';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
