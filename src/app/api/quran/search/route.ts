import { NextRequest, NextResponse } from 'next/server';
import { searchAlQuranCloud, searchQuranLocal } from '@/lib/api/quran';

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get('q')?.trim() ?? '';
    const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? '15');
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 30)
      : 15;

    if (!q) {
      return NextResponse.json({ matches: [], total: 0 });
    }

    let matches = searchQuranLocal(q, limit);
    if (matches.length === 0) {
      matches = await searchAlQuranCloud(q);
    }

    return NextResponse.json({
      matches,
      total: matches.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'حدث خطأ أثناء البحث القرآني.',
      },
      { status: 500 }
    );
  }
}
