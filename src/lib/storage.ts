import fs from 'fs';
import path from 'path';
import type { UserSnapshot } from './types';

const STUDENT_ID_RE = /^[A-Za-z0-9_-]{4,32}$/;

export function isValidStudentId(studentId: string): boolean {
  return STUDENT_ID_RE.test(studentId);
}

function getUsersDir(): string {
  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  return path.join(dataDir, 'users');
}

function getUserFilePath(studentId: string): string {
  if (!isValidStudentId(studentId)) {
    throw new Error('Invalid studentId format');
  }
  return path.join(getUsersDir(), `${studentId}.json`);
}

export function readUserSnapshot(studentId: string): UserSnapshot | null {
  try {
    const filePath = getUserFilePath(studentId);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as UserSnapshot;
  } catch {
    return null;
  }
}

export function saveUserSnapshot(studentId: string, snapshot: UserSnapshot): void {
  const dir = getUsersDir();
  fs.mkdirSync(dir, { recursive: true });
  const filePath = getUserFilePath(studentId);
  const tmpPath = `${filePath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}
