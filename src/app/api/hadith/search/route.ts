import { NextRequest, NextResponse } from 'next/server';
import { searchHadith } from '@/lib/api/hadith';
import { HADITH_COLLECTIONS } from '@/lib/api/hadithCatalog';
import type { HadithMatchMode } from '@/types';

const VALID_MODES = new Set<HadithMatchMode>(['all', 'any', 'exact']);
const VALID_EDITIONS = new Set<string>([
  'all',
  ...HADITH_COLLECTIONS.map((c) => c.slug),
]);

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get('q')?.trim() ?? '';
    const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? '12');
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 40)
      : 12;

    const editionParam =
      request.nextUrl.searchParams.get('edition')?.trim() ?? 'all';
    const edition = VALID_EDITIONS.has(editionParam) ? editionParam : 'all';

    const modeParam = request.nextUrl.searchParams.get('mode')?.trim() ?? 'all';
    const matchMode: HadithMatchMode = VALID_MODES.has(
      modeParam as HadithMatchMode
    )
      ? (modeParam as HadithMatchMode)
      : 'all';

    if (!q || q.length < 2) {
      return NextResponse.json({ results: [], total: 0 });
    }

    const results = await searchHadith(q, limit, { edition, matchMode });
    return NextResponse.json({ results, total: results.length });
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
