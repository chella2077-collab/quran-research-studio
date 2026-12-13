'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  FilePlus2,
  History,
  Info,
  Loader2,
  Mic,
  MicOff,
  ScrollText,
  Search,
  SearchX,
  X,
} from 'lucide-react';
import { highlightArabicQuery, toArabicDigits } from '@/lib/arabic';
import {
  classifyHadithGrade,
  formatHadithCopy,
  HADITH_COLLECTIONS,
  type HadithGradeKind,
} from '@/lib/api/hadithCatalog';
import type { HadithMatchMode, HadithSearchResult, UserProfile } from '@/types';

interface HadithSearchPanelProps {
  onSendToEditor: (hadith: HadithSearchResult) => void;
  user: UserProfile | null;
  onBookmarksCountChange?: (count: number) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SAMPLE_QUERIES = [
  'إنما الأعمال بالنيات',
  'من حسن إسلام المرء',
  'المسلم من سلم المسلمون',
  'الدين النصيحة',
  'تبسمك في وجه أخيك',
  'لا يؤمن أحدكم حتى يحب لأخيه',
];

const MATCH_MODES: { value: HadithMatchMode; label: string }[] = [
  { value: 'all', label: 'جميع الكلمات' },
  { value: 'any', label: 'أي كلمة' },
  { value: 'exact', label: 'نص مطابق' },
];

const STORAGE_BOOKMARKS = 'qrs-hadith-bookmarks-v1';
const STORAGE_RECENT = 'qrs-hadith-recent-v1';

export function HadithSearchPanel({
  onSendToEditor,
  user,
  onBookmarksCountChange,
}: HadithSearchPanelProps) {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [edition, setEdition] = useState<string>('all');
  const [matchMode, setMatchMode] = useState<HadithMatchMode>('all');
  const [gradeFilter, setGradeFilter] = useState<'all' | HadithGradeKind>('all');

  const [results, setResults] = useState<HadithSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [showBookmarksOnly, setShowBookmarksOnly] = useState(false);

  const [bookmarks, setBookmarks] = useState<HadithSearchResult[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));

    try {
      const savedBookmarks = localStorage.getItem(STORAGE_BOOKMARKS);
      if (savedBookmarks) {
        const parsed = JSON.parse(savedBookmarks);
        if (Array.isArray(parsed)) setBookmarks(parsed);
      }
      const savedRecent = localStorage.getItem(STORAGE_RECENT);
      if (savedRecent) {
        const parsed = JSON.parse(savedRecent);
        if (Array.isArray(parsed)) setRecentSearches(parsed);
      }
    } catch {
      // ignore storage failures
    }
  }, []);

  const bookmarksRef = useRef<HadithSearchResult[]>(bookmarks);

  useEffect(() => {
    bookmarksRef.current = bookmarks;
    onBookmarksCountChange?.(bookmarks.length);
  }, [bookmarks, onBookmarksCountChange]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/bookmarks');
        if (!res.ok) return;
        const json = await res.json();
        if (cancelled) return;
        const cloud = (json.bookmarks ?? []) as HadithSearchResult[];
        const local = bookmarksRef.current;
        if (cloud.length > 0) {
          const seen = new Set(cloud.map((b) => b.id));
          const merged = [...cloud, ...local.filter((b) => !seen.has(b.id))];
          setBookmarks(merged);
          try {
            localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify(merged));
          } catch {}
          if (merged.length > cloud.length) {
            await fetch('/api/bookmarks', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ bookmarks: merged }),
            });
          }
        } else if (local.length > 0) {
          await fetch('/api/bookmarks', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bookmarks: local }),
          });
        }
      } catch {
        // ignore network error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const persistBookmarks = useCallback(
    (next: HadithSearchResult[]) => {
      setBookmarks(next);
      try {
        localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (user) {
        fetch('/api/bookmarks', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bookmarks: next }),
        }).catch(() => {});
      }
    },
    [user]
  );

  const persistRecent = useCallback((term: string) => {
    setRecentSearches((prev) => {
      const next = [term, ...prev.filter((t) => t !== term)].slice(0, 6);
      try {
        localStorage.setItem(STORAGE_RECENT, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const runSearch = useCallback(
    async (
      rawQuery: string,
      nextEdition = edition,
      nextMode = matchMode
    ) => {
      const trimmed = rawQuery.trim();
      if (trimmed.length < 2) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);
      setHasSearched(true);
      setShowBookmarksOnly(false);
      setSubmittedQuery(trimmed);
      setGradeFilter('all');
      persistRecent(trimmed);

      try {
        const params = new URLSearchParams({
          q: trimmed,
          limit: '30',
          edition: nextEdition,
          mode: nextMode,
        });
        const res = await fetch(`/api/hadith/search?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || 'تعذر البحث في المصادر الحديثية.');
        }
        setResults((json.results ?? []) as HadithSearchResult[]);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setResults([]);
        setError(
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء البحث في السنة النبوية.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [edition, matchMode, persistRecent]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  const handlePickSample = (sample: string) => {
    setQuery(sample);
    runSearch(sample);
  };

  const toggleVoiceSearch = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setQuery(transcript);
        runSearch(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const bookmarkedIds = useMemo(
    () => new Set(bookmarks.map((b) => b.id)),
    [bookmarks]
  );

  const toggleBookmark = (item: HadithSearchResult) => {
    if (bookmarkedIds.has(item.id)) {
      persistBookmarks(bookmarks.filter((b) => b.id !== item.id));
    } else {
      persistBookmarks([item, ...bookmarks]);
    }
  };

  const handleCopy = async (
    item: HadithSearchResult,
    mode: 'full' | 'plain'
  ) => {
    try {
      await navigator.clipboard.writeText(formatHadithCopy(item, mode));
      const key = `${item.id}:${mode}`;
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const activeList = showBookmarksOnly ? bookmarks : results;

  const gradeCounts = useMemo(() => {
    let authentic = 0;
    let weak = 0;
    let neutral = 0;
    for (const item of activeList) {
      const kind = classifyHadithGrade(item.grade);
      if (kind === 'authentic') authentic++;
      else if (kind === 'weak') weak++;
      else neutral++;
    }
    return { authentic, weak, neutral, total: activeList.length };
  }, [activeList]);

  const visibleList = useMemo(() => {
    if (gradeFilter === 'all') return activeList;
    return activeList.filter(
      (item) => classifyHadithGrade(item.grade) === gradeFilter
    );
  }, [activeList, gradeFilter]);

  return (
    <div className="space-y-5">
      {/* Hadith Search Card */}
      <div className="paper-surface rounded-2xl border border-parchment-border p-4 shadow-paper sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-parchment-border bg-parchment-deep/70 px-3 py-1 text-xs font-bold text-olive-dark">
              <ScrollText className="h-3.5 w-3.5 text-olive" />
              <span>الباحث الحديثي وتخريج الأحاديث</span>
            </div>
            <p className="mt-2 text-xs text-ink-muted sm:text-sm">
              ابحث في نصوص السنة النبوية من دواوين الحديث المعتمدة مع الراوي
              والمصدر والرقم وحكم المحدّثين.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowBookmarksOnly((prev) => !prev);
              setGradeFilter('all');
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
              showBookmarksOnly
                ? 'border-gold bg-gold-soft text-ink shadow-sm'
                : 'border-parchment-border bg-parchment-card text-ink-muted hover:bg-parchment-active hover:text-ink'
            }`}
          >
            <Bookmark
              className="h-3.5 w-3.5 text-gold"
              fill={showBookmarksOnly ? 'currentColor' : 'none'}
            />
            <span>المحفوظات ({toArabicDigits(bookmarks.length)})</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-2xl border border-parchment-border bg-parchment-card px-3 py-1.5 shadow-sm focus-within:border-olive focus-within:ring-2 focus-within:ring-olive/20">
              <Search className="h-4 w-4 shrink-0 text-olive" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="اكتب لفظاً أو جملة من الحديث الشريف... مثال: إنما الأعمال بالنيات"
                className="w-full bg-transparent py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none sm:text-base"
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-parchment-deep hover:text-ink"
                  title="مسح النص"
                  aria-label="مسح النص"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceSearch}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                    listening
                      ? 'animate-pulse border-rose-400 bg-rose-50 text-rose-700'
                      : 'border-parchment-border bg-parchment text-ink-muted hover:bg-parchment-active hover:text-ink'
                  }`}
                  title={listening ? 'إيقاف الاستماع' : 'بحث صوتي باللغة العربية'}
                  aria-label="بحث صوتي"
                >
                  {listening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || query.trim().length < 2}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-olive px-5 py-3 text-sm font-bold text-parchment-card shadow-sm transition-colors hover:bg-olive-dark disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span>بحث في الحديث</span>
            </button>
          </div>

          {/* Filters Row: Book selector & Match mode */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="hadith-edition-select" className="text-xs font-bold text-ink-muted">
                المصدر:
              </label>
              <select
                id="hadith-edition-select"
                value={edition}
                onChange={(e) => {
                  const next = e.target.value;
                  setEdition(next);
                  if (query.trim().length >= 2) {
                    runSearch(query, next, matchMode);
                  }
                }}
                className="rounded-xl border border-parchment-border bg-parchment-card px-3 py-1.5 text-xs font-bold text-ink focus:border-olive focus:outline-none"
              >
                <option value="all">جميع المصادر المعتمدة (الكتب الستة وغيرها)</option>
                {HADITH_COLLECTIONS.map((col) => (
                  <option key={col.slug} value={col.slug}>
                    {col.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-parchment-border bg-parchment-deep p-1">
              {MATCH_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => {
                    setMatchMode(m.value);
                    if (query.trim().length >= 2) {
                      runSearch(query, edition, m.value);
                    }
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    matchMode === m.value
                      ? 'bg-parchment-card font-bold text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </form>

        {/* Sample & Recent Queries */}
        <div className="mt-4 space-y-2 border-t border-parchment-border/70 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-ink-muted">
              أمثلة سريعة:
            </span>
            {SAMPLE_QUERIES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => handlePickSample(sample)}
                className="rounded-full border border-parchment-border bg-parchment px-2.5 py-1 text-xs text-ink transition-colors hover:border-olive/50 hover:bg-parchment-active"
              >
                {sample}
              </button>
            ))}
          </div>

          {recentSearches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted">
                <History className="h-3 w-3" />
                <span>بحث سابق:</span>
              </span>
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => handlePickSample(term)}
                  className="rounded-full border border-parchment-border/80 bg-parchment-card px-2.5 py-0.5 text-[11px] text-ink-muted transition-colors hover:text-ink"
                >
                  {term}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Results Header & Grade Filters */}
      {(hasSearched || showBookmarksOnly) && !loading && !error && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-ink-muted">
            {showBookmarksOnly ? (
              <span>
                الأحاديث المحفوظة:{' '}
                <strong className="text-ink">
                  {toArabicDigits(bookmarks.length)}
                </strong>
              </span>
            ) : (
              <span>
                نتائج البحث عن{' '}
                <strong className="text-ink">«{submittedQuery}»</strong> —{' '}
                {toArabicDigits(results.length)} نتيجة
              </span>
            )}
          </div>

          {activeList.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setGradeFilter('all')}
                className={`rounded-full border px-2.5 py-1 font-medium transition-colors ${
                  gradeFilter === 'all'
                    ? 'border-olive bg-olive text-parchment-card'
                    : 'border-parchment-border bg-parchment-card text-ink-muted hover:text-ink'
                }`}
              >
                الكل ({toArabicDigits(gradeCounts.total)})
              </button>
              {gradeCounts.authentic > 0 && (
                <button
                  type="button"
                  onClick={() => setGradeFilter('authentic')}
                  className={`rounded-full border px-2.5 py-1 font-medium transition-colors ${
                    gradeFilter === 'authentic'
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-emerald-700/25 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  صحيح / حسن ({toArabicDigits(gradeCounts.authentic)})
                </button>
              )}
              {gradeCounts.weak > 0 && (
                <button
                  type="button"
                  onClick={() => setGradeFilter('weak')}
                  className={`rounded-full border px-2.5 py-1 font-medium transition-colors ${
                    gradeFilter === 'weak'
                      ? 'border-rose-700 bg-rose-700 text-white'
                      : 'border-rose-700/25 bg-rose-50 text-rose-800 hover:bg-rose-100'
                  }`}
                >
                  ضعيف / لا يصح ({toArabicDigits(gradeCounts.weak)})
                </button>
              )}
              {gradeCounts.neutral > 0 && (
                <button
                  type="button"
                  onClick={() => setGradeFilter('neutral')}
                  className={`rounded-full border px-2.5 py-1 font-medium transition-colors ${
                    gradeFilter === 'neutral'
                      ? 'border-gold bg-gold text-white'
                      : 'border-parchment-border bg-parchment-card text-ink-muted hover:text-ink'
                  }`}
                >
                  أخرى ({toArabicDigits(gradeCounts.neutral)})
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="paper-surface rounded-2xl border border-parchment-border p-5 shadow-paper"
            >
              <div className="mb-3 h-5 w-40 animate-pulse rounded-full bg-parchment-deep" />
              <div className="space-y-2">
                <div className="h-5 w-full animate-pulse rounded bg-parchment-deep" />
                <div className="h-5 w-11/12 animate-pulse rounded bg-parchment-deep" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-parchment-deep" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="paper-surface rounded-2xl border border-rose-300 p-6 text-center shadow-paper">
          <AlertCircle className="mx-auto mb-2 h-8 w-8 text-rose-700" />
          <h3 className="text-base font-bold text-ink">تعذر إتمام البحث الحديثي</h3>
          <p className="mt-1 text-xs text-ink-muted">{error}</p>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && (hasSearched || showBookmarksOnly) && visibleList.length === 0 && (
        <div className="paper-surface rounded-2xl border border-parchment-border p-8 text-center shadow-paper">
          <SearchX className="mx-auto mb-2 h-9 w-9 text-ink-subtle" />
          <h3 className="text-base font-bold text-ink">
            {showBookmarksOnly
              ? 'لا توجد أحاديث محفوظة بعد'
              : `لم يُعثر على أحاديث مطابقة لـ «${submittedQuery}»`}
          </h3>
          <p className="mt-1 text-xs text-ink-muted">
            {showBookmarksOnly
              ? 'يمكنك حفظ أي حديث بالضغط على أيقونة الحفظ للرجوع إليه لاحقاً.'
              : 'جرّب البحث بكلمات أقصر أو غيّر طريقة البحث إلى «أي كلمة».'}
          </p>
        </div>
      )}

      {/* Results List */}
      {!loading && !error && visibleList.length > 0 && (
        <div className="space-y-4">
          {visibleList.map((item, idx) => {
            const gradeKind = classifyHadithGrade(item.grade);
            const isBookmarked = bookmarkedIds.has(item.id);
            const segments = showBookmarksOnly
              ? [{ text: item.text, match: false }]
              : highlightArabicQuery(item.text, submittedQuery);

            const edgeColor =
              gradeKind === 'authentic'
                ? 'bg-emerald-700/75'
                : gradeKind === 'weak'
                ? 'bg-rose-700/75'
                : 'bg-gold/70';

            const badgeClass =
              gradeKind === 'authentic'
                ? 'border-emerald-700/20 bg-emerald-50 text-emerald-800'
                : gradeKind === 'weak'
                ? 'border-rose-700/20 bg-rose-50 text-rose-800'
                : 'border-parchment-border bg-parchment-deep text-ink-muted';

            return (
              <article
                key={item.id}
                className="paper-surface relative overflow-hidden rounded-2xl border border-parchment-border p-5 pr-6 shadow-paper transition-all hover:border-olive/50 sm:p-6 sm:pr-7"
              >
                <div
                  className={`absolute inset-y-0 right-0 w-1 ${edgeColor}`}
                  aria-hidden="true"
                />

                {/* Card Top Bar */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-parchment-border bg-parchment px-2 text-xs font-bold text-ink-muted">
                      {toArabicDigits(idx + 1)}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${badgeClass}`}
                    >
                      {gradeKind === 'authentic' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : gradeKind === 'weak' ? (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Info className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{item.grade}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(item, 'full')}
                      className="inline-flex items-center gap-1 rounded-xl border border-parchment-border bg-parchment px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-parchment-active"
                    >
                      {copiedId === `${item.id}:full` ? (
                        <Check className="h-3.5 w-3.5 text-olive" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-gold" />
                      )}
                      <span>
                        {copiedId === `${item.id}:full`
                          ? 'تم النسخ'
                          : 'نسخ بالتخريج'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(item, 'plain')}
                      className="inline-flex items-center gap-1 rounded-xl border border-parchment-border bg-parchment px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-parchment-active hover:text-ink"
                    >
                      {copiedId === `${item.id}:plain` ? (
                        <Check className="h-3.5 w-3.5 text-olive" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {copiedId === `${item.id}:plain` ? 'نُسخ' : 'المتن فقط'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleBookmark(item)}
                      className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                        isBookmarked
                          ? 'border-gold bg-gold-soft text-gold'
                          : 'border-parchment-border bg-parchment text-ink-muted hover:bg-parchment-active hover:text-ink'
                      }`}
                      title={
                        isBookmarked ? 'إزالة من المحفوظات' : 'حفظ الحديث'
                      }
                      aria-label={
                        isBookmarked ? 'إزالة من المحفوظات' : 'حفظ الحديث'
                      }
                    >
                      <Bookmark
                        className="h-4 w-4"
                        fill={isBookmarked ? 'currentColor' : 'none'}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSendToEditor(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-olive px-3 py-1.5 text-xs font-bold text-parchment-card shadow-sm transition-colors hover:bg-olive-dark"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      <span>إرسال للمحرر</span>
                    </button>
                  </div>
                </div>

                {/* Hadith Text */}
                <p className="font-serif text-lg leading-[2.05] text-ink sm:text-xl">
                  «
                  {segments.map((seg, i) =>
                    seg.match ? (
                      <mark
                        key={i}
                        className="rounded bg-gold-soft px-1 font-bold text-ink underline decoration-gold/60 decoration-2 underline-offset-4"
                      >
                        {seg.text}
                      </mark>
                    ) : (
                      <span key={i}>{seg.text}</span>
                    )
                  )}
                  »
                </p>

                {/* Metadata Grid */}
                <div className="mt-4 grid grid-cols-1 gap-2 border-t border-parchment-border/80 pt-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-parchment/80 px-3 py-2">
                    <span className="block text-[11px] text-ink-muted">
                      الراوي
                    </span>
                    <span className="font-bold text-ink">{item.rawi}</span>
                  </div>
                  <div className="rounded-xl bg-parchment/80 px-3 py-2">
                    <span className="block text-[11px] text-ink-muted">
                      المصدر
                    </span>
                    <span className="font-bold text-ink">{item.source}</span>
                  </div>
                  <div className="rounded-xl bg-parchment/80 px-3 py-2">
                    <span className="block text-[11px] text-ink-muted">
                      المرجع / الرقم
                    </span>
                    <span className="font-bold text-ink">
                      {item.numberOrRef}
                    </span>
                  </div>
                  <div className="rounded-xl bg-parchment/80 px-3 py-2">
                    <span className="block text-[11px] text-ink-muted">
                      بوابة البيانات
                    </span>
                    <span className="font-medium text-ink-muted">
                      {item.providerLabel}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
