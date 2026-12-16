'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  GitBranch,
  Loader2,
  ScrollText,
  Search,
  X,
} from 'lucide-react';
import { highlightArabicQuery, toArabicDigits } from '@/lib/arabic';
import type { HadithSearchResult, QuranAyahMatch } from '@/types';
import type { CitationAttributes } from '@/components/editor/CitationNode';

export type SlashMenuMode = 'root' | 'quran' | 'hadith';

interface SlashCommandMenuProps {
  open: boolean;
  initialMode: SlashMenuMode;
  position: { top: number; left: number };
  onClose: () => void;
  onInsert: (attrs: CitationAttributes) => void;
  onInsertTashjeer: () => void;
}

export function SlashCommandMenu({
  open,
  initialMode,
  position,
  onClose,
  onInsert,
  onInsertTashjeer,
}: SlashCommandMenuProps) {
  const [mode, setMode] = useState<SlashMenuMode>(initialMode);
  const [rootIndex, setRootIndex] = useState(0);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [quranMatches, setQuranMatches] = useState<QuranAyahMatch[]>([]);
  const [selectedQuran, setSelectedQuran] = useState<QuranAyahMatch | null>(
    null
  );
  const [toAyah, setToAyah] = useState<number>(1);
  const [insertingRange, setInsertingRange] = useState(false);

  const [hadithResults, setHadithResults] = useState<HadithSearchResult[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setRootIndex(0);
    setQuery('');
    setError(null);
    setQuranMatches([]);
    setSelectedQuran(null);
    setHadithResults([]);
  }, [open, initialMode]);

  useEffect(() => {
    if (open && mode !== 'root') {
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (mode === 'root') {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setRootIndex((i) => (i + 1) % 3);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setRootIndex((i) => (i + 2) % 3);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (rootIndex === 0) setMode('quran');
          else if (rootIndex === 1) setMode('hadith');
          else onInsertTashjeer();
        }
      }
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, mode, rootIndex, onClose, onInsertTashjeer]);

  // Live search inside popup
  useEffect(() => {
    if (!open || mode === 'root') return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setQuranMatches([]);
      setHadithResults([]);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const timer = setTimeout(async () => {
      try {
        if (mode === 'quran') {
          const res = await fetch(
            `/api/quran/search?q=${encodeURIComponent(trimmed)}&limit=10`,
            { signal: controller.signal }
          );
          const json = await res.json();
          if (!res.ok) throw new Error(json?.error || 'تعذر البحث القرآني');
          setQuranMatches(json.matches ?? []);
        } else {
          const res = await fetch(
            `/api/hadith/search?q=${encodeURIComponent(trimmed)}&limit=10`,
            { signal: controller.signal }
          );
          const json = await res.json();
          if (!res.ok) throw new Error(json?.error || 'تعذر البحث الحديثي');
          setHadithResults(json.results ?? []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'حدث خطأ في الاتصال');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, mode, query]);

  if (!open) return null;

  const confirmQuranInsert = async () => {
    if (!selectedQuran) return;
    setInsertingRange(true);
    try {
      const end = Math.max(selectedQuran.ayahNumber, toAyah);
      const res = await fetch(
        `/api/quran/ayah?surah=${selectedQuran.surahNumber}&ayah=${selectedQuran.ayahNumber}&to=${end}`
      );
      const json = await res.json();
      const ayahs = (json?.ayahs ?? [selectedQuran]) as QuranAyahMatch[];

      const joinedText =
        ayahs.length === 1
          ? ayahs[0].uthmaniText
          : ayahs
              .map(
                (a) => `${a.uthmaniText} ۝${toArabicDigits(a.ayahNumber)}`
              )
              .join(' ');

      const ayahRange =
        ayahs.length === 1
          ? toArabicDigits(ayahs[0].ayahNumber)
          : `${toArabicDigits(ayahs[0].ayahNumber)}-${toArabicDigits(
              ayahs[ayahs.length - 1].ayahNumber
            )}`;

      onInsert({
        kind: 'quran',
        style: 'uthmani',
        text: joinedText,
        surahName: selectedQuran.surahName,
        ayahRange,
        rawi: '',
        source: '',
        grade: '',
      });
    } catch {
      onInsert({
        kind: 'quran',
        style: 'uthmani',
        text: selectedQuran.uthmaniText,
        surahName: selectedQuran.surahName,
        ayahRange: toArabicDigits(selectedQuran.ayahNumber),
        rawi: '',
        source: '',
        grade: '',
      });
    } finally {
      setInsertingRange(false);
    }
  };

  return (
    <div
      ref={containerRef}
      style={{
        top: `${position.top}px`,
        left: `${Math.max(12, Math.min(position.left, window.innerWidth - 390))}px`,
      }}
      className="paper-surface fixed z-50 w-[360px] max-w-[92vw] overflow-hidden rounded-2xl border border-parchment-border shadow-elevated"
    >
      {/* ROOT MODE: 2 Primary Options */}
      {mode === 'root' && (
        <div className="p-2">
          <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-[11px] font-bold text-ink-muted">
            <span>أوامر الإدراج الموثّق (/)</span>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-0.5 hover:bg-parchment-deep"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMode('quran')}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors ${
              rootIndex === 0
                ? 'bg-parchment-active text-ink'
                : 'hover:bg-parchment-deep'
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-lg text-gold">
              📖
            </span>
            <div>
              <div className="text-sm font-bold text-ink">قرآن</div>
              <div className="text-xs text-ink-muted">
                البحث عن آية أو مدى آيات وإدراجها مزخرفة
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('hadith')}
            className={`mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors ${
              rootIndex === 1
                ? 'bg-parchment-active text-ink'
                : 'hover:bg-parchment-deep'
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-olive-soft text-lg text-olive">
              📜
            </span>
            <div>
              <div className="text-sm font-bold text-ink">حديث</div>
              <div className="text-xs text-ink-muted">
                البحث عن حديث شريف وإدراجه بالراوي والدرجة
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onInsertTashjeer}
            className={`mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right transition-colors ${
              rootIndex === 2
                ? 'bg-parchment-active text-ink'
                : 'hover:bg-parchment-deep'
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-olive-soft text-olive">
              <GitBranch className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-bold text-ink">تشجير</div>
              <div className="text-xs text-ink-muted">
                بناء شجرة علمية وتخصيص شكلها ولونها وأسهمها
              </div>
            </div>
          </button>
        </div>
      )}

      {/* SEARCH MODE (QURAN OR HADITH) */}
      {mode !== 'root' && (
        <div className="flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-parchment-border bg-parchment px-3 py-2">
            <button
              type="button"
              onClick={() => {
                setMode('root');
                setSelectedQuran(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-muted hover:bg-parchment-deep hover:text-ink"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>رجوع</span>
            </button>

            <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
              {mode === 'quran' ? (
                <>
                  <BookOpen className="h-3.5 w-3.5 text-gold" />
                  <span>إدراج آية قرآنية</span>
                </>
              ) : (
                <>
                  <ScrollText className="h-3.5 w-3.5 text-olive" />
                  <span>إدراج حديث نبوي</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-ink-muted hover:bg-parchment-deep"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Search input */}
          {!selectedQuran && (
            <div className="flex items-center gap-2 border-b border-parchment-border px-3 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-ink-muted" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === 'quran'
                    ? 'اكتب طرف الآية أو رقمها مثل 19:59...'
                    : 'اكتب كلمة من الحديث مثل: الأعمال بالنيات...'
                }
                className="w-full bg-transparent text-xs text-ink placeholder:text-ink-subtle focus:outline-none sm:text-sm"
              />
              {loading && (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-olive" />
              )}
            </div>
          )}

          {/* Selected Quran range picker */}
          {mode === 'quran' && selectedQuran && (
            <div className="space-y-3 p-3.5">
              <div className="rounded-xl border border-gold/40 bg-parchment p-3">
                <div className="mb-1 text-xs font-bold text-olive-dark">
                  {selectedQuran.surahName} — بدءاً من الآية{' '}
                  {toArabicDigits(selectedQuran.ayahNumber)}
                </div>
                <p className="font-serif text-base leading-relaxed text-ink">
                  ﴿ {selectedQuran.uthmaniText} ﴾
                </p>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-ink-muted">
                  إدراج حتى الآية (اختياري لمدى متتالي):
                </label>
                <input
                  type="number"
                  min={selectedQuran.ayahNumber}
                  max={selectedQuran.ayahNumber + 12}
                  value={toAyah}
                  onChange={(e) =>
                    setToAyah(
                      Math.max(selectedQuran.ayahNumber, Number(e.target.value))
                    )
                  }
                  className="w-20 rounded-lg border border-parchment-border bg-parchment px-2 py-1 text-center text-xs font-bold text-ink"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedQuran(null)}
                  className="rounded-lg border border-parchment-border px-3 py-1.5 text-xs text-ink-muted hover:bg-parchment-deep"
                >
                  تغيير الآية
                </button>
                <button
                  type="button"
                  disabled={insertingRange}
                  onClick={confirmQuranInsert}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-olive px-3.5 py-1.5 text-xs font-bold text-parchment-card hover:bg-olive-dark disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {insertingRange ? 'جاري الإدراج...' : 'إدراج في البحث'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Results List */}
          {!selectedQuran && (
            <div className="max-h-64 overflow-y-auto p-1.5">
              {error ? (
                <div className="py-5 text-center text-xs text-rose-700">
                  {error}
                </div>
              ) : query.trim().length < 2 ? (
                <div className="py-6 text-center text-xs text-ink-muted">
                  اكتب حرفين على الأقل للبحث الفوري من المصدر الموثّق
                </div>
              ) : loading &&
                quranMatches.length === 0 &&
                hadithResults.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-ink-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-olive" />
                  <span>جاري البحث في المصادر المعتمدة...</span>
                </div>
              ) : mode === 'quran' ? (
                quranMatches.length === 0 ? (
                  <div className="py-6 text-center text-xs text-ink-muted">
                    لا توجد آيات مطابقة
                  </div>
                ) : (
                  quranMatches.map((m) => {
                    const segs = highlightArabicQuery(m.cleanText, query);
                    return (
                      <button
                        key={m.verseKey}
                        type="button"
                        onClick={() => {
                          setSelectedQuran(m);
                          setToAyah(m.ayahNumber);
                        }}
                        className="flex w-full flex-col gap-1 rounded-xl p-2.5 text-right transition-colors hover:bg-parchment-deep"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-parchment-active px-2 py-0.5 text-[11px] font-bold text-olive-dark">
                            {m.surahShortName} · {toArabicDigits(m.ayahNumber)}
                          </span>
                        </div>
                        <span className="font-serif text-sm leading-relaxed text-ink">
                          {segs.map((s, idx) =>
                            s.match ? (
                              <mark
                                key={idx}
                                className="rounded bg-gold-soft px-0.5 font-bold"
                              >
                                {s.text}
                              </mark>
                            ) : (
                              <span key={idx}>{s.text}</span>
                            )
                          )}
                        </span>
                      </button>
                    );
                  })
                )
              ) : hadithResults.length === 0 ? (
                <div className="py-6 text-center text-xs text-ink-muted">
                  لم يُعثر على أحاديث مطابقة — جرّب كلمات مفتاحية أقصر
                </div>
              ) : (
                hadithResults.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() =>
                      onInsert({
                        kind: 'hadith',
                        style: 'hadith',
                        text: h.text,
                        surahName: '',
                        ayahRange: '',
                        rawi: h.rawi,
                        source: `${h.source} (${h.numberOrRef})`,
                        grade: h.grade,
                      })
                    }
                    className="flex w-full flex-col gap-1.5 rounded-xl border-b border-parchment-border/50 p-2.5 text-right transition-colors last:border-b-0 hover:bg-parchment-deep"
                  >
                    <p className="line-clamp-3 font-serif text-sm leading-relaxed text-ink">
                      «{h.text}»
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-ink-muted">
                      <span className="rounded bg-parchment-active px-1.5 py-0.5 font-bold text-ink">
                        {h.source} · {h.numberOrRef}
                      </span>
                      <span className="rounded bg-olive-soft px-1.5 py-0.5 font-bold text-olive-dark">
                        {h.grade}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
