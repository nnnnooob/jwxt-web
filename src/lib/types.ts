export interface UserProfile {
  studentId: string;
  name: string;
  college?: string;
  major?: string;
  className?: string;
}

export interface PlanCourse {
  index: number;
  term: string;
  courseCode: string;
  courseName: string;
  department: string;
  credits: number;
  totalHours: number;
  assessment: '考试' | '考查' | string;
  courseType: string;
  courseAttr: string;
  isExam: string;
}

export interface EnrollmentCourse {
  courseCode: string;
  courseName: string;
  teacher: string;
  credits: number;
  totalHours: number;
  courseType: string;
  courseAttr: string;
  className?: string;
  term: string;
}

export interface TimetableEntry {
  courseName: string;
  teacher: string;
  room: string;
  dayOfWeek: number; // 1 (Mon) - 7 (Sun)
  periodStart: number;
  periodEnd: number;
  weeksText: string;
  weeks: number[];
}

export type CurriculumStatus = 'passed' | 'in_progress' | 'unstarted';

export interface CurriculumCourse {
  id: string;
  category: string;
  courseCode: string;
  courseName: string;
  credits: number;
  totalHours: number;
  term: string;
  courseAttr: string;
  assessment: string;
  status: CurriculumStatus;
  score?: string;
  gpa?: number | null;
}

export interface CurriculumCategory {
  name: string;
  requiredCredits: number;
  earnedCredits: number;
  inProgressCredits: number;
  totalCount: number;
  completedCount: number;
  inProgressCount: number;
}

export interface CurriculumData {
  objectives?: string;
  graduationNotes?: string;
  totalRequiredCredits: number;
  totalEarnedCredits: number;
  totalInProgressCredits: number;
  categories: CurriculumCategory[];
  courses: CurriculumCourse[];
}

export interface GradeItem {
  term: string;
  courseCode: string;
  courseName: string;
  score: string;
  numericScore: number | null;
  credits: number;
  gpa: number | null;
  courseAttr: string;
  courseType: string;
  examType: string;
}

export interface SyncModuleStatus {
  module: 'profile' | 'plan' | 'curriculum' | 'enrollments' | 'timetable' | 'grades';
  ok: boolean;
  count: number;
  error?: string;
}

export interface LiveSessionStatus {
  online: boolean;
  syncing: boolean;
  lastSyncedAt?: string;
  nextSyncAt?: string;
  intervalSec: number;
}

export interface UserSnapshot {
  version: 2;
  profile: UserProfile;
  term: string;
  lastSyncedAt: string;
  autoSyncIntervalSec: number;
  nextSyncAt?: string;
  currentWeek?: number;
  totalWeeks?: number;
  weekAnchorDate?: string; // YYYY-MM-DD in Asia/Shanghai when currentWeek was read
  plan: PlanCourse[];
  curriculum: CurriculumData;
  grades?: GradeItem[];
  timetablesByTerm: Record<string, TimetableEntry[]>;
  weeklyTimetablesByTerm?: Record<string, Record<string, TimetableEntry[]>>;
  enrollmentsByTerm: Record<string, EnrollmentCourse[]>;
  // Backward-compatibility aliases for the active term
  enrollments: EnrollmentCourse[];
  timetable: TimetableEntry[];
  moduleResults?: SyncModuleStatus[];
}

export interface ApiDataResponse {
  snapshot: UserSnapshot;
  liveSession: LiveSessionStatus;
}

export interface ApiAuthMe {
  authenticated: boolean;
  profile?: UserProfile;
  term?: string;
  lastSyncedAt?: string;
  liveSession?: LiveSessionStatus;
}

export { AVAILABLE_TERMS, DEFAULT_TERM } from '@/config/school';
export const AUTO_SYNC_INTERVAL_SEC = 300; // 5 minutes
