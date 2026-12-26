import React, { useEffect, useState } from 'react';
import { Database, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { api, type AdminStatusResponse } from '../api/client';
import { useStore } from '../context/StoreContext';
import { BrandEmblem } from './BrandEmblem';

interface AdminAuthGateProps {
  children: (props: { adminEmail: string; onLogout: () => Promise<void> }) => React.ReactNode;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({ children }) => {
  const { loadAdminBootstrap, lang, setLang, toggleLang } = useStore();
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState('info@challouf.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Arabic-first default on direct /admin visits unless user explicitly chose a language
  useEffect(() => {
    try {
      if (!sessionStorage.getItem('peyrano_lang_explicit') && lang !== 'ar') {
        setLang('ar');
        sessionStorage.removeItem('peyrano_lang_explicit');
      }
    } catch {
      // ignore
    }
  }, []);

  const isAr = lang === 'ar';

  const checkStatus = async () => {
    setChecking(true);
    try {
      const s = await api.fetchAdminStatus();
      setStatus(s);
      if (s.email) setEmail(s.email);
      if (s.authenticated) {
        await loadAdminBootstrap();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach server');
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    checkStatus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!status) return;

    if (!status.configured) {
      if (password.length < 8) {
        setError(
          isAr
            ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.'
            : 'Password must be at least 8 characters.',
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (!status.configured) {
        await api.adminSetup(email, password);
      } else {
        await api.adminLogin(email, password);
      }
      setPassword('');
      setConfirmPassword('');
      await checkStatus();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'بيانات الدخول غير صحيحة'
            : 'Invalid credentials',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await api.adminLogout();
    await checkStatus();
  };

  if (checking) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          <p className="text-xs font-semibold text-[var(--ink-muted)]">
            {isAr ? 'جاري التحقق من جلسة الإدارة...' : 'Verifying secure admin session...'}
          </p>
        </div>
      </div>
    );
  }

  if (status?.authenticated) {
    return <>{children({ adminEmail: status.email, onLogout: handleLogout })}</>;
  }

  const isFirstSetup = status && !status.configured;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      style={{ fontFamily: isAr ? "'Cairo', sans-serif" : "'Plus Jakarta Sans', sans-serif" }}
      className="min-h-[75vh] flex items-center justify-center px-4 py-12"
    >
      <div className="w-full max-w-md atelier-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandEmblem size={38} />
            <div>
              <p className="text-sm font-bold text-[var(--ink-primary)]">
                {isAr ? 'إدارة مصنع بيرانو' : 'Peyrano Admin Portal'}
              </p>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                <Database className="w-3 h-3" />
                Cloudflare D1 Production
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLang}
            className="px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--bg-soft)] text-[var(--ink-secondary)] cursor-pointer"
          >
            {isAr ? 'EN' : 'عربي'}
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold">
            {isFirstSetup ? <KeyRound className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>
              {isFirstSetup
                ? isAr
                  ? 'إعداد أولي آمن لمرة واحدة'
                  : 'One-Time Initial Setup'
                : isAr
                  ? 'منطقة محمية للموظفين فقط'
                  : 'Protected Staff Area'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
            {isFirstSetup
              ? isAr
                ? 'إنشاء كلمة مرور لوحة الإدارة'
                : 'Create Your Admin Password'
              : isAr
                ? 'تسجيل الدخول إلى الإدارة'
                : 'Sign In to Admin CMS'}
          </h1>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            {isFirstSetup
              ? isAr
                ? 'أدخل بريدك الإلكتروني وكلمة مرور قوية (8 أحرف على الأقل). سيتم تشفيرها وحفظها مباشرة في قاعدة بيانات Cloudflare D1.'
                : 'Set your admin email and a strong password (8+ chars). It will be PBKDF2-hashed and stored securely in Cloudflare D1.'
              : isAr
                ? 'أدخل بيانات المدير لإدارة الطلبات، تحويلات ويش موني، والكتالوج.'
                : 'Sign in to manage live D1 orders, Whish Money transfers, catalog items, and themes.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[var(--ink-secondary)]">
              {isAr ? 'البريد الإلكتروني' : 'Admin Email'}
            </label>
            <input
              required
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-[var(--ink-secondary)]">
              {isAr ? 'كلمة المرور' : 'Password'}
            </label>
            <input
              required
              type="password"
              dir="ltr"
              minLength={isFirstSetup ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isFirstSetup ? 'Min 8 characters...' : '••••••••'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {isFirstSetup && (
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--ink-secondary)]">
                {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
              </label>
              <input
                required
                type="password"
                dir="ltr"
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#241610] hover:bg-[var(--accent)] text-[#FAF6F0] text-sm font-bold flex items-center justify-center gap-2 transition shadow-md cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {submitting
                ? isAr
                  ? 'جاري التحقق...'
                  : 'Please wait...'
                : isFirstSetup
                  ? isAr
                    ? 'حفظ والدخول إلى الإدارة'
                    : 'Complete Setup & Sign In'
                  : isAr
                    ? 'تسجيل الدخول'
                    : 'Sign In'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
