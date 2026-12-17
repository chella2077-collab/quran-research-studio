'use client';

import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  GitBranch,
  Palette,
  Plus,
  Trash2,
} from 'lucide-react';
import { CitationNode } from '@/components/editor/CitationNode';
import { TashjeerNode } from '@/components/editor/TashjeerNode';
import { TextStyleMark } from '@/components/editor/TextStyleExtensions';
import {
  hexToRgba,
  resolveSectionAccent,
  SECTION_COLOR_PRESETS,
  type ResearchSection,
  type SectionColor,
  type SectionLevel,
} from '@/lib/researchSections';

interface ResearchSectionBoxProps {
  section: ResearchSection;
  index: number;
  totalCount: number;
  defaultFont?: string;
  defaultColor?: string;
  onUpdate: (id: string, patch: Partial<ResearchSection>) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onAddBranchAfter: (id: string, level: SectionLevel) => void;
  onFocusEditor: (editor: Editor) => void;
  onSlashTrigger: (
    editor: Editor,
    fromPos: number,
    coords: { top: number; left: number }
  ) => void;
  onStatsChange: (id: string, stats: { words: number; chars: number }) => void;
}

const LEVEL_OPTIONS: { level: SectionLevel; label: string; short: string }[] = [
  { level: 0, label: 'أصل / قسم مستقل', short: 'أصل' },
  { level: 1, label: 'فرع مما قبله', short: 'فرع' },
  { level: 2, label: 'فرع دقيق', short: 'فرع ٢' },
];

export function ResearchSectionBox({
  section,
  index,
  totalCount,
  defaultFont,
  defaultColor,
  onUpdate,
  onDelete,
  onMove,
  onAddBranchAfter,
  onFocusEditor,
  onSlashTrigger,
  onStatsChange,
}: ResearchSectionBoxProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);

  const colorMenuRef = useRef<HTMLDivElement>(null);
  const isSyncingRef = useRef(false);
  const sectionIdRef = useRef(section.id);
  sectionIdRef.current = section.id;

  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const onFocusEditorRef = useRef(onFocusEditor);
  onFocusEditorRef.current = onFocusEditor;
  const onSlashTriggerRef = useRef(onSlashTrigger);
  onSlashTriggerRef.current = onSlashTrigger;
  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        colorMenuRef.current &&
        !colorMenuRef.current.contains(e.target as Node)
      ) {
        setColorMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Highlight.configure({ multicolor: true }),
      TextStyleMark,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
        defaultAlignment: 'right',
      }),
      Placeholder.configure({
        placeholder:
          'اكتب محتوى هذا القسم أو الفرع هنا... أو اكتب / لإدراج آية أو حديث أو تشجير',
      }),
      CharacterCount,
      CitationNode,
      TashjeerNode,
    ],
    content: section.contentHtml,
    onFocus: ({ editor: ed }) => {
      onFocusEditorRef.current(ed);
    },
    onUpdate: ({ editor: ed }) => {
      if (isSyncingRef.current) return;
      const html = ed.getHTML();
      onUpdateRef.current(sectionIdRef.current, { contentHtml: html });
      onStatsChangeRef.current(sectionIdRef.current, {
        words: ed.storage.characterCount?.words() ?? 0,
        chars: ed.storage.characterCount?.characters() ?? 0,
      });

      const { from } = ed.state.selection;
      const textBefore = ed.state.doc.textBetween(
        Math.max(0, from - 2),
        from,
        '\n'
      );
      if (
        textBefore === '/' ||
        textBefore === ' /' ||
        textBefore === '\n/'
      ) {
        const coords = ed.view.coordsAtPos(from);
        onSlashTriggerRef.current(ed, from - 1, {
          top: Math.min(coords.bottom + 8, window.innerHeight - 360),
          left: coords.left,
        });
      }
    },
  });

  // Report initial word/char stats once editor mounts
  useEffect(() => {
    if (!editor) return;
    onStatsChangeRef.current(section.id, {
      words: editor.storage.characterCount?.words() ?? 0,
      chars: editor.storage.characterCount?.characters() ?? 0,
    });
  }, [editor, section.id]);

  // Sync external content changes (e.g. document switching / cloud load)
  useEffect(() => {
    if (!editor) return;
    if (editor.getHTML() !== section.contentHtml) {
      isSyncingRef.current = true;
      editor.commands.setContent(section.contentHtml || '<p></p>', false);
      isSyncingRef.current = false;
    }
  }, [editor, section.contentHtml]);

  const accentHex = resolveSectionAccent(section.color, section.customColor);
  const indentClass =
    section.level === 2
      ? 'mr-6 sm:mr-16'
      : section.level === 1
      ? 'mr-3.5 sm:mr-8'
      : 'mr-0';

  const nextChildLevel: SectionLevel = section.level === 0 ? 1 : 2;

  return (
    <div className={`relative transition-all duration-200 ${indentClass}`}>
      {/* Visual RTL Hierarchy Connector for Branches */}
      {section.level > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 bottom-4 -right-3 w-3 border-r-2 border-t-2 rounded-tr-lg sm:-right-5 sm:w-5"
          style={{
            borderColor: accentHex
              ? hexToRgba(accentHex, 0.45)
              : 'rgb(var(--bg-border))',
          }}
        />
      )}

      <div
        style={{
          borderRightWidth: '4px',
          borderRightColor: accentHex || 'rgb(var(--accent-primary))',
          backgroundColor: accentHex ? hexToRgba(accentHex, 0.03) : undefined,
        }}
        className="paper-surface rounded-2xl border border-parchment-border shadow-paper transition-shadow focus-within:shadow-elevated"
      >
        {/* Box Header */}
        <div
          style={{
            backgroundColor: accentHex ? hexToRgba(accentHex, 0.08) : undefined,
          }}
          className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-parchment-border/80 bg-parchment/60 px-3.5 py-2.5 sm:px-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {section.level > 0 ? (
              <CornerDownLeft
                className="h-4 w-4 shrink-0"
                style={{ color: accentHex || 'rgb(var(--accent-gold))' }}
              />
            ) : (
              <GitBranch
                className="h-4 w-4 shrink-0"
                style={{ color: accentHex || 'rgb(var(--accent-primary))' }}
              />
            )}

            <input
              type="text"
              value={section.title}
              onChange={(e) => onUpdate(section.id, { title: e.target.value })}
              placeholder={
                section.level === 0
                  ? 'عنوان القسم الرئيسي...'
                  : 'عنوان الفرع...'
              }
              className={`min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 font-bold text-ink placeholder:text-ink-subtle focus:border-parchment-border focus:bg-parchment-card focus:outline-none ${
                section.level === 0
                  ? 'text-base sm:text-lg'
                  : section.level === 1
                  ? 'text-sm sm:text-base'
                  : 'text-sm'
              }`}
            />
          </div>

          {/* Controls: Level Toggle (أصل / فرع) + Color + Reorder + Add Branch + Collapse + Delete */}
          <div className="no-print flex flex-wrap items-center gap-1">
            {/* Hierarchy Selector */}
            <div
              role="group"
              aria-label="نوع المربع"
              className="flex items-center rounded-lg border border-parchment-border bg-parchment-card p-0.5"
            >
              {LEVEL_OPTIONS.map((opt) => {
                const active = section.level === opt.level;
                return (
                  <button
                    key={opt.level}
                    type="button"
                    onClick={() => onUpdate(section.id, { level: opt.level })}
                    title={opt.label}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-olive text-[#FAF7F0] shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {opt.short}
                  </button>
                );
              })}
            </div>

            {/* Color Picker */}
            <div ref={colorMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setColorMenuOpen((v) => !v)}
                title="تغيير لون المربع"
                className="flex h-7 items-center gap-1 rounded-lg border border-parchment-border bg-parchment-card px-2 text-[11px] font-bold text-ink hover:bg-parchment-active"
              >
                <span
                  className="h-3 w-3 rounded-full border border-parchment-border"
                  style={{
                    backgroundColor: accentHex || 'rgb(var(--accent-primary))',
                  }}
                />
                <Palette className="h-3 w-3 text-ink-muted" />
              </button>

              {colorMenuOpen && (
                <div className="paper-surface absolute left-0 z-30 mt-1.5 w-48 rounded-xl border border-parchment-border p-2.5 shadow-elevated">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-ink-muted">
                    <span>لون المربع</span>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdate(section.id, {
                          color: 'default',
                          customColor: undefined,
                        });
                        setColorMenuOpen(false);
                      }}
                      className="rounded px-1.5 py-0.5 text-[10px] hover:bg-parchment-deep hover:text-ink"
                    >
                      افتراضي
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SECTION_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        onClick={() => {
                          onUpdate(section.id, { color: c.id });
                          setColorMenuOpen(false);
                        }}
                        style={{ backgroundColor: c.accent }}
                        className={`h-6 w-6 rounded-full border-2 transition-transform ${
                          section.color === c.id
                            ? 'scale-110 border-ink'
                            : 'border-parchment-border hover:scale-110'
                        }`}
                      />
                    ))}
                  </div>
                  <label className="mt-2 flex cursor-pointer items-center justify-between rounded-lg border border-parchment-border bg-parchment px-2 py-1 text-[11px] font-medium text-ink">
                    <span>لون مخصص</span>
                    <input
                      type="color"
                      value={accentHex || '#2563EB'}
                      onChange={(e) =>
                        onUpdate(section.id, {
                          color: 'custom',
                          customColor: e.target.value,
                        })
                      }
                      className="h-4 w-6 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Add nested branch right below this box */}
            <button
              type="button"
              onClick={() => onAddBranchAfter(section.id, nextChildLevel)}
              title="إضافة فرع تابع أسفل هذا المربع"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-gold/40 bg-gold-soft px-2 text-[11px] font-bold text-ink hover:bg-parchment-active"
            >
              <Plus className="h-3 w-3 text-gold" />
              <span className="hidden sm:inline">فرع</span>
            </button>

            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMove(section.id, 'up')}
              title="تحريك للأعلى"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card text-ink-muted hover:text-ink disabled:opacity-35"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={index === totalCount - 1}
              onClick={() => onMove(section.id, 'down')}
              title="تحريك للأسفل"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card text-ink-muted hover:text-ink disabled:opacity-35"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? 'توسيع' : 'طي'}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-parchment-border bg-parchment-card text-ink-muted hover:text-ink"
            >
              {collapsed ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onDelete(section.id)}
              title="حذف هذا المربع"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Box Editor Body */}
        {!collapsed && (
          <div
            style={{
              fontFamily: defaultFont || undefined,
              color: defaultColor || undefined,
            }}
            className="section-editor px-4 py-3 sm:px-6 sm:py-4"
          >
            <EditorContent editor={editor} />
          </div>
        )}
      </div>
    </div>
  );
}
