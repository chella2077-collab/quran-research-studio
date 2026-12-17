'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpenText,
  CheckCircle2,
  Cloud,
  LogIn,
  PenLine,
  ScrollText,
  Sparkles,
} from 'lucide-react';
import { QuranSearchPanel } from '@/components/quran/QuranSearchPanel';
import { TafsirGrid } from '@/components/quran/TafsirGrid';
import { TafsirViewer } from '@/components/quran/TafsirViewer';
import { HadithSearchPanel } from '@/components/hadith/HadithSearchPanel';
import { ResearchEditor } from '@/components/editor/ResearchEditor';
import { AuthModal } from '@/components/auth/AuthModal';
import { AccountModal } from '@/components/auth/AccountModal';
import type { CitationAttributes } from '@/components/editor/CitationNode';
import { toArabicDigits } from '@/lib/arabic';
import { findTafsirById } from '@/lib/api/tafsirCatalog';
import type {
  HadithSearchResult,
  QuranAyahMatch,
  SiteTheme,
  SurahMeta,
  TafsirBook,
  UserProfile,
  UserSettings,
} from '@/types';

interface StudioShellProps {
  surahs: SurahMeta[];
  initialAyah: QuranAyahMatch;
}

export function StudioShell({ surahs, initialAyah }: StudioShellProps) {
  const [activeTab, setActiveTab] = useState<'researcher' | 'hadith' | 'editor'>(
    'researcher'
  );
  const [selectedAyah, setSelectedAyah] = useState<QuranAyahMatch>(initialAyah);
  const [loadingAyah, setLoadingAyah] = useState(false);

  const [selectedTafsir, setSelectedTafsir] = useState<TafsirBook>(
    () => findTafsirById('ibn-kathir')!
  );

  const [pendingInsert, setPendingInsert] =
    useState<CitationAttributes | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [docsCount, setDocsCount] = useState(1);
  const [bookmarksCount, setBookmarksCount] = useState(0);

  const [userSettings, setUserSettings] = useState<UserSettings>({
    siteTheme: 'parchment',
    defaultFont: '',
    defaultTextColor: '',
  });
  const siteTheme = userSettings.siteTheme;

  const THEME_OPTIONS: {
    id: SiteTheme;
    label: string;
    swatch: string;
    ring: string;
  }[] = [
    { id: 'white', label: 'بيضاء', swatch: '#FFFFFF', ring: '#CBD5E1' },
    { id: 'cool-blue', label: 'زرقاء باردة', swatch: '#DCEAF7', ring: '#7AA7D1' },
    { id: 'cool-green', label: 'خضراء باردة', swatch: '#DDF0E7', ring: '#6AB095' },
    { id: 'night', label: 'ليلية', swatch: '#141923', ring: '#64748B' },
    { id: 'parchment', label: 'ورقي', swatch: '#F3EFE6', ring: '#C7B898' },
  ];

  useEffect(() => {
    const current = document.documentElement.dataset.theme as SiteTheme | undefined;
    if (
      current === 'parchment' ||
      current === 'white' ||
      current === 'cool-blue' ||
      current === 'cool-green' ||
      current === 'night'
    ) {
      setUserSettings((prev) => ({ ...prev, siteTheme: current }));
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.settings) return;
        if (json.exists === false) {
          let localTheme: SiteTheme = 'parchment';
          let localFont = '';
          let localColor = '';
          try {
            const t = localStorage.getItem('qrs-site-theme') as SiteTheme | null;
            if (
              t === 'parchment' ||
              t === 'white' ||
              t === 'cool-blue' ||
              t === 'cool-green' ||
              t === 'night'
            ) {
              localTheme = t;
            }
            const rawPrefs = localStorage.getItem('qrs-editor-prefs-v1');
            if (rawPrefs) {
              const p = JSON.parse(rawPrefs) as {
                defaultFont?: string;
                defaultTextColor?: string;
              };
              if (p.defaultFont) localFont = p.defaultFont;
              if (p.defaultTextColor) localColor = p.defaultTextColor;
            }
          } catch {}
          fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              siteTheme: localTheme,
              defaultFont: localFont,
              defaultTextColor: localColor,
            }),
          }).catch(() => {});
          return;
        }
        const loaded = json.settings as UserSettings;
        setUserSettings((prev) => ({
          ...prev,
          ...loaded,
        }));
        if (loaded.siteTheme) {
          document.documentElement.dataset.theme = loaded.siteTheme;
          try {
            localStorage.setItem('qrs-site-theme', loaded.siteTheme);
          } catch {}
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setUserSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.siteTheme) {
          document.documentElement.dataset.theme = patch.siteTheme;
          try {
            localStorage.setItem('qrs-site-theme', patch.siteTheme);
          } catch {}
        }
        return next;
      });

      if (user) {
        fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        }).catch(() => {});
      }
    },
    [user]
  );

  const handleChangeTheme = useCallback(
    (nextTheme: SiteTheme) => {
      handleUpdateSettings({ siteTheme: nextTheme });
    },
    [handleUpdateSettings]
  );

  const viewerRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const syncScroll = () => {
      const y = window.scrollY;
      setIsScrolled((prev) => {
        if (!prev && y > 64) return true;
        if (prev && y < 20) return false;
        return prev;
      });
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    return () => window.removeEventListener('scroll', syncScroll);
  }, []);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const updateHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--studio-header-h', `${h}px`);
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) {
          setUser((json?.user as UserProfile) ?? null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthSuccess = useCallback(
    (signedInUser: UserProfile) => {
      setUser(signedInUser);
      showToast(`أهلاً بك، ${signedInUser.fullName} — تم تفعيل المزامنة السحابية`);
    },
    [showToast]
  );

  const handleLogout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    showToast('تم تسجيل الخروج بنجاح');
  }, [showToast]);

  const handleSelectAyah = useCallback(async (surah: number, ayah: number) => {
    setLoadingAyah(true);
    try {
      const res = await fetch(`/api/quran/ayah?surah=${surah}&ayah=${ayah}`);
      const json = await res.json();
      if (res.ok && json?.ayahs?.[0]) {
        setSelectedAyah(json.ayahs[0] as QuranAyahMatch);
      }
    } catch {
      // keep previous ayah if network fails
    } finally {
      setLoadingAyah(false);
    }
  }, []);

  const handleSelectTafsir = useCallback((book: TafsirBook) => {
    setSelectedTafsir(book);
    setTimeout(() => {
      viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  }, []);

  const handleSendAyahToEditor = useCallback(
    (ayah: QuranAyahMatch) => {
      setPendingInsert({
        kind: 'quran',
        style: 'uthmani',
        text: ayah.uthmaniText,
        surahName: ayah.surahName,
        ayahRange: toArabicDigits(ayah.ayahNumber),
        rawi: '',
        source: '',
        grade: '',
      });
      setActiveTab('editor');
      showToast('تم إرسال الآية بالرسم العثماني إلى محرر الأبحاث');
    },
    [showToast]
  );

  const handleInsertTafsirExcerpt = useCallback(
    (excerpt: string, sourceLabel: string) => {
      setPendingInsert({
        kind: 'hadith',
        style: 'academic',
        text: excerpt,
        surahName: '',
        ayahRange: '',
        rawi: 'نص التفسير',
        source: sourceLabel,
        grade: 'مقتبس من مصدر التفسير',
      });
      setActiveTab('editor');
      showToast('تم إدراج التفسير في محرر الأبحاث');
    },
    [showToast]
  );

  const handleSendHadithToEditor = useCallback(
    (hadith: HadithSearchResult) => {
      setPendingInsert({
        kind: 'hadith',
        style: 'hadith',
        text: hadith.text,
        surahName: '',
        ayahRange: '',
        rawi: hadith.rawi,
        source: `${hadith.source} (${hadith.numberOrRef})`,
        grade: hadith.grade,
      });
      setActiveTab('editor');
      showToast('تم إرسال الحديث الموثّق إلى محرر الأبحاث');
    },
    [showToast]
  );

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navigation Bar */}
      <header
        ref={headerRef}
        className={`no-print sticky top-0 z-30 border-b border-parchment-border bg-parchment/95 backdrop-blur-md transition-all duration-200 ${
          isScrolled ? 'shadow-sm' : ''
        }`}
      >
        <div
          className={`mx-auto flex max-w-6xl flex-wrap items-center justify-between px-4 transition-all duration-200 sm:px-6 ${
            isScrolled ? 'gap-2 py-1.5' : 'gap-3 py-3'
          }`}
        >
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <span
              className={`flex shrink-0 items-center justify-center rounded-xl border border-gold/40 bg-parchment-card text-gold shadow-sm transition-all duration-200 ${
                isScrolled ? 'h-7 w-7 rounded-lg' : 'h-10 w-10'
              }`}
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 32 32"
                className={`transition-all duration-200 ${
                  isScrolled ? 'h-4 w-4' : 'h-5 w-5'
                }`}
                fill="none"
              >
                <path
                  d="M16 4L26 14L16 24L6 14Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                />
                <path
                  d="M16 9L26 19L16 29L6 19Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  opacity="0.6"
                />
              </svg>
            </span>
            <div>
              <h1
                className={`font-bold leading-tight text-ink transition-all duration-200 ${
                  isScrolled ? 'text-xs sm:text-sm' : 'text-base sm:text-lg'
                }`}
              >
                استوديو الباحث القرآني والحديثي
              </h1>
              {!isScrolled && (
                <p className="text-[11px] text-ink-muted">
                  القرآن الكريم · التفاسير · الباحث الحديثي · محرر الأبحاث
                </p>
              )}
            </div>
          </div>

          {/* Primary Tab Switcher */}
          <nav
            aria-label="الأقسام الرئيسية"
            className="flex w-full flex-wrap items-center gap-1 rounded-2xl border border-parchment-border bg-parchment-deep p-1 sm:w-auto sm:flex-nowrap"
          >
            <button
              type="button"
              onClick={() => setActiveTab('researcher')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl font-bold transition-all sm:flex-initial ${
                isScrolled ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
              } ${
                activeTab === 'researcher'
                  ? 'bg-parchment-card text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <BookOpenText
                className={`text-gold ${isScrolled ? 'h-3.5 w-3.5' : 'h-4 w-4'}`}
              />
              <span>الباحث القرآني</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('hadith')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl font-bold transition-all sm:flex-initial ${
                isScrolled ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
              } ${
                activeTab === 'hadith'
                  ? 'bg-parchment-card text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <ScrollText
                className={`text-olive ${isScrolled ? 'h-3.5 w-3.5' : 'h-4 w-4'}`}
              />
              <span>الباحث الحديثي</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl font-bold transition-all sm:flex-initial ${
                isScrolled ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
              } ${
                activeTab === 'editor'
                  ? 'bg-parchment-card text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <PenLine
                className={`text-olive ${isScrolled ? 'h-3.5 w-3.5' : 'h-4 w-4'}`}
              />
              <span>محرر الأبحاث</span>
            </button>
          </nav>

          {/* Theme & Account Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Site Background Theme Selector */}
            <div
              role="group"
              aria-label="لون خلفية الموقع"
              className={`flex items-center gap-1 rounded-xl border border-parchment-border bg-parchment-deep ${
                isScrolled ? 'p-0.5' : 'p-1'
              }`}
            >
              {THEME_OPTIONS.map((opt) => {
                const active = siteTheme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeTheme(opt.id)}
                    title={`خلفية ${opt.label}`}
                    aria-label={`خلفية ${opt.label}`}
                    aria-pressed={active}
                    className={`flex items-center gap-1 rounded-lg text-[11px] font-bold transition-all ${
                      isScrolled ? 'px-1.5 py-0.5' : 'px-2 py-1'
                    } ${
                      active
                        ? 'bg-parchment-card text-ink shadow-sm ring-1 ring-gold/50'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border"
                      style={{
                        backgroundColor: opt.swatch,
                        borderColor: opt.ring,
                      }}
                    />
                    {!isScrolled && (
                      <span className="hidden xl:inline">{opt.label}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {!authChecked ? (
              <div className="h-8 w-24 animate-pulse rounded-xl bg-parchment-deep" />
            ) : user ? (
              <button
                type="button"
                onClick={() => setAccountModalOpen(true)}
                className={`inline-flex items-center gap-2 rounded-2xl border border-gold/45 bg-parchment-card px-2.5 text-right shadow-sm transition-all hover:border-gold hover:bg-gold-soft/50 ${
                  isScrolled ? 'py-1' : 'py-1.5'
                }`}
                title="إدارة الحساب والأبحاث السحابية"
              >
                <span
                  className={`flex items-center justify-center rounded-xl bg-gradient-to-br from-[#4F4E2F] to-[#8C7032] text-xs font-bold text-[#FAF7F0] ${
                    isScrolled ? 'h-6 w-6' : 'h-7 w-7'
                  }`}
                >
                  {user.fullName.trim().slice(0, 1) || 'ب'}
                </span>
                <span className="hidden max-w-[130px] truncate text-xs font-bold text-ink sm:inline">
                  {user.fullName}
                </span>
                <Cloud className="h-3.5 w-3.5 text-olive" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment-card px-3 text-xs font-bold text-ink transition-colors hover:bg-parchment-active ${
                    isScrolled ? 'py-1.5' : 'py-2'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5 text-olive" />
                  <span>دخول</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalMode('register');
                    setAuthModalOpen(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-l from-[#4F4E2F] to-[#8C7032] px-3.5 text-xs font-bold text-[#FAF7F0] shadow-sm transition-opacity hover:opacity-95 ${
                    isScrolled ? 'py-1.5' : 'py-2'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#E6C775]" />
                  <span>حساب جديد</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-3 py-4 sm:px-6 sm:py-8">
        {/* Section 1: Quran Researcher & Tafsir Grid */}
        <div className={activeTab === 'researcher' ? 'block min-w-0 space-y-6' : 'hidden'}>
          <QuranSearchPanel
            surahs={surahs}
            selectedAyah={selectedAyah}
            onSelectAyah={handleSelectAyah}
            onSendToEditor={handleSendAyahToEditor}
            loadingAyah={loadingAyah}
          />

          <div ref={viewerRef}>
            <TafsirViewer
              selectedAyah={selectedAyah}
              selectedBook={selectedTafsir}
              onSelectBook={handleSelectTafsir}
              onInsertTafsirExcerpt={handleInsertTafsirExcerpt}
            />
          </div>

          <TafsirGrid
            selectedTafsirId={selectedTafsir.id}
            onSelectTafsir={handleSelectTafsir}
          />
        </div>

        {/* Section 2: Hadith Researcher */}
        <div className={activeTab === 'hadith' ? 'block min-w-0' : 'hidden'}>
          <HadithSearchPanel
            onSendToEditor={handleSendHadithToEditor}
            user={user}
            onBookmarksCountChange={setBookmarksCount}
          />
        </div>

        {/* Section 3: Smart Research Editor */}
        <div className={activeTab === 'editor' ? 'block min-w-0' : 'hidden'}>
          <ResearchEditor
            pendingInsert={pendingInsert}
            onConsumePendingInsert={() => setPendingInsert(null)}
            user={user}
            onRequestAuth={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onDocsCountChange={setDocsCount}
            userSettings={userSettings}
            onUpdateSettings={handleUpdateSettings}
          />
        </div>
      </main>

      {/* Minimal Scholarly Footer */}
      <footer className="no-print border-t border-parchment-border bg-parchment-deep/60 py-4">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-ink-muted sm:flex-row sm:px-6">
          <span>
            جميع نصوص القرآن الكريم والأحاديث تُجلب من مصادرها الرقمية الموثّقة
            دون أي توليد آلي.
          </span>
          <span>AlQuran.cloud · Tafsir API · Hadith API</span>
        </div>
      </footer>

      {/* Auth & Account Modals */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      <AccountModal
        open={accountModalOpen}
        user={user}
        docsCount={docsCount}
        bookmarksCount={bookmarksCount}
        onClose={() => setAccountModalOpen(false)}
        onUpdateUser={(updated) => {
          setUser(updated);
          showToast('تم تحديث معلومات الحساب');
        }}
        onLogout={handleLogout}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-parchment-border bg-ink px-4 py-2 text-xs font-medium text-parchment-card shadow-elevated">
          <CheckCircle2 className="h-3.5 w-3.5 text-gold" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
