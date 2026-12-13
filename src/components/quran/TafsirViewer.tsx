'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  FilePlus2,
  Info,
  RefreshCw,
} from 'lucide-react';
import { toArabicDigits } from '@/lib/arabic';
import { ALL_TAFSIR_BOOKS } from '@/lib/api/tafsirCatalog';
import type {
  QuranAyahMatch,
  TafsirBook,
  TafsirEntryResponse,
} from '@/types';

interface TafsirViewerProps {
  selectedAyah: QuranAyahMatch;
  selectedBook: TafsirBook;
  onSelectBook: (book: TafsirBook) => void;
  onInsertTafsirExcerpt: (excerpt: string, sourceLabel: string) => void;
}

const AVAILABLE_BOOKS = ALL_TAFSIR_BOOKS.filter((b) => b.available);

export function TafsirViewer({
  selectedAyah,
  selectedBook,
  onSelectBook,
  onInsertTafsirExcerpt,
}: TafsirViewerProps) {
  const [entry, setEntry] = useState<TafsirEntryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!selectedBook.available) {
      setEntry(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch(
      `/api/tafsir?tafsirId=${encodeURIComponent(selectedBook.id)}&surah=${selectedAyah.surahNumber}&ayah=${selectedAyah.ayahNumber}`,
      { signal: controller.signal }
    )
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || 'تعذر تحميل نص التفسير.');
        }
        return json as TafsirEntryResponse;
      })
      .then((data) => {
        setEntry(data);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'تعذر الاتصال بخدمة التفسير.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    selectedBook.id,
    selectedBook.available,
    selectedAyah.surahNumber,
    selectedAyah.ayahNumber,
    reloadKey,
  ]);

  const handleCopy = async () => {
    if (!entry?.text) return;
    const text = `${entry.tafsirName} — ${selectedAyah.surahName} (${toArabicDigits(
      selectedAyah.ayahNumber
    )}):\n${entry.text}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="paper-surface rounded-2xl border border-parchment-border p-4 shadow-paper sm:p-6">
      {/* Quick Switcher across available Tafsirs */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-parchment-border pb-3">
        <span className="ml-1 text-xs font-bold text-ink-muted">
          التبديل السريع:
        </span>
        {AVAILABLE_BOOKS.map((book) => {
          const active = book.id === selectedBook.id;
          return (
            <button
              key={book.id}
              type="button"
              onClick={() => onSelectBook(book)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'border-gold bg-parchment-active font-bold text-ink'
                  : 'border-parchment-border bg-parchment text-ink-muted hover:bg-parchment-deep hover:text-ink'
              }`}
            >
              {book.name}
            </button>
          );
        })}
      </div>

      {/* Header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-gold" />
            <h3 className="text-lg font-bold text-ink">{selectedBook.name}</h3>
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
            {selectedBook.author} · {selectedAyah.surahName} — آية{' '}
            {toArabicDigits(selectedAyah.ayahNumber)}
          </p>
        </div>

        {entry?.text && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-xl border border-parchment-border bg-parchment px-3 py-1.5 text-xs font-medium text-ink hover:bg-parchment-active"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-olive" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? 'تم النسخ' : 'نسخ التفسير'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onInsertTafsirExcerpt(
                  entry.text,
                  `${entry.tafsirName} — ${selectedAyah.surahName}: ${toArabicDigits(
                    selectedAyah.ayahNumber
                  )}`
                )
              }
              className="inline-flex items-center gap-1 rounded-xl bg-parchment-active px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-gold-soft"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-olive-dark" />
              <span>إدراج في البحث</span>
            </button>
          </div>
        )}
      </div>

      {/* Unavailable Book State */}
      {!selectedBook.available && (
        <div className="rounded-xl border border-parchment-border bg-parchment p-5 text-right">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-ink">
            <Info className="h-4 w-4 text-gold" />
            <span>«{selectedBook.name}» قيد التجهيز</span>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted sm:text-sm">
            هذا الكتاب غير متوفر حالياً عبر واجهات التفسير السحابية المفتوحة،
            وسيُربط لاحقاً بمصدر JSON محلي موثّق. يمكنك اختيار أي من التفاسير
            الـ {toArabicDigits(AVAILABLE_BOOKS.length)} المتاحة أعلاه لقراءة
            تفسير الآية فوراً.
          </p>
        </div>
      )}

      {/* Loading Skeleton */}
      {selectedBook.available && loading && (
        <div className="space-y-3 py-3">
          <div className="h-4 w-full animate-pulse rounded bg-parchment-deep" />
          <div className="h-4 w-11/12 animate-pulse rounded bg-parchment-deep" />
          <div className="h-4 w-10/12 animate-pulse rounded bg-parchment-deep" />
          <div className="h-4 w-8/12 animate-pulse rounded bg-parchment-deep" />
        </div>
      )}

      {/* Network Error */}
      {selectedBook.available && !loading && error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-right">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <AlertCircle className="h-4 w-4" />
            <span>تعذر تحميل التفسير</span>
          </div>
          <p className="mt-1 text-xs text-rose-800">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {/* Tafsir Content */}
      {selectedBook.available && !loading && !error && entry && (
        <div>
          <div className="whitespace-pre-line font-serif text-lg leading-[2.05] text-ink">
            {entry.text}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-parchment-border/70 pt-3 text-[11px] text-ink-muted">
            <span>
              المصدر الرقمي الموثّق:{' '}
              <strong className="font-medium text-ink">
                {entry.sourceProvider}
              </strong>
            </span>
            {entry.isCached && (
              <span className="rounded bg-parchment-deep px-2 py-0.5">
                مخزّن مؤقتاً للاستجابة الفورية
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
