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
    const fullName = String(body?.fullName ?? '').trim();
    const specialty = String(body?.specialty ?? '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: 'يرجى إدخال بريد إلكتروني صحيح.' },
        { status: 400 }
      );
    }
    if (fullName.length < 2) {
      return NextResponse.json(
        { error: 'يرجى إدخال الاسم الكامل (حرفين على الأقل).' },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'يجب أن تتكون كلمة المرور من ٦ أحرف على الأقل.' },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdmin();
    const { data: created, error: createErr } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          specialty,
        },
      });

    if (createErr || !created.user) {
      const msg = createErr?.message ?? '';
      if (/already been registered|already exists|duplicate/i.test(msg)) {
        return NextResponse.json(
          { error: 'هذا البريد الإلكتروني مسجل مسبقاً. جرّب تسجيل الدخول.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: 'تعذر إنشاء الحساب حالياً. يرجى المحاولة مجدداً.' },
        { status: 400 }
      );
    }

    const { data: signedIn, error: signInErr } =
      await admin.auth.signInWithPassword({
        email,
        password,
      });

    if (signInErr || !signedIn.session || !signedIn.user) {
      return NextResponse.json(
        { error: 'تم إنشاء الحساب، يرجى تسجيل الدخول الآن.' },
        { status: 201 }
      );
    }

    const profile = await getUserProfile(signedIn.user);
    const res = NextResponse.json({ user: profile }, { status: 201 });
    setSessionCookies(res, signedIn.session, request);
    return res;
  } catch {
    return NextResponse.json(
      { error: 'حدث خطأ غير متوقع أثناء إنشاء الحساب.' },
      { status: 500 }
    );
  }
}
