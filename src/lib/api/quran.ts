import surahsData from '@/data/surahs.json';
import quranIndexData from '@/data/quran-index.json';
import { normalizeArabic } from '@/lib/arabic';
import { fetchWithTimeout, getCached, setCached } from '@/lib/api/http';
import type { QuranAyahMatch, SurahMeta } from '@/types';

// Compact tuple: [surahNumber, ayahNumber, uthmaniText, cleanText]
type RawAyahTuple = [number, number, string, string];

const surahs: SurahMeta[] = surahsData as SurahMeta[];
const rawAyahs: RawAyahTuple[] = quranIndexData as RawAyahTuple[];

interface IndexedAyah {
  surahNumber: number;
  ayahNumber: number;
  uthmaniText: string;
  cleanText: string;
  normalized: string;
}

let builtIndex: IndexedAyah[] | null = null;
const surahMap = new Map<number, SurahMeta>(surahs.map((s) => [s.number, s]));

function getIndex(): IndexedAyah[] {
  if (builtIndex) return builtIndex;
  builtIndex = rawAyahs.map(([surahNumber, ayahNumber, uthmaniText, cleanText]) => ({
    surahNumber,
    ayahNumber,
    uthmaniText,
    cleanText,
    normalized: normalizeArabic(cleanText),
  }));
  return builtIndex;
}

export function getAllSurahs(): SurahMeta[] {
  return surahs;
}

export function getSurahMeta(surahNumber: number): SurahMeta | undefined {
  return surahMap.get(surahNumber);
}

function toMatch(entry: IndexedAyah): QuranAyahMatch {
  const meta = surahMap.get(entry.surahNumber);
  return {
    surahNumber: entry.surahNumber,
    surahName: meta?.name ?? `سورة ${entry.surahNumber}`,
    surahShortName: meta?.shortName ?? `${entry.surahNumber}`,
    ayahNumber: entry.ayahNumber,
    uthmaniText: entry.uthmaniText,
    cleanText: entry.cleanText,
    verseKey: `${entry.surahNumber}:${entry.ayahNumber}`,
  };
}

/**
 * Zero-latency Arabic Quran autocomplete & search across all 6,236 ayahs.
 * Normalizes hamza, alef maqsura, ta marbuta, and strips tashkeel so users
 * can type naturally with or without diacritics.
 */
export function searchQuranLocal(query: string, limit = 15): QuranAyahMatch[] {
  const norm = normalizeArabic(query);
  if (!norm) return [];

  const cacheKey = `qsearch:${norm}:${limit}`;
  const cached = getCached<QuranAyahMatch[]>(cacheKey);
  if (cached) return cached;

  const index = getIndex();
  const tokens = norm.split(' ').filter(Boolean);

  // Also support direct reference like "19:59" or "19 59"
  const refMatch = query.trim().match(/^(\d{1,3})\s*[:\-]\s*(\d{1,3})$/);
  if (refMatch) {
    const s = Number(refMatch[1]);
    const a = Number(refMatch[2]);
    const exact = index.find((e) => e.surahNumber === s && e.ayahNumber === a);
    if (exact) {
      const res = [toMatch(exact)];
      setCached(cacheKey, res, 3600_000);
      return res;
    }
  }

  const exactPhraseHits: IndexedAyah[] = [];
  const allTokensHits: IndexedAyah[] = [];

  for (const item of index) {
    if (item.normalized.includes(norm)) {
      exactPhraseHits.push(item);
      if (exactPhraseHits.length >= limit) break;
    } else if (
      tokens.length > 1 &&
      tokens.every((t) => item.normalized.includes(t))
    ) {
      allTokensHits.push(item);
    }
  }

  const combined = [...exactPhraseHits, ...allTokensHits].slice(0, limit).map(toMatch);
  setCached(cacheKey, combined, 3600_000);
  return combined;
}

/**
 * Fetch exact Uthmani ayah(s) from local index, falling back to AlQuran.cloud API
 * (`GET /v1/ayah/{surah}:{ayah}/quran-uthmani`) with caching if needed.
 */
export async function getQuranAyahRange(
  surahNumber: number,
  fromAyah: number,
  toAyah?: number
): Promise<QuranAyahMatch[]> {
  const endAyah = toAyah && toAyah >= fromAyah ? toAyah : fromAyah;
  const clampedEnd = Math.min(endAyah, fromAyah + 15);
  const index = getIndex();

  const localResults: QuranAyahMatch[] = [];
  for (let a = fromAyah; a <= clampedEnd; a++) {
    const found = index.find(
      (item) => item.surahNumber === surahNumber && item.ayahNumber === a
    );
    if (found) {
      localResults.push(toMatch(found));
    }
  }

  if (localResults.length > 0) {
    return localResults;
  }

  // Fallback to AlQuran.cloud API
  const cacheKey = `alquran:ayah:${surahNumber}:${fromAyah}`;
  const cached = getCached<QuranAyahMatch[]>(cacheKey);
  if (cached) return cached;

  const res = await fetchWithTimeout(
    `https://api.alquran.cloud/v1/ayah/${surahNumber}:${fromAyah}/quran-uthmani`,
    {},
    8000
  );
  if (!res.ok) {
    throw new Error(`تعذر جلب الآية من AlQuran.cloud (${res.status})`);
  }
  const payload = await res.json();
  const data = payload?.data;
  if (!data?.text) return [];

  const meta = getSurahMeta(surahNumber);
  const match: QuranAyahMatch = {
    surahNumber,
    surahName: data.surah?.name ?? meta?.name ?? `سورة ${surahNumber}`,
    surahShortName: meta?.shortName ?? `${surahNumber}`,
    ayahNumber: data.numberInSurah ?? fromAyah,
    uthmaniText: data.text,
    cleanText: data.text,
    verseKey: `${surahNumber}:${fromAyah}`,
  };
  setCached(cacheKey, [match], 86400_000);
  return [match];
}

/**
 * Optional live search against AlQuran.cloud API (`GET /search/{word}/all/ar`)
 */
export async function searchAlQuranCloud(word: string): Promise<QuranAyahMatch[]> {
  const cleaned = word.trim();
  if (!cleaned) return [];

  const cacheKey = `alquran-cloud:search:${cleaned}`;
  const cached = getCached<QuranAyahMatch[]>(cacheKey);
  if (cached) return cached;

  const res = await fetchWithTimeout(
    `https://api.alquran.cloud/v1/search/${encodeURIComponent(cleaned)}/all/quran-simple-clean`,
    {},
    8000
  );
  if (!res.ok) return [];
  const json = await res.json();
  const matches = (json?.data?.matches ?? []) as Array<{
    surah: { number: number; name: string };
    numberInSurah: number;
    text: string;
  }>;

  const out: QuranAyahMatch[] = matches.slice(0, 15).map((m) => {
    const meta = getSurahMeta(m.surah.number);
    return {
      surahNumber: m.surah.number,
      surahName: m.surah.name,
      surahShortName: meta?.shortName ?? m.surah.name,
      ayahNumber: m.numberInSurah,
      uthmaniText: m.text,
      cleanText: m.text,
      verseKey: `${m.surah.number}:${m.numberInSurah}`,
    };
  });
  setCached(cacheKey, out, 3600_000);
  return out;
}
