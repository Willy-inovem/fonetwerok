'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  apiClient,
  DEFAULT_API_BASE_URL,
  type ApiClientConfig,
  type DataMode,
} from '@/lib/api-client';
import {
  clearServerSessionCookie,
  isAdminRole,
  logoutSession,
  readStoredAuth,
  saveStoredAuth,
  syncServerSessionCookie,
} from '@/lib/auth-session';
import type { AuthUser, Cable, Circuit, Client, Closure, Site, Splice } from '@/lib/types';
import { AppShell, type NavSection } from '@/components/layout/AppShell';
import { LoginModal } from '@/components/layout/LoginModal';
import { TopologyView } from '@/components/topology/TopologyView';
import { SitesView } from '@/components/sites/SitesView';
import { CablesView } from '@/components/cables/CablesView';
import { ConnectionsView } from '@/components/connections/ConnectionsView';
import { NetTracingView } from '@/components/tracing/NetTracingView';
import { ToastBanner, type ToastMessage } from '@/components/ui/ToastBanner';

export default function HomePage() {
  const router = useRouter();
  const [section, setSection] = useState<NavSection>('topology');
  const [mode, setMode] = useState<DataMode>('demo');
  const [baseUrl, setBaseUrl] = useState<string>(DEFAULT_API_BASE_URL);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser>({
    id: 1,
    name: 'Admin Demo',
    email: 'admin@fonetwork.local',
    role: 'ADMIN',
  });
  const [authorized, setAuthorized] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [sites, setSites] = useState<Site[]>([]);
  const [closures, setClosures] = useState<Closure[]>([]);
  const [cables, setCables] = useState<Cable[]>([]);
  const [splices, setSplices] = useState<Splice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [circuits, setCircuits] = useState<Circuit[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Integrasi Tracing <-> Topologi & Core -> Tracing
  const [highlightedCables, setHighlightedCables] = useState<string[]>([]);
  const [highlightedNodes, setHighlightedNodes] = useState<string[]>([]);
  const [traceInitialCoreId, setTraceInitialCoreId] = useState<number | null>(null);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  // Verifikasi sesi login Admin lalu muat data awal
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      const saved = readStoredAuth();
      if (!saved) {
        await clearServerSessionCookie();
        if (active) router.replace('/login');
        return;
      }
      if (saved.portalRole === 'CLIENT') {
        if (active) router.replace('/client');
        return;
      }
      if (!isAdminRole(saved.user.role)) {
        await logoutSession();
        if (active) router.replace('/login');
        return;
      }

      const nextCfg: ApiClientConfig = {
        mode: saved.mode,
        baseUrl: saved.baseUrl,
        token: saved.token,
      };
      setMode(saved.mode);
      setBaseUrl(saved.baseUrl);
      setToken(saved.token);
      setUser(saved.user);
      setAuthorized(true);
      setHydrated(true);

      try {
        const [s, cl, cb, sp, cli, cir] = await Promise.all([
          apiClient.getSites(nextCfg),
          apiClient.getClosures(nextCfg),
          apiClient.getCables(nextCfg),
          apiClient.getSplices(nextCfg),
          apiClient.getClients(nextCfg),
          apiClient.getCircuits(nextCfg),
        ]);
        if (!active) return;
        setSites(s);
        setClosures(cl);
        setCables(cb);
        setSplices(sp);
        setClients(cli);
        setCircuits(cir);
        setRefreshTick((n) => n + 1);
      } catch (err) {
        if (!active) return;
        notify(
          'error',
          err instanceof Error ? err.message : 'Gagal memuat data jaringan dari API.',
        );
      }
    });
    return () => {
      active = false;
    };
  }, [notify, router]);

  const apiConfig: ApiClientConfig = useMemo(
    () => ({ mode, baseUrl, token }),
    [mode, baseUrl, token],
  );

  const fetchAllWithConfig = useCallback(
    async (cfg: ApiClientConfig) => {
      setLoadingAll(true);
      try {
        const [s, cl, cb, sp, cli, cir] = await Promise.all([
          apiClient.getSites(cfg),
          apiClient.getClosures(cfg),
          apiClient.getCables(cfg),
          apiClient.getSplices(cfg),
          apiClient.getClients(cfg),
          apiClient.getCircuits(cfg),
        ]);
        setSites(s);
        setClosures(cl);
        setCables(cb);
        setSplices(sp);
        setClients(cli);
        setCircuits(cir);
        setRefreshTick((n) => n + 1);
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Gagal memuat data jaringan dari API.',
        );
      } finally {
        setLoadingAll(false);
      }
    },
    [notify],
  );

  const refreshAll = useCallback(
    () => fetchAllWithConfig(apiConfig),
    [fetchAllWithConfig, apiConfig],
  );

  const handleConnected = (opts: {
    mode: DataMode;
    baseUrl: string;
    token: string | null;
    user: AuthUser;
  }) => {
    setMode(opts.mode);
    setBaseUrl(opts.baseUrl);
    setToken(opts.token);
    setUser(opts.user);
    saveStoredAuth({
      isAuthenticated: true,
      portalRole: 'ADMIN',
      mode: opts.mode,
      baseUrl: opts.baseUrl,
      token: opts.token,
      user: opts.user,
    });
    void syncServerSessionCookie('ADMIN');
    void fetchAllWithConfig({
      mode: opts.mode,
      baseUrl: opts.baseUrl,
      token: opts.token,
    });
  };

  const handleResetDemo = () => {
    apiClient.resetDemo();
    notify('info', 'Data Demo Lokal dikembalikan ke kondisi awal.');
    void refreshAll();
  };

  const handleLogout = useCallback(async () => {
    setAuthorized(false);
    await logoutSession();
    router.replace('/login');
  }, [router]);

  const canEdit = isAdminRole(user.role);

  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-sm text-slate-600 shadow-2xs">
          Memeriksa sesi login Admin...
        </div>
      </div>
    );
  }

  return (
    <>
      <AppShell
        activeSection={section}
        onNavigate={setSection}
        mode={mode}
        baseUrl={baseUrl}
        user={user}
        stats={{
          sites: sites.length,
          closures: closures.length,
          cables: cables.length,
          splices: splices.length,
          circuits: circuits.length,
        }}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onResetDemo={handleResetDemo}
        onLogout={handleLogout}
      >
        {!hydrated || (loadingAll && sites.length === 0) ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Memuat data jaringan fiber optik...
          </div>
        ) : null}

        {section === 'topology' ? (
          <TopologyView
            apiConfig={apiConfig}
            refreshTrigger={refreshTick}
            highlightedCableCodes={highlightedCables}
            highlightedNodeLabels={highlightedNodes}
            onClearHighlight={() => {
              setHighlightedCables([]);
              setHighlightedNodes([]);
            }}
            onNotify={notify}
          />
        ) : null}

        {section === 'sites' ? (
          <SitesView
            apiConfig={apiConfig}
            sites={sites}
            closures={closures}
            canEdit={canEdit}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        ) : null}

        {section === 'cables' ? (
          <CablesView
            apiConfig={apiConfig}
            cables={cables}
            sites={sites}
            closures={closures}
            splices={splices}
            canEdit={canEdit}
            onRefresh={refreshAll}
            onNotify={notify}
            onTraceCore={(coreId) => {
              setTraceInitialCoreId(coreId);
              setSection('tracing');
            }}
          />
        ) : null}

        {section === 'connections' ? (
          <ConnectionsView
            apiConfig={apiConfig}
            splices={splices}
            closures={closures}
            cables={cables}
            sites={sites}
            clients={clients}
            circuits={circuits}
            canEdit={canEdit}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        ) : null}

        {section === 'tracing' ? (
          <NetTracingView
            key={traceInitialCoreId ?? 'default'}
            apiConfig={apiConfig}
            sites={sites}
            closures={closures}
            cables={cables}
            circuits={circuits}
            initialCoreId={traceInitialCoreId}
            onHighlightOnTopology={(cableCodes, nodeLabels) => {
              setHighlightedCables(cableCodes);
              setHighlightedNodes(nodeLabels);
              setSection('topology');
              notify('info', `Menyorot ${cableCodes.length} kabel pada Topologi Jaringan.`);
            }}
            onNotify={notify}
          />
        ) : null}
      </AppShell>

      <LoginModal
        open={authModalOpen}
        currentMode={mode}
        currentBaseUrl={baseUrl}
        onClose={() => setAuthModalOpen(false)}
        onConnected={handleConnected}
        onNotify={notify}
      />

      <ToastBanner
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
