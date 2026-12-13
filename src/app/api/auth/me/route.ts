import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookies,
  isSupabaseConfigured,
  resolveSessionUser,
  setSessionCookies,
} from '@/lib/supabase/server';
import { getUserProfile, updateUserProfile } from '@/lib/supabase/storage';

export async function GET(request: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ user: null, configured: false });
    }

    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      const res = NextResponse.json({ user: null, configured: true });
      clearSessionCookies(res);
      return res;
    }

    const profile = await getUserProfile(user);
    const res = NextResponse.json({ user: profile, configured: true });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch {
    return NextResponse.json({ user: null, configured: true });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'يرجى تسجيل الدخول أولاً.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const fullName = String(body?.fullName ?? '').trim();
    const specialty = String(body?.specialty ?? '').trim();

    if (fullName.length < 2) {
      return NextResponse.json(
        { error: 'يرجى إدخال الاسم الكامل (حرفين على الأقل).' },
        { status: 400 }
      );
    }

    const updated = await updateUserProfile(user, { fullName, specialty });
    const res = NextResponse.json({ user: updated });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'تعذر تحديث بيانات الحساب.',
      },
      { status: 500 }
    );
  }
}
