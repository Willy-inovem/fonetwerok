'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import { getFiberColorMeta } from '@/lib/fiber-colors';
import type {
  Cable,
  Circuit,
  Site,
  TraceCircuitResponse,
  TraceImpactResponse,
  TracePath,
  TraceSitesResponse,
  TraceSpliceInfo,
} from '@/lib/types';
import { CoreStatusBadge } from '../ui/StatusBadge';

interface NetTracingViewProps {
  apiConfig: ApiClientConfig;
  sites: Site[];
  cables: Cable[];
  circuits: Circuit[];
  initialCoreId?: number | null;
  onHighlightOnTopology: (cableCodes: string[], nodeLabels: string[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type TraceTab = 'sites' | 'core' | 'circuit' | 'impact';

function formatSpliceLabel(sp: TraceSpliceInfo): string {
  const loc = sp.closure.code ?? sp.closure.name;
  const connTitle = sp.name ? ` — ${sp.name}` : '';
  const kind = sp.isBranch ? 'Branching' : 'Disambung';
  const branchCable = sp.branchCableName ? `, Kabel: ${sp.branchCableName}` : '';
  const branchNote = sp.branchNote ? `, Catatan: ${sp.branchNote}` : '';
  const loss = sp.lossDb != null ? `, ${sp.lossDb} dB` : '';
  const tray = sp.trayNo != null ? `, Tray ${sp.trayNo}` : '';
  return `${kind} di ${loc} (Connection #${sp.id}${connTitle} · ${sp.spliceType}${branchCable}${branchNote}${loss}${tray})`;
}

function PathCard({
  path,
  index,
  titlePrefix = 'Jalur',
  highlightTarget,
  extraFooter,
  onHighlight,
}: {
  path: TracePath;
  index?: number;
  titlePrefix?: string;
  highlightTarget?: { type: 'CABLE' | 'CLOSURE' | 'SITE'; id: number };
  extraFooter?: React.ReactNode;
  onHighlight: (cableCodes: string[], nodeLabels: string[]) => void;
}) {
  const collectNodeLabels = () => {
    const labels: string[] = [];
    if (path.start.location?.name) {
      labels.push(path.start.location.code ?? path.start.location.name);
    }
    for (const h of path.hops) {
      if (h.from?.name) labels.push(h.from.code ?? h.from.name);
      if (h.to?.name) labels.push(h.to.code ?? h.to.name);
    }
    if (path.end.location?.name) {
      labels.push(path.end.location.code ?? path.end.location.name);
    }
    return [...new Set(labels)];
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {index !== undefined ? (
            <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
              {titlePrefix} #{index + 1}
            </span>
          ) : null}
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              path.summary.inUse
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {path.summary.inUse ? 'Aktif Terpakai (IN USE)' : 'Sebagian/Belum Terpakai'}
          </span>
          {path.summary.hasDamagedCore ? (
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
              Ada Core Rusak (DAMAGED)
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span>
            Hop: <strong>{path.summary.hopCount}</strong>
          </span>
          <span>
            Splice: <strong>{path.summary.spliceCount}</strong>
          </span>
          <span>
            Panjang:{' '}
            <strong>
              {path.summary.totalLengthM.toLocaleString('id-ID')} m
              {!path.summary.lengthComplete ? ' (parsial)' : ''}
            </strong>
          </span>
          <span>
            Total Loss:{' '}
            <strong>
              {path.summary.totalLossDb} dB
              {!path.summary.lossComplete ? ' (parsial)' : ''}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onHighlight(path.summary.cables, collectNodeLabels())}
            className="rounded-lg bg-cyan-600 px-2.5 py-1 font-semibold text-white hover:bg-cyan-700"
          >
            Sorot di Topologi
          </button>
        </div>
      </div>

      {/* Ringkasan Ujung Awal → Ujung Akhir */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-semibold text-blue-900">
          Awal ({path.start.type}):{' '}
          {path.start.location
            ? path.start.location.code
              ? `${path.start.location.code} — ${path.start.location.name}`
              : path.start.location.name
            : path.start.message ?? '-'}
        </span>
        <span className="text-slate-400">➔</span>
        <span
          className={`rounded-lg border px-2.5 py-1 font-semibold ${
            path.end.type === 'SITE'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          Akhir ({path.end.type}):{' '}
          {path.end.location
            ? path.end.location.code
              ? `${path.end.location.code} — ${path.end.location.name}`
              : path.end.location.name
            : path.end.message ?? '-'}
        </span>
        {path.end.message ? (
          <span className="text-amber-700 italic">({path.end.message})</span>
        ) : null}
      </div>

      {/* Daftar Hop Langkah demi Langkah */}
      <div className="space-y-2">
        {path.start.viaSplice ? (
          <div className="ml-4 flex items-center gap-2 text-xs text-violet-900">
            <span className="h-4 w-0.5 bg-violet-300" />
            <span className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 font-medium">
              {formatSpliceLabel(path.start.viaSplice)}
            </span>
          </div>
        ) : null}

        {path.hops.map((hop, idx) => {
          const coreColor = getFiberColorMeta(hop.core.color);
          const isFaultCable =
            highlightTarget?.type === 'CABLE' && hop.cable.id === highlightTarget.id;
          const isFaultEndpoint =
            highlightTarget &&
            highlightTarget.type !== 'CABLE' &&
            (hop.from?.id === highlightTarget.id ||
              hop.to?.id === highlightTarget.id ||
              hop.viaSplice?.closure.id === highlightTarget.id);
          const isFaultSplice =
            highlightTarget &&
            highlightTarget.type !== 'CABLE' &&
            hop.viaSplice?.closure.id === highlightTarget.id;

          return (
            <div key={`${hop.cable.id}-${hop.core.id}-${idx}`} className="space-y-2">
              {hop.viaSplice ? (
                <div className="ml-4 flex items-center gap-2 text-xs">
                  <span
                    className={`h-4 w-0.5 ${isFaultSplice ? 'bg-rose-400' : 'bg-amber-300'}`}
                  />
                  <span
                    className={`rounded-lg border px-2.5 py-1 font-medium ${
                      isFaultSplice
                        ? 'border-rose-300 bg-rose-50 text-rose-900'
                        : hop.viaSplice.isBranch
                          ? 'border-violet-200 bg-violet-50 text-violet-900'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {formatSpliceLabel(hop.viaSplice)}
                    {isFaultSplice ? ' [Titik Gangguan]' : ''}
                  </span>
                </div>
              ) : null}

              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  isFaultCable
                    ? 'border-rose-300 bg-rose-50/70'
                    : isFaultEndpoint
                      ? 'border-amber-300 bg-amber-50/50'
                      : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono font-bold text-slate-700">
                    Hop {idx + 1}
                  </span>
                  {isFaultCable ? (
                    <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                      Kabel Terganggu
                    </span>
                  ) : null}
                  <span className="font-mono font-bold text-blue-700">{hop.cable.code}</span>
                  <span className="text-slate-600">({hop.cable.name})</span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/20"
                      style={{ backgroundColor: coreColor.hex }}
                    />
                    T{hop.tube.number} / C{hop.core.number} ({coreColor.labelId})
                  </span>
                  <CoreStatusBadge status={hop.core.status} />
                </div>

                <div className="text-slate-600">
                  <span className="font-medium">
                    {hop.from?.code ?? hop.from?.name ?? '?'}
                  </span>{' '}
                  →{' '}
                  <span className="font-medium">{hop.to?.code ?? hop.to?.name ?? '?'}</span>
                  {hop.cable.lengthM != null ? ` (${hop.cable.lengthM} m)` : ''}
                </div>
              </div>
            </div>
          );
        })}

        {path.end.viaSplice ? (
          <div className="ml-4 flex items-center gap-2 text-xs">
            <span
              className={`h-4 w-0.5 ${
                highlightTarget &&
                highlightTarget.type !== 'CABLE' &&
                path.end.viaSplice.closure.id === highlightTarget.id
                  ? 'bg-rose-400'
                  : 'bg-violet-300'
              }`}
            />
            <span
              className={`rounded-lg border px-2.5 py-1 font-medium ${
                highlightTarget &&
                highlightTarget.type !== 'CABLE' &&
                path.end.viaSplice.closure.id === highlightTarget.id
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : 'border-violet-200 bg-violet-50 text-violet-900'
              }`}
            >
              {formatSpliceLabel(path.end.viaSplice)} ➔ {path.end.location?.name ?? 'Site Tujuan'}
            </span>
          </div>
        ) : null}
      </div>

      {extraFooter ? <div className="border-t border-slate-100 pt-2.5">{extraFooter}</div> : null}
    </div>
  );
}

export function NetTracingView({
  apiConfig,
  sites,
  cables,
  circuits,
  initialCoreId,
  onHighlightOnTopology,
  onNotify,
}: NetTracingViewProps) {
  const [tab, setTab] = useState<TraceTab>(initialCoreId ? 'core' : 'sites');

  // 1. Antar Site
  const [fromSiteId, setFromSiteId] = useState(sites[0] ? String(sites[0].id) : '');
  const [toSiteId, setToSiteId] = useState(sites[1] ? String(sites[1].id) : '');
  const [onlyInUse, setOnlyInUse] = useState(false);
  const [siteTraceResult, setSiteTraceResult] = useState<TraceSitesResponse | null>(null);

  // 2. Per Core
  const [selectedCableId, setSelectedCableId] = useState(cables[0] ? String(cables[0].id) : '');
  const [selectedCableDetail, setSelectedCableDetail] = useState<Cable | null>(null);
  const [selectedCoreId, setSelectedCoreId] = useState(
    initialCoreId ? String(initialCoreId) : '',
  );
  const [coreTraceResult, setCoreTraceResult] = useState<TracePath | null>(null);

  // 3. Circuit
  const [selectedCircuitId, setSelectedCircuitId] = useState(
    circuits[0] ? String(circuits[0].id) : '',
  );
  const [circuitTraceResult, setCircuitTraceResult] = useState<TraceCircuitResponse | null>(null);

  // 4. Dampak Gangguan
  const [impactType, setImpactType] = useState<'CABLE' | 'SITE'>('SITE');
  const defaultImpactSite = sites.find((s) => s.type === 'CLOSURE') ?? sites[0];
  const [impactId, setImpactId] = useState(defaultImpactSite ? String(defaultImpactSite.id) : '');
  const [impactResult, setImpactResult] = useState<TraceImpactResponse | null>(null);

  const [loading, setLoading] = useState(false);

  // Muat detail kabel saat tab Per Core memilih kabel
  useEffect(() => {
    if (!selectedCableId) {
      return;
    }
    let active = true;
    apiClient
      .getCable(apiConfig, Number(selectedCableId))
      .then((c) => {
        if (!active) return;
        setSelectedCableDetail(c);
        const firstCore = c.tubes?.[0]?.cores?.[0];
        if (firstCore && !initialCoreId) {
          setSelectedCoreId((prev) => prev || String(firstCore.id));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiConfig, selectedCableId, initialCoreId]);

  const runCoreTrace = useCallback(
    async (coreIdNum: number) => {
      setLoading(true);
      try {
        const res = await apiClient.traceCore(apiConfig, coreIdNum);
        setCoreTraceResult(res);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Gagal melacak core.');
      } finally {
        setLoading(false);
      }
    },
    [apiConfig, onNotify],
  );

  useEffect(() => {
    if (!initialCoreId) return;
    let active = true;
    apiClient
      .traceCore(apiConfig, initialCoreId)
      .then((res) => {
        if (!active) return;
        setCoreTraceResult(res);
      })
      .catch((err) => {
        if (!active) return;
        onNotify('error', err instanceof Error ? err.message : 'Gagal melacak core.');
      });
    return () => {
      active = false;
    };
  }, [initialCoreId, apiConfig, onNotify]);

  const handleTraceSites = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromSiteId || !toSiteId) return;
    setLoading(true);
    try {
      const res = await apiClient.traceBetweenSites(
        apiConfig,
        Number(fromSiteId),
        Number(toSiteId),
        onlyInUse,
      );
      setSiteTraceResult(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menelusuri jalur antar site.');
    } finally {
      setLoading(false);
    }
  };

  const handleTraceCircuit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCircuitId) return;
    setLoading(true);
    try {
      const res = await apiClient.traceCircuit(apiConfig, Number(selectedCircuitId), onlyInUse);
      setCircuitTraceResult(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menelusuri circuit.');
    } finally {
      setLoading(false);
    }
  };

  const handleTraceImpact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impactId) return;
    setLoading(true);
    try {
      const res = await apiClient.traceImpact(apiConfig, impactType, Number(impactId), true);
      setImpactResult(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menganalisis dampak gangguan.');
    } finally {
      setLoading(false);
    }
  };

  const coresOfSelectedCable = (selectedCableDetail?.tubes ?? []).flatMap((t) =>
    t.cores.map((c) => ({ ...c, tubeNumber: t.tubeNumber })),
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Net Tracing — Penelusuran Jalur Optik &amp; Dampak Gangguan
        </h2>
        <p className="text-sm text-slate-600">
          Lacak rute fisik koneksi serat optik dari ujung ke ujung melewati closure &amp; splice, serta analisis dampak jika terjadi kabel putus atau gangguan titik.
        </p>
      </div>

      {/* Penjelasan fungsi & relevansi Net Tracing bagi user */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950">
        <div className="font-bold text-indigo-900">
          Apa kegunaan Net Tracing dibandingkan Topologi Jaringan?
        </div>
        <div className="mt-1.5 grid grid-cols-1 gap-2 md:grid-cols-3 text-indigo-900/90">
          <div>
            <strong>1. Pelacakan Core End-to-End:</strong> Menjawab{' '}
            <em>&ldquo;Core 1 dari kabel A tersambung ke closure mana saja dan berakhir di site mana?&rdquo;</em>{' '}
            lengkap dengan total panjang (m) dan total redaman (dB).
          </div>
          <div>
            <strong>2. Deteksi Ujung Putus (Open End):</strong> Menemukan core yang berhenti di tengah jalan karena belum disambung di closure atau berstatus <code>DAMAGED</code>.
          </div>
          <div>
            <strong>3. Analisis Dampak Gangguan:</strong> Sebelum memotong/maintenance Kabel atau Closure, teknisi dapat melihat daftar <strong>Site, Client, dan Circuit</strong> yang akan ikut terputus.
          </div>
        </div>
      </div>

      {/* Tab mode penelusuran */}
      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
        {(
          [
            { id: 'sites', label: 'Telusuri Antar Site' },
            { id: 'core', label: 'Telusuri Per Core' },
            { id: 'circuit', label: 'Telusuri Circuit' },
            { id: 'impact', label: 'Analisis Dampak Gangguan' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === item.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ANTAR SITE */}
      {tab === 'sites' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleTraceSites}
            className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="min-w-[200px] flex-1">
              <label htmlFor="tr-from" className="block text-xs font-semibold text-slate-700">
                Site Asal
              </label>
              <select
                id="tr-from"
                value={fromSiteId}
                onChange={(e) => setFromSiteId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[200px] flex-1">
              <label htmlFor="tr-to" className="block text-xs font-semibold text-slate-700">
                Site Tujuan
              </label>
              <select
                id="tr-to"
                value={toSiteId}
                onChange={(e) => setToSiteId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type})
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 py-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyInUse}
                onChange={(e) => setOnlyInUse(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Hanya jalur aktif (USED)
            </label>

            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Menelusuri...' : 'Telusuri Jalur'}
            </button>
          </form>

          {siteTraceResult ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  Ditemukan <strong>{siteTraceResult.totalPaths}</strong> jalur terhubung dari{' '}
                  <strong>{siteTraceResult.from.name}</strong> ke{' '}
                  <strong>{siteTraceResult.to.name}</strong>.
                </span>
              </div>

              {siteTraceResult.paths.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                  Belum ada jalur core yang menyambung penuh antara kedua site tersebut.
                </div>
              ) : (
                siteTraceResult.paths.map((p, i) => (
                  <PathCard
                    key={i}
                    path={p}
                    index={i}
                    onHighlight={onHighlightOnTopology}
                  />
                ))
              )}

              {siteTraceResult.otherOutcomes.length > 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Ringkasan Core Lain dari {siteTraceResult.from.name} (Tidak Menuju {siteTraceResult.to.name})
                  </h4>
                  <ul className="mt-2 divide-y divide-slate-100 text-xs">
                    {siteTraceResult.otherOutcomes.map((o, idx) => (
                      <li key={idx} className="flex items-center justify-between py-2">
                        <span>
                          <span className="font-semibold text-slate-700">[{o.terminal.type}]</span>{' '}
                          {o.terminal.location
                            ? `${o.terminal.location.code ?? ''} ${o.terminal.location.name}`
                            : ''}{' '}
                          {o.terminal.message ? `— ${o.terminal.message}` : ''}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          {o.coreCount} core
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: PER CORE */}
      {tab === 'core' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (selectedCoreId) runCoreTrace(Number(selectedCoreId));
            }}
            className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="min-w-[220px] flex-1">
              <label htmlFor="tr-cable" className="block text-xs font-semibold text-slate-700">
                Pilih Kabel
              </label>
              <select
                id="tr-cable"
                value={selectedCableId}
                onChange={(e) => {
                  setSelectedCableId(e.target.value);
                  setSelectedCoreId('');
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {cables.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[240px] flex-1">
              <label htmlFor="tr-core" className="block text-xs font-semibold text-slate-700">
                Pilih Tube &amp; Core Individual
              </label>
              <select
                id="tr-core"
                value={selectedCoreId}
                onChange={(e) => setSelectedCoreId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Core --</option>
                {coresOfSelectedCable.map((core) => (
                  <option key={core.id} value={core.id}>
                    Tube {core.tubeNumber} / Core {core.coreNumber} ({getFiberColorMeta(core.color).labelId}) — {core.status}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={loading || !selectedCoreId}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Melacak...' : 'Lacak Ujung ke Ujung'}
            </button>
          </form>

          {coreTraceResult ? (
            <div className="space-y-4">
              <PathCard path={coreTraceResult} onHighlight={onHighlightOnTopology} />
              {coreTraceResult.branchPaths && coreTraceResult.branchPaths.length > 0 ? (
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-violet-900">
                    Percabangan (Branching) Terhubung dari Core Ini ({coreTraceResult.branchPaths.length})
                  </div>
                  {coreTraceResult.branchPaths.map((bp, idx) => (
                    <PathCard
                      key={`branch-${idx}`}
                      path={bp}
                      index={idx}
                      titlePrefix="Jalur Cabang"
                      onHighlight={onHighlightOnTopology}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 3: CIRCUIT */}
      {tab === 'circuit' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleTraceCircuit}
            className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="min-w-[260px] flex-1">
              <label htmlFor="tr-circuit" className="block text-xs font-semibold text-slate-700">
                Pilih Circuit Layanan
              </label>
              <select
                id="tr-circuit"
                value={selectedCircuitId}
                onChange={(e) => setSelectedCircuitId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {circuits.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.siteA?.name ?? c.siteAId} ↔ {c.siteB?.name ?? c.siteBId})
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 py-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyInUse}
                onChange={(e) => setOnlyInUse(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Hanya jalur aktif (USED)
            </label>

            <button
              type="submit"
              disabled={loading || !selectedCircuitId}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Melacak...' : 'Telusuri Circuit'}
            </button>
          </form>

          {circuitTraceResult ? (
            <div className="space-y-3">
              <div className="text-sm">
                Circuit <strong>{circuitTraceResult.circuit.name}</strong>: ditemukan{' '}
                <strong>{circuitTraceResult.totalPaths}</strong> jalur fisik.
              </div>
              {circuitTraceResult.paths.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                  Belum ada jalur core yang menyambung penuh antara {circuitTraceResult.from.name} dan{' '}
                  {circuitTraceResult.to.name}.
                </div>
              ) : (
                circuitTraceResult.paths.map((p, i) => (
                  <PathCard
                    key={i}
                    path={p}
                    index={i}
                    onHighlight={onHighlightOnTopology}
                  />
                ))
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 4: DAMPAK GANGGUAN */}
      {tab === 'impact' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleTraceImpact}
            className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="w-48">
              <label htmlFor="imp-type" className="block text-xs font-semibold text-slate-700">
                Jenis Titik Terganggu
              </label>
              <select
                id="imp-type"
                value={impactType}
                onChange={(e) => {
                  const next = e.target.value as 'CABLE' | 'SITE';
                  setImpactType(next);
                  if (next === 'CABLE') setImpactId(cables[0] ? String(cables[0].id) : '');
                  else setImpactId(sites[0] ? String(sites[0].id) : '');
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="SITE">SITE (termasuk Closure)</option>
                <option value="CABLE">CABLE (Kabel Putus)</option>
              </select>
            </div>

            <div className="min-w-[240px] flex-1">
              <label htmlFor="imp-id" className="block text-xs font-semibold text-slate-700">
                Pilih {impactType}
              </label>
              <select
                id="imp-id"
                value={impactId}
                onChange={(e) => setImpactId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {impactType === 'CABLE'
                  ? cables.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))
                  : sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.type})
                      </option>
                    ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={loading || !impactId}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {loading ? 'Menganalisis...' : 'Analisis Dampak'}
            </button>
          </form>

          {impactResult ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <div className="text-xs text-rose-700">Jalur Terdampak</div>
                  <div className="text-2xl font-bold text-rose-950">
                    {impactResult.summary.affectedPaths}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <div className="text-xs text-amber-700">Site Terdampak</div>
                  <div className="text-2xl font-bold text-amber-950">
                    {impactResult.summary.affectedSites}
                  </div>
                </div>
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
                  <div className="text-xs text-orange-700">Client Terdampak</div>
                  <div className="text-2xl font-bold text-orange-950">
                    {impactResult.summary.affectedClients}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="text-xs text-slate-600">Circuit Terdampak</div>
                  <div className="text-2xl font-bold text-slate-900">
                    {impactResult.summary.affectedCircuits}
                  </div>
                </div>
              </div>

              {/* Ringkasan Asal Gangguan, Kabel & Core Terkena */}
              {(() => {
                const directCoreTags = new Map<
                  number,
                  { label: string; colorHex: string; status: string }
                >();
                const impactedCableCodes = new Set<string>();
                const addCoreTag = (h: NonNullable<TracePath['hops']>[number], viaNote?: string) => {
                  if (directCoreTags.has(h.core.id)) return;
                  const meta = getFiberColorMeta(h.core.color);
                  directCoreTags.set(h.core.id, {
                    label: `${h.cable.code} T${h.tube.number}/C${h.core.number} (${meta.labelId})${viaNote ? ` · ${viaNote}` : ''}`,
                    colorHex: meta.hex,
                    status: h.core.status,
                  });
                };
                for (const p of impactResult.paths) {
                  for (const c of p.summary.cables) impactedCableCodes.add(c);
                  const hops = p.hops ?? [];
                  for (const h of hops) {
                    const isDirectHop =
                      impactResult.target.type === 'CABLE'
                        ? h.cable.id === impactResult.target.id
                        : h.from?.id === impactResult.target.id ||
                          h.to?.id === impactResult.target.id ||
                          h.viaSplice?.closure.id === impactResult.target.id;
                    if (isDirectHop) {
                      addCoreTag(h);
                    }
                  }
                  if (impactResult.target.type !== 'CABLE' && hops.length > 0) {
                    if (
                      p.start.viaSplice &&
                      (p.start.location?.id === impactResult.target.id ||
                        p.start.viaSplice.closure.id === impactResult.target.id)
                    ) {
                      addCoreTag(
                        hops[0],
                        p.start.viaSplice.isBranch
                          ? `via Branching #${p.start.viaSplice.id}`
                          : `via Connection #${p.start.viaSplice.id}`,
                      );
                    }
                    if (
                      p.end.viaSplice &&
                      (p.end.location?.id === impactResult.target.id ||
                        p.end.viaSplice.closure.id === impactResult.target.id)
                    ) {
                      addCoreTag(
                        hops[hops.length - 1],
                        p.end.viaSplice.isBranch
                          ? `via Branching #${p.end.viaSplice.id}`
                          : `via Connection #${p.end.viaSplice.id}`,
                      );
                    }
                  }
                }
                const directCores = [...directCoreTags.values()];
                return (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-rose-950">
                        Sumber Gangguan: [{impactResult.target.type}]{' '}
                        {impactResult.target.code ? `${impactResult.target.code} — ` : ''}
                        {impactResult.target.name}
                      </div>
                      {impactedCableCodes.size > 0 ? (
                        <span className="text-rose-800">
                          Kabel terlibat:{' '}
                          <strong className="font-mono">
                            {[...impactedCableCodes].join(', ')}
                          </strong>
                        </span>
                      ) : null}
                    </div>
                    {directCores.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-rose-900">
                          Core terkena di titik gangguan:
                        </span>
                        {directCores.map((dc, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-800"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: dc.colorHex }}
                            />
                            {dc.label} · <strong>{dc.status}</strong>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-rose-800">
                        {impactResult.paths.length > 0
                          ? 'Terhubung via relasi langsung / branching pada titik gangguan.'
                          : 'Belum ada jalur kabel/connection aktif pada titik ini.'}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <h4 className="text-sm font-bold text-slate-900">Site &amp; Client Terdampak</h4>
                  <ul className="mt-2 divide-y divide-slate-100 text-xs">
                    {impactResult.sites.length === 0 ? (
                      <li className="py-3 text-slate-400">Tidak ada site terdampak.</li>
                    ) : (
                      impactResult.sites.map((s) => (
                        <li key={s.id} className="py-2.5 space-y-1">
                          <div className="font-semibold text-slate-900">
                            {s.name} ({s.type}) — {s.pathCount} jalur
                          </div>
                          {s.clients.length > 0 ? (
                            <div className="text-slate-700">
                              Client: <strong>{s.clients.map((c) => c.name).join(', ')}</strong>
                            </div>
                          ) : null}
                          {s.affectedCables && s.affectedCables.length > 0 ? (
                            <div className="text-[11px] text-slate-600">
                              Kabel:{' '}
                              <span className="font-mono font-semibold text-blue-700">
                                {s.affectedCables.join(', ')}
                              </span>
                            </div>
                          ) : null}
                          {s.affectedCores && s.affectedCores.length > 0 ? (
                            <div className="text-[11px] text-slate-500">
                              Core: <span className="font-mono">{s.affectedCores.join(', ')}</span>
                            </div>
                          ) : null}
                        </li>
                      ))
                    )}
                  </ul>
                  {impactResult.clients && impactResult.clients.some((c) => c.viaCircuit) ? (
                    <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs">
                      <div className="font-semibold text-orange-900">
                        Client via Circuit Terdampak
                      </div>
                      <ul className="mt-1 space-y-1 text-slate-700">
                        {impactResult.clients
                          .filter((c) => c.viaCircuit)
                          .map((c) => (
                            <li key={`vc-${c.id}`}>
                              <strong>{c.name}</strong>{' '}
                              <span className="text-slate-500">({c.siteName})</span>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <h4 className="text-sm font-bold text-slate-900">Circuit Layanan Terdampak</h4>
                  <ul className="mt-2 divide-y divide-slate-100 text-xs">
                    {impactResult.circuits.length === 0 ? (
                      <li className="py-3 text-slate-400">Tidak ada circuit terdampak.</li>
                    ) : (
                      impactResult.circuits.map((c) => (
                        <li key={c.id} className="py-2.5 space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold text-slate-900">{c.name}</span>
                            <span className="text-slate-600">{c.client?.name ?? '-'}</span>
                          </div>
                          {(c.pathIndices && c.pathIndices.length > 0) ||
                          (c.affectedCables && c.affectedCables.length > 0) ? (
                            <div className="text-[11px] text-slate-600">
                              {c.pathIndices && c.pathIndices.length > 0
                                ? `Jalur #${c.pathIndices.join(', #')}`
                                : ''}
                              {c.affectedCables && c.affectedCables.length > 0
                                ? ` · Kabel: ${c.affectedCables.join(', ')}`
                                : ''}
                            </div>
                          ) : null}
                          {c.affectedCores && c.affectedCores.length > 0 ? (
                            <div className="text-[11px] font-mono text-slate-500">
                              Core: {c.affectedCores.join(', ')}
                            </div>
                          ) : null}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>

              {/* Detail Jalur Terdampak (Report Lengkap Kabel, Core & Layanan) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    Detail Jalur Terdampak ({impactResult.paths.length})
                  </h4>
                  <span className="text-xs text-slate-500">
                    Menampilkan rincian kabel, tube/core, connection/branching, dan layanan di setiap jalur.
                  </span>
                </div>

                {impactResult.paths.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                    Tidak ada jalur fisik yang terdampak pada titik ini.
                  </div>
                ) : (
                  impactResult.paths.map((p, idx) => {
                    const pathSiteIds = new Set<number>();
                    if (p.start.location?.type === 'SITE') pathSiteIds.add(p.start.location.id);
                    if (p.end.location?.type === 'SITE') pathSiteIds.add(p.end.location.id);
                    for (const h of p.hops ?? []) {
                      if (h.from?.type === 'SITE') pathSiteIds.add(h.from.id);
                      if (h.to?.type === 'SITE') pathSiteIds.add(h.to.id);
                    }
                    const fallbackCircuits =
                      p.matchedCircuits ??
                      impactResult.circuits
                        .filter((c) => pathSiteIds.has(c.siteAId) && pathSiteIds.has(c.siteBId))
                        .map((c) => ({
                          id: c.id,
                          name: c.name,
                          clientName: c.client?.name ?? null,
                        }));
                    const fallbackClients =
                      p.matchedClients ??
                      (() => {
                        const byId = new Map<
                          number,
                          { id: number; name: string; siteName: string; viaCircuit?: boolean }
                        >();
                        for (const s of impactResult.sites) {
                          if (!pathSiteIds.has(s.id)) continue;
                          for (const cl of s.clients) {
                            byId.set(cl.id, {
                              id: cl.id,
                              name: cl.name,
                              siteName: s.name,
                              viaCircuit: false,
                            });
                          }
                        }
                        for (const mc of fallbackCircuits) {
                          const fullCirc = impactResult.circuits.find((c) => c.id === mc.id);
                          if (fullCirc?.client && !byId.has(fullCirc.client.id)) {
                            const fullCl = impactResult.clients?.find(
                              (x) => x.id === fullCirc.client!.id,
                            );
                            byId.set(fullCirc.client.id, {
                              id: fullCirc.client.id,
                              name: fullCirc.client.name,
                              siteName: fullCl?.siteName ?? 'Circuit',
                              viaCircuit: true,
                            });
                          }
                        }
                        return [...byId.values()];
                      })();

                    return (
                      <PathCard
                        key={`imp-path-${idx}`}
                        path={{
                          start: p.start,
                          end: p.end,
                          summary: p.summary,
                          hops: p.hops ?? [],
                        }}
                        index={idx}
                        titlePrefix="Jalur Terdampak"
                        highlightTarget={impactResult.target}
                        onHighlight={onHighlightOnTopology}
                        extraFooter={
                          fallbackCircuits.length > 0 || fallbackClients.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {fallbackCircuits.length > 0 ? (
                                <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-indigo-900">
                                  <strong>Circuit:</strong>{' '}
                                  {fallbackCircuits
                                    .map((mc) =>
                                      mc.clientName ? `${mc.name} (${mc.clientName})` : mc.name,
                                    )
                                    .join(', ')}
                                </span>
                              ) : null}
                              {fallbackClients.length > 0 ? (
                                <span className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-orange-900">
                                  <strong>Client:</strong>{' '}
                                  {fallbackClients
                                    .map((cl) =>
                                      cl.viaCircuit
                                        ? `${cl.name} @ ${cl.siteName} (via circuit)`
                                        : `${cl.name} @ ${cl.siteName}`,
                                    )
                                    .join(', ')}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500">
                              Belum ada Circuit/Client yang terdaftar langsung pada rute jalur ini.
                            </div>
                          )
                        }
                      />
                    );
                  })
                )}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
