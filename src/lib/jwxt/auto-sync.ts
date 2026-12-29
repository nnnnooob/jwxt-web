import { delay, fetchJwxtPage, type CookieJar } from './client';
import { parseProfile } from './parsers/profile';
import { parsePlan } from './parsers/plan';
import { parseEnrollments } from './parsers/enrollments';
import { parseTimetable } from './parsers/timetable';
import { emptyCurriculum, parseCurriculum } from './parsers/curriculum';
import { isPassingScore, parseGrades } from './parsers/grades';
import { readUserSnapshot, saveUserSnapshot } from '@/lib/storage';
import {
  dedupeTimetableEntries,
  filterTimetableByWeek,
  getWeekForDate,
} from '@/lib/week';
import {
  AUTO_SYNC_INTERVAL_SEC,
  DEFAULT_TERM,
  type LiveSessionStatus,
  type SyncModuleStatus,
  type TimetableEntry,
  type UserSnapshot,
} from '@/lib/types';

interface ActiveSession {
  studentId: string;
  cookies: CookieJar;
  term: string;
  status: 'online' | 'expired';
  syncing: boolean;
  lastSyncedAt?: string;
  nextSyncAt?: string;
}

const INTERVAL_MS = AUTO_SYNC_INTERVAL_SEC * 1000;

const globalForAutoSync = globalThis as unknown as {
  __jwxtActiveSessions?: Map<string, ActiveSession>;
  __jwxtAutoSyncTimer?: ReturnType<typeof setInterval>;
};

function getSessionMap(): Map<string, ActiveSession> {
  if (!globalForAutoSync.__jwxtActiveSessions) {
    globalForAutoSync.__jwxtActiveSessions = new Map<string, ActiveSession>();
  }
  return globalForAutoSync.__jwxtActiveSessions;
}

function isSessionExpiredError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : '';
  return msg.includes('登录态已失效') || msg.includes('LoginToXk');
}

function ensureScheduler(): void {
  if (globalForAutoSync.__jwxtAutoSyncTimer) return;
  globalForAutoSync.__jwxtAutoSyncTimer = setInterval(async () => {
    const sessions = getSessionMap();
    const now = Date.now();
    for (const sess of sessions.values()) {
      if (sess.status !== 'online' || sess.syncing) continue;
      if (sess.nextSyncAt && new Date(sess.nextSyncAt).getTime() > now + 5000) {
        continue;
      }
      sess.syncing = true;
      try {
        await runFullSync(sess.studentId, sess.cookies, sess.term);
        const doneAt = new Date();
        sess.lastSyncedAt = doneAt.toISOString();
        sess.nextSyncAt = new Date(doneAt.getTime() + INTERVAL_MS).toISOString();
      } catch (err) {
        if (isSessionExpiredError(err)) {
          sess.status = 'expired';
          sess.nextSyncAt = undefined;
        } else {
          sess.nextSyncAt = new Date(Date.now() + INTERVAL_MS).toISOString();
        }
      } finally {
        sess.syncing = false;
      }
    }
  }, 60 * 1000);
}

export function registerActiveSession(
  studentId: string,
  cookies: CookieJar,
  term: string,
  lastSyncedAt: string
): void {
  const nextSyncAt = new Date(Date.now() + INTERVAL_MS).toISOString();
  getSessionMap().set(studentId, {
    studentId,
    cookies: { ...cookies },
    term,
    status: 'online',
    syncing: false,
    lastSyncedAt,
    nextSyncAt,
  });
  ensureScheduler();
}

export function getLiveSessionStatus(studentId: string): LiveSessionStatus {
  const sess = getSessionMap().get(studentId);
  const snapshot = readUserSnapshot(studentId);
  if (!sess) {
    return {
      online: false,
      syncing: false,
      lastSyncedAt: snapshot?.lastSyncedAt,
      intervalSec: AUTO_SYNC_INTERVAL_SEC,
    };
  }
  return {
    online: sess.status === 'online',
    syncing: sess.syncing,
    lastSyncedAt: sess.lastSyncedAt || snapshot?.lastSyncedAt,
    nextSyncAt: sess.status === 'online' ? sess.nextSyncAt : undefined,
    intervalSec: AUTO_SYNC_INTERVAL_SEC,
  };
}

export function normalizeSnapshot(
  raw: Partial<UserSnapshot> & { studentId?: string }
): UserSnapshot {
  const term = raw.term || DEFAULT_TERM;
  const legacyTimetable = Array.isArray(raw.timetable) ? raw.timetable : [];
  const legacyEnrollments = Array.isArray(raw.enrollments) ? raw.enrollments : [];

  const timetablesByTerm: Record<string, typeof legacyTimetable> = {};
  for (const [k, v] of Object.entries(raw.timetablesByTerm || {})) {
    timetablesByTerm[k] = Array.isArray(v) ? dedupeTimetableEntries(v) : [];
  }
  if (!timetablesByTerm[term] && legacyTimetable.length > 0) {
    timetablesByTerm[term] = dedupeTimetableEntries(legacyTimetable);
  }

  const weeklyTimetablesByTerm: Record<string, Record<string, TimetableEntry[]>> = {};
  for (const [tKey, weeksMap] of Object.entries(raw.weeklyTimetablesByTerm || {})) {
    weeklyTimetablesByTerm[tKey] = {};
    if (weeksMap && typeof weeksMap === 'object') {
      for (const [wKey, entries] of Object.entries(weeksMap)) {
        weeklyTimetablesByTerm[tKey][wKey] = Array.isArray(entries)
          ? dedupeTimetableEntries(entries)
          : [];
      }
    }
  }

  const enrollmentsByTerm: Record<string, typeof legacyEnrollments> = {
    ...(raw.enrollmentsByTerm || {}),
  };
  if (!enrollmentsByTerm[term] && legacyEnrollments.length > 0) {
    enrollmentsByTerm[term] = legacyEnrollments;
  }

  return {
    version: 2,
    profile: raw.profile || {
      studentId: raw.studentId || '',
      name: raw.studentId || '',
    },
    term,
    lastSyncedAt: raw.lastSyncedAt || new Date().toISOString(),
    autoSyncIntervalSec: AUTO_SYNC_INTERVAL_SEC,
    nextSyncAt: raw.nextSyncAt,
    currentWeek: raw.currentWeek,
    totalWeeks: raw.totalWeeks,
    weekAnchorDate: raw.weekAnchorDate,
    plan: Array.isArray(raw.plan) ? raw.plan : [],
    curriculum: raw.curriculum || emptyCurriculum(),
    grades: Array.isArray(raw.grades) ? raw.grades : [],
    timetablesByTerm,
    weeklyTimetablesByTerm,
    enrollmentsByTerm,
    timetable: timetablesByTerm[term] || dedupeTimetableEntries(legacyTimetable),
    enrollments: enrollmentsByTerm[term] || legacyEnrollments,
    moduleResults: raw.moduleResults,
  };
}

async function fetchSingleWeekFromPortal(
  cookies: CookieJar,
  term: string,
  week: number
): Promise<TimetableEntry[]> {
  const html = await fetchJwxtPage(cookies, '/xskb/xskb_list.do', {
    xnxq01id: term,
    zc: String(week),
  });
  return parseTimetable(html);
}

export async function runFullSync(
  studentId: string,
  cookies: CookieJar,
  term: string,
  mainHtml?: string
): Promise<UserSnapshot> {
  const existingRaw = readUserSnapshot(studentId);
  const existing = existingRaw ? normalizeSnapshot(existingRaw) : null;
  const moduleResults: SyncModuleStatus[] = [];

  // 1. Profile + current teaching week
  let profile = existing?.profile || { studentId, name: studentId };
  let currentWeek = existing?.currentWeek;
  let totalWeeks = existing?.totalWeeks;
  let weekAnchorDate = existing?.weekAnchorDate;
  try {
    let baseHtml = mainHtml;
    if (!baseHtml) {
      baseHtml = await fetchJwxtPage(cookies, '/framework/xsMain.jsp');
    }
    const wkMatch = baseHtml.match(/第\s*(\d{1,2})\s*周(?:\s*\/\s*(\d{1,2})\s*周)?/);
    if (wkMatch) {
      currentWeek = parseInt(wkMatch[1], 10);
      if (wkMatch[2]) totalWeeks = parseInt(wkMatch[2], 10);
      weekAnchorDate = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai',
      }).format(new Date());
    }
    let xsxxHtml: string | undefined;
    try {
      await delay(150);
      xsxxHtml = await fetchJwxtPage(cookies, '/grxx/xsxx');
    } catch {
      // Optional
    }
    profile = parseProfile(baseHtml, studentId, xsxxHtml);
    moduleResults.push({ module: 'profile', ok: true, count: 1 });
  } catch (err) {
    if (isSessionExpiredError(err)) throw err;
    moduleResults.push({
      module: 'profile',
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : '获取失败',
    });
  }

  // 2. Execution Plan (考试/考查)
  let plan = existing?.plan || [];
  try {
    await delay(200);
    const html = await fetchJwxtPage(cookies, '/pyfa/pyfa_query');
    const parsed = parsePlan(html);
    if (parsed.length > 0) plan = parsed;
    moduleResults.push({ module: 'plan', ok: true, count: parsed.length });
  } catch (err) {
    if (isSessionExpiredError(err)) throw err;
    moduleResults.push({
      module: 'plan',
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : '获取失败',
    });
  }

  // 3. Curriculum & Completion (/pyfa/topyfamx)
  let curriculum = existing?.curriculum || emptyCurriculum();
  try {
    await delay(200);
    const html = await fetchJwxtPage(cookies, '/pyfa/topyfamx');
    const parsed = parseCurriculum(html);
    if (parsed.courses.length > 0 || parsed.objectives || parsed.graduationNotes) {
      curriculum = parsed;
    }
    moduleResults.push({
      module: 'curriculum',
      ok: true,
      count: parsed.courses.length,
    });
  } catch (err) {
    if (isSessionExpiredError(err)) throw err;
    moduleResults.push({
      module: 'curriculum',
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : '获取失败',
    });
  }

  // 4. Enrollments for active term
  const enrollmentsByTerm = { ...(existing?.enrollmentsByTerm || {}) };
  try {
    await delay(200);
    let html = await fetchJwxtPage(cookies, '/xkgl/xsxkjgcx', {
      xnxqid: term,
      xnxq01id: term,
    });
    let parsed = parseEnrollments(html, term);
    if (parsed.length === 0) {
      html = await fetchJwxtPage(cookies, '/xkgl/xsxkjgcx');
      parsed = parseEnrollments(html, term);
    }
    enrollmentsByTerm[term] = parsed;
    moduleResults.push({
      module: 'enrollments',
      ok: true,
      count: parsed.length,
    });
  } catch (err) {
    if (isSessionExpiredError(err)) throw err;
    moduleResults.push({
      module: 'enrollments',
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : '获取失败',
    });
  }

  // 5. Full semester theoretical timetable (zc="") + official current & next week tables
  const timetablesByTerm = { ...(existing?.timetablesByTerm || {}) };
  const weeklyTimetablesByTerm: Record<string, Record<string, TimetableEntry[]>> = {
    ...(existing?.weeklyTimetablesByTerm || {}),
  };
  if (!weeklyTimetablesByTerm[term]) {
    weeklyTimetablesByTerm[term] = {};
  }

  try {
    await delay(200);
    let html = await fetchJwxtPage(cookies, '/xskb/xskb_list.do', {
      xnxq01id: term,
      zc: '',
    });
    let parsed = parseTimetable(html);
    if (parsed.length === 0) {
      html = await fetchJwxtPage(cookies, '/xskb/xskb_list.do');
      parsed = parseTimetable(html);
    }
    timetablesByTerm[term] = parsed;

    // Pre-fetch official individual-week tables for current week and next week
    const effectiveWeek = getWeekForDate(
      new Date(),
      term,
      currentWeek,
      weekAnchorDate
    );
    const weeksToFetch = [effectiveWeek];
    if (effectiveWeek + 1 <= 20) weeksToFetch.push(effectiveWeek + 1);
    for (const w of weeksToFetch) {
      try {
        await delay(180);
        const weekEntries = await fetchSingleWeekFromPortal(cookies, term, w);
        weeklyTimetablesByTerm[term][String(w)] = weekEntries;
      } catch (wErr) {
        if (isSessionExpiredError(wErr)) throw wErr;
      }
    }

    moduleResults.push({
      module: 'timetable',
      ok: true,
      count: parsed.length,
    });
  } catch (err) {
    if (isSessionExpiredError(err)) throw err;
    moduleResults.push({
      module: 'timetable',
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : '获取失败',
    });
  }

  // 6. Grades (/kscj/cjcx_list) + cross-reference scores/GPA onto curriculum courses
  let grades = existing?.grades || [];
  try {
    await delay(200);
    let html = await fetchJwxtPage(cookies, '/kscj/cjcx_list', {
      kksj: '',
      kcxz: '',
      kcmc: '',
      xsfs: 'all',
    }).catch(() => '');
    let parsed = html ? parseGrades(html) : [];
    if (parsed.length === 0) {
      html = await fetchJwxtPage(cookies, '/kscj/cjcx_list').catch(() => '');
      parsed = html ? parseGrades(html) : [];
    }
    if (parsed.length > 0) grades = parsed;
    moduleResults.push({ module: 'grades', ok: true, count: parsed.length });
  } catch (err) {
    if (isSessionExpiredError(err)) throw err;
    moduleResults.push({
      module: 'grades',
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : '获取失败',
    });
  }

  // Enrich curriculum courses with scores/GPA & in-progress flags from active term plan/timetable
  if (curriculum && curriculum.courses.length > 0) {
    const activeTermCodes = new Set(
      plan.filter((p) => p.term === term && p.courseCode).map((p) => p.courseCode.trim())
    );
    const activeTermNames = new Set(
      (timetablesByTerm[term] || []).map((t) => t.courseName.trim())
    );
    const catInProgCredits = new Map<string, number>();
    const catInProgCount = new Map<string, number>();

    for (const c of curriculum.courses) {
      const match =
        grades.find((g) => g.courseCode && g.courseCode === c.courseCode) ||
        grades.find((g) => g.courseName.trim() === c.courseName.trim());
      if (match) {
        c.score = match.score;
        c.gpa = match.gpa;
        if (isPassingScore(match.score, match.numericScore)) {
          c.status = 'passed';
        }
      }
      if (
        c.status !== 'passed' &&
        (activeTermCodes.has(c.courseCode) || activeTermNames.has(c.courseName.trim()))
      ) {
        c.status = 'in_progress';
        catInProgCredits.set(
          c.category,
          (catInProgCredits.get(c.category) || 0) + c.credits
        );
        catInProgCount.set(c.category, (catInProgCount.get(c.category) || 0) + 1);
      }
    }

    let totalInProg = 0;
    curriculum.categories = curriculum.categories.map((cat) => {
      const ipc = Math.round((catInProgCredits.get(cat.name) || 0) * 10) / 10;
      totalInProg += ipc;
      return {
        ...cat,
        inProgressCredits: ipc,
        inProgressCount: catInProgCount.get(cat.name) || 0,
      };
    });
    curriculum.totalInProgressCredits = Math.round(totalInProg * 10) / 10;
  }

  const nowIso = new Date().toISOString();
  const nextSyncAt = new Date(Date.now() + INTERVAL_MS).toISOString();

  const snapshot: UserSnapshot = {
    version: 2,
    profile,
    term,
    lastSyncedAt: nowIso,
    autoSyncIntervalSec: AUTO_SYNC_INTERVAL_SEC,
    nextSyncAt,
    currentWeek,
    totalWeeks,
    weekAnchorDate,
    plan,
    curriculum,
    grades,
    timetablesByTerm,
    weeklyTimetablesByTerm,
    enrollmentsByTerm,
    timetable: timetablesByTerm[term] || [],
    enrollments: enrollmentsByTerm[term] || [],
    moduleResults,
  };

  saveUserSnapshot(studentId, snapshot);
  return snapshot;
}

export async function switchUserTerm(
  studentId: string,
  term: string
): Promise<{ snapshot: UserSnapshot; liveSession: LiveSessionStatus } | null> {
  const raw = readUserSnapshot(studentId);
  if (!raw) return null;
  const snapshot = normalizeSnapshot(raw);
  snapshot.term = term;

  const sess = getSessionMap().get(studentId);
  if (sess) {
    sess.term = term;
  }

  if (
    sess &&
    sess.status === 'online' &&
    (!snapshot.timetablesByTerm[term] || snapshot.timetablesByTerm[term].length === 0)
  ) {
    try {
      const enHtml = await fetchJwxtPage(sess.cookies, '/xkgl/xsxkjgcx', {
        xnxqid: term,
        xnxq01id: term,
      });
      snapshot.enrollmentsByTerm[term] = parseEnrollments(enHtml, term);
      await delay(150);
      const kbHtml = await fetchJwxtPage(sess.cookies, '/xskb/xskb_list.do', {
        xnxq01id: term,
        zc: '',
      });
      snapshot.timetablesByTerm[term] = parseTimetable(kbHtml);
    } catch (err) {
      if (isSessionExpiredError(err)) {
        sess.status = 'expired';
        sess.nextSyncAt = undefined;
      }
    }
  }

  snapshot.timetable = snapshot.timetablesByTerm[term] || [];
  snapshot.enrollments = snapshot.enrollmentsByTerm[term] || [];
  saveUserSnapshot(studentId, snapshot);

  return {
    snapshot,
    liveSession: getLiveSessionStatus(studentId),
  };
}

export async function fetchOrGetWeekTimetable(
  studentId: string,
  term: string,
  week: number
): Promise<{
  entries: TimetableEntry[];
  source: 'official' | 'fallback';
  snapshot: UserSnapshot;
  liveSession: LiveSessionStatus;
} | null> {
  const raw = readUserSnapshot(studentId);
  if (!raw) return null;
  const snapshot = normalizeSnapshot(raw);
  const weekKey = String(week);

  if (!snapshot.weeklyTimetablesByTerm) {
    snapshot.weeklyTimetablesByTerm = {};
  }
  if (!snapshot.weeklyTimetablesByTerm[term]) {
    snapshot.weeklyTimetablesByTerm[term] = {};
  }

  const cached = snapshot.weeklyTimetablesByTerm[term][weekKey];
  if (Array.isArray(cached)) {
    return {
      entries: cached,
      source: 'official',
      snapshot,
      liveSession: getLiveSessionStatus(studentId),
    };
  }

  const sess = getSessionMap().get(studentId);
  if (sess && sess.status === 'online') {
    try {
      const entries = await fetchSingleWeekFromPortal(sess.cookies, term, week);
      snapshot.weeklyTimetablesByTerm[term][weekKey] = entries;
      saveUserSnapshot(studentId, snapshot);
      return {
        entries,
        source: 'official',
        snapshot,
        liveSession: getLiveSessionStatus(studentId),
      };
    } catch (err) {
      if (isSessionExpiredError(err)) {
        sess.status = 'expired';
        sess.nextSyncAt = undefined;
      }
    }
  }

  // Graceful fallback to filtered full-semester timetable when offline
  const full = snapshot.timetablesByTerm[term] || snapshot.timetable || [];
  return {
    entries: filterTimetableByWeek(full, week),
    source: 'fallback',
    snapshot,
    liveSession: getLiveSessionStatus(studentId),
  };
}
