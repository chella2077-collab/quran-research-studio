import { NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  isSupabaseConfigured,
  setSessionCookies,
} from '@/lib/supabase/server';
import { getUserProfile } from '@/lib/supabase/storage';

export async function POST(request: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: 'خادم المصادقة غير مهيأ حالياً.' },
        { status: 503 }
      );
    }

    const body = await request.json();
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');

    if (!email || !password) {
      return NextResponse.json(
        { error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session || !data.user) {
      return NextResponse.json(
        { error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' },
        { status: 401 }
      );
    }

    const profile = await getUserProfile(data.user);
    const res = NextResponse.json({ user: profile });
    setSessionCookies(res, data.session, request);
    return res;
  } catch {
    return NextResponse.json(
      { error: 'حدث خطأ أثناء تسجيل الدخول.' },
      { status: 500 }
    );
  }
}
