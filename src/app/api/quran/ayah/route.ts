import { NextRequest, NextResponse } from 'next/server';
import { getQuranAyahRange } from '@/lib/api/quran';

export async function GET(request: NextRequest) {
  try {
    const surah = Number(request.nextUrl.searchParams.get('surah'));
    const ayah = Number(request.nextUrl.searchParams.get('ayah'));
    const toParam = request.nextUrl.searchParams.get('to');
    const to = toParam ? Number(toParam) : ayah;

    if (!Number.isInteger(surah) || surah < 1 || surah > 114) {
      return NextResponse.json(
        { error: 'رقم السورة غير صالح (1 إلى 114).' },
        { status: 400 }
      );
    }

    if (!Number.isInteger(ayah) || ayah < 1) {
      return NextResponse.json(
        { error: 'رقم الآية غير صالح.' },
        { status: 400 }
      );
    }

    const ayahs = await getQuranAyahRange(surah, ayah, to);
    return NextResponse.json({ ayahs });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'تعذر جلب الآية المطلوبة.',
      },
      { status: 500 }
    );
  }
}
