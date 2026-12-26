import { NextRequest, NextResponse } from 'next/server';
import { getSessionStudentId } from '@/lib/auth';
import { switchUserTerm } from '@/lib/jwxt/auto-sync';
import { AVAILABLE_TERMS } from '@/lib/types';

export async function POST(req: NextRequest) {
  const studentId = await getSessionStudentId();
  if (!studentId) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }

  let body: { term?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 });
  }

  const term = (body.term || '').trim();
  if (!term || !AVAILABLE_TERMS.includes(term)) {
    return NextResponse.json({ error: '不支持的学期参数' }, { status: 400 });
  }

  const result = await switchUserTerm(studentId, term);
  if (!result) {
    return NextResponse.json({ error: '未找到用户数据' }, { status: 404 });
  }

  return NextResponse.json(result);
}
