import { NextRequest, NextResponse } from 'next/server';
import { searchHadith } from '@/lib/api/hadith';

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get('q')?.trim() ?? '';
    const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? '12');
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 25)
      : 12;

    if (!q || q.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const results = await searchHadith(q, limit);
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'تعذر البحث في الحديث الشريف حالياً.',
      },
      { status: 500 }
    );
  }
}
