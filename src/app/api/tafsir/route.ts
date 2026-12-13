import { NextRequest, NextResponse } from 'next/server';
import { getAyahTafsir } from '@/lib/api/tafsir';

export async function GET(request: NextRequest) {
  try {
    const tafsirId = request.nextUrl.searchParams.get('tafsirId')?.trim() ?? '';
    const surah = Number(request.nextUrl.searchParams.get('surah'));
    const ayah = Number(request.nextUrl.searchParams.get('ayah'));

    if (!tafsirId || !Number.isInteger(surah) || !Number.isInteger(ayah)) {
      return NextResponse.json(
        { error: 'يرجى تحديد التفسير ورقم السورة ورقم الآية.' },
        { status: 400 }
      );
    }

    const data = await getAyahTafsir(tafsirId, surah, ayah);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'تعذر تحميل التفسير.',
      },
      { status: 400 }
    );
  }
}
