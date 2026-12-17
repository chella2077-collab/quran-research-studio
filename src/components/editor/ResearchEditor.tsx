'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import {
  Bold,
  BookOpen,
  ChevronDown,
  Cloud,
  CloudOff,
  CornerDownLeft,
  Download,
  FilePlus,
  FileText,
  GitBranch,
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
  RotateCcw,
  ScrollText,
  Trash2,
  Type,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { CitationNode, type CitationAttributes } from '@/components/editor/CitationNode';
import { TashjeerNode } from '@/components/editor/TashjeerNode';
import {
  EDITOR_FONTS,
  EDITOR_HIGHLIGHT_COLORS,
  EDITOR_TEXT_COLORS,
  TextStyleMark,
} from '@/components/editor/TextStyleExtensions';
import {
  SlashCommandMenu,
  type SlashMenuMode,
} from '@/components/editor/SlashCommandMenu';
import { ResearchSectionBox } from '@/components/editor/ResearchSectionBox';
import { toArabicDigits } from '@/lib/arabic';
import { exportAsDocx, exportAsMarkdown } from '@/lib/exportResearch';
import {
  combineDocumentContent,
  createResearchSection,
  splitDocumentContent,
  type ResearchSection,
  type SectionLevel,
} from '@/lib/researchSections';
import type { ResearchDocument, UserProfile, UserSettings } from '@/types';

const STORAGE_KEY = 'qrs-research-docs-v1';
const STORAGE_EDITOR_PREFS = 'qrs-editor-prefs-v1';

const DEFAULT_DOC: ResearchDocument = {
  id: 'doc-initial',
  title: 'مبحث في أهمية التثبت والاستدلال بالوحيين',
  contentHtml:
    '<p>بسم الله الرحمن الرحيم، والحمد لله رب العالمين. يتيح لك هذا المحرر صياغة الأبحاث الشرعية والعلمية مع إدراج الآيات بالرسم العثماني والأحاديث النبوية الموثقة مباشرة.</p><p>جرّب كتابة الرمز <strong>/</strong> في سطر جديد لإدراج آية قرآنية أو حديث نبوي شريف موثّق أو تشجير.</p>',
  createdAt: 0,
  updatedAt: 0,
};

interface ResearchEditorProps {
  pendingInsert: CitationAttributes | null;
  onConsumePendingInsert: () => void;
  user: UserProfile | null;
  onRequestAuth: () => void;
  onDocsCountChange?: (count: number) => void;
  userSettings?: UserSettings;
  onUpdateSettings?: (patch: Partial<UserSettings>) => void;
}

export function ResearchEditor({
  pendingInsert,
  onConsumePendingInsert,
  user,
  onRequestAuth,
  onDocsCountChange,
  userSettings,
  onUpdateSettings,
}: ResearchEditorProps) {
  const [docs, setDocs] = useState<ResearchDocument[]>([DEFAULT_DOC]);
  const [activeDocId, setActiveDocId] = useState<string>(DEFAULT_DOC.id);
  const [hydrated, setHydrated] = useState(false);

  const [sections, setSections] = useState<ResearchSection[]>([]);
  const [sectionStats, setSectionStats] = useState<
    Record<string, { words: number; chars: number }>
  >({});
  const [activeEditor, setActiveEditor] = useState<Editor | null>(null);
  const [, setToolbarTick] = useState(0);

  const [slashOpen, setSlashOpen] = useState(false);
  const [slashMode, setSlashMode] = useState<SlashMenuMode>('root');
  const [slashPos, setSlashPos] = useState({ top: 180, left: 120 });
  const [slashFromPos, setSlashFromPos] = useState<number | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [syncState, setSyncState] = useState<
    'local' | 'syncing' | 'synced' | 'error'
  >('local');
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [highlightMenuOpen, setHighlightMenuOpen] = useState(false);
  const [localDefaultFont, setLocalDefaultFont] = useState('');
  const [localDefaultColor, setLocalDefaultColor] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_EDITOR_PREFS);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          defaultFont?: string;
          defaultTextColor?: string;
        };
        if (parsed.defaultFont) setLocalDefaultFont(parsed.defaultFont);
        if (parsed.defaultTextColor)
          setLocalDefaultColor(parsed.defaultTextColor);
      }
    } catch {}
  }, []);

  const effectiveDefaultFont = userSettings?.defaultFont || localDefaultFont;
  const effectiveDefaultColor =
    userSettings?.defaultTextColor || localDefaultColor;

  const persistEditorPreference = useCallback(
    (patch: { defaultFont?: string; defaultTextColor?: string }) => {
      if (patch.defaultFont !== undefined) {
        setLocalDefaultFont(patch.defaultFont);
      }
      if (patch.defaultTextColor !== undefined) {
        setLocalDefaultColor(patch.defaultTextColor);
      }
      try {
        const prev = JSON.parse(
          localStorage.getItem(STORAGE_EDITOR_PREFS) || '{}'
        ) as Record<string, string>;
        localStorage.setItem(
          STORAGE_EDITOR_PREFS,
          JSON.stringify({ ...prev, ...patch })
        );
      } catch {}
      onUpdateSettings?.(patch);
    },
    [onUpdateSettings]
  );

  const isLoadingDocRef = useRef(false);
  const docsRef = useRef<ResearchDocument[]>(docs);
  const activeDocIdRef = useRef<string>(activeDocId);
  activeDocIdRef.current = activeDocId;
  const sectionsRef = useRef<ResearchSection[]>(sections);
  sectionsRef.current = sections;
  const mainHtmlRef = useRef<string>(DEFAULT_DOC.contentHtml);
  const lastSplitDocIdRef = useRef<string | null>(null);

  const slashEditorRef = useRef<Editor | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fontMenuRef = useRef<HTMLDivElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const highlightMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (fontMenuRef.current && !fontMenuRef.current.contains(target)) {
        setFontMenuOpen(false);
      }
      if (colorMenuRef.current && !colorMenuRef.current.contains(target)) {
        setColorMenuOpen(false);
      }
      if (
        highlightMenuRef.current &&
        !highlightMenuRef.current.contains(target)
      ) {
        setHighlightMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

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

  const scheduleCloudSaveRef = useRef(scheduleCloudSave);
  scheduleCloudSaveRef.current = scheduleCloudSave;

  const persistCombinedDoc = useCallback(
    (nextMainHtml: string, nextSections: ResearchSection[]) => {
      mainHtmlRef.current = nextMainHtml;
      const combined = combineDocumentContent(nextMainHtml, nextSections);

      setDocs((prev) => {
        const currentId = activeDocIdRef.current;
        const now = Date.now();
        let changedDoc: ResearchDocument | null = null;
        const updated = prev.map((d) => {
          if (d.id === currentId) {
            changedDoc = { ...d, contentHtml: combined, updatedAt: now };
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
          scheduleCloudSaveRef.current(changedDoc);
        }
        return updated;
      });
    },
    []
  );

  const persistCombinedDocRef = useRef(persistCombinedDoc);
  persistCombinedDocRef.current = persistCombinedDoc;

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
          'ابدأ كتابة بحثك هنا... أو اكتب / لإدراج آية أو حديث أو تشجير علمي',
      }),
      CharacterCount,
      CitationNode,
      TashjeerNode,
    ],
    content: DEFAULT_DOC.contentHtml,
    onFocus: ({ editor: ed }) => {
      setActiveEditor(ed);
    },
    onUpdate: ({ editor: ed }) => {
      if (isLoadingDocRef.current) return;
      const html = ed.getHTML();
      persistCombinedDocRef.current(html, sectionsRef.current);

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
        slashEditorRef.current = ed;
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
          lastSplitDocIdRef.current = null;
          setDocs(cloudDocs);
          setActiveDocId(cloudDocs[0].id);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudDocs));
          } catch {}
          setSyncState('synced');
        } else {
          const localSeed = docsRef.current;
          const putRes = await fetch('/api/research', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ documents: localSeed }),
          });
          if (!putRes.ok) throw new Error('failed');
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

  // Sync main editor and sections whenever switching documents or hydrating/cloud-loading
  useEffect(() => {
    if (!editor || !hydrated) return;
    const target = docs.find((d) => d.id === activeDocId);
    if (!target) return;
    if (lastSplitDocIdRef.current === target.id) return;

    lastSplitDocIdRef.current = target.id;
    const { mainHtml, sections: parsedSections } = splitDocumentContent(
      target.contentHtml
    );
    mainHtmlRef.current = mainHtml;
    sectionsRef.current = parsedSections;
    setSections(parsedSections);
    setSectionStats({});
    setActiveEditor(editor);

    if (editor.getHTML() !== mainHtml) {
      isLoadingDocRef.current = true;
      editor.commands.setContent(mainHtml, false);
      isLoadingDocRef.current = false;
    }
  }, [activeDocId, hydrated, editor, docs]);

  const targetEditor =
    activeEditor && !activeEditor.isDestroyed ? activeEditor : editor;

  // Handle pending insertion sent from Quran/Tafsir/Hadith researcher
  useEffect(() => {
    if (!editor || !pendingInsert || !hydrated) return;
    const ed = targetEditor ?? editor;
    ed.chain().focus().insertCitation(pendingInsert).run();
    onConsumePendingInsert();
  }, [editor, targetEditor, pendingInsert, hydrated, onConsumePendingInsert]);

  const handleCreateDoc = () => {
    const newDoc: ResearchDocument = {
      id: `doc-${Date.now()}`,
      title: `بحث جديد ${toArabicDigits(docs.length + 1)}`,
      contentHtml: '<p></p>',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    lastSplitDocIdRef.current = null;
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
      lastSplitDocIdRef.current = null;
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

  // Structured sections management
  const handleAddSection = useCallback(
    (level: SectionLevel) => {
      const nextSec = createResearchSection(level);
      const nextSections = [...sectionsRef.current, nextSec];
      sectionsRef.current = nextSections;
      setSections(nextSections);
      persistCombinedDoc(mainHtmlRef.current, nextSections);
    },
    [persistCombinedDoc]
  );

  const handleAddBranchAfter = useCallback(
    (afterId: string, level: SectionLevel) => {
      const nextSec = createResearchSection(level);
      const current = sectionsRef.current;
      const idx = current.findIndex((s) => s.id === afterId);
      const nextSections = [...current];
      if (idx === -1) {
        nextSections.push(nextSec);
      } else {
        nextSections.splice(idx + 1, 0, nextSec);
      }
      sectionsRef.current = nextSections;
      setSections(nextSections);
      persistCombinedDoc(mainHtmlRef.current, nextSections);
    },
    [persistCombinedDoc]
  );

  const handleUpdateSection = useCallback(
    (id: string, patch: Partial<ResearchSection>) => {
      const nextSections = sectionsRef.current.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      );
      sectionsRef.current = nextSections;
      setSections(nextSections);
      persistCombinedDoc(mainHtmlRef.current, nextSections);
    },
    [persistCombinedDoc]
  );

  const handleDeleteSection = useCallback(
    (id: string) => {
      const nextSections = sectionsRef.current.filter((s) => s.id !== id);
      sectionsRef.current = nextSections;
      setSections(nextSections);
      setSectionStats((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (activeEditor && activeEditor !== editor) {
        setActiveEditor(editor);
      }
      persistCombinedDoc(mainHtmlRef.current, nextSections);
    },
    [persistCombinedDoc, activeEditor, editor]
  );

  const handleMoveSection = useCallback(
    (id: string, direction: 'up' | 'down') => {
      const current = sectionsRef.current;
      const idx = current.findIndex((s) => s.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= current.length) return;
      const nextSections = [...current];
      const [moved] = nextSections.splice(idx, 1);
      nextSections.splice(targetIdx, 0, moved);
      sectionsRef.current = nextSections;
      setSections(nextSections);
      persistCombinedDoc(mainHtmlRef.current, nextSections);
    },
    [persistCombinedDoc]
  );

  const handleSectionSlashTrigger = useCallback(
    (
      ed: Editor,
      fromPos: number,
      coords: { top: number; left: number }
    ) => {
      slashEditorRef.current = ed;
      setSlashFromPos(fromPos);
      setSlashMode('root');
      setSlashPos(coords);
      setSlashOpen(true);
    },
    []
  );

  const handleSectionStatsChange = useCallback(
    (id: string, stats: { words: number; chars: number }) => {
      setSectionStats((prev) => {
        const cur = prev[id];
        if (cur && cur.words === stats.words && cur.chars === stats.chars) {
          return prev;
        }
        return { ...prev, [id]: stats };
      });
    },
    []
  );

  const openToolbarSlash = useCallback(
    (mode: SlashMenuMode) => {
      const ed = targetEditor ?? editor;
      if (!ed) return;
      slashEditorRef.current = ed;
      const { from } = ed.state.selection;
      const coords = ed.view.coordsAtPos(from);
      setSlashFromPos(null);
      setSlashMode(mode);
      setSlashPos({
        top: Math.min(coords.bottom + 10, window.innerHeight - 380),
        left: coords.left,
      });
      setSlashOpen(true);
    },
    [targetEditor, editor]
  );

  const handleSlashInsert = useCallback(
    (attrs: CitationAttributes) => {
      const ed =
        slashEditorRef.current && !slashEditorRef.current.isDestroyed
          ? slashEditorRef.current
          : targetEditor ?? editor;
      if (!ed) return;
      const chain = ed.chain().focus();
      if (slashFromPos !== null) {
        chain.deleteRange({ from: slashFromPos, to: slashFromPos + 1 });
      }
      chain.insertCitation(attrs).run();
      setSlashOpen(false);
      setSlashFromPos(null);
    },
    [targetEditor, editor, slashFromPos]
  );

  const handleInsertTashjeer = useCallback(() => {
    const ed =
      slashEditorRef.current && !slashEditorRef.current.isDestroyed
        ? slashEditorRef.current
        : targetEditor ?? editor;
    if (!ed) return;
    const chain = ed.chain().focus();
    if (slashFromPos !== null) {
      chain.deleteRange({ from: slashFromPos, to: slashFromPos + 1 });
    }
    chain.insertTashjeer().run();
    setSlashOpen(false);
    setSlashFromPos(null);
  }, [targetEditor, editor, slashFromPos]);

  const handleExportDocx = async () => {
    if (!editor) return;
    setExportingDocx(true);
    try {
      const fullHtml = combineDocumentContent(
        editor.getHTML(),
        sectionsRef.current
      );
      await exportAsDocx(activeDoc.title, fullHtml);
    } finally {
      setExportingDocx(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!editor) return;
    const fullHtml = combineDocumentContent(
      editor.getHTML(),
      sectionsRef.current
    );
    exportAsMarkdown(activeDoc.title, fullHtml);
  };

  const extraWords = Object.values(sectionStats).reduce(
    (sum, s) => sum + s.words,
    0
  );
  const extraChars = Object.values(sectionStats).reduce(
    (sum, s) => sum + s.chars,
    0
  );
  const wordsCount = (editor?.storage.characterCount?.words() ?? 0) + extraWords;
  const charsCount =
    (editor?.storage.characterCount?.characters() ?? 0) + extraChars;

  return (
    <div className="grid gap-5 lg:grid-cols-[270px_1fr]">
      {/* Documents Sidebar */}
      <aside className="no-print paper-surface min-w-0 flex flex-col rounded-2xl border border-parchment-border p-4 shadow-paper transition-[top] duration-200 lg:sticky lg:top-[calc(var(--studio-header-h,64px)+12px)] lg:h-fit">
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
          اكتب الرمز{' '}
          <kbd className="rounded bg-parchment-active px-1.5 py-0.5 font-mono text-ink">
            /
          </kbd>{' '}
          داخل أي مربع كتابة لتنبثق قائمة إدراج الآيات والأحاديث والتشجير بجانب
          المؤشر.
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
      <div className="min-w-0 space-y-3">
        {/* Top Action Bar & Exports */}
        <div className="no-print paper-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-parchment-border px-3 py-2.5 shadow-paper sm:px-4">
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

            <button
              type="button"
              onClick={() => {
                slashEditorRef.current = targetEditor ?? editor;
                setSlashFromPos(null);
                handleInsertTashjeer();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:border-olive/50 hover:bg-parchment-active"
            >
              <GitBranch className="h-3.5 w-3.5 text-olive" />
              <span>إدراج تشجير (/)</span>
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

        {/* Sticky Floating Rich Text Formatting Toolbar */}
        {targetEditor &&
          (() => {
            const activeTextStyle = targetEditor.getAttributes('textStyle') as {
              fontFamily?: string | null;
              color?: string | null;
            };
            const activeFontObj = EDITOR_FONTS.find(
              (f) =>
                f.value === (activeTextStyle.fontFamily || effectiveDefaultFont)
            );
            const activeColor =
              activeTextStyle.color || effectiveDefaultColor || '';

            const activeHighlightColor =
              (targetEditor.getAttributes('highlight') as { color?: string })
                ?.color || '';

            const bump = () => setToolbarTick((t) => t + 1);

            return (
              <div
                style={{ top: 'calc(var(--studio-header-h, 56px) + 8px)' }}
                className="no-print sticky z-20 flex flex-wrap items-center gap-1 rounded-2xl border border-parchment-border bg-parchment-card/95 px-2.5 py-2 shadow-elevated backdrop-blur-md transition-[top] duration-200 sm:px-3"
              >
                {/* Font Family Selector */}
                <div ref={fontMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setFontMenuOpen((v) => !v);
                      setColorMenuOpen(false);
                      setHighlightMenuOpen(false);
                    }}
                    title="نوع الخط"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-parchment-border bg-parchment px-2.5 text-xs font-bold text-ink transition-colors hover:bg-parchment-active"
                  >
                    <Type className="h-3.5 w-3.5 text-olive" />
                    <span className="max-w-[115px] truncate">
                      {activeFontObj ? activeFontObj.label : 'نوع الخط'}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
                  </button>

                  {fontMenuOpen && (
                    <div className="paper-surface absolute right-0 z-40 mt-1.5 w-60 overflow-hidden rounded-xl border border-parchment-border p-1.5 shadow-elevated">
                      <button
                        type="button"
                        onClick={() => {
                          targetEditor.chain().focus().unsetFontFamily().run();
                          persistEditorPreference({ defaultFont: '' });
                          setFontMenuOpen(false);
                          bump();
                        }}
                        className={`mb-1 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-xs transition-colors ${
                          !activeTextStyle.fontFamily && !effectiveDefaultFont
                            ? 'bg-parchment-active font-bold text-ink'
                            : 'text-ink-muted hover:bg-parchment-deep hover:text-ink'
                        }`}
                      >
                        <span>الخط الافتراضي (Tajawal)</span>
                        <RotateCcw className="h-3 w-3" />
                      </button>
                      <div className="max-h-64 space-y-0.5 overflow-y-auto border-t border-parchment-border/70 pt-1">
                        {EDITOR_FONTS.map((f) => {
                          const isSelected =
                            (activeTextStyle.fontFamily ||
                              effectiveDefaultFont) === f.value;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                targetEditor
                                  .chain()
                                  .focus()
                                  .setFontFamily(f.value)
                                  .run();
                                persistEditorPreference({
                                  defaultFont: f.value,
                                });
                                setFontMenuOpen(false);
                                bump();
                              }}
                              style={{ fontFamily: f.value }}
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right text-sm transition-colors ${
                                isSelected
                                  ? 'bg-parchment-active font-bold text-ink'
                                  : 'text-ink hover:bg-parchment-deep'
                              }`}
                            >
                              <span>{f.label}</span>
                              <span className="text-xs text-ink-muted">
                                أبجد
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Text Color Picker */}
                <div ref={colorMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setColorMenuOpen((v) => !v);
                      setFontMenuOpen(false);
                      setHighlightMenuOpen(false);
                    }}
                    title="لون الخط"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-parchment-border bg-parchment px-2 text-xs font-bold text-ink transition-colors hover:bg-parchment-active"
                  >
                    <span className="flex flex-col items-center leading-none">
                      <span className="text-xs font-extrabold">A</span>
                      <span
                        className="mt-0.5 h-1 w-4 rounded-full"
                        style={{
                          backgroundColor: activeColor || 'rgb(var(--fg-main))',
                        }}
                      />
                    </span>
                    <ChevronDown className="h-3 w-3 text-ink-muted" />
                  </button>

                  {colorMenuOpen && (
                    <div className="paper-surface absolute right-0 z-40 mt-1.5 w-60 rounded-xl border border-parchment-border p-3 shadow-elevated">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-ink-muted">
                        <span>لون الخط</span>
                        <button
                          type="button"
                          onClick={() => {
                            targetEditor.chain().focus().unsetColor().run();
                            persistEditorPreference({ defaultTextColor: '' });
                            setColorMenuOpen(false);
                            bump();
                          }}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] hover:bg-parchment-deep hover:text-ink"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>افتراضي</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-8 gap-1.5">
                        {EDITOR_TEXT_COLORS.map((c) => {
                          const isSelected =
                            activeColor.toLowerCase() === c.value.toLowerCase();
                          return (
                            <button
                              key={c.value}
                              type="button"
                              title={c.label}
                              aria-label={c.label}
                              onClick={() => {
                                targetEditor
                                  .chain()
                                  .focus()
                                  .setColor(c.value)
                                  .run();
                                persistEditorPreference({
                                  defaultTextColor: c.value,
                                });
                                setColorMenuOpen(false);
                                bump();
                              }}
                              style={{ backgroundColor: c.value }}
                              className={`h-6 w-6 rounded-full border transition-transform ${
                                isSelected
                                  ? 'scale-110 border-gold ring-2 ring-gold/40'
                                  : 'border-parchment-border hover:scale-110'
                              }`}
                            />
                          );
                        })}
                      </div>

                      <label className="mt-2.5 flex cursor-pointer items-center justify-between rounded-lg border border-parchment-border bg-parchment px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-parchment-active">
                        <span>اختيار لون مخصص</span>
                        <input
                          type="color"
                          value={activeColor || '#2B2620'}
                          onChange={(e) => {
                            targetEditor
                              .chain()
                              .focus()
                              .setColor(e.target.value)
                              .run();
                            persistEditorPreference({
                              defaultTextColor: e.target.value,
                            });
                            bump();
                          }}
                          className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                        />
                      </label>
                    </div>
                  )}
                </div>

                <span className="mx-1 h-5 w-px bg-parchment-border" />

                <ToolbarBtn
                  active={targetEditor.isActive('heading', { level: 1 })}
                  onClick={() => {
                    targetEditor
                      .chain()
                      .focus()
                      .toggleHeading({ level: 1 })
                      .run();
                    bump();
                  }}
                  title="عنوان رئيسي"
                >
                  <Heading1 className="h-4 w-4" />
                </ToolbarBtn>
                <ToolbarBtn
                  active={targetEditor.isActive('heading', { level: 2 })}
                  onClick={() => {
                    targetEditor
                      .chain()
                      .focus()
                      .toggleHeading({ level: 2 })
                      .run();
                    bump();
                  }}
                  title="عنوان فرعي"
                >
                  <Heading2 className="h-4 w-4" />
                </ToolbarBtn>

                <span className="mx-1 h-5 w-px bg-parchment-border" />

                <ToolbarBtn
                  active={targetEditor.isActive('bold')}
                  onClick={() => {
                    targetEditor.chain().focus().toggleBold().run();
                    bump();
                  }}
                  title="عريض"
                >
                  <Bold className="h-4 w-4" />
                </ToolbarBtn>
                <ToolbarBtn
                  active={targetEditor.isActive('italic')}
                  onClick={() => {
                    targetEditor.chain().focus().toggleItalic().run();
                    bump();
                  }}
                  title="مائل"
                >
                  <Italic className="h-4 w-4" />
                </ToolbarBtn>
                <ToolbarBtn
                  active={targetEditor.isActive('underline')}
                  onClick={() => {
                    targetEditor.chain().focus().toggleUnderline().run();
                    bump();
                  }}
                  title="تسطير"
                >
                  <UnderlineIcon className="h-4 w-4" />
                </ToolbarBtn>
                {/* Pastel Highlighter Marker Picker */}
                <div ref={highlightMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setHighlightMenuOpen((v) => !v);
                      setFontMenuOpen(false);
                      setColorMenuOpen(false);
                    }}
                    title="أقلام التظليل الباستيل (تلوين خلفية الكتابة)"
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-bold transition-colors ${
                      targetEditor.isActive('highlight')
                        ? 'border-gold bg-parchment-active text-ink shadow-sm'
                        : 'border-parchment-border bg-parchment text-ink hover:bg-parchment-active'
                    }`}
                  >
                    <span className="flex flex-col items-center leading-none">
                      <Highlighter className="h-3.5 w-3.5" />
                      <span
                        className="mt-0.5 h-1 w-4 rounded-full border border-black/10"
                        style={{
                          backgroundColor: activeHighlightColor || '#FEF08A',
                        }}
                      />
                    </span>
                    <ChevronDown className="h-3 w-3 text-ink-muted" />
                  </button>

                  {highlightMenuOpen && (
                    <div className="paper-surface absolute right-0 z-40 mt-1.5 w-64 rounded-xl border border-parchment-border p-3 shadow-elevated">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-ink-muted">
                        <span>قلم تظليل الكتابة</span>
                        <button
                          type="button"
                          onClick={() => {
                            targetEditor
                              .chain()
                              .focus()
                              .unsetHighlight()
                              .run();
                            setHighlightMenuOpen(false);
                            bump();
                          }}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] hover:bg-parchment-deep hover:text-ink"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>إزالة التظليل</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {EDITOR_HIGHLIGHT_COLORS.map((h) => {
                          const isSelected =
                            activeHighlightColor.toLowerCase() ===
                            h.value.toLowerCase();
                          return (
                            <button
                              key={h.value}
                              type="button"
                              title={h.label}
                              aria-label={h.label}
                              onClick={() => {
                                targetEditor
                                  .chain()
                                  .focus()
                                  .setHighlight({ color: h.value })
                                  .run();
                                setHighlightMenuOpen(false);
                                bump();
                              }}
                              style={{ backgroundColor: h.value }}
                              className={`flex h-7 items-center justify-center rounded-lg border text-[10px] font-bold text-[#181D26] shadow-sm transition-transform ${
                                isSelected
                                  ? 'scale-105 border-ink ring-2 ring-gold/50'
                                  : 'border-black/10 hover:scale-105'
                              }`}
                            >
                              أبجد
                            </button>
                          );
                        })}
                      </div>

                      <label className="mt-2.5 flex cursor-pointer items-center justify-between rounded-lg border border-parchment-border bg-parchment px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-parchment-active">
                        <span>لون تظليل مخصص</span>
                        <input
                          type="color"
                          value={activeHighlightColor || '#FEF08A'}
                          onChange={(e) => {
                            targetEditor
                              .chain()
                              .focus()
                              .setHighlight({ color: e.target.value })
                              .run();
                            bump();
                          }}
                          className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                        />
                      </label>
                    </div>
                  )}
                </div>

                <span className="mx-1 h-5 w-px bg-parchment-border" />

                <ToolbarBtn
                  active={targetEditor.isActive('bulletList')}
                  onClick={() => {
                    targetEditor.chain().focus().toggleBulletList().run();
                    bump();
                  }}
                  title="قائمة نقطية"
                >
                  <List className="h-4 w-4" />
                </ToolbarBtn>
                <ToolbarBtn
                  active={targetEditor.isActive('orderedList')}
                  onClick={() => {
                    targetEditor.chain().focus().toggleOrderedList().run();
                    bump();
                  }}
                  title="قائمة مرقمة"
                >
                  <ListOrdered className="h-4 w-4" />
                </ToolbarBtn>
                <ToolbarBtn
                  active={targetEditor.isActive('blockquote')}
                  onClick={() => {
                    targetEditor.chain().focus().toggleBlockquote().run();
                    bump();
                  }}
                  title="اقتباس"
                >
                  <Quote className="h-4 w-4" />
                </ToolbarBtn>

                <span className="mx-1 h-5 w-px bg-parchment-border" />

                <ToolbarBtn
                  active={false}
                  disabled={!targetEditor.can().undo()}
                  onClick={() => {
                    targetEditor.chain().focus().undo().run();
                    bump();
                  }}
                  title="تراجع"
                >
                  <Undo2 className="h-4 w-4" />
                </ToolbarBtn>
                <ToolbarBtn
                  active={false}
                  disabled={!targetEditor.can().redo()}
                  onClick={() => {
                    targetEditor.chain().focus().redo().run();
                    bump();
                  }}
                  title="إعادة"
                >
                  <Redo2 className="h-4 w-4" />
                </ToolbarBtn>

                <span className="mx-1 h-5 w-px bg-parchment-border" />

                {/* Compact Quick-Insert Pills inside Floating Toolbar */}
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openToolbarSlash('quran')}
                    title="إدراج آية قرآنية"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-gold/35 bg-gold-soft px-2 text-[11px] font-bold text-ink transition-colors hover:bg-parchment-active"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-gold" />
                    <span>آية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openToolbarSlash('hadith')}
                    title="إدراج حديث نبوي"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-olive/35 bg-olive-soft px-2 text-[11px] font-bold text-olive-dark transition-colors hover:bg-parchment-active"
                  >
                    <ScrollText className="h-3.5 w-3.5 text-olive" />
                    <span>حديث</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      slashEditorRef.current = targetEditor;
                      setSlashFromPos(null);
                      handleInsertTashjeer();
                    }}
                    title="إدراج تشجير علمي"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-parchment-border bg-parchment px-2 text-[11px] font-bold text-ink transition-colors hover:border-olive/50 hover:bg-parchment-active"
                  >
                    <GitBranch className="h-3.5 w-3.5 text-olive" />
                    <span>تشجير</span>
                  </button>
                </div>
              </div>
            );
          })()}

        {/* Main Document Paper Sheet */}
        <div
          style={{
            fontFamily: effectiveDefaultFont || undefined,
            color: effectiveDefaultColor || undefined,
          }}
          className="print-only-area paper-surface rounded-2xl border border-parchment-border p-4 shadow-paper sm:p-8"
        >
          <input
            type="text"
            value={activeDoc.title}
            onChange={(e) => handleRenameTitle(e.target.value)}
            placeholder="عنوان البحث..."
            className="mb-5 w-full border-b border-parchment-border bg-transparent pb-3 text-xl font-bold text-ink placeholder:text-ink-subtle focus:border-gold focus:outline-none sm:text-3xl"
          />

          <EditorContent editor={editor} />
        </div>

        {/* Structured Sub-Boxes (Main Sections & Indented Branches) */}
        {sections.length > 0 && (
          <div className="space-y-3.5">
            {sections.map((sec, idx) => (
              <ResearchSectionBox
                key={sec.id}
                section={sec}
                index={idx}
                totalCount={sections.length}
                defaultFont={effectiveDefaultFont}
                defaultColor={effectiveDefaultColor}
                onUpdate={handleUpdateSection}
                onDelete={handleDeleteSection}
                onMove={handleMoveSection}
                onAddBranchAfter={handleAddBranchAfter}
                onFocusEditor={setActiveEditor}
                onSlashTrigger={handleSectionSlashTrigger}
                onStatsChange={handleSectionStatsChange}
              />
            ))}
          </div>
        )}

        {/* Add Structured Writing Box Bar */}
        <div className="no-print paper-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-parchment-border px-4 py-3">
          <span className="text-xs font-bold text-ink-muted">
            هيكلة البحث وإضافة مربعات كتابة أسفل المربع الرئيسي:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleAddSection(0)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-olive px-3 py-1.5 text-xs font-bold text-[#FAF7F0] shadow-sm transition-colors hover:bg-olive-dark"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>قسم رئيسي (أصل)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const last = sections[sections.length - 1];
                const branchLevel: SectionLevel =
                  last && last.level >= 1 ? 2 : 1;
                handleAddSection(branchLevel);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gold/45 bg-gold-soft px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-parchment-active"
            >
              <CornerDownLeft className="h-3.5 w-3.5 text-gold" />
              <span>فرع مما قبله</span>
            </button>
          </div>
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
                {syncState === 'error' && (
                  <button
                    type="button"
                    onClick={() => scheduleCloudSave(activeDoc)}
                    className="rounded-md border border-parchment-border bg-parchment-card px-2 py-0.5 text-[11px] font-bold text-ink hover:bg-parchment-active"
                  >
                    إعادة المحاولة
                  </button>
                )}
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
        onInsertTashjeer={handleInsertTashjeer}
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
