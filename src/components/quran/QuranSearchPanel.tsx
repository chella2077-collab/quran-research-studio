'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePlus2,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatDecoratedQuran,
  highlightArabicQuery,
  toArabicDigits,
} from '@/lib/arabic';
import type { QuranAyahMatch, SurahMeta } from '@/types';

interface QuranSearchPanelProps {
  surahs: SurahMeta[];
  selectedAyah: QuranAyahMatch;
  onSelectAyah: (surah: number, ayah: number) => void;
  onSendToEditor: (ayah: QuranAyahMatch) => void;
  loadingAyah: boolean;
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

export function QuranSearchPanel({
  surahs,
  selectedAyah,
  onSelectAyah,
  onSendToEditor,
  loadingAyah,
}: QuranSearchPanelProps) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<QuranAyahMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'ornate' | 'plain' | null>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Debounced instant autocomplete search
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setMatches([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/quran/search?q=${encodeURIComponent(trimmed)}&limit=14`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const json = await res.json();
        setMatches(json.matches ?? []);
        setDropdownOpen(true);
      } catch {
        // Ignore abort errors
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 90);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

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
        setDropdownOpen(true);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const currentSurah =
    surahs.find((s) => s.number === selectedAyah.surahNumber) ?? surahs[0];
  const ayahCount = currentSurah?.ayahCount ?? 1;

  const handleCopy = async (mode: 'ornate' | 'plain') => {
    const content =
      mode === 'ornate'
        ? formatDecoratedQuran(
            selectedAyah.uthmaniText,
            selectedAyah.surahName,
            toArabicDigits(selectedAyah.ayahNumber)
          )
        : selectedAyah.uthmaniText;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const goPrevAyah = () => {
    if (selectedAyah.ayahNumber > 1) {
      onSelectAyah(selectedAyah.surahNumber, selectedAyah.ayahNumber - 1);
    } else if (selectedAyah.surahNumber > 1) {
      const prevSurah = surahs.find(
        (s) => s.number === selectedAyah.surahNumber - 1
      );
      if (prevSurah) {
        onSelectAyah(prevSurah.number, prevSurah.ayahCount);
      }
    }
  };

  const goNextAyah = () => {
    if (selectedAyah.ayahNumber < ayahCount) {
      onSelectAyah(selectedAyah.surahNumber, selectedAyah.ayahNumber + 1);
    } else if (selectedAyah.surahNumber < 114) {
      onSelectAyah(selectedAyah.surahNumber + 1, 1);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search Bar & Instant Autocomplete */}
      <div ref={containerRef} className="relative">
        <div className="paper-surface flex items-center gap-2 rounded-2xl border border-parchment-border px-3 py-2 shadow-paper transition-all focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
          {/* Authentic Ayah Ornament Rosette */}
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-parchment-deep text-gold"
            title="الباحث القرآني"
            aria-hidden="true"
          >
            <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
              <circle
                cx="16"
                cy="16"
                r="11"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M16 3.5L18.8 8.8L24.8 7.2L23.2 13.2L28.5 16L23.2 18.8L24.8 24.8L18.8 23.2L16 28.5L13.2 23.2L7.2 24.8L8.8 18.8L3.5 16L8.8 13.2L7.2 7.2L13.2 8.8Z"
                stroke="currentColor"
                strokeWidth="1.2"
                opacity="0.7"
              />
              <circle cx="16" cy="16" r="3" fill="currentColor" />
            </svg>
          </span>

          <input
            type="text"
            value={query}
            onFocus={() => {
              if (matches.length > 0) setDropdownOpen(true);
            }}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بكلمة أو جزء من آية (بتشكيل أو بدون تشكيل)... مثال: فخلف من بعدهم خلف"
            className="w-full bg-transparent py-1.5 text-sm text-ink placeholder:text-ink-subtle focus:outline-none sm:text-base"
            autoComplete="off"
          />

          {searching && (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-olive" />
          )}

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setMatches([]);
                setDropdownOpen(false);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-parchment-deep hover:text-ink"
              title="مسح البحث"
              aria-label="مسح البحث"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceSearch}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                listening
                  ? 'border-rose-400 bg-rose-50 text-rose-700 animate-pulse'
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

        {/* Autocomplete Dropdown */}
        {dropdownOpen && query.trim().length > 0 && (
          <div className="paper-surface absolute right-0 z-40 mt-2 max-h-96 w-full overflow-y-auto rounded-2xl border border-parchment-border p-1.5 shadow-elevated">
            {matches.length === 0 && !searching ? (
              <div className="py-6 text-center text-sm text-ink-muted">
                لم يُعثر على آيات مطابقة لـ «{query}»
              </div>
            ) : (
              matches.map((item) => {
                const segments = highlightArabicQuery(item.cleanText, query);
                const isCurrent =
                  item.surahNumber === selectedAyah.surahNumber &&
                  item.ayahNumber === selectedAyah.ayahNumber;

                return (
                  <button
                    key={item.verseKey}
                    type="button"
                    onClick={() => {
                      onSelectAyah(item.surahNumber, item.ayahNumber);
                      setDropdownOpen(false);
                    }}
                    className={`flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-right transition-colors ${
                      isCurrent
                        ? 'bg-parchment-active text-ink'
                        : 'hover:bg-parchment-deep/75'
                    }`}
                  >
                    <span className="font-serif text-base leading-relaxed text-ink">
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
                    </span>
                    <span className="mt-1 shrink-0 rounded-lg border border-parchment-border bg-parchment px-2 py-0.5 text-xs font-medium text-ink-muted">
                      {item.surahShortName} · {toArabicDigits(item.ayahNumber)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Surah & Ayah Manual Selectors */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="min-w-[180px] flex-1 sm:max-w-xs">
            <label htmlFor="surah-select" className="sr-only">
              اختر السورة
            </label>
            <select
              id="surah-select"
              value={selectedAyah.surahNumber}
              onChange={(e) => onSelectAyah(Number(e.target.value), 1)}
              className="w-full rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 text-sm font-bold text-ink shadow-sm focus:border-gold focus:outline-none"
            >
              {surahs.map((s) => (
                <option key={s.number} value={s.number}>
                  {toArabicDigits(s.number)}. {s.shortName} ({toArabicDigits(s.ayahCount)} آية)
                </option>
              ))}
            </select>
          </div>

          <div className="w-32 sm:w-36">
            <label htmlFor="ayah-select" className="sr-only">
              اختر رقم الآية
            </label>
            <select
              id="ayah-select"
              value={selectedAyah.ayahNumber}
              onChange={(e) =>
                onSelectAyah(selectedAyah.surahNumber, Number(e.target.value))
              }
              className="w-full rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 text-sm font-bold text-ink shadow-sm focus:border-gold focus:outline-none"
            >
              {Array.from({ length: ayahCount }, (_, i) => i + 1).map((num) => (
                <option key={num} value={num}>
                  الآية {toArabicDigits(num)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Prev / Next Ayah Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrevAyah}
            disabled={
              selectedAyah.surahNumber === 1 && selectedAyah.ayahNumber === 1
            }
            className="inline-flex items-center gap-1 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-parchment-active disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
            <span>السابقة</span>
          </button>
          <button
            type="button"
            onClick={goNextAyah}
            disabled={
              selectedAyah.surahNumber === 114 &&
              selectedAyah.ayahNumber === ayahCount
            }
            className="inline-flex items-center gap-1 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-parchment-active disabled:opacity-40"
          >
            <span>التالية</span>
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Selected Ayah Display Card */}
      <div className="paper-surface relative overflow-hidden rounded-2xl border border-parchment-border p-5 shadow-paper sm:p-7">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-olive/40 via-gold/70 to-olive/40"
          aria-hidden="true"
        />

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-parchment-border bg-parchment-deep/70 px-3 py-1 text-xs font-bold text-olive-dark">
            <Sparkles className="h-3.5 w-3.5 text-gold" />
            <span>
              {selectedAyah.surahName} — الآية{' '}
              {toArabicDigits(selectedAyah.ayahNumber)}
            </span>
          </div>

          <span className="text-xs text-ink-muted">
            الرسم العثماني · مصحف المدينة
          </span>
        </div>

        {loadingAyah ? (
          <div className="space-y-3 py-4">
            <div className="h-7 w-full animate-pulse rounded-lg bg-parchment-deep" />
            <div className="h-7 w-4/5 animate-pulse rounded-lg bg-parchment-deep" />
          </div>
        ) : (
          <p className="quran-script py-2 text-center text-2xl text-ink sm:text-[1.9rem]">
            ﴿ {selectedAyah.uthmaniText} ﴾
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-parchment-border/80 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('ornate')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-parchment-active"
            >
              {copiedMode === 'ornate' ? (
                <Check className="h-3.5 w-3.5 text-olive" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-gold" />
              )}
              <span>
                {copiedMode === 'ornate' ? 'تم النسخ بالزخرفة' : 'نسخ بالزخرفة'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleCopy('plain')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-parchment-active hover:text-ink"
            >
              {copiedMode === 'plain' ? (
                <Check className="h-3.5 w-3.5 text-olive" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>
                {copiedMode === 'plain' ? 'تم نسخ النص' : 'نسخ النص فقط'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSendToEditor(selectedAyah)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-olive px-3.5 py-2 text-xs font-bold text-parchment-card shadow-sm transition-colors hover:bg-olive-dark"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>إرسال إلى محرر الأبحاث</span>
          </button>
        </div>
      </div>
    </div>
  );
}
