'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  authenticateByCredentials,
  saveStoredAuth,
  syncServerSessionCookie,
} from '@/lib/auth-session';

export default function LoginPage() {
  const router = useRouter();
  const errorBannerRef = useRef<HTMLDivElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [emailInvalid, setEmailInvalid] = useState(false);
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setAuthError(null);
      setSubmitting(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleFieldInvalid = (field: 'email' | 'password') => {
    if (field === 'email') setEmailInvalid(true);
    if (field === 'password') setPasswordInvalid(true);
  };

  const handleFieldBlur = (field: 'email' | 'password', input: HTMLInputElement) => {
    if (!input.value && !input.matches(':user-invalid')) return;
    const invalid = !input.validity.valid;
    if (field === 'email') setEmailInvalid(invalid);
    if (field === 'password') setPasswordInvalid(invalid);
  };

  const handleFieldInput = (field: 'email' | 'password', input: HTMLInputElement) => {
    setAuthError(null);
    if (input.validity.valid) {
      if (field === 'email') setEmailInvalid(false);
      if (field === 'password') setPasswordInvalid(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);

    try {
      const result = await authenticateByCredentials(email, password);
      if (!result.ok) {
        setAuthError(result.message);
        errorBannerRef.current?.focus();
        return;
      }

      await syncServerSessionCookie(result.session.portalRole);
      saveStoredAuth(result.session);
      setPassword('');
      router.replace(result.session.portalRole === 'ADMIN' ? '/' : '/client');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Login gagal. Periksa kembali akun Anda.',
      );
      errorBannerRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 sm:px-6">
      {/* Latar belakang modern halus */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_52%),radial-gradient(circle_at_bottom_right,_rgba(59,130,246,0.14),_transparent_48%)]"
      />

      <main className="relative z-10 w-full max-w-md">
        <div className="rounded-3xl border border-white/10 bg-white/95 p-7 shadow-2xl shadow-slate-950/50 backdrop-blur-md sm:p-9">
          {/* Header Minimalis */}
          <div className="mb-7 text-center">
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 font-mono text-base font-bold text-cyan-400 shadow-sm ring-1 ring-slate-800">
              FO
            </div>
            <h1
              id="login-heading"
              className="text-2xl font-bold tracking-tight text-slate-900"
            >
              Masuk
            </h1>
            <p className="mt-1 text-sm text-slate-500">FO Network Management</p>
          </div>

          <form
            onSubmit={handleSubmit}
            method="post"
            aria-labelledby="login-heading"
            className="space-y-5"
          >
            {authError ? (
              <div
                ref={errorBannerRef}
                tabIndex={-1}
                role="alert"
                aria-live="polite"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                {authError}
              </div>
            ) : null}

            {/* Input Email */}
            <div className="auth-field flex flex-col gap-1.5">
              <label htmlFor="login-email" className="text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="next"
                value={email}
                aria-invalid={emailInvalid ? 'true' : 'false'}
                aria-describedby={emailInvalid ? 'login-email-error' : undefined}
                onInvalid={() => handleFieldInvalid('email')}
                onBlur={(e) => handleFieldBlur('email', e.currentTarget)}
                onChange={(e) => {
                  setEmail(e.target.value);
                  handleFieldInput('email', e.currentTarget);
                }}
                placeholder="nama@email.com"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-900 focus:bg-white focus:outline-2 focus:outline-offset-1 focus:outline-slate-900"
              />
              <div
                id="login-email-error"
                className="field-error-msg items-center gap-1.5 text-xs font-medium text-rose-600"
              >
                <span aria-hidden="true">⚠</span>
                <span>Masukkan alamat email yang valid.</span>
              </div>
            </div>

            {/* Input Password */}
            <div className="auth-field flex flex-col gap-1.5">
              <label htmlFor="login-password" className="text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  value={password}
                  aria-invalid={passwordInvalid ? 'true' : 'false'}
                  aria-describedby={passwordInvalid ? 'login-password-error' : undefined}
                  onInvalid={() => handleFieldInvalid('password')}
                  onBlur={(e) => handleFieldBlur('password', e.currentTarget)}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    handleFieldInput('password', e.currentTarget);
                  }}
                  placeholder="••••••••"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50/60 py-2.5 pl-3.5 pr-12 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-900 focus:bg-white focus:outline-2 focus:outline-offset-1 focus:outline-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800"
                >
                  {showPassword ? (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.58 10.58a2 2 0 002.83 2.83M9.88 4.24A10.94 10.94 0 0112 4c7 0 10 8 10 8a17.16 17.16 0 01-2.16 3.19M6.61 6.61A17.16 17.16 0 002 12s3 8 10 8a10.94 10.94 0 005.39-1.61" />
                    </svg>
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
              <div
                id="login-password-error"
                className="field-error-msg items-center gap-1.5 text-xs font-medium text-rose-600"
              >
                <span aria-hidden="true">⚠</span>
                <span>Password wajib diisi.</span>
              </div>
            </div>

            {/* Tombol Login */}
            <button
              type="submit"
              disabled={submitting}
              className="mt-2 min-h-[48px] w-full rounded-xl bg-slate-900 px-4 py-3 text-base font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Login'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
