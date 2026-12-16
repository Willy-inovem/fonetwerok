'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import type { TopologyEdge, TopologyMode, TopologyNode, TopologyResponse } from '@/lib/types';

interface TopologyViewProps {
  apiConfig: ApiClientConfig;
  refreshTrigger: number;
  highlightedCableCodes?: string[];
  highlightedNodeLabels?: string[];
  onClearHighlight?: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface PositionedNode {
  node: TopologyNode;
  x: number;
  y: number;
}

const CANVAS_W = 920;
const CANVAS_H = 540;
const PADDING = 75;

function computeNodePositions(
  nodes: TopologyNode[],
  edges: TopologyEdge[],
): Record<string, { x: number; y: number }> {
  const result: Record<string, { x: number; y: number }> = {};

  const geoNodes = nodes.filter((n) => n.position !== null);
  if (geoNodes.length > 0) {
    const lats = geoNodes.map((n) => n.position!.lat);
    const lngs = geoNodes.map((n) => n.position!.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = maxLat - minLat || 0.01;
    const lngSpan = maxLng - minLng || 0.01;

    for (const n of geoNodes) {
      const nx = ((n.position!.lng - minLng) / lngSpan) * (CANVAS_W - PADDING * 2) + PADDING;
      // Latitude lebih besar = lebih utara (y lebih kecil di SVG)
      const ny =
        (1 - (n.position!.lat - minLat) / latSpan) * (CANVAS_H - PADDING * 2) + PADDING;
      result[n.id] = { x: nx, y: ny };
    }
  }

  // Untuk node tanpa position (CLIENT, CABLE mode OBJECT, atau site tanpa koordinat)
  const unpositioned = nodes.filter((n) => !result[n.id]);
  let fallbackIdx = 0;

  for (const n of unpositioned) {
    const connectedEdges = edges.filter((e) => e.source === n.id || e.target === n.id);
    const neighborPositions = connectedEdges
      .map((e) => (e.source === n.id ? result[e.target] : result[e.source]))
      .filter((p): p is { x: number; y: number } => Boolean(p));

    if (neighborPositions.length >= 2) {
      const avgX = neighborPositions.reduce((s, p) => s + p.x, 0) / neighborPositions.length;
      const avgY = neighborPositions.reduce((s, p) => s + p.y, 0) / neighborPositions.length;
      result[n.id] = { x: avgX, y: avgY + (fallbackIdx % 2 === 0 ? -18 : 18) };
    } else if (neighborPositions.length === 1) {
      const anchor = neighborPositions[0];
      const angle = (fallbackIdx * 55 * Math.PI) / 180;
      const radius = n.type === 'CLIENT' ? 78 : 95;
      result[n.id] = {
        x: Math.min(CANVAS_W - 45, Math.max(45, anchor.x + Math.cos(angle) * radius)),
        y: Math.min(CANVAS_H - 45, Math.max(45, anchor.y + Math.sin(angle) * radius)),
      };
    } else {
      const cols = Math.max(1, Math.ceil(Math.sqrt(unpositioned.length)));
      const row = Math.floor(fallbackIdx / cols);
      const col = fallbackIdx % cols;
      result[n.id] = {
        x: PADDING + col * ((CANVAS_W - PADDING * 2) / Math.max(cols, 1)),
        y: PADDING + row * 90,
      };
    }
    fallbackIdx++;
  }

  return result;
}

export function TopologyView({
  apiConfig,
  refreshTrigger,
  highlightedCableCodes = [],
  highlightedNodeLabels = [],
  onClearHighlight,
  onNotify,
}: TopologyViewProps) {
  const [mode, setMode] = useState<TopologyMode>('NETWORK');
  const [includeClients, setIncludeClients] = useState(true);
  const [topology, setTopology] = useState<TopologyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [selectedNode, setSelectedNode] = useState<TopologyNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<TopologyEdge | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  // Pan & Zoom
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number } | null>(null);

  const fetchTopology = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    const t0 = performance.now();
    try {
      const data = await apiClient.getTopology(apiConfig, mode, includeClients);
      setLatencyMs(Math.round(performance.now() - t0));
      setTopology(data);
      setSelectedNode(null);
      setSelectedEdge(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat Network Topology API.';
      setApiError(msg);
      onNotify('error', msg);
    } finally {
      setLoading(false);
    }
  }, [apiConfig, mode, includeClients, onNotify]);

  useEffect(() => {
    let active = true;
    const t0 = performance.now();
    apiClient
      .getTopology(apiConfig, mode, includeClients)
      .then((data) => {
        if (!active) return;
        setLatencyMs(Math.round(performance.now() - t0));
        setTopology(data);
        setApiError(null);
        setSelectedNode(null);
        setSelectedEdge(null);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Gagal memuat Network Topology API.';
        setApiError(msg);
        onNotify('error', msg);
      });
    return () => {
      active = false;
    };
  }, [apiConfig, mode, includeClients, refreshTrigger, onNotify]);

  const positions = useMemo(() => {
    if (!topology) return {};
    return computeNodePositions(topology.nodes, topology.edges);
  }, [topology]);

  const positionedNodes: PositionedNode[] = useMemo(() => {
    if (!topology) return [];
    return topology.nodes.map((node) => ({
      node,
      x: positions[node.id]?.x ?? CANVAS_W / 2,
      y: positions[node.id]?.y ?? CANVAS_H / 2,
    }));
  }, [topology, positions]);

  const highlightedCablesSet = useMemo(
    () => new Set(highlightedCableCodes.map((c) => c.toUpperCase())),
    [highlightedCableCodes],
  );
  const highlightedNodesSet = useMemo(
    () => new Set(highlightedNodeLabels.map((l) => l.toUpperCase())),
    [highlightedNodeLabels],
  );

  const nodeColor = (node: TopologyNode) => {
    if (node.type === 'CLOSURE') return { fill: '#f59e0b', stroke: '#b45309', tag: 'CLOSURE' };
    if (node.type === 'CLIENT') return { fill: '#10b981', stroke: '#047857', tag: 'CLIENT' };
    if (node.type === 'CABLE') return { fill: '#475569', stroke: '#1e293b', tag: 'CABLE' };
    const st = String(node.data.siteType ?? 'SITE');
    if (st === 'POP') return { fill: '#4f46e5', stroke: '#312e81', tag: 'POP' };
    if (st === 'CLOSURE') return { fill: '#d97706', stroke: '#92400e', tag: 'CLOSURE' };
    if (st === 'ODC' || st === 'ODP') return { fill: '#0891b2', stroke: '#155e75', tag: st };
    return { fill: '#2563eb', stroke: '#1e40af', tag: st };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Topologi Jaringan (Network Topology API)
          </h2>
          <p className="text-sm text-slate-600">
            Visualisasi interaktif node &amp; edge langsung dari endpoint{' '}
            <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs text-slate-800">
              GET /topology?mode={mode}&amp;includeClients={String(includeClients)}
            </code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setMode('NETWORK')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'NETWORK'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mode NETWORK
            </button>
            <button
              type="button"
              onClick={() => setMode('OBJECT')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'OBJECT'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mode OBJECT
            </button>
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs cursor-pointer">
            <input
              type="checkbox"
              checked={includeClients}
              onChange={(e) => setIncludeClients(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Tampilkan Client
          </label>

          <button
            type="button"
            onClick={fetchTopology}
            disabled={loading}
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Memuat...' : 'Muat Ulang API'}
          </button>

          <button
            type="button"
            onClick={() => setShowRawJson((v) => !v)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {showRawJson ? 'Tutup JSON' : 'Lihat JSON API'}
          </button>
        </div>
      </div>

      {/* Status Integrasi Endpoint Topologi */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
              apiError
                ? 'bg-rose-100 text-rose-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${apiError ? 'bg-rose-600' : 'bg-emerald-600'}`}
            />
            {apiError
              ? 'Koneksi Topology API Gagal'
              : apiConfig.mode === 'live'
                ? 'Topology API Aktif (Backend Live)'
                : 'Topology API Aktif (Mode Demo Lokal)'}
          </span>
          {topology ? (
            <span className="text-slate-600">
              Node: <strong>{topology.stats.nodes}</strong> • Edge:{' '}
              <strong>{topology.stats.edges}</strong>
              {latencyMs !== null ? ` • ${latencyMs} ms` : ''}
            </span>
          ) : null}
        </div>

        {(highlightedCableCodes.length > 0 || highlightedNodeLabels.length > 0) &&
        onClearHighlight ? (
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-cyan-100 px-2.5 py-1 font-semibold text-cyan-900">
              Menyorot jalur hasil Net Tracing ({highlightedCableCodes.join(' → ')})
            </span>
            <button
              type="button"
              onClick={onClearHighlight}
              className="rounded-lg border border-slate-300 px-2 py-1 text-slate-700 hover:bg-slate-100"
            >
              Hapus Sorotan
            </button>
          </div>
        ) : null}
      </div>

      {topology?.warnings && topology.warnings.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <strong>Peringatan Topologi:</strong> {topology.warnings.join(' | ')}
        </div>
      ) : null}

      {apiError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
          <p className="font-semibold">{apiError}</p>
          <p className="mt-1 text-xs text-rose-700">
            Periksa URL backend pada pengaturan atau pastikan Anda sudah login.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Kanvas Topologi Interaktif */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-slate-950 text-white shadow-sm overflow-hidden flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> POP
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Site
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Closure
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Client
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                  className="rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700"
                >
                  −
                </button>
                <span className="w-12 text-center font-mono text-[11px]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                  className="rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="rounded-md bg-slate-800 px-2 py-1 hover:bg-slate-700"
                >
                  Reset
                </button>
              </div>
            </div>

            <div
              className="relative h-[500px] w-full cursor-grab active:cursor-grabbing select-none"
              onMouseDown={(e) =>
                setDragging({ startX: e.clientX - pan.x, startY: e.clientY - pan.y })
              }
              onMouseMove={(e) => {
                if (!dragging) return;
                setPan({ x: e.clientX - dragging.startX, y: e.clientY - dragging.startY });
              }}
              onMouseUp={() => setDragging(null)}
              onMouseLeave={() => setDragging(null)}
            >
              <svg
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                className="h-full w-full"
                role="img"
                aria-label="Visualisasi graf topologi jaringan fiber optik"
              >
                <defs>
                  <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path
                      d="M 32 0 L 0 0 0 32"
                      fill="none"
                      stroke="rgba(148,163,184,0.08)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#grid)" />

                <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                  {/* Edges */}
                  {(topology?.edges ?? []).map((edge) => {
                    const p1 = positions[edge.source];
                    const p2 = positions[edge.target];
                    if (!p1 || !p2) return null;

                    const isCableEdge = edge.type === 'CABLE' || edge.type === 'CABLE_END';
                    const isBranchEdge = Boolean(edge.data?.isBranch);
                    const isHighlighted =
                      edge.label && highlightedCablesSet.has(edge.label.toUpperCase());
                    const isSelected = selectedEdge?.id === edge.id;

                    const strokeColor = isHighlighted
                      ? '#22d3ee'
                      : isSelected
                        ? '#60a5fa'
                        : edge.type === 'CLIENT_LINK'
                          ? '#34d399'
                          : edge.type === 'LOCATED_IN'
                            ? '#fbbf24'
                            : isBranchEdge
                              ? '#a78bfa'
                              : '#64748b';

                    const midX = (p1.x + p2.x) / 2;
                    const midY = (p1.y + p2.y) / 2;
                    const usedCores = Number(edge.data.usedCores ?? 0);
                    const coreCount = Number(edge.data.coreCount ?? 0);

                    return (
                      <g
                        key={edge.id}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEdge(edge);
                          setSelectedNode(null);
                        }}
                      >
                        <line
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={strokeColor}
                          strokeWidth={isHighlighted || isSelected ? 4.5 : isCableEdge ? 2.8 : 1.4}
                          strokeDasharray={isBranchEdge ? '6 4' : isCableEdge ? undefined : '5 4'}
                          opacity={isCableEdge ? 0.95 : 0.6}
                        />
                        {edge.label ? (
                          <g transform={`translate(${midX}, ${midY})`}>
                            <rect
                              x={-Math.max(72, edge.label.length * 7 + 16) / 2}
                              y={-11}
                              width={Math.max(72, edge.label.length * 7 + 16)}
                              height={22}
                              rx={6}
                              fill={isHighlighted ? '#083344' : isBranchEdge ? '#2e1065' : '#0f172a'}
                              stroke={isHighlighted ? '#22d3ee' : isBranchEdge ? '#a78bfa' : '#334155'}
                              strokeWidth={1}
                            />
                            <text
                              textAnchor="middle"
                              dominantBaseline="central"
                              fill="#f8fafc"
                              fontSize="10"
                              fontFamily="monospace"
                              fontWeight="600"
                            >
                              {edge.label}
                              {edge.type === 'CABLE' && coreCount > 0
                                ? ` ${usedCores}/${coreCount}`
                                : ''}
                            </text>
                          </g>
                        ) : null}
                      </g>
                    );
                  })}

                  {/* Nodes */}
                  {positionedNodes.map(({ node, x, y }) => {
                    const meta = nodeColor(node);
                    const isSelected = selectedNode?.id === node.id;
                    const isHighlighted =
                      highlightedNodesSet.has(node.label.toUpperCase()) ||
                      highlightedNodesSet.has(String(node.data.code ?? '').toUpperCase());

                    return (
                      <g
                        key={node.id}
                        transform={`translate(${x}, ${y})`}
                        className="cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedNode(node);
                          setSelectedEdge(null);
                        }}
                      >
                        {isHighlighted || isSelected ? (
                          <circle
                            r={26}
                            fill="none"
                            stroke={isHighlighted ? '#22d3ee' : '#93c5fd'}
                            strokeWidth={2.5}
                            strokeDasharray="4 3"
                          />
                        ) : null}

                        {node.type === 'CLOSURE' ||
                        (node.type === 'SITE' && node.data.siteType === 'CLOSURE') ? (
                          <rect
                            x={-14}
                            y={-14}
                            width={28}
                            height={28}
                            rx={6}
                            transform="rotate(45)"
                            fill={meta.fill}
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        ) : node.type === 'CABLE' ? (
                          <rect
                            x={-22}
                            y={-12}
                            width={44}
                            height={24}
                            rx={6}
                            fill={meta.fill}
                            stroke="#ffffff"
                            strokeWidth={1.8}
                          />
                        ) : (
                          <circle
                            r={node.type === 'CLIENT' ? 13 : 18}
                            fill={meta.fill}
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                        )}

                        <text
                          y={node.type === 'CLIENT' ? 24 : 30}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize="11"
                          fontWeight="600"
                        >
                          {node.label}
                        </text>
                        <text
                          y={node.type === 'CLIENT' ? 35 : 42}
                          textAnchor="middle"
                          fill="#94a3b8"
                          fontSize="9"
                        >
                          {meta.tag}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          </div>

          {/* Panel Inspektor Node / Edge */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between space-y-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Inspektor Objek Topologi
              </h3>

              {selectedNode ? (
                <div className="mt-3 space-y-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                    <div className="text-xs font-semibold text-blue-700">{selectedNode.type}</div>
                    <div className="text-lg font-bold text-slate-900">{selectedNode.label}</div>
                    <div className="text-xs font-mono text-slate-500">ID: {selectedNode.id}</div>
                  </div>

                  <dl className="space-y-2 text-xs">
                    {selectedNode.position ? (
                      <div className="flex justify-between gap-2 border-b border-slate-100 pb-1.5">
                        <dt className="text-slate-500">Koordinat</dt>
                        <dd className="font-mono font-medium text-slate-800">
                          {selectedNode.position.lat}, {selectedNode.position.lng}
                        </dd>
                      </div>
                    ) : null}

                    {Object.entries(selectedNode.data).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2 border-b border-slate-100 pb-1.5">
                        <dt className="text-slate-500 capitalize">{k}</dt>
                        <dd className="text-right font-medium text-slate-800 break-all">
                          {v !== null && v !== undefined ? String(v) : '-'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : selectedEdge ? (
                <div className="mt-3 space-y-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                    <div className="text-xs font-semibold text-emerald-700">{selectedEdge.type}</div>
                    <div className="text-lg font-bold text-slate-900">
                      {selectedEdge.label ?? selectedEdge.id}
                    </div>
                    <div className="text-xs text-slate-500">
                      {selectedEdge.source} → {selectedEdge.target}
                    </div>
                  </div>

                  <dl className="space-y-2 text-xs">
                    {Object.entries(selectedEdge.data).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2 border-b border-slate-100 pb-1.5">
                        <dt className="text-slate-500">{k}</dt>
                        <dd className="font-mono font-medium text-slate-800">
                          {v !== null && v !== undefined ? String(v) : '-'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  Klik salah satu <strong>Node</strong> (Site / Closure / Client) atau{' '}
                  <strong>Garis Kabel</strong> pada kanvas di sebelah kiri untuk melihat detail koordinat, alamat, serta statistik penggunaan core.
                </p>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 border border-slate-200">
              <strong>Tips:</strong> Geser kanvas dengan klik &amp; tahan mouse. Gunakan tombol{' '}
              <code>+</code> / <code>−</code> untuk memperbesar area Closure atau Site yang berdekatan.
            </div>
          </div>
        </div>
      )}

      {showRawJson && topology ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-xs text-slate-100">
          <div className="mb-2 font-semibold text-cyan-300">
            Respons Endpoint GET /api/v1/topology
          </div>
          <pre className="max-h-72 overflow-auto font-mono">
            {JSON.stringify(topology, null, 2)}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
