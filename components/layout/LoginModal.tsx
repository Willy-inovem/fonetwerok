'use client';

import { useState } from 'react';
import { apiClient, type DataMode } from '@/lib/api-client';
import { isAdminRole } from '@/lib/auth-session';
import type { AuthUser } from '@/lib/types';
import { ModalDialog } from '../ui/ModalDialog';

interface LoginModalProps {
  open: boolean;
  currentMode: DataMode;
  currentBaseUrl: string;
  onClose: () => void;
  onConnected: (opts: {
    mode: DataMode;
    baseUrl: string;
    token: string | null;
    user: AuthUser;
  }) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function LoginModal({
  open,
  currentMode,
  currentBaseUrl,
  onClose,
  onConnected,
  onNotify,
}: LoginModalProps) {
  const [baseUrl, setBaseUrl] = useState(currentBaseUrl);
  const [email, setEmail] = useState('editor@fonetwork.local');
  const [password, setPassword] = useState('password123');
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleLiveLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setLoading(true);
    try {
      const res = await apiClient.login(
        { mode: 'live', baseUrl: baseUrl.trim(), token: null },
        email.trim(),
        password,
      );
      if (!isAdminRole(res.user.role)) {
        const msg = `Akun ${res.user.email} memiliki role ${res.user.role}. Gunakan tombol Keluar untuk masuk sebagai Client.`;
        setFormError(msg);
        onNotify('error', msg);
        return;
      }
      onConnected({
        mode: 'live',
        baseUrl: baseUrl.trim(),
        token: res.access_token,
        user: res.user,
      });
      onNotify(
        'success',
        `Berhasil login ke backend sebagai ${res.user.name} (${res.user.role}).`,
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login gagal.';
      setFormError(msg);
      onNotify('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleUseDemo = () => {
    onConnected({
      mode: 'demo',
      baseUrl: baseUrl.trim(),
      token: null,
      user: { id: 1, name: 'Admin Demo', email: 'admin@fonetwork.local', role: 'ADMIN' },
    });
    onNotify('info', 'Beralih ke Mode Demo Lokal (data tersimpan di browser).');
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Koneksi Backend FO Network & Login"
      subtitle="Hubungkan ke server NestJS (ErwanSNR/fo-network) atau gunakan Mode Demo Lokal."
    >
      <div className="space-y-5">
        <form onSubmit={handleLiveLogin} className="space-y-3.5">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {formError}
            </div>
          ) : null}
          <div>
            <label htmlFor="api-base-url" className="block text-sm font-medium text-slate-700">
              URL Backend API (v1)
            </label>
            <input
              id="api-base-url"
              type="url"
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://localhost:3000/api/v1"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Default server <code>fo-network</code> berjalan di{' '}
              <code>http://localhost:3000/api/v1</code>.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-pass" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="login-pass"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleUseDemo}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {currentMode === 'demo' ? 'Tetap di Mode Demo Lokal' : 'Beralih ke Mode Demo Lokal'}
            </button>

            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Menghubungkan...' : 'Login ke Backend Live'}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
