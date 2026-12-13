'use client';

import { useState } from 'react';
import { TextSelection } from '@tiptap/pm/state';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Check, Copy, Link2, ScrollText, Sparkles, Trash2 } from 'lucide-react';
import type { CitationStyle } from '@/types';

export function CitationNodeView({
  node,
  selected,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}: NodeViewProps) {
  const [copied, setCopied] = useState(false);

  const kind = (node.attrs.kind as 'quran' | 'hadith') || 'quran';
  const style = (node.attrs.style as CitationStyle) || (kind === 'quran' ? 'uthmani' : 'hadith');
  const text = (node.attrs.text as string) || '';
  const surahName = (node.attrs.surahName as string) || '';
  const ayahRange = (node.attrs.ayahRange as string) || '';
  const rawi = (node.attrs.rawi as string) || '';
  const source = (node.attrs.source as string) || '';
  const grade = (node.attrs.grade as string) || '';

  const formattedCopy =
    kind === 'quran'
      ? `﴿ ${text} ﴾ [${surahName}: ${ayahRange}]`
      : `«${text}» (${rawi} | ${source} | ${grade})`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleConnectInline = () => {
    const pos = typeof getPos === 'function' ? getPos() : null;
    if (pos === null || pos === undefined || !editor) return;

    const tr = editor.state.tr;
    tr.delete(pos, pos + node.nodeSize);

    const $before = tr.doc.resolve(pos);
    const prevNode = $before.nodeBefore;

    if (prevNode && prevNode.isTextblock) {
      const needsSpace =
        prevNode.textContent.length > 0 && !/\s$/.test(prevNode.textContent);
      const insertText = (needsSpace ? ' ' : '') + formattedCopy;
      const insertPos = pos - 1;
      tr.insertText(insertText, insertPos);
      tr.setSelection(
        TextSelection.create(tr.doc, insertPos + insertText.length)
      );
    } else {
      const pNode = editor.state.schema.nodes.paragraph.create(
        null,
        editor.state.schema.text(formattedCopy)
      );
      tr.insert(pos, pNode);
    }

    editor.view.dispatch(tr);
    editor.commands.focus();
  };

  return (
    <NodeViewWrapper
      className="group relative my-4 select-text"
      data-citation-kind={kind}
    >
      {/* Floating style switcher bar (appears when clicked/selected or hovered) */}
      <div
        contentEditable={false}
        className={`no-print mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-parchment-border bg-parchment-card px-2.5 py-1.5 text-xs shadow-sm transition-opacity ${
          selected
            ? 'opacity-100'
            : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          <span className="ml-1 text-[11px] font-bold text-ink-muted">
            نمط العرض:
          </span>

          {kind === 'quran' ? (
            <button
              type="button"
              onClick={() => updateAttributes({ style: 'uthmani' })}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                style === 'uthmani'
                  ? 'bg-parchment-active font-bold text-ink'
                  : 'text-ink-muted hover:bg-parchment-deep'
              }`}
            >
              عثماني مزخرف
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updateAttributes({ style: 'hadith' })}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                style === 'hadith'
                  ? 'bg-parchment-active font-bold text-ink'
                  : 'text-ink-muted hover:bg-parchment-deep'
              }`}
            >
              توثيقي مزخرف
            </button>
          )}

          <button
            type="button"
            onClick={() => updateAttributes({ style: 'academic' })}
            className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
              style === 'academic'
                ? 'bg-parchment-active font-bold text-ink'
                : 'text-ink-muted hover:bg-parchment-deep'
            }`}
          >
            نصي أكاديمي بسيط
          </button>

          <button
            type="button"
            onClick={handleConnectInline}
            title="تحويل إلى نص قابل للتحرير ومتصل بالكتابة السابقة"
            className="inline-flex items-center gap-1 rounded-lg border border-olive/30 bg-olive-soft/70 px-2 py-1 text-[11px] font-bold text-olive-dark transition-colors hover:bg-olive-soft"
          >
            <Link2 className="h-3 w-3" />
            <span>متصل بما قبله</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-ink-muted hover:bg-parchment-deep hover:text-ink"
          >
            {copied ? (
              <Check className="h-3 w-3 text-olive" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copied ? 'نُسخ' : 'نسخ'}</span>
          </button>
          <button
            type="button"
            onClick={deleteNode}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50"
            title="حذف الاقتباس"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Rendered Citation Block */}
      {kind === 'quran' ? (
        style === 'academic' ? (
          <div
            className={`rounded-lg px-2 py-1.5 text-right transition-all ${
              selected ? 'ring-2 ring-gold/40' : ''
            }`}
          >
            <span className="font-serif text-lg leading-loose text-ink">
              ﴿ {text} ﴾
            </span>{' '}
            <span className="text-sm font-medium text-ink-muted">
              [{surahName}: {ayahRange}]
            </span>
          </div>
        ) : (
          <div
            className={`relative overflow-hidden rounded-2xl border bg-parchment-card px-5 py-4 text-center shadow-paper transition-all ${
              selected
                ? 'border-gold ring-2 ring-gold/25'
                : 'border-gold/45 hover:border-gold/75'
            }`}
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-l from-olive/50 via-gold to-olive/50"
              aria-hidden="true"
            />
            <div className="mb-1 flex items-center justify-center gap-1.5 text-[11px] font-bold text-gold">
              <Sparkles className="h-3 w-3" />
              <span>قال الله تعالى</span>
            </div>
            <p className="quran-script text-xl text-ink sm:text-2xl">
              ﴿ {text} ﴾
            </p>
            <div className="mt-2 inline-block rounded-full border border-parchment-border bg-parchment px-3 py-0.5 text-xs font-bold text-olive-dark">
              [{surahName}: {ayahRange}]
            </div>
          </div>
        )
      ) : style === 'academic' ? (
        <div
          className={`rounded-lg px-2 py-1.5 text-right transition-all ${
            selected ? 'ring-2 ring-olive/40' : ''
          }`}
        >
          <span className="font-serif text-lg leading-relaxed text-ink">
            «{text}»
          </span>{' '}
          <span className="text-xs text-ink-muted">
            ({rawi} | {source} | {grade})
          </span>
        </div>
      ) : (
        <div
          className={`relative overflow-hidden rounded-2xl border border-r-4 bg-parchment-card p-4 text-right shadow-paper transition-all ${
            selected
              ? 'border-olive border-r-olive ring-2 ring-olive/20'
              : 'border-parchment-border border-r-olive hover:border-olive/60'
          }`}
        >
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-olive">
            <ScrollText className="h-3.5 w-3.5" />
            <span>حديث شريف موثّق</span>
          </div>
          <p className="font-serif text-lg leading-[1.95] text-ink">
            «{text}»
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-parchment-border/80 pt-2.5 text-xs text-ink-muted">
            <span>
              <strong className="text-ink">الراوي:</strong> {rawi}
            </span>
            <span className="text-parchment-border">|</span>
            <span>
              <strong className="text-ink">المصدر:</strong> {source}
            </span>
            <span className="text-parchment-border">|</span>
            <span className="rounded-md bg-olive-soft px-2 py-0.5 font-bold text-olive-dark">
              {grade}
            </span>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
}
