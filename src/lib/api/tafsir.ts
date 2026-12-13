import { stripHtmlTags } from '@/lib/arabic';
import { fetchWithTimeout, getCached, setCached } from '@/lib/api/http';
import { findTafsirById } from '@/lib/api/tafsirCatalog';
import type { TafsirEntryResponse } from '@/types';

const ONE_DAY_MS = 86_400_000;

async function fetchFromSpa5k(
  slug: string,
  surah: number,
  ayah: number
): Promise<{ text: string; url: string } | null> {
  const url = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${slug}/${surah}/${ayah}.json`;
  try {
    const res = await fetchWithTimeout(url, {}, 9000);
    if (!res.ok) return null;
    const json = await res.json();
    const rawText = json?.text ?? json?.ayah_text ?? '';
    const cleaned = stripHtmlTags(String(rawText));
    if (!cleaned) return null;
    return { text: cleaned, url };
  } catch {
    return null;
  }
}

async function fetchFromQuranTafseer(
  tafseerId: number,
  surah: number,
  ayah: number
): Promise<{ text: string; url: string } | null> {
  const url = `http://api.quran-tafseer.com/tafseer/${tafseerId}/${surah}/${ayah}`;
  try {
    const res = await fetchWithTimeout(url, {}, 9000);
    if (!res.ok) return null;
    const json = await res.json();
    const cleaned = stripHtmlTags(String(json?.text ?? ''));
    if (!cleaned) return null;
    return { text: cleaned, url };
  } catch {
    return null;
  }
}

async function fetchFromQuranCom(
  resourceId: number,
  surah: number,
  ayah: number
): Promise<{ text: string; url: string } | null> {
  const url = `https://api.quran.com/api/v4/tafsirs/${resourceId}/by_ayah/${surah}:${ayah}`;
  const headers: Record<string, string> = {};
  if (process.env.QURAN_COM_API_KEY) {
    headers['x-auth-token'] = process.env.QURAN_COM_API_KEY;
  }
  try {
    const res = await fetchWithTimeout(url, { headers }, 9000);
    if (!res.ok) return null;
    const json = await res.json();
    const cleaned = stripHtmlTags(String(json?.tafsir?.text ?? ''));
    if (!cleaned) return null;
    return { text: cleaned, url };
  } catch {
    return null;
  }
}

export async function getAyahTafsir(
  tafsirId: string,
  surah: number,
  ayah: number
): Promise<TafsirEntryResponse> {
  const book = findTafsirById(tafsirId);
  if (!book) {
    throw new Error('التفسير المطلوب غير موجود في الفهرس.');
  }
  if (!book.available) {
    throw new Error(
      `«${book.name}» غير متاح عبر واجهة البرمجة العامة حالياً، ويمكن ربطه بمصدر JSON محلي لاحقاً.`
    );
  }

  const cacheKey = `tafsir:${tafsirId}:${surah}:${ayah}`;
  const cached = getCached<TafsirEntryResponse>(cacheKey);
  if (cached) {
    return { ...cached, isCached: true };
  }

  // Try spa5k/tafsir_api CDN first (fastest and richest), then quran-tafseer.com, then Quran.com
  if (book.spa5kSlug) {
    const res = await fetchFromSpa5k(book.spa5kSlug, surah, ayah);
    if (res) {
      const payload: TafsirEntryResponse = {
        tafsirId: book.id,
        tafsirName: book.name,
        author: book.author,
        surahNumber: surah,
        ayahNumber: ayah,
        text: res.text,
        sourceProvider: 'spa5k/tafsir_api (jsDelivr CDN)',
        sourceUrl: res.url,
        isCached: false,
      };
      setCached(cacheKey, payload, ONE_DAY_MS);
      return payload;
    }
  }

  if (book.quranTafseerId) {
    const res = await fetchFromQuranTafseer(book.quranTafseerId, surah, ayah);
    if (res) {
      const payload: TafsirEntryResponse = {
        tafsirId: book.id,
        tafsirName: book.name,
        author: book.author,
        surahNumber: surah,
        ayahNumber: ayah,
        text: res.text,
        sourceProvider: 'Quran Tafseer API',
        sourceUrl: res.url,
        isCached: false,
      };
      setCached(cacheKey, payload, ONE_DAY_MS);
      return payload;
    }
  }

  if (book.quranComId) {
    const res = await fetchFromQuranCom(book.quranComId, surah, ayah);
    if (res) {
      const payload: TafsirEntryResponse = {
        tafsirId: book.id,
        tafsirName: book.name,
        author: book.author,
        surahNumber: surah,
        ayahNumber: ayah,
        text: res.text,
        sourceProvider: 'Quran.com API v4',
        sourceUrl: res.url,
        isCached: false,
      };
      setCached(cacheKey, payload, ONE_DAY_MS);
      return payload;
    }
  }

  throw new Error(
    `تعذر جلب «${book.name}» للآية (${surah}:${ayah}) في الوقت الحالي. يرجى المحاولة لاحقاً.`
  );
}
