import { normalizeArabic, stripHtmlTags } from '@/lib/arabic';
import { fetchWithTimeout, getCached, setCached } from '@/lib/api/http';
import type { HadithSearchResult } from '@/types';

interface FawazEditionConfig {
  slug: string;
  bookName: string;
  defaultGrade: string;
}

const FAWAZ_EDITIONS: FawazEditionConfig[] = [
  {
    slug: 'ara-nawawi1',
    bookName: 'الأربعون النووية',
    defaultGrade: 'صحيح',
  },
  {
    slug: 'ara-qudsi1',
    bookName: 'الأحاديث القدسية',
    defaultGrade: 'من الأحاديث القدسية المشهورة',
  },
  {
    slug: 'ara-bukhari1',
    bookName: 'صحيح البخاري',
    defaultGrade: 'صحيح — أخرجه البخاري',
  },
  {
    slug: 'ara-muslim1',
    bookName: 'صحيح مسلم',
    defaultGrade: 'صحيح — أخرجه مسلم',
  },
  {
    slug: 'ara-tirmidhi1',
    bookName: 'سنن الترمذي',
    defaultGrade: 'مخرج في سنن الترمذي',
  },
  {
    slug: 'ara-abudawud1',
    bookName: 'سنن أبي داود',
    defaultGrade: 'مخرج في سنن أبي داود',
  },
];

interface FawazRawHadith {
  hadithnumber: number;
  arabicnumber?: number;
  text: string;
  grades?: Array<{ name?: string; grade?: string }>;
  reference?: { book?: number; hadith?: number };
}

interface IndexedHadith {
  id: string;
  text: string;
  normalized: string;
  rawi: string;
  source: string;
  numberOrRef: string;
  grade: string;
}

const editionCache = new Map<string, IndexedHadith[]>();

function extractRawiFromText(text: string): string {
  const clean = text.trim();
  const match = clean.match(
    /(?:^|\s)عَنْ\s+([^\n،:«"]{3,55}?)(?=\s+(?:رضي الله|قَالَ|أَنَّ|قَالَتْ|يَقُولُ|:|،))/
  );
  if (match?.[1]) {
    return match[1].replace(/رضي الله عن[هما]*/g, '').trim();
  }
  return 'الصحابي الراوي (في المتن)';
}

async function loadFawazEdition(
  cfg: FawazEditionConfig
): Promise<IndexedHadith[]> {
  const existing = editionCache.get(cfg.slug);
  if (existing) return existing;

  const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${cfg.slug}.min.json`;
  const res = await fetchWithTimeout(url, {}, 12000);
  if (!res.ok) {
    throw new Error(`فشل تحميل ${cfg.bookName}`);
  }
  const json = await res.json();
  const list = (json?.hadiths ?? []) as FawazRawHadith[];

  const parsed: IndexedHadith[] = list
    .filter((h) => h.text && h.text.trim().length > 10)
    .map((h) => {
      const gradeFromObj = h.grades?.find((g) => g.grade)?.grade;
      const graderName = h.grades?.find((g) => g.name)?.name;
      const gradeLabel = gradeFromObj
        ? graderName
          ? `${gradeFromObj} (${graderName})`
          : gradeFromObj
        : cfg.defaultGrade;

      return {
        id: `${cfg.slug}-${h.hadithnumber}`,
        text: h.text.trim(),
        normalized: normalizeArabic(h.text),
        rawi: extractRawiFromText(h.text),
        source: cfg.bookName,
        numberOrRef: `رقم ${h.arabicnumber ?? h.hadithnumber}`,
        grade: gradeLabel,
      };
    });

  editionCache.set(cfg.slug, parsed);
  return parsed;
}

/**
 * Tier 1: Query configured Dorar API (e.g. local dorar-hadith-api server) if DORAR_API_URL is set.
 */
async function searchDorarIfConfigured(
  query: string,
  limit = 10
): Promise<HadithSearchResult[] | null> {
  const baseUrl = process.env.DORAR_API_URL?.trim().replace(/\/$/, '');
  if (!baseUrl) return null;

  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/v1/site/hadith/search?value=${encodeURIComponent(query)}&removehtml=true`,
      {},
      8000
    );
    if (!res.ok) return null;
    const json = await res.json();
    const items = (json?.data ?? []) as Array<{
      hadithId?: string;
      hadith: string;
      rawi?: string;
      mohdith?: string;
      book?: string;
      numberOrPage?: string;
      grade?: string;
    }>;

    return items.slice(0, limit).map((item, idx) => ({
      id: item.hadithId || `dorar-${idx}`,
      text: stripHtmlTags(item.hadith),
      rawi: item.rawi || 'غير محدد',
      source: item.book || 'الدرر السنية',
      numberOrRef: item.numberOrPage || '-',
      grade: item.grade
        ? item.mohdith
          ? `${item.grade} (${item.mohdith})`
          : item.grade
        : 'انظر التخريج',
      provider: 'dorar',
      providerLabel: 'الدرر السنية',
    }));
  } catch {
    return null;
  }
}

/**
 * Tier 2: Always-available cloud Hadith search via fawazahmed0/hadith-api (jsDelivr CDN).
 * Ensures authentic, verbatim Arabic texts with narrator, source, number, and grading.
 */
export async function searchHadith(
  query: string,
  limit = 12
): Promise<HadithSearchResult[]> {
  const norm = normalizeArabic(query);
  if (!norm || norm.length < 2) return [];

  const cacheKey = `hadith-search:${norm}:${limit}`;
  const cached = getCached<HadithSearchResult[]>(cacheKey);
  if (cached) return cached;

  // Try optional Dorar API first if configured
  const dorarResults = await searchDorarIfConfigured(query, limit);
  if (dorarResults && dorarResults.length > 0) {
    setCached(cacheKey, dorarResults, 600_000);
    return dorarResults;
  }

  // Load core editions (Nawawi + Qudsi + Bukhari + Muslim first for speed & authenticity)
  const coreEditions = FAWAZ_EDITIONS.slice(0, 4);
  const loaded = await Promise.allSettled(coreEditions.map(loadFawazEdition));

  const tokens = norm.split(' ').filter(Boolean);
  const matches: HadithSearchResult[] = [];

  for (const result of loaded) {
    if (result.status !== 'fulfilled') continue;
    for (const h of result.value) {
      const exactHit = h.normalized.includes(norm);
      const allTokensHit =
        !exactHit &&
        tokens.length > 1 &&
        tokens.every((t) => h.normalized.includes(t));

      if (exactHit || allTokensHit) {
        matches.push({
          id: h.id,
          text: h.text,
          rawi: h.rawi,
          source: h.source,
          numberOrRef: h.numberOrRef,
          grade: h.grade,
          provider: 'hadith-api',
          providerLabel: 'fawazahmed0/hadith-api',
        });
        if (matches.length >= limit) break;
      }
    }
    if (matches.length >= limit) break;
  }

  // If still fewer than 5 results, search Tirmidhi & Abu Dawud too
  if (matches.length < 5) {
    const sunan = await Promise.allSettled(
      FAWAZ_EDITIONS.slice(4).map(loadFawazEdition)
    );
    for (const result of sunan) {
      if (result.status !== 'fulfilled') continue;
      for (const h of result.value) {
        if (
          h.normalized.includes(norm) ||
          (tokens.length > 1 && tokens.every((t) => h.normalized.includes(t)))
        ) {
          matches.push({
            id: h.id,
            text: h.text,
            rawi: h.rawi,
            source: h.source,
            numberOrRef: h.numberOrRef,
            grade: h.grade,
            provider: 'hadith-api',
            providerLabel: 'fawazahmed0/hadith-api',
          });
          if (matches.length >= limit) break;
        }
      }
      if (matches.length >= limit) break;
    }
  }

  setCached(cacheKey, matches, 600_000);
  return matches;
}
