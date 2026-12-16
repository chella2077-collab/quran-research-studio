import { NextRequest, NextResponse } from 'next/server';
import { resolveSessionUser, setSessionCookies } from '@/lib/supabase/server';
import {
  getUserSettingsWithStatus,
  upsertUserSettings,
} from '@/lib/supabase/storage';
import type { SiteTheme, UserSettings } from '@/types';

const VALID_THEMES: SiteTheme[] = [
  'parchment',
  'white',
  'cool-blue',
  'cool-green',
  'night',
];

export async function GET(request: NextRequest) {
  try {
    const { user, refreshedSession } = await resolveSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { error: 'غير مصرح. يرجى تسجيل الدخول.' },
        { status: 401 }
      );
    }

    const { settings, exists } = await getUserSettingsWithStatus(user);
    const res = NextResponse.json({ settings, exists });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'تعذر تحميل الإعدادات.',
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

    const body = (await request.json()) as Partial<UserSettings> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'بيانات الإعدادات غير صالحة.' },
        { status: 400 }
      );
    }

    const patch: Partial<UserSettings> = {};
    if (
      typeof body.siteTheme === 'string' &&
      VALID_THEMES.includes(body.siteTheme as SiteTheme)
    ) {
      patch.siteTheme = body.siteTheme as SiteTheme;
    }
    if (typeof body.defaultFont === 'string') {
      patch.defaultFont = body.defaultFont;
    }
    if (typeof body.defaultTextColor === 'string') {
      patch.defaultTextColor = body.defaultTextColor;
    }
    if (
      body.editorPreferences &&
      typeof body.editorPreferences === 'object' &&
      !Array.isArray(body.editorPreferences)
    ) {
      patch.editorPreferences = body.editorPreferences;
    }

    const settings = await upsertUserSettings(user, patch);
    const res = NextResponse.json({ settings });
    if (refreshedSession) {
      setSessionCookies(res, refreshedSession, request);
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.',
      },
      { status: 500 }
    );
  }
}
