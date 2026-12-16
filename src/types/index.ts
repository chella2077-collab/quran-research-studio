export interface SurahMeta {
  number: number;
  name: string;
  shortName: string;
  englishName: string;
  revelationType: 'Meccan' | 'Medinan' | string;
  ayahCount: number;
}

export interface QuranAyahMatch {
  surahNumber: number;
  surahName: string;
  surahShortName: string;
  ayahNumber: number;
  uthmaniText: string;
  cleanText: string;
  verseKey: string;
}

export interface TafsirBook {
  id: string;
  name: string;
  author: string;
  categoryId: string;
  available: boolean;
  spa5kSlug?: string;
  quranTafseerId?: number;
  quranComId?: number;
  sourceNote?: string;
}

export interface TafsirCategory {
  id: string;
  title: string;
  books: TafsirBook[];
}

export interface TafsirEntryResponse {
  tafsirId: string;
  tafsirName: string;
  author: string;
  surahNumber: number;
  ayahNumber: number;
  text: string;
  sourceProvider: string;
  sourceUrl: string;
  isCached: boolean;
}

export type HadithMatchMode = 'all' | 'any' | 'exact';

export interface HadithSearchResult {
  id: string;
  text: string;
  rawi: string;
  source: string;
  numberOrRef: string;
  grade: string;
  provider: 'dorar' | 'hadeethenc' | 'hadith-api';
  providerLabel: string;
  editionSlug?: string;
}

export type CitationStyle = 'uthmani' | 'hadith' | 'academic';

export interface ResearchDocument {
  id: string;
  title: string;
  contentHtml: string;
  updatedAt: number;
  createdAt: number;
}

export type SiteTheme =
  | 'parchment'
  | 'white'
  | 'cool-blue'
  | 'cool-green'
  | 'night';

export interface UserSettings {
  siteTheme: SiteTheme;
  defaultFont: string;
  defaultTextColor: string;
  editorPreferences?: Record<string, unknown>;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  specialty: string;
  createdAt?: string;
}
