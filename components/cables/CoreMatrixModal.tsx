'use client';

import { useState } from 'react';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import { getFiberColorMeta } from '@/lib/fiber-colors';
import type { Cable, Core, CoreStatus, Splice } from '@/lib/types';
import { ModalDialog } from '../ui/ModalDialog';
import { CoreStatusBadge } from '../ui/StatusBadge';

interface CoreMatrixModalProps {
  open: boolean;
  cable: Cable | null;
  splices: Splice[];
  apiConfig: ApiClientConfig;
  canEdit: boolean;
  onClose: () => void;
  onCableUpdated: (updated: Cable) => void;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onTraceCore?: (coreId: number) => void;
}

const CORE_STATUSES: CoreStatus[] = ['FREE', 'USED', 'RESERVED', 'DAMAGED'];

export function CoreMatrixModal({
  open,
  cable,
  splices,
  apiConfig,
  canEdit,
  onClose,
  onCableUpdated,
  onRefresh,
  onNotify,
  onTraceCore,
}: CoreMatrixModalProps) {
  const [updatingCoreId, setUpdatingCoreId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<CoreStatus | 'ALL'>('ALL');

  if (!cable) {
    return (
      <ModalDialog open={open} onClose={onClose} title="Detail Core Kabel">
        <div className="py-8 text-center text-sm text-slate-500">Memuat data kabel...</div>
      </ModalDialog>
    );
  }

  const tubes = cable.tubes ?? [];
  const allCores = tubes.flatMap((t) => t.cores);
  const counts: Record<CoreStatus, number> = {
    FREE: 0,
    USED: 0,
    RESERVED: 0,
    DAMAGED: 0,
  };
  for (const c of allCores) {
    counts[c.status]++;
  }

  // Peta coreId -> info sambungan (splice) agar terlihat jelas core mana dipakai untuk sambungan apa
  const spliceByCoreId = new Map<number, Splice>();
  for (const s of splices) {
    spliceByCoreId.set(s.coreA.id, s);
    if (s.coreB) {
      spliceByCoreId.set(s.coreB.id, s);
    }
    for (const br of s.branches ?? []) {
      if (br.targetCore) {
        spliceByCoreId.set(br.targetCore.id, s);
      }
    }
  }

  const handleChangeCoreStatus = async (core: Core, nextStatus: CoreStatus) => {
    if (core.status === nextStatus) return;
    setUpdatingCoreId(core.id);
    try {
      await apiClient.updateCoreStatus(apiConfig, core.id, nextStatus);
      const freshCable = await apiClient.getCable(apiConfig, cable.id);
      onCableUpdated(freshCable);
      await onRefresh();
      onNotify(
        'success',
        `Status Core #${core.coreNumber} (${cable.code}) diperbarui menjadi ${nextStatus}.`,
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui status core.');
    } finally {
      setUpdatingCoreId(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Matriks Core Individual — ${cable.code}`}
      subtitle={`${cable.name} • ${cable.tubeCount} Tube × ${cable.coreCount / Math.max(cable.tubeCount, 1)} Core (Total ${cable.coreCount} Core)`}
      maxWidthClass="w-[min(96vw,58rem)]"
    >
      <div className="space-y-4">
        {/* Ringkasan status individual seluruh core */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="text-xs font-medium text-emerald-700">Terpakai (USED)</div>
            <div className="mt-1 text-2xl font-bold text-emerald-900">{counts.USED}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-medium text-slate-600">Tersedia (FREE)</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{counts.FREE}</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <div className="text-xs font-medium text-amber-700">Dipesan (RESERVED)</div>
            <div className="mt-1 text-2xl font-bold text-amber-900">{counts.RESERVED}</div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
            <div className="text-xs font-medium text-rose-700">Rusak (DAMAGED)</div>
            <div className="mt-1 text-2xl font-bold text-rose-900">{counts.DAMAGED}</div>
          </div>
        </div>

        {/* Filter status core */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <span className="text-xs font-medium text-slate-600">
            Setiap Core memiliki status independen berdasarkan penggunaannya masing-masing.
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500">Filter:</span>
            {(['ALL', ...CORE_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {st === 'ALL' ? 'Semua' : st}
              </button>
            ))}
          </div>
        </div>

        {/* Daftar Tube & Core per individu */}
        {tubes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
            Data tube dan core belum tersedia untuk kabel ini.
          </div>
        ) : (
          <div className="space-y-4">
            {tubes.map((tube) => {
              const tubeColor = getFiberColorMeta(tube.color);
              const visibleCores =
                statusFilter === 'ALL'
                  ? tube.cores
                  : tube.cores.filter((c) => c.status === statusFilter);

              return (
                <div
                  key={tube.tubeNumber}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/15 shadow-xs"
                        style={{ backgroundColor: tubeColor.hex }}
                      />
                      <span className="text-sm font-bold text-slate-900">
                        Tube {tube.tubeNumber}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({tubeColor.labelId} / {tube.color})
                      </span>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      {tube.cores.filter((c) => c.status === 'USED').length}/{tube.cores.length} USED
                    </span>
                  </div>

                  {visibleCores.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-400">
                      Tidak ada core berstatus {statusFilter} pada tube ini.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
                      {visibleCores.map((core) => {
                        const cMeta = getFiberColorMeta(core.color);
                        const activeSplice = spliceByCoreId.get(core.id);
                        const isBranchCore =
                          activeSplice !== undefined &&
                          activeSplice.coreA.id !== core.id &&
                          activeSplice.coreB?.id !== core.id;
                        const partner =
                          activeSplice &&
                          (activeSplice.coreA.id === core.id
                            ? (activeSplice.coreB ?? null)
                            : activeSplice.coreA);

                        const cardStyle =
                          core.status === 'USED'
                            ? 'border-emerald-300 bg-emerald-50/40'
                            : core.status === 'DAMAGED'
                              ? 'border-rose-300 bg-rose-50/40'
                              : core.status === 'RESERVED'
                                ? 'border-amber-300 bg-amber-50/40'
                                : 'border-slate-200 bg-white';

                        return (
                          <div
                            key={core.id}
                            className={`flex flex-col justify-between gap-2 rounded-xl border p-3 transition-shadow hover:shadow-xs ${cardStyle}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-black/15 text-[11px] font-bold shadow-2xs"
                                  style={{
                                    backgroundColor: cMeta.hex,
                                    color:
                                      core.color === 'WHITE' ||
                                      core.color === 'YELLOW' ||
                                      core.color === 'AQUA'
                                        ? '#0f172a'
                                        : '#ffffff',
                                  }}
                                >
                                  {core.coreNumber}
                                </span>
                                <div>
                                  <div className="text-xs font-bold text-slate-900">
                                    Core {core.coreNumber}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {cMeta.labelId}
                                  </div>
                                </div>
                              </div>
                              <CoreStatusBadge status={core.status} />
                            </div>

                            {activeSplice ? (
                              <div className="rounded-lg bg-white/90 px-2.5 py-1.5 text-[11px] text-slate-700 border border-emerald-200 space-y-0.5">
                                {activeSplice.name ? (
                                  <div className="font-semibold text-slate-900 truncate" title={activeSplice.name}>
                                    {activeSplice.name} (#{activeSplice.id})
                                  </div>
                                ) : null}
                                <div>
                                  <span className="font-semibold text-emerald-800">
                                    {isBranchCore ? 'Cabang' : 'Tersambung'} di {activeSplice.closure.code}:
                                  </span>{' '}
                                  {partner
                                    ? `→ ${partner.cable.code} T${partner.tubeNumber}/C${partner.coreNumber}`
                                    : activeSplice.targetSiteB
                                      ? `→ Site ${activeSplice.targetSiteB.name} (${activeSplice.targetSiteB.type})`
                                      : 'Endpoint Site'}
                                </div>
                                {(activeSplice.branches?.length ?? 0) > 0 && (
                                  <div className="text-[10px] text-violet-700 font-medium">
                                    +{activeSplice.branches?.length} branching aktif
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-500">
                                {core.status === 'FREE'
                                  ? 'Belum digunakan pada sambungan mana pun.'
                                  : core.status === 'USED'
                                    ? 'Ditandai USED secara manual.'
                                    : core.status === 'RESERVED'
                                      ? 'Dicadangkan untuk layanan.'
                                      : 'Core rusak / tidak layak pakai.'}
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                              {canEdit ? (
                                <select
                                  aria-label={`Ubah status Core ${core.coreNumber}`}
                                  disabled={updatingCoreId === core.id}
                                  value={core.status}
                                  onChange={(e) =>
                                    handleChangeCoreStatus(core, e.target.value as CoreStatus)
                                  }
                                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-blue-500 focus:outline-none disabled:opacity-50"
                                >
                                  {CORE_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[11px] text-slate-400">Read-only</span>
                              )}

                              {onTraceCore ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onTraceCore(core.id);
                                  }}
                                  className="rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-700"
                                >
                                  Lacak Core
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
