import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const SESSION_COOKIE_NAME = 'jwxt_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

const globalForAuth = globalThis as unknown as {
  __jwxtJwtSecret?: Uint8Array;
};

function getJwtSecret(): Uint8Array {
  if (globalForAuth.__jwxtJwtSecret) {
    return globalForAuth.__jwxtJwtSecret;
  }

  const envSecret = process.env.JWT_SECRET;
  if (envSecret && envSecret.length >= 16) {
    globalForAuth.__jwxtJwtSecret = new TextEncoder().encode(envSecret);
    return globalForAuth.__jwxtJwtSecret;
  }

  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  const secretPath = path.join(dataDir, '.jwt_secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf-8').trim();
      if (existing.length >= 32) {
        globalForAuth.__jwxtJwtSecret = new TextEncoder().encode(existing);
        return globalForAuth.__jwxtJwtSecret;
      }
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    globalForAuth.__jwxtJwtSecret = new TextEncoder().encode(generated);
    return globalForAuth.__jwxtJwtSecret;
  } catch {
    const ephemeral = crypto.randomBytes(32).toString('hex');
    globalForAuth.__jwxtJwtSecret = new TextEncoder().encode(ephemeral);
    return globalForAuth.__jwxtJwtSecret;
  }
}

export async function signSession(studentId: string): Promise<string> {
  return new SignJWT({ sub: studentId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySession(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (typeof payload.sub === 'string' && payload.sub.length > 0) {
      return payload.sub;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getSessionStudentId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token);
}

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: 0,
  });
}
