import { NextRequest, NextResponse } from 'next/server';
import { resolveSessionUser, setSessionCookies } from '@/lib/supabase/server';
import {
  deleteUserDocument,
  listUserDocuments,
  replaceUserDocuments,
  upsertUserDocument,
} from '@/lib/supabase/storage';
import type { ResearchDocument } from '@/types';

export async function GET(request: NextRequest) {
  try {
    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'غير مصرح. يرجى تسجيل الدخول.' },
        { status: 401 }
      );
    }

    const documents = await listUserDocuments(user);
    const res = NextResponse.json({ documents });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'تعذر تحميل الأبحاث.',
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'غير مصرح. يرجى تسجيل الدخول.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    if (body?.document) {
      await upsertUserDocument(user, body.document as ResearchDocument);
    } else if (Array.isArray(body?.documents)) {
      await replaceUserDocuments(user, body.documents as ResearchDocument[]);
    } else {
      return NextResponse.json(
        { error: 'بيانات البحث غير صالحة.' },
        { status: 400 }
      );
    }

    const res = NextResponse.json({ ok: true });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'تعذر حفظ البحث سحابياً.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'غير مصرح. يرجى تسجيل الدخول.' },
        { status: 401 }
      );
    }

    const id = request.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json(
        { error: 'معرّف البحث مطلوب.' },
        { status: 400 }
      );
    }

    await deleteUserDocument(user, id);
    const res = NextResponse.json({ ok: true });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'تعذر حذف البحث.',
      },
      { status: 500 }
    );
  }
}
