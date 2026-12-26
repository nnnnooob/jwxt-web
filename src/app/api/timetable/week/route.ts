import { NextRequest, NextResponse } from 'next/server';
import { getSessionStudentId } from '@/lib/auth';
import { fetchOrGetWeekTimetable } from '@/lib/jwxt/auto-sync';
import { readUserSnapshot } from '@/lib/storage';
import { DEFAULT_TERM } from '@/lib/types';

export async function POST(req: NextRequest) {
  const studentId = await getSessionStudentId();
  if (!studentId) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }

  let body: { term?: string; week?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }

  const week = Number(body.week);
  if (!Number.isInteger(week) || week < 1 || week > 25) {
    return NextResponse.json({ error: '周次参数无效' }, { status: 400 });
  }

  const existing = readUserSnapshot(studentId);
  const term = (body.term || existing?.term || DEFAULT_TERM).trim();

  const result = await fetchOrGetWeekTimetable(studentId, term, week);
  if (!result) {
    return NextResponse.json({ error: '未找到用户数据' }, { status: 404 });
  }

  return NextResponse.json(result);
}
