'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Cloud,
  FileText,
  GraduationCap,
  Loader2,
  LogOut,
  Mail,
  Save,
  User,
  X,
} from 'lucide-react';
import { toArabicDigits } from '@/lib/arabic';
import type { UserProfile } from '@/types';

interface AccountModalProps {
  open: boolean;
  user: UserProfile | null;
  docsCount: number;
  bookmarksCount: number;
  onClose: () => void;
  onUpdateUser: (user: UserProfile) => void;
  onLogout: () => Promise<void>;
}

export function AccountModal({
  open,
  user,
  docsCount,
  bookmarksCount,
  onClose,
  onUpdateUser,
  onLogout,
}: AccountModalProps) {
  const [fullName, setFullName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open && user) {
      setFullName(user.fullName);
      setSpecialty(user.specialty);
      setError(null);
      setSavedNotice(false);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !user) return null;

  const initials = user.fullName.trim().slice(0, 1) || 'ب';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, specialty }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'تعذر حفظ التعديلات.');
      }
      if (json?.user) {
        onUpdateUser(json.user as UserProfile);
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الحفظ.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
      onClose();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/55 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="paper-surface relative my-auto w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl border border-gold/40 shadow-elevated sm:rounded-3xl">
        {/* Top Scholarly Banner */}
        <div className="relative bg-gradient-to-l from-[#2B2620] via-[#3A3724] to-[#4F4E2F] px-5 py-4 pl-12 text-parchment-card sm:px-6 sm:py-5">
          <button
            type="button"
            onClick={onClose}
            className="absolute left-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-parchment-card hover:bg-white/20"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-[#E6C775]/60 bg-gold/25 text-xl font-bold text-[#FAF7F0] shadow-sm">
              {initials}
            </div>
            <div className="min-w-0">
              <h2 id="account-modal-title" className="truncate text-lg font-bold">
                {user.fullName}
              </h2>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-parchment-deep/90">
                <Mail className="h-3.5 w-3.5 text-[#E6C775]" />
                <span dir="ltr" className="truncate">
                  {user.email}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-200">
            <Cloud className="h-3.5 w-3.5" />
            <span>متصل بقاعدة بيانات Supabase — المزامنة السحابية مفعّلة</span>
          </div>
        </div>

        {/* Account Stats */}
        <div className="grid grid-cols-2 gap-3 border-b border-parchment-border bg-parchment-deep/50 px-6 py-3.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2">
            <FileText className="h-4 w-4 text-olive" />
            <div>
              <div className="text-[11px] text-ink-muted">الأبحاث المحفوظة</div>
              <div className="text-sm font-bold text-ink">
                {toArabicDigits(docsCount)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2">
            <Bookmark className="h-4 w-4 text-gold" />
            <div>
              <div className="text-[11px] text-ink-muted">الأحاديث المفضلة</div>
              <div className="text-sm font-bold text-ink">
                {toArabicDigits(bookmarksCount)}
              </div>
            </div>
          </div>
        </div>

        {/* Edit Profile Form */}
        <form onSubmit={handleSaveProfile} className="space-y-4 p-6">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>تم حفظ معلومات الحساب في السحابة بنجاح.</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              الاسم الكامل
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
              <User className="h-4 w-4 shrink-0 text-gold" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-transparent text-sm text-ink focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              التخصص أو الصفة العلمية
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
              <GraduationCap className="h-4 w-4 shrink-0 text-olive" />
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="مثال: باحث في الدراسات القرآنية والحديثية"
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-50"
            >
              {loggingOut ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              <span>تسجيل الخروج</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-olive px-5 py-2.5 text-xs font-bold text-parchment-card shadow-sm transition-colors hover:bg-olive-dark disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>حفظ التعديلات</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
