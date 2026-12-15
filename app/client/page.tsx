'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import {
  clearServerSessionCookie,
  logoutSession,
  readStoredAuth,
} from '@/lib/auth-session';
import type {
  Circuit,
  Client,
  Site,
  StoredAuthSession,
  TraceCircuitResponse,
} from '@/lib/types';
import { SiteTypeBadge } from '@/components/ui/StatusBadge';
import { ToastBanner, type ToastMessage } from '@/components/ui/ToastBanner';

export default function ClientPortalPage() {
  const router = useRouter();
  const [session, setSession] = useState<StoredAuthSession | null>(null);
  const [authorized, setAuthorized] = useState(false);

  const [sites, setSites] = useState<Site[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [circuits, setCircuits] = useState<Circuit[]>([]);
  const [tracesByCircuit, setTracesByCircuit] = useState<Record<number, TraceCircuitResponse>>({});
  const [expandedCircuitId, setExpandedCircuitId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const loadClientData = useCallback(
    async (auth: StoredAuthSession) => {
      const cfg: ApiClientConfig = {
        mode: auth.mode,
        baseUrl: auth.baseUrl,
        token: auth.token,
      };
      setLoading(true);
      try {
        const [siteRes, clientRes, circuitRes] = await Promise.all([
          apiClient.getSites(cfg),
          apiClient.getClients(cfg).catch(() => [] as Client[]),
          apiClient.getCircuits(cfg),
        ]);
        setSites(siteRes);
        setClients(clientRes);
        setCircuits(circuitRes);

        const targetClient =
          clientRes.find((c) => c.id === auth.clientId) ??
          clientRes.find(
            (c) => c.name.trim().toLowerCase() === auth.user.name.trim().toLowerCase(),
          ) ??
          null;

        const ownCircuits = targetClient
          ? circuitRes.filter((c) => c.clientId === targetClient.id)
          : auth.clientId
            ? circuitRes.filter((c) => c.clientId === auth.clientId)
            : circuitRes;

        const traceEntries = await Promise.all(
          ownCircuits.slice(0, 10).map(async (circ) => {
            try {
              const tr = await apiClient.traceCircuit(cfg, circ.id, false);
              return [circ.id, tr] as const;
            } catch {
              return null;
            }
          }),
        );

        const nextTraces: Record<number, TraceCircuitResponse> = {};
        for (const entry of traceEntries) {
          if (entry) {
            nextTraces[entry[0]] = entry[1];
          }
        }
        setTracesByCircuit(nextTraces);
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Gagal memuat data layanan client.',
        );
      } finally {
        setLoading(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    let active = true;
    const checkAndLoad = async () => {
      const stored = readStoredAuth();
      if (!stored) {
        await clearServerSessionCookie();
        if (active) router.replace('/login');
        return;
      }
      if (stored.portalRole !== 'CLIENT') {
        if (active) router.replace('/');
        return;
      }
      if (!active) return;
      setSession(stored);
      setAuthorized(true);
      await loadClientData(stored);
    };
    void checkAndLoad();
    return () => {
      active = false;
    };
  }, [router, loadClientData]);

  const activeClient = useMemo(() => {
    if (!session) return null;
    if (session.clientId) {
      const byId = clients.find((c) => c.id === session.clientId);
      if (byId) return byId;
    }
    return (
      clients.find(
        (c) => c.name.trim().toLowerCase() === session.user.name.trim().toLowerCase(),
      ) ?? null
    );
  }, [clients, session]);

  const clientSite = useMemo(() => {
    const targetSiteId = activeClient?.siteId ?? session?.siteId;
    if (!targetSiteId) return null;
    return sites.find((s) => s.id === targetSiteId) ?? null;
  }, [activeClient, session, sites]);

  const clientCircuits = useMemo(() => {
    if (activeClient) {
      return circuits.filter((c) => c.clientId === activeClient.id);
    }
    if (session?.clientId) {
      return circuits.filter((c) => c.clientId === session.clientId);
    }
    return circuits;
  }, [circuits, activeClient, session]);

  const summary = useMemo(() => {
    let activeLinks = 0;
    let damagedCount = 0;
    for (const c of clientCircuits) {
      const tr = tracesByCircuit[c.id];
      const activePaths = tr?.paths.filter((p) => p.summary.inUse) ?? [];
      const hasDamaged = tr?.paths.some((p) => p.summary.hasDamagedCore) ?? false;
      if (c.status === 'ACTIVE' && (!tr || activePaths.length > 0 || tr.totalPaths > 0)) {
        activeLinks++;
      }
      if (hasDamaged) {
        damagedCount++;
      }
    }
    return {
      totalCircuits: clientCircuits.length,
      activeLinks,
      hasIssue: damagedCount > 0,
    };
  }, [clientCircuits, tracesByCircuit]);

  const handleLogout = async () => {
    setAuthorized(false);
    setSession(null);
    await logoutSession();
    router.replace('/login');
  };

  if (!authorized || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-sm text-slate-600 shadow-2xs">
          Memeriksa sesi login Client...
        </div>
      </div>
    );
  }

  const displayName = activeClient?.name ?? session.clientName ?? session.user.name;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Header Simpel Client */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 font-mono text-sm font-bold text-white shadow-xs">
              FO
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900">
                  FO Network — Portal Client
                </h1>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  CLIENT
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Pantau status layanan dan jalur koneksi fiber optik Anda
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                session.mode === 'live'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-amber-300 bg-amber-50 text-amber-800'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  session.mode === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {session.mode === 'live' ? 'Backend Live' : 'Mode Demo Lokal'}
            </span>

            <button
              type="button"
              onClick={() => void loadClientData(session)}
              disabled={loading}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {loading ? 'Memuat...' : 'Muat Ulang'}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 transition-colors"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Konten Utama Simpel */}
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {/* Kartu Profil Client */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Akun Pelanggan
              </div>
              <h2 className="text-2xl font-bold text-slate-900">{displayName}</h2>
              <p className="text-sm text-slate-600">{session.user.email}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {activeClient?.status ?? 'ACTIVE'}
            </span>
          </div>

          {clientSite ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Lokasi Site:</span>
              <span>{clientSite.name}</span>
              <SiteTypeBadge type={clientSite.type} />
              {clientSite.address ? (
                <span className="text-slate-500">• {clientSite.address}</span>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Ringkasan 3 Kartu Metrik */}
        <section aria-label="Ringkasan layanan" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Total Layanan (Circuit)</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {summary.totalCircuits}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Layanan Aktif</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">
              {summary.activeLinks}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Kondisi Jaringan</div>
            <div
              className={`mt-1 text-lg font-bold ${
                summary.hasIssue ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {summary.hasIssue ? 'Perlu Perhatian' : 'Normal'}
            </div>
          </div>
        </section>

        {/* Daftar Layanan Fiber Optik */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Layanan Koneksi Saya</h2>
            <span className="text-xs text-slate-500">
              {clientCircuits.length} layanan terdaftar
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Memuat layanan fiber optik Anda...
            </div>
          ) : clientCircuits.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
              <div className="text-sm font-semibold text-slate-800">
                Belum ada layanan circuit aktif untuk {displayName}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Silakan hubungi administrator jaringan FO Network jika layanan Anda belum muncul.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {clientCircuits.map((circuit) => {
                const trace = tracesByCircuit[circuit.id];
                const primaryPath =
                  trace?.paths.find((p) => p.summary.inUse) ?? trace?.paths[0] ?? null;
                const isExpanded = expandedCircuitId === circuit.id;
                const hasDamage = trace?.paths.some((p) => p.summary.hasDamagedCore) ?? false;

                return (
                  <article
                    key={circuit.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {circuit.name}
                          </h3>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            {circuit.status}
                          </span>
                          {hasDamage ? (
                            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                              Ada Gangguan Core
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-sm text-slate-700">
                          {circuit.siteA?.name ?? `Site #${circuit.siteAId}`} ↔{' '}
                          {circuit.siteB?.name ?? `Site #${circuit.siteBId}`}
                        </p>
                        {circuit.note ? (
                          <p className="mt-0.5 text-xs text-slate-500">{circuit.note}</p>
                        ) : null}
                      </div>

                      {trace ? (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedCircuitId(isExpanded ? null : circuit.id)
                          }
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {isExpanded ? 'Tutup Detail Jalur' : 'Lihat Detail Jalur'}
                        </button>
                      ) : null}
                    </div>

                    {/* Ringkasan Jalur Simpel */}
                    {primaryPath ? (
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                        <span>
                          Status Jalur:{' '}
                          <strong
                            className={
                              primaryPath.summary.inUse
                                ? 'text-emerald-700'
                                : 'text-slate-800'
                            }
                          >
                            {primaryPath.summary.inUse ? 'Terhubung Aktif' : 'Siap / Cadangan'}
                          </strong>
                        </span>
                        <span>
                          Panjang Kabel:{' '}
                          <strong className="text-slate-900">
                            {primaryPath.summary.totalLengthM.toLocaleString('id-ID')} m
                          </strong>
                        </span>
                        <span>
                          Total Redaman:{' '}
                          <strong className="text-slate-900">
                            {primaryPath.summary.totalLossDb} dB
                          </strong>
                        </span>
                        <span>
                          Jalur Tersedia:{' '}
                          <strong className="text-slate-900">{trace.totalPaths}</strong>
                        </span>
                      </div>
                    ) : trace ? (
                      <div className="rounded-xl bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                        Jalur end-to-end belum tersambung penuh antara kedua lokasi.
                      </div>
                    ) : null}

                    {/* Detail Rute Sederhana */}
                    {isExpanded && primaryPath ? (
                      <div className="border-t border-slate-100 pt-3 space-y-2">
                        <div className="text-xs font-semibold text-slate-700">
                          Rute Koneksi Fiber Optik:
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {primaryPath.hops.map((hop, idx) => (
                            <div
                              key={`${hop.cable.id}-${hop.core.id}-${idx}`}
                              className="flex items-center gap-2"
                            >
                              {idx === 0 ? (
                                <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-900">
                                  {hop.from?.name ?? 'Asal'}
                                </span>
                              ) : null}
                              <span className="text-slate-400">➔</span>
                              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-700">
                                {hop.cable.code}
                              </span>
                              <span className="text-slate-400">➔</span>
                              <span
                                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                                  hop.to?.type === 'CLOSURE' || hop.to?.siteType === 'CLOSURE'
                                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                }`}
                              >
                                {hop.to?.code
                                  ? `${hop.to.code} (${hop.to.name})`
                                  : (hop.to?.name ?? 'Tujuan')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <ToastBanner
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
