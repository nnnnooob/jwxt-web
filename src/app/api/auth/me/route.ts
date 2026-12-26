import { NextResponse } from 'next/server';
import { getSessionStudentId } from '@/lib/auth';
import { readUserSnapshot } from '@/lib/storage';
import { getLiveSessionStatus } from '@/lib/jwxt/auto-sync';

export async function GET() {
  const studentId = await getSessionStudentId();
  if (!studentId) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const snapshot = readUserSnapshot(studentId);
  if (!snapshot) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    profile: snapshot.profile,
    term: snapshot.term,
    lastSyncedAt: snapshot.lastSyncedAt,
    liveSession: getLiveSessionStatus(studentId),
  });
}
