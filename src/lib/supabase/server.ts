import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { NextRequest, NextResponse } from 'next/server';

export const ACCESS_COOKIE = 'qrs_sb_access';
export const REFRESH_COOKIE = 'qrs_sb_refresh';

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('إعدادات Supabase غير مكتملة على الخادم.');
  }
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function setSessionCookies(
  res: NextResponse,
  session: Pick<Session, 'access_token' | 'refresh_token'>,
  request?: NextRequest
): void {
  const proto =
    request?.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    request?.nextUrl?.protocol?.replace(':', '') ||
    (process.env.VERCEL ? 'https' : 'http');
  const isSecure = proto === 'https';

  res.cookies.set(ACCESS_COOKIE, session.access_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: THIRTY_DAYS_SECONDS,
  });
  res.cookies.set(REFRESH_COOKIE, session.refresh_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: THIRTY_DAYS_SECONDS,
  });
}

export function clearSessionCookies(res: NextResponse): void {
  res.cookies.set(ACCESS_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(REFRESH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export interface ResolvedSession {
  user: User | null;
  refreshedSession: Session | null;
}

export async function resolveSessionUser(
  request: NextRequest
): Promise<ResolvedSession> {
  if (!isSupabaseConfigured()) {
    return { user: null, refreshedSession: null };
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!accessToken && !refreshToken) {
    return { user: null, refreshedSession: null };
  }

  const admin = getSupabaseAdmin();

  if (accessToken) {
    const { data, error } = await admin.auth.getUser(accessToken);
    if (!error && data.user) {
      return { user: data.user, refreshedSession: null };
    }
  }

  if (refreshToken) {
    const { data, error } = await admin.auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (!error && data.user && data.session) {
      return { user: data.user, refreshedSession: data.session };
    }
  }

  return { user: null, refreshedSession: null };
}
