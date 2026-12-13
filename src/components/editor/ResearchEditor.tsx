'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import {
  Bold,
  BookOpen,
  Cloud,
  CloudOff,
  Download,
  FilePlus,
  FileText,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Plus,
  Printer,
  Quote,
  Redo2,
  ScrollText,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { CitationNode, type CitationAttributes } from '@/components/editor/CitationNode';
import {
  SlashCommandMenu,
  type SlashMenuMode,
} from '@/components/editor/SlashCommandMenu';
import { toArabicDigits } from '@/lib/arabic';
import { exportAsDocx, exportAsMarkdown } from '@/lib/exportResearch';
import type { ResearchDocument, UserProfile } from '@/types';

const STORAGE_KEY = 'qrs-research-docs-v1';

const DEFAULT_DOC: ResearchDocument = {
  id: 'doc-initial',
  title: 'مبحث في أهمية التثبت والاستدلال بالوحيين',
  contentHtml:
    '<p>بسم الله الرحمن الرحيم، والحمد لله رب العالمين. يتيح لك هذا المحرر صياغة الأبحاث الشرعية والعلمية مع إدراج الآيات بالرسم العثماني والأحاديث النبوية الموثقة مباشرة.</p><p>جرّب كتابة الرمز <strong>/</strong> في سطر جديد لإدراج آية قرآنية أو حديث نبوي شريف موثّق.</p>',
  createdAt: 0,
  updatedAt: 0,
};

interface ResearchEditorProps {
  pendingInsert: CitationAttributes | null;
  onConsumePendingInsert: () => void;
  user: UserProfile | null;
  onRequestAuth: () => void;
  onDocsCountChange?: (count: number) => void;
}

export function ResearchEditor({
  pendingInsert,
  onConsumePendingInsert,
  user,
  onRequestAuth,
  onDocsCountChange,
}: ResearchEditorProps) {
  const [docs, setDocs] = useState<ResearchDocument[]>([DEFAULT_DOC]);
  const [activeDocId, setActiveDocId] = useState<string>(DEFAULT_DOC.id);
  const [hydrated, setHydrated] = useState(false);

  const [slashOpen, setSlashOpen] = useState(false);
  const [slashMode, setSlashMode] = useState<SlashMenuMode>('root');
  const [slashPos, setSlashPos] = useState({ top: 180, left: 120 });
  const [slashFromPos, setSlashFromPos] = useState<number | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [syncState, setSyncState] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');

  const isLoadingDocRef = useRef(false);
  const docsRef = useRef<ResearchDocument[]>(docs);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    docsRef.current = docs;
    onDocsCountChange?.(docs.length);
  }, [docs, onDocsCountChange]);

  const scheduleCloudSave = useCallback(
    (doc: ResearchDocument) => {
      if (!user) return;
      setSyncState('syncing');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          const res = await fetch('/api/research', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ document: doc }),
          });
          setSyncState(res.ok ? 'synced' : 'error');
        } catch {
          setSyncState('error');
        }
      }, 900);
    },
    [user]
  );

  // Load documents from localStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ResearchDocument[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDocs(parsed);
          setActiveDocId(parsed[0].id);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  // Load & sync cloud documents when user signs in
  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      setSyncState('local');
      return;
    }

    let cancelled = false;
    (async () => {
      setSyncState('syncing');
      try {
        const res = await fetch('/api/research');
        if (!res.ok) throw new Error('failed');
        const json = await res.json();
        if (cancelled) return;
        const cloudDocs = (json.documents ?? []) as ResearchDocument[];
        if (cloudDocs.length > 0) {
          setDocs(cloudDocs);
          setActiveDocId(cloudDocs[0].id);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudDocs));
          } catch {}
          setSyncState('synced');
        } else {
          // Seed cloud with current local docs so nothing is lost
          const localSeed = docsRef.current;
          await fetch('/api/research', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ documents: localSeed }),
          });
          if (!cancelled) setSyncState('synced');
        }
      } catch {
        if (!cancelled) setSyncState('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, hydrated]);

  const activeDoc =
    docs.find((d) => d.id === activeDocId) ?? docs[0] ?? DEFAULT_DOC;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Highlight,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
        defaultAlignment: 'right',
      }),
      Placeholder.configure({
        placeholder:
          'ابدأ كتابة بحثك هنا... أو اكتب / لإدراج آية قرآنية أو حديث شريف موثّق',
      }),
      CharacterCount,
      CitationNode,
    ],
    content: activeDoc.contentHtml,
    onUpdate: ({ editor: ed }) => {
      if (isLoadingDocRef.current) return;
      const html = ed.getHTML();

      setDocs((prev) => {
        const now = Date.now();
        let changedDoc: ResearchDocument | null = null;
        const updated = prev.map((d) => {
          if (d.id === activeDocId) {
            changedDoc = { ...d, contentHtml: html, updatedAt: now };
            return changedDoc;
          }
          return d;
        });
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        if (changedDoc) {
          scheduleCloudSave(changedDoc);
        }
        return updated;
      });

      // Detect "/" slash trigger near caret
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
        setSlashFromPos(from - 1);
        setSlashMode('root');
        setSlashPos({
          top: Math.min(coords.bottom + 8, window.innerHeight - 360),
          left: coords.left,
        });
        setSlashOpen(true);
      }
    },
  });

  // Sync editor content when switching documents or hydrating
  useEffect(() => {
    if (!editor || !hydrated) return;
    const target = docs.find((d) => d.id === activeDocId);
    if (!target) return;
    if (editor.getHTML() !== target.contentHtml) {
      isLoadingDocRef.current = true;
      editor.commands.setContent(target.contentHtml, false);
      isLoadingDocRef.current = false;
    }
  }, [activeDocId, hydrated, editor, docs]);

  // Handle pending insertion sent from "الباحث والتفسير"
  useEffect(() => {
    if (!editor || !pendingInsert || !hydrated) return;
    editor.chain().focus().insertCitation(pendingInsert).run();
    onConsumePendingInsert();
  }, [editor, pendingInsert, hydrated, onConsumePendingInsert]);

  const handleCreateDoc = () => {
    const newDoc: ResearchDocument = {
      id: `doc-${Date.now()}`,
      title: `بحث جديد ${toArabicDigits(docs.length + 1)}`,
      contentHtml: '<p></p>',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = [newDoc, ...docs];
    setDocs(next);
    setActiveDocId(newDoc.id);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (user) {
      setSyncState('syncing');
      fetch('/api/research', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document: newDoc }),
      })
        .then((r) => setSyncState(r.ok ? 'synced' : 'error'))
        .catch(() => setSyncState('error'));
    }
  };

  const handleDeleteDoc = (id: string) => {
    if (docs.length <= 1) return;
    const next = docs.filter((d) => d.id !== id);
    setDocs(next);
    if (activeDocId === id) {
      setActiveDocId(next[0].id);
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (user) {
      setSyncState('syncing');
      fetch(`/api/research?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
        .then((r) => setSyncState(r.ok ? 'synced' : 'error'))
        .catch(() => setSyncState('error'));
    }
  };

  const handleRenameTitle = (title: string) => {
    let renamed: ResearchDocument | null = null;
    const next = docs.map((d) => {
      if (d.id === activeDocId) {
        renamed = { ...d, title, updatedAt: Date.now() };
        return renamed;
      }
      return d;
    });
    setDocs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (renamed) {
      scheduleCloudSave(renamed);
    }
  };

  const openToolbarSlash = useCallback(
    (mode: SlashMenuMode) => {
      if (!editor) return;
      const { from } = editor.state.selection;
      const coords = editor.view.coordsAtPos(from);
      setSlashFromPos(null);
      setSlashMode(mode);
      setSlashPos({
        top: Math.min(coords.bottom + 10, window.innerHeight - 380),
        left: coords.left,
      });
      setSlashOpen(true);
    },
    [editor]
  );

  const handleSlashInsert = useCallback(
    (attrs: CitationAttributes) => {
      if (!editor) return;
      const chain = editor.chain().focus();
      if (slashFromPos !== null) {
        chain.deleteRange({ from: slashFromPos, to: slashFromPos + 1 });
      }
      chain.insertCitation(attrs).run();
      setSlashOpen(false);
      setSlashFromPos(null);
    },
    [editor, slashFromPos]
  );

  const handleExportDocx = async () => {
    if (!editor) return;
    setExportingDocx(true);
    try {
      await exportAsDocx(activeDoc.title, editor.getHTML());
    } finally {
      setExportingDocx(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!editor) return;
    exportAsMarkdown(activeDoc.title, editor.getHTML());
  };

  const wordsCount = editor?.storage.characterCount?.words() ?? 0;
  const charsCount = editor?.storage.characterCount?.characters() ?? 0;

  return (
    <div className="grid gap-5 lg:grid-cols-[270px_1fr]">
      {/* Documents Sidebar */}
      <aside className="no-print paper-surface flex flex-col rounded-2xl border border-parchment-border p-4 shadow-paper lg:h-fit lg:sticky lg:top-20">
        <div className="mb-3 flex items-center justify-between border-b border-parchment-border pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-olive" />
            <h2 className="text-sm font-bold text-ink">أبحاثي المحفوظة</h2>
          </div>
          <button
            type="button"
            onClick={handleCreateDoc}
            className="inline-flex items-center gap-1 rounded-lg bg-olive px-2.5 py-1 text-xs font-bold text-parchment-card hover:bg-olive-dark"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>جديد</span>
          </button>
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto lg:max-h-[420px]">
          {docs.map((doc) => {
            const active = doc.id === activeDoc.id;
            return (
              <div
                key={doc.id}
                className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right transition-colors ${
                  active
                    ? 'border-gold bg-parchment-active text-ink'
                    : 'border-transparent bg-parchment/60 text-ink-muted hover:border-parchment-border hover:bg-parchment-deep hover:text-ink'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveDocId(doc.id)}
                  className="min-w-0 flex-1 text-right"
                >
                  <div className="truncate text-xs font-bold">
                    {doc.title || 'بحث بدون عنوان'}
                  </div>
                  <div className="mt-0.5 text-[10px] text-ink-muted">
                    آخر تعديل:{' '}
                    {hydrated && doc.updatedAt > 0
                      ? new Date(doc.updatedAt).toLocaleTimeString('ar-EG', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'الآن'}
                  </div>
                </button>

                {docs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(doc.id)}
                    className="rounded p-1 text-ink-subtle opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-700 group-hover:opacity-100"
                    title="حذف البحث"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border border-parchment-border bg-parchment p-3 text-xs leading-relaxed text-ink-muted">
          <div className="mb-1 font-bold text-ink">تلميح الإدراج السريع:</div>
          اكتب الرمز <kbd className="rounded bg-parchment-active px-1.5 py-0.5 font-mono text-ink">/</kbd> داخل النص لتنبثق قائمة إدراج الآيات والأحاديث الموثّقة بجانب المؤشر.
        </div>

        {!user && (
          <button
            type="button"
            onClick={onRequestAuth}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-gold/40 bg-gold-soft px-3 py-2 text-xs font-bold text-ink transition-colors hover:bg-parchment-active"
          >
            <Cloud className="h-3.5 w-3.5 text-gold" />
            <span>سجّل الدخول لحفظ أبحاثك سحابياً</span>
          </button>
        )}
      </aside>

      {/* Main Editor Surface */}
      <div className="space-y-3">
        {/* Top Action Bar & Exports */}
        <div className="no-print paper-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-parchment-border px-4 py-2.5 shadow-paper">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openToolbarSlash('quran')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gold/40 bg-gold-soft px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-parchment-active"
            >
              <BookOpen className="h-3.5 w-3.5 text-gold" />
              <span>إدراج آية (/)</span>
            </button>

            <button
              type="button"
              onClick={() => openToolbarSlash('hadith')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-olive/35 bg-olive-soft px-3 py-1.5 text-xs font-bold text-olive-dark transition-colors hover:bg-parchment-active"
            >
              <ScrollText className="h-3.5 w-3.5 text-olive" />
              <span>إدراج حديث (/)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={exportingDocx}
              onClick={handleExportDocx}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-parchment-active disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-olive" />
              <span>{exportingDocx ? 'جاري التصدير...' : 'Word (.docx)'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-parchment-active"
            >
              <FilePlus className="h-3.5 w-3.5 text-gold" />
              <span>Markdown</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-parchment-active"
            >
              <Printer className="h-3.5 w-3.5 text-ink-muted" />
              <span>طباعة / PDF</span>
            </button>
          </div>
        </div>

        {/* Rich Text Formatting Toolbar */}
        {editor && (
          <div className="no-print paper-surface flex flex-wrap items-center gap-1 rounded-2xl border border-parchment-border px-3 py-2 shadow-sm">
            <ToolbarBtn
              active={editor.isActive('heading', { level: 1 })}
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 1 }).run()
              }
              title="عنوان رئيسي"
            >
              <Heading1 className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn
              active={editor.isActive('heading', { level: 2 })}
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 2 }).run()
              }
              title="عنوان فرعي"
            >
              <Heading2 className="h-4 w-4" />
            </ToolbarBtn>

            <span className="mx-1 h-5 w-px bg-parchment-border" />

            <ToolbarBtn
              active={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="عريض"
            >
              <Bold className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn
              active={editor.isActive('italic')}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="مائل"
            >
              <Italic className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn
              active={editor.isActive('underline')}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              title="تسطير"
            >
              <UnderlineIcon className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn
              active={editor.isActive('highlight')}
              onClick={() => editor.chain().focus().toggleHighlight().run()}
              title="تمييز"
            >
              <Highlighter className="h-4 w-4" />
            </ToolbarBtn>

            <span className="mx-1 h-5 w-px bg-parchment-border" />

            <ToolbarBtn
              active={editor.isActive('bulletList')}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              title="قائمة نقطية"
            >
              <List className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn
              active={editor.isActive('orderedList')}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              title="قائمة مرقمة"
            >
              <ListOrdered className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn
              active={editor.isActive('blockquote')}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              title="اقتباس"
            >
              <Quote className="h-4 w-4" />
            </ToolbarBtn>

            <span className="mx-1 h-5 w-px bg-parchment-border" />

            <ToolbarBtn
              active={false}
              disabled={!editor.can().undo()}
              onClick={() => editor.chain().focus().undo().run()}
              title="تراجع"
            >
              <Undo2 className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn
              active={false}
              disabled={!editor.can().redo()}
              onClick={() => editor.chain().focus().redo().run()}
              title="إعادة"
            >
              <Redo2 className="h-4 w-4" />
            </ToolbarBtn>
          </div>
        )}

        {/* Document Paper Sheet */}
        <div className="print-only-area paper-surface rounded-2xl border border-parchment-border p-6 shadow-paper sm:p-10">
          <input
            type="text"
            value={activeDoc.title}
            onChange={(e) => handleRenameTitle(e.target.value)}
            placeholder="عنوان البحث..."
            className="mb-5 w-full border-b border-parchment-border bg-transparent pb-3 text-2xl font-bold text-ink placeholder:text-ink-subtle focus:border-gold focus:outline-none sm:text-3xl"
          />

          <EditorContent editor={editor} />
        </div>

        {/* Bottom Status Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-ink-muted">
          <div className="flex items-center gap-3">
            <span>{toArabicDigits(wordsCount)} كلمة</span>
            <span>·</span>
            <span>{toArabicDigits(charsCount)} حرف</span>
          </div>
          <span className="inline-flex items-center gap-1.5">
            {user ? (
              <>
                <Cloud
                  className={`h-3.5 w-3.5 ${
                    syncState === 'error'
                      ? 'text-rose-600'
                      : syncState === 'syncing'
                      ? 'animate-pulse text-gold'
                      : 'text-olive'
                  }`}
                />
                <span>
                  {syncState === 'syncing'
                    ? 'جاري المزامنة مع حسابك...'
                    : syncState === 'error'
                    ? 'تعذر الحفظ السحابي (محفوظ محلياً)'
                    : 'محفوظ سحابياً في حسابك'}
                </span>
              </>
            ) : (
              <>
                <CloudOff className="h-3.5 w-3.5 text-ink-subtle" />
                <span>محفوظ محلياً في المتصفح</span>
              </>
            )}
          </span>
        </div>
      </div>

      {/* Floating Slash Command Menu */}
      <SlashCommandMenu
        open={slashOpen}
        initialMode={slashMode}
        position={slashPos}
        onClose={() => setSlashOpen(false)}
        onInsert={handleSlashInsert}
      />
    </div>
  );
}

function ToolbarBtn({
  active,
  disabled,
  onClick,
  title,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors disabled:opacity-35 ${
        active
          ? 'bg-parchment-active text-ink shadow-sm'
          : 'text-ink-muted hover:bg-parchment-deep hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
