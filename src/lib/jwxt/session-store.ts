import crypto from 'crypto';

export interface TempJwxtSession {
  cookies: Record<string, string>;
  createdAt: number;
}

const TTL_MS = 5 * 60 * 1000; // 5 minutes

const globalForSessions = globalThis as unknown as {
  __jwxtTempSessions?: Map<string, TempJwxtSession>;
};

function getStore(): Map<string, TempJwxtSession> {
  if (!globalForSessions.__jwxtTempSessions) {
    globalForSessions.__jwxtTempSessions = new Map<string, TempJwxtSession>();
  }
  return globalForSessions.__jwxtTempSessions;
}

function cleanupExpired(): void {
  const store = getStore();
  const now = Date.now();
  for (const [token, sess] of store.entries()) {
    if (now - sess.createdAt > TTL_MS) {
      store.delete(token);
    }
  }
}

export function createTempSession(cookies: Record<string, string>): string {
  cleanupExpired();
  const token = crypto.randomUUID();
  getStore().set(token, {
    cookies: { ...cookies },
    createdAt: Date.now(),
  });
  return token;
}

export function getTempSession(token: string): TempJwxtSession | null {
  cleanupExpired();
  const sess = getStore().get(token);
  if (!sess) return null;
  return sess;
}

export function deleteTempSession(token: string): void {
  getStore().delete(token);
}
