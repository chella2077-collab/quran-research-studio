import { normalizeArabic, stripArabicDiacritics, stripHtmlTags } from '@/lib/arabic';
import {
  HADITH_COLLECTIONS,
  type HadithCollectionOption,
} from '@/lib/api/hadithCatalog';
import { fetchWithTimeout, getCached, setCached } from '@/lib/api/http';
import type { HadithMatchMode, HadithSearchResult } from '@/types';

interface FawazRawHadith {
  hadithnumber: number;
  arabicnumber?: number;
  text: string;
  grades?: Array<{ name?: string; grade?: string }>;
  reference?: { book?: number; hadith?: number };
}

interface IndexedHadith {
  id: string;
  editionSlug: string;
  text: string;
  normalized: string;
  rawi: string;
  source: string;
  numberOrRef: string;
  grade: string;
}

export interface SearchHadithOptions {
  edition?: string;
  matchMode?: HadithMatchMode;
}

const editionCache = new Map<string, IndexedHadith[]>();

const GRADER_TRANSLATIONS: Record<string, string> = {
  'al-albani': 'الألباني',
  'muhammad muhyi al-din abdul hamid': 'محمد محيي الدين عبد الحميد',
  'shuaib al arnaut': 'شعيب الأرناؤوط',
  'zubair ali zai': 'زبير علي زئي',
  'darussalam': 'دار السلام',
};

const GRADE_TRANSLATIONS: Record<string, string> = {
  'sahih': 'صحيح',
  'hasan sahih': 'حسن صحيح',
  'hasan': 'حسن',
  'daif': 'ضعيف',
  "da'if": 'ضعيف',
  'daif jiddan': 'ضعيف جداً',
  'mawdu': 'موضوع',
  'munkar': 'منكر',
  'sahih lighairihi': 'صحيح لغيره',
  'hasan lighairihi': 'حسن لغيره',
  'isnaad sahih': 'إسناده صحيح',
  'isnaad hasan': 'إسناده حسن',
  'isnad sahih': 'إسناده صحيح',
  'isnad hasan': 'إسناده حسن',
  'sahih - bukhari': 'صحيح — أخرجه البخاري',
  'sahih - muslim': 'صحيح — أخرجه مسلم',
  'sahih - agreed upon': 'متفق عليه',
};

function translateGrade(rawGrade: string, rawGrader?: string): string {
  const gKey = rawGrade.trim().toLowerCase();
  const translatedGrade = GRADE_TRANSLATIONS[gKey] ?? rawGrade.trim();

  if (!rawGrader) return translatedGrade;
  const nKey = rawGrader.trim().toLowerCase();
  const translatedGrader = GRADER_TRANSLATIONS[nKey] ?? rawGrader.trim();
  return `${translatedGrade} (${translatedGrader})`;
}

function extractRawiFromText(text: string): string {
  const plain = stripArabicDiacritics(text).replace(/\s+/g, ' ').trim();
  const patterns = [
    /(?:^|\s)عن\s+([^\n،:«".]{2,55}?)(?=\s+(?:رض[يى]\s+الله|قال|ان|انه|انها|قالت|يقول|يحدث|سأل|سال|:|،))/,
    /سمعت\s+([^\n،:«".]{2,50}?)(?=\s+(?:رض[يى]\s+الله|على المنبر|يقول|قال))/,
  ];

  for (const pat of patterns) {
    const match = plain.match(pat);
    if (match?.[1]) {
      const candidate = match[1]
        .replace(/رض[يى]\s+الله\s+عن[همنا]*/g, '')
        .replace(/امير المومنين ابي حفص\s*/g, '')
        .replace(/ام المومنين\s*/g, '')
        .trim();
      if (candidate.length >= 2 && candidate.length <= 55) {
        return candidate;
      }
    }
  }
  return 'الصحابي الراوي (في المتن)';
}

async function loadFawazEdition(
  cfg: HadithCollectionOption
): Promise<IndexedHadith[]> {
  const existing = editionCache.get(cfg.slug);
  if (existing) return existing;

  const url = `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/${cfg.slug}.min.json`;
  const res = await fetchWithTimeout(url, {}, 12000);
  if (!res.ok) {
    throw new Error(`فشل تحميل ${cfg.name}`);
  }
  const json = await res.json();
  const list = (json?.hadiths ?? []) as FawazRawHadith[];

  const parsed: IndexedHadith[] = list
    .filter((h) => h.text && h.text.trim().length > 10)
    .map((h) => {
      const gradeEntry = h.grades?.find((g) => g.grade);
      const gradeLabel = gradeEntry?.grade
        ? translateGrade(gradeEntry.grade, gradeEntry.name)
        : cfg.defaultGrade;

      return {
        id: `${cfg.slug}-${h.hadithnumber}`,
        editionSlug: cfg.slug,
        text: h.text.trim(),
        normalized: normalizeArabic(h.text),
        rawi: extractRawiFromText(h.text),
        source: cfg.name,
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
  limit = 12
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

function matchesHadithQuery(
  normalizedText: string,
  normQuery: string,
  tokens: string[],
  mode: HadithMatchMode
): boolean {
  if (mode === 'exact') {
    return normalizedText.includes(normQuery);
  }
  if (mode === 'any') {
    return tokens.some((t) => normalizedText.includes(t));
  }
  return (
    normalizedText.includes(normQuery) ||
    (tokens.length > 1 && tokens.every((t) => normalizedText.includes(t)))
  );
}

function toSearchResult(h: IndexedHadith): HadithSearchResult {
  return {
    id: h.id,
    text: h.text,
    rawi: h.rawi,
    source: h.source,
    numberOrRef: h.numberOrRef,
    grade: h.grade,
    provider: 'hadith-api',
    providerLabel: 'fawazahmed0/hadith-api',
    editionSlug: h.editionSlug,
  };
}

/**
 * Tier 2: Always-available cloud Hadith search via fawazahmed0/hadith-api (jsDelivr CDN).
 * Ensures authentic, verbatim Arabic texts with narrator, source, number, and grading.
 */
export async function searchHadith(
  query: string,
  limit = 12,
  options: SearchHadithOptions = {}
): Promise<HadithSearchResult[]> {
  const norm = normalizeArabic(query);
  if (!norm || norm.length < 2) return [];

  const edition = options.edition?.trim() || 'all';
  const matchMode: HadithMatchMode = options.matchMode || 'all';

  const cacheKey = `hadith-search:${edition}:${matchMode}:${norm}:${limit}`;
  const cached = getCached<HadithSearchResult[]>(cacheKey);
  if (cached) return cached;

  // Try optional Dorar API first if configured and searching all collections
  if (edition === 'all') {
    const dorarResults = await searchDorarIfConfigured(query, limit);
    if (dorarResults && dorarResults.length > 0) {
      setCached(cacheKey, dorarResults, 600_000);
      return dorarResults;
    }
  }

  const tokens = norm.split(' ').filter(Boolean);
  const matches: HadithSearchResult[] = [];
  const seenIds = new Set<string>();

  const collectFromEditions = async (configs: HadithCollectionOption[]) => {
    const loaded = await Promise.allSettled(configs.map(loadFawazEdition));
    for (const result of loaded) {
      if (result.status !== 'fulfilled') continue;
      for (const h of result.value) {
        if (seenIds.has(h.id)) continue;
        if (matchesHadithQuery(h.normalized, norm, tokens, matchMode)) {
          seenIds.add(h.id);
          matches.push(toSearchResult(h));
          if (matches.length >= limit) break;
        }
      }
      if (matches.length >= limit) break;
    }
  };

  if (edition !== 'all') {
    const target = HADITH_COLLECTIONS.find((c) => c.slug === edition);
    if (target) {
      await collectFromEditions([target]);
    }
  } else {
    const core = HADITH_COLLECTIONS.filter((c) => c.tier === 'core');
    await collectFromEditions(core);

    if (matches.length < limit) {
      const extended = HADITH_COLLECTIONS.filter((c) => c.tier === 'extended');
      await collectFromEditions(extended);
    }
  }

  setCached(cacheKey, matches, 600_000);
  return matches;
}
