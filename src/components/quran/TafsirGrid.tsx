'use client';

import { BookOpenCheck } from 'lucide-react';
import { TAFSIR_CATEGORIES } from '@/lib/api/tafsirCatalog';
import type { TafsirBook } from '@/types';

interface TafsirGridProps {
  selectedTafsirId: string;
  onSelectTafsir: (book: TafsirBook) => void;
}

export function TafsirGrid({
  selectedTafsirId,
  onSelectTafsir,
}: TafsirGridProps) {
  return (
    <section className="paper-surface rounded-2xl border border-parchment-border p-4 shadow-paper sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-parchment-border pb-3">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="h-4 w-4 text-olive" />
          <h2 className="text-base font-bold text-ink">
            مكتبة التفاسير المصنّفة
          </h2>
        </div>
        <span className="text-xs text-ink-muted">
          اختر تفسيراً لقراءة بيان الآية المختارة
        </span>
      </div>

      <div className="space-y-6">
        {TAFSIR_CATEGORIES.map((category) => (
          <div key={category.id}>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold tracking-wide text-ink-muted sm:text-sm">
              <span>{category.title}</span>
              <span className="h-px flex-1 bg-parchment-border/70" />
            </h3>

            {/* 3-column grid on mobile and desktop */}
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {category.books.map((book) => {
                const isSelected = selectedTafsirId === book.id;

                return (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => onSelectTafsir(book)}
                    className={`group flex flex-col justify-between rounded-xl border px-2.5 py-2.5 text-right transition-all sm:px-3.5 sm:py-3 ${
                      isSelected
                        ? 'border-gold bg-parchment-active text-ink shadow-sm ring-1 ring-gold/30'
                        : book.available
                        ? 'border-parchment-border bg-parchment/70 text-ink hover:border-olive/50 hover:bg-parchment-deep'
                        : 'border-parchment-border/60 bg-parchment/35 text-ink-muted hover:border-parchment-border hover:bg-parchment/60'
                    }`}
                  >
                    <span className="text-[11px] font-bold leading-snug sm:text-sm">
                      {book.name}
                    </span>

                    <div className="mt-1.5 flex items-center justify-between gap-1">
                      {book.available ? (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                            isSelected ? 'text-olive-dark' : 'text-olive'
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-olive" />
                          <span>متاح</span>
                        </span>
                      ) : (
                        <span className="rounded-md bg-parchment-deep px-1.5 py-0.5 text-[10px] text-ink-muted">
                          قريباً
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
