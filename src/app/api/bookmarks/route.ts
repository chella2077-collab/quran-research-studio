import { NextRequest, NextResponse } from 'next/server';
import { resolveSessionUser, setSessionCookies } from '@/lib/supabase/server';
import { listUserBookmarks, syncUserBookmarks } from '@/lib/supabase/storage';
import type { HadithSearchResult } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      return NextResponse.json({ bookmarks: [] });
    }

    const bookmarks = await listUserBookmarks(user);
    const res = NextResponse.json({ bookmarks });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch {
    return NextResponse.json({ bookmarks: [] });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'يرجى تسجيل الدخول لحفظ المفضلة سحابياً.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const bookmarks = Array.isArray(body?.bookmarks)
      ? (body.bookmarks as HadithSearchResult[])
      : [];

    await syncUserBookmarks(user, bookmarks);
    const res = NextResponse.json({ ok: true });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'تعذر مزامنة المحفوظات.',
      },
      { status: 500 }
    );
  }
}
