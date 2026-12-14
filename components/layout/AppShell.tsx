'use client';

import { useEffect, useRef, useState } from 'react';
import type { DataMode } from '@/lib/api-client';
import type { AuthUser } from '@/lib/types';

export type NavSection = 'topology' | 'sites' | 'cables' | 'connections' | 'tracing';

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  mode: DataMode;
  baseUrl: string;
  user: AuthUser;
  stats: {
    sites: number;
    closures: number;
    cables: number;
    splices: number;
    circuits: number;
  };
  onOpenAuthModal: () => void;
  onResetDemo: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; desc: string }[] = [
  { id: 'topology', label: 'Topologi Jaringan', desc: 'Visualisasi API /topology' },
  { id: 'sites', label: 'Site & Closure', desc: 'Tipe Closure, Alamat & GPS' },
  { id: 'cables', label: 'Kabel & Core', desc: 'Edit Kabel & Status Core' },
  { id: 'connections', label: 'Connection (Splice)', desc: 'Sambungan Kabel & Circuit' },
  { id: 'tracing', label: 'Net Tracing', desc: 'Lacak Jalur & Dampak' },
];

function NavIcon({ id, active }: { id: NavSection; active: boolean }) {
  const cls = `h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`;
  switch (id) {
    case 'topology':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="12" cy="18" r="2.5" />
          <path d="M8.2 7.2L15.8 7.2M7.3 8.1L10.7 15.9M16.7 8.1L13.3 15.9" strokeLinecap="round" />
        </svg>
      );
    case 'sites':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.33-6-10a6 6 0 1112 0c0 4.67-6 10-6 10z" />
          <circle cx="12" cy="11" r="2" />
        </svg>
      );
    case 'cables':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
          <circle cx="8" cy="7" r="1.5" fill="currentColor" />
          <circle cx="16" cy="12" r="1.5" fill="currentColor" />
          <circle cx="10" cy="17" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'connections':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h3l2 5-2 5H8M16 7h-3M16 17h-3M4 12h4M16 12h4" />
        </svg>
      );
    case 'tracing':
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 20l-3.5-3.5M8 11h6M11 8v6" />
        </svg>
      );
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function SidebarContent({
  activeSection,
  onSelectSection,
  mode,
  baseUrl,
  onResetDemo,
  onCloseMobile,
}: {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mode: DataMode;
  baseUrl: string;
  onResetDemo: () => void;
  onCloseMobile?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-white">
      {/* Brand di Sidebar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 font-mono text-sm font-bold text-cyan-400 shadow-xs">
            FO
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold tracking-tight text-slate-900">
                FO Network
              </span>
              <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-800">
                Admin
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-500">
              Manajemen Fiber Optik
            </p>
          </div>
        </div>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        ) : null}
      </div>

      {/* Menu Navigasi Vertikal */}
      <nav
        aria-label="Navigasi modul utama"
        className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4"
      >
        <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Menu Modul
        </div>
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile?.();
              }}
              className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-all ${
                active
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="mt-0.5">
                <NavIcon id={item.id} active={active} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight">{item.label}</div>
                <div
                  className={`mt-0.5 text-[11px] leading-tight ${
                    active ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {item.desc}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Status Koneksi & Reset Demo di Bawah Sidebar */}
      <div className="border-t border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
            mode === 'live'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              mode === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <span className="truncate">
            {mode === 'live' ? `Live: ${baseUrl}` : 'Mode Demo Lokal'}
          </span>
        </div>

        {mode === 'demo' ? (
          <button
            type="button"
            onClick={() => {
              onResetDemo();
              onCloseMobile?.();
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Reset Data Demo
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function AppShell({
  activeSection,
  onNavigate,
  mode,
  baseUrl,
  user,
  stats,
  onOpenAuthModal,
  onResetDemo,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;

    if (mobileMenuOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileMenuOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileMenuOpen]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    const handleClose = () => setMobileMenuOpen(false);
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileMenuOpen(false);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const currentItem = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar Desktop (Kiri) */}
      <aside
        aria-label="Sidebar navigasi"
        className="hidden lg:block lg:w-72 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-slate-200 bg-white"
      >
        <SidebarContent
          activeSection={activeSection}
          onSelectSection={onNavigate}
          mode={mode}
          baseUrl={baseUrl}
          onResetDemo={onResetDemo}
        />
      </aside>

      {/* Drawer Navigasi Mobile/Tablet */}
      <dialog
        ref={drawerRef}
        id="mobile-nav-drawer"
        aria-label="Menu navigasi"
        onClick={(e) => {
          if (e.target === drawerRef.current) {
            setMobileMenuOpen(false);
          }
        }}
        className="nav-drawer shadow-2xl lg:hidden"
      >
        <SidebarContent
          activeSection={activeSection}
          onSelectSection={onNavigate}
          mode={mode}
          baseUrl={baseUrl}
          onResetDemo={onResetDemo}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      </dialog>

      {/* Area Konten Utama (Kanan) */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header Atas: Judul Modul di Kiri & Informasi Akun di Kanan Atas */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 lg:hidden"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>

              <div className="min-w-0">
                <h1 className="truncate text-base font-bold tracking-tight text-slate-900">
                  {currentItem.label}
                </h1>
                <p className="truncate text-xs text-slate-500">
                  {currentItem.desc}
                </p>
              </div>
            </div>

            {/* Informasi Akun di Kanan Atas */}
            <div className="flex flex-wrap items-center gap-2.5 ml-auto">
              <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 px-3 py-1.5">
                <div
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white"
                >
                  {getInitials(user.name)}
                </div>
                <div className="min-w-0 text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {user.name}
                    </span>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                      {user.role}
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {user.email}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenAuthModal}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Pengaturan API
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors"
              >
                Keluar
              </button>
            </div>
          </div>
        </header>

        {/* Ringkasan Metrik Singkat */}
        <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">Total Site</div>
              <div className="mt-0.5 text-xl font-bold text-slate-900">{stats.sites}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">Total Closure</div>
              <div className="mt-0.5 text-xl font-bold text-amber-700">{stats.closures}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">Total Kabel</div>
              <div className="mt-0.5 text-xl font-bold text-blue-700">{stats.cables}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">Sambungan (Splice)</div>
              <div className="mt-0.5 text-xl font-bold text-emerald-700">{stats.splices}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs col-span-2 sm:col-span-1">
              <div className="text-[11px] font-medium text-slate-500">Circuit Layanan</div>
              <div className="mt-0.5 text-xl font-bold text-indigo-700">{stats.circuits}</div>
            </div>
          </div>
        </div>

        {/* Konten Utama */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
