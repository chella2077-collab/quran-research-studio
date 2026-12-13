'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Cloud,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { UserProfile } from '@/types';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint =
        mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { fullName, specialty, email, password }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json?.error || 'تعذر إتمام العملية حالياً.');
      }

      if (json?.user) {
        onSuccess(json.user as UserProfile);
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالخادم.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/55 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="paper-surface relative my-auto grid w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-gold/40 shadow-elevated sm:rounded-3xl md:max-h-none md:grid-cols-[285px_1fr] md:overflow-hidden">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute left-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-parchment-border bg-parchment-card/95 text-ink-muted transition-colors hover:bg-parchment-active hover:text-ink sm:left-4 sm:top-4 sm:h-9 sm:w-9"
          aria-label="إغلاق"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Decorative Scholarly Panel */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#2B2620] via-[#3A3724] to-[#4F4E2F] p-4 pl-12 text-parchment-card sm:p-6 md:pl-6">
          {/* Subtle Gold Geometric Ornament */}
          <svg
            viewBox="0 0 200 200"
            className="pointer-events-none absolute -bottom-10 -left-10 h-56 w-56 text-gold/15"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="100" cy="100" r="82" stroke="currentColor" strokeWidth="1.2" />
            <path
              d="M100 12L120 60L172 48L152 96L188 132L140 144L144 192L100 162L56 192L60 144L12 132L48 96L28 48L80 60Z"
              stroke="currentColor"
              strokeWidth="1.1"
            />
          </svg>

          <div className="relative space-y-2.5 sm:space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/15 px-3 py-1 text-[11px] font-bold text-[#E6C775]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>حساب الباحث العلمي</span>
            </div>

            <div>
              <h2
                id="auth-modal-title"
                className="text-base font-bold leading-snug text-[#FAF7F0] sm:text-xl"
              >
                احفظ أبحاثك ومصادرك بأمان سحابي دائم
              </h2>
              <p className="mt-1.5 font-quran text-xs leading-loose text-[#E6C775]/95 sm:mt-2 sm:text-sm">
                ﴿ يَرْفَعِ ٱللَّهُ ٱلَّذِينَ ءَامَنُوا۟ مِنكُمْ وَٱلَّذِينَ أُوتُوا۟ ٱلْعِلْمَ دَرَجَٰتٍ ﴾
              </p>
            </div>
          </div>

          <ul className="relative mt-6 hidden space-y-3 border-t border-white/15 pt-5 text-xs text-parchment-deep/95 md:block">
            <li className="flex items-start gap-2.5">
              <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-[#E6C775]" />
              <span>مزامنة تلقائية لجميع مسوداتك وأبحاثك عبر Supabase.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#E6C775]" />
              <span>حفظ قائمة الأحاديث المفضلة والرجوع إليها من أي جهاز.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#E6C775]" />
              <span>حفظ بيانات حسابك وتخصصك العلمي بخصوصية تامة.</span>
            </li>
          </ul>
        </div>

        {/* Form Panel */}
        <div className="p-4 pb-6 sm:p-8">
          {/* Segmented Mode Tabs */}
          <div className="mb-6 flex items-center gap-1 rounded-2xl border border-parchment-border bg-parchment-deep p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 text-xs font-bold transition-all sm:text-sm ${
                mode === 'login'
                  ? 'bg-parchment-card text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 text-xs font-bold transition-all sm:text-sm ${
                mode === 'register'
                  ? 'bg-parchment-card text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              إنشاء حساب جديد
            </button>
          </div>

          <div className="mb-5">
            <h3 className="text-lg font-bold text-ink">
              {mode === 'login'
                ? 'مرحباً بعودتك إلى الاستوديو'
                : 'أنشئ حسابك البحثي المجاني'}
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              {mode === 'login'
                ? 'سجّل الدخول لاسترجاع أبحاثك ومحفوظاتك السحابية فوراً.'
                : 'أدخل بياناتك ليتم حفظ أبحاثك ومعلوماتك على السحابة بشكل دائم.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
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
                      placeholder="مثال: د. عبد الله بن محمد"
                      className="w-full bg-transparent text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-ink">
                    التخصص أو الصفة العلمية{' '}
                    <span className="font-normal text-ink-muted">(اختياري)</span>
                  </label>
                  <div className="flex items-center gap-2 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
                    <GraduationCap className="h-4 w-4 shrink-0 text-olive" />
                    <input
                      type="text"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      placeholder="مثال: باحث في التفسير والحديث الشريف"
                      className="w-full bg-transparent text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                البريد الإلكتروني
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
                <Mail className="h-4 w-4 shrink-0 text-gold" />
                <input
                  type="email"
                  required
                  dir="ltr"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-transparent text-left text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-ink">
                كلمة المرور
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-parchment-border bg-parchment-card px-3 py-2 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
                <Lock className="h-4 w-4 shrink-0 text-olive" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  dir="ltr"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-transparent text-left text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-ink-muted hover:text-ink"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#4F4E2F] via-[#6B6A42] to-[#8C7032] px-5 py-3 text-sm font-bold text-parchment-card shadow-paper transition-all hover:opacity-95 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {mode === 'login'
                  ? 'دخول إلى الحساب'
                  : 'إنشاء الحساب وحفظ الأبحاث'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
