'use client';

import { useEffect, useState } from 'react';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import type {
  Cable,
  CableEndInput,
  CableType,
  Closure,
  CoreStatus,
  Site,
  Splice,
  UpdateCablePayload,
} from '@/lib/types';
import { ModalDialog } from '../ui/ModalDialog';
import { CableTypeBadge } from '../ui/StatusBadge';
import { CoreMatrixModal } from './CoreMatrixModal';

interface CablesViewProps {
  apiConfig: ApiClientConfig;
  cables: Cable[];
  sites: Site[];
  closures: Closure[];
  splices: Splice[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onTraceCore?: (coreId: number) => void;
}

type EndKind = 'SITE' | 'CLOSURE';

interface EndSelectorState {
  kind: EndKind;
  id: string;
}

export function CablesView({
  apiConfig,
  cables,
  sites,
  closures,
  splices,
  canEdit,
  onRefresh,
  onNotify,
  onTraceCore,
}: CablesViewProps) {
  const [search, setSearch] = useState('');
  const [detailedCables, setDetailedCables] = useState<Record<number, Cable>>({});

  // Modal Tambah / Edit Kabel
  const [cableModalOpen, setCableModalOpen] = useState(false);
  const [editingCable, setEditingCable] = useState<Cable | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [cableType, setCableType] = useState<CableType>('UNDERGROUND');
  const [tubeCount, setTubeCount] = useState('2');
  const [coresPerTube, setCoresPerTube] = useState('12');
  const [lengthM, setLengthM] = useState('');
  const [installedAt, setInstalledAt] = useState('');
  const [endA, setEndA] = useState<EndSelectorState>({ kind: 'SITE', id: '' });
  const [endB, setEndB] = useState<EndSelectorState>({ kind: 'CLOSURE', id: '' });
  const [saving, setSaving] = useState(false);

  // Modal Matriks Core
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [matrixCable, setMatrixCable] = useState<Cable | null>(null);

  // Muat detail tube & core untuk tiap kabel agar status core individual akurat di tabel utama
  useEffect(() => {
    let active = true;
    const loadAllDetails = async () => {
      const entries = await Promise.all(
        cables.map(async (c) => {
          if (c.tubes && c.tubes.length > 0) return [c.id, c] as const;
          try {
            const full = await apiClient.getCable(apiConfig, c.id);
            return [c.id, full] as const;
          } catch {
            return [c.id, c] as const;
          }
        }),
      );
      if (!active) return;
      const map: Record<number, Cable> = {};
      for (const [id, c] of entries) map[id] = c;
      setDetailedCables(map);
    };
    loadAllDetails();
    return () => {
      active = false;
    };
  }, [cables, apiConfig]);

  const cableHasSplices = (cableId: number) =>
    splices.some((s) => s.coreA.cable.id === cableId || s.coreB.cable.id === cableId);

  const openCreate = () => {
    setEditingCable(null);
    setCode('');
    setName('');
    setCableType('UNDERGROUND');
    setTubeCount('2');
    setCoresPerTube('12');
    setLengthM('');
    setInstalledAt('');
    setEndA({ kind: 'SITE', id: sites[0] ? String(sites[0].id) : '' });
    setEndB({
      kind: closures[0] ? 'CLOSURE' : 'SITE',
      id: closures[0] ? String(closures[0].id) : sites[1] ? String(sites[1].id) : '',
    });
    setCableModalOpen(true);
  };

  const openEdit = (cable: Cable) => {
    const full = detailedCables[cable.id] ?? cable;
    setEditingCable(full);
    setCode(full.code);
    setName(full.name);
    setCableType(full.cableType);
    setTubeCount(String(full.tubeCount));
    setCoresPerTube(String(Math.round(full.coreCount / Math.max(full.tubeCount, 1))));
    setLengthM(full.lengthM != null ? String(full.lengthM) : '');
    setInstalledAt(full.installedAt ? full.installedAt.slice(0, 10) : '');

    const rawA = full.ends.find((e) => e.endLabel === 'A');
    const rawB = full.ends.find((e) => e.endLabel === 'B');
    setEndA(
      rawA?.closureId != null
        ? { kind: 'CLOSURE', id: String(rawA.closureId) }
        : { kind: 'SITE', id: rawA?.siteId != null ? String(rawA.siteId) : '' },
    );
    setEndB(
      rawB?.closureId != null
        ? { kind: 'CLOSURE', id: String(rawB.closureId) }
        : { kind: 'SITE', id: rawB?.siteId != null ? String(rawB.siteId) : '' },
    );
    setCableModalOpen(true);
  };

  const toEndInput = (st: EndSelectorState): CableEndInput | null => {
    if (!st.id) return null;
    const num = Number(st.id);
    if (Number.isNaN(num)) return null;
    return st.kind === 'SITE' ? { siteId: num } : { closureId: num };
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      onNotify('error', 'Kode dan nama kabel wajib diisi.');
      return;
    }

    const parsedEndA = toEndInput(endA);
    const parsedEndB = toEndInput(endB);
    if (!parsedEndA || !parsedEndB) {
      onNotify('error', 'Ujung A dan Ujung B wajib dipilih (Site atau Closure).');
      return;
    }

    const parsedLength = lengthM.trim() === '' ? undefined : Number(lengthM);
    if (parsedLength !== undefined && (Number.isNaN(parsedLength) || parsedLength < 0)) {
      onNotify('error', 'Panjang kabel harus angka >= 0 meter.');
      return;
    }

    setSaving(true);
    try {
      if (editingCable) {
        const hasSplices = cableHasSplices(editingCable.id);
        const payload: UpdateCablePayload = {
          code: code.trim(),
          name: name.trim(),
          cableType,
          lengthM: parsedLength,
          installedAt: installedAt ? new Date(`${installedAt}T00:00:00.000Z`).toISOString() : undefined,
        };
        if (!hasSplices) {
          payload.endA = parsedEndA;
          payload.endB = parsedEndB;
        }

        const updated = await apiClient.updateCable(apiConfig, editingCable.id, payload);
        setDetailedCables((prev) => ({ ...prev, [updated.id]: updated }));
        if (matrixCable?.id === updated.id) {
          setMatrixCable(updated);
        }
        onNotify('success', `Kabel "${updated.code} - ${updated.name}" berhasil diperbarui.`);
      } else {
        const tc = Number(tubeCount);
        const cpt = Number(coresPerTube);
        if (!Number.isInteger(tc) || tc < 1 || tc > 48) {
          onNotify('error', 'Jumlah tube harus antara 1 sampai 48.');
          setSaving(false);
          return;
        }
        if (!Number.isInteger(cpt) || cpt < 1 || cpt > 24) {
          onNotify('error', 'Jumlah core per tube harus antara 1 sampai 24.');
          setSaving(false);
          return;
        }

        const created = await apiClient.createCable(apiConfig, {
          code: code.trim(),
          name: name.trim(),
          cableType,
          tubeCount: tc,
          coresPerTube: cpt,
          lengthM: parsedLength,
          installedAt: installedAt ? new Date(`${installedAt}T00:00:00.000Z`).toISOString() : undefined,
          endA: parsedEndA,
          endB: parsedEndB,
        });
        setDetailedCables((prev) => ({ ...prev, [created.id]: created }));
        onNotify(
          'success',
          `Kabel "${created.code}" (${created.coreCount} core) berhasil dibuat.`,
        );
      }

      setCableModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data kabel.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cable: Cable) => {
    if (!window.confirm(`Hapus kabel "${cable.code} - ${cable.name}"?`)) return;
    try {
      await apiClient.deleteCable(apiConfig, cable.id);
      onNotify('success', `Kabel "${cable.code}" berhasil dihapus.`);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus kabel.');
    }
  };

  const openCoreMatrix = async (cable: Cable) => {
    setMatrixOpen(true);
    const cached = detailedCables[cable.id];
    if (cached?.tubes && cached.tubes.length > 0) {
      setMatrixCable(cached);
    } else {
      setMatrixCable(null);
      try {
        const full = await apiClient.getCable(apiConfig, cable.id);
        setDetailedCables((prev) => ({ ...prev, [full.id]: full }));
        setMatrixCable(full);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Gagal memuat detail core.');
        setMatrixOpen(false);
      }
    }
  };

  const formatEndLabel = (cable: Cable, label: 'A' | 'B') => {
    const end = cable.ends.find((e) => e.endLabel === label);
    if (!end) return '-';
    if (end.site) return `${end.site.name} (${end.site.type})`;
    if (end.closure) return `${end.closure.code} — ${end.closure.name}`;
    if (end.siteId) {
      const s = sites.find((x) => x.id === end.siteId);
      return s ? `${s.name} (${s.type})` : `Site #${end.siteId}`;
    }
    if (end.closureId) {
      const c = closures.find((x) => x.id === end.closureId);
      return c ? `${c.code} — ${c.name}` : `Closure #${end.closureId}`;
    }
    return '-';
  };

  const getCoreStats = (cable: Cable) => {
    const full = detailedCables[cable.id] ?? cable;
    const stats: Record<CoreStatus, number> = { FREE: 0, USED: 0, RESERVED: 0, DAMAGED: 0 };
    const cores = (full.tubes ?? []).flatMap((t) => t.cores);
    for (const core of cores) {
      stats[core.status]++;
    }
    return { stats, loaded: cores.length > 0 };
  };

  const filteredCables = cables.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.cableType.toLowerCase().includes(q)
    );
  });

  const editingLockedEnds = editingCable ? cableHasSplices(editingCable.id) : false;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Manajemen Kabel &amp; Status Core</h2>
          <p className="text-sm text-slate-600">
            Kelola data kabel (termasuk Edit &amp; Update langsung) serta pantau status penggunaan tiap <span className="font-semibold">Core secara individual</span> (USED / FREE / RESERVED / DAMAGED).
          </p>
        </div>

        {canEdit ? (
          <button
            type="button"
            onClick={openCreate}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors"
          >
            + Tambah Kabel
          </button>
        ) : null}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari kode kabel (mis. KBL-001), nama kabel, atau tipe..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
        />
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Tabel daftar kabel"
        className="table-scroll-region rounded-2xl border border-slate-200 bg-white shadow-xs"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr className="border-b border-slate-200">
              <th className="px-4 py-3">Kode &amp; Nama Kabel</th>
              <th className="px-4 py-3">Tipe</th>
              <th className="px-4 py-3">Ujung A ↔ Ujung B</th>
              <th className="px-4 py-3">Panjang</th>
              <th className="px-4 py-3">Kapasitas &amp; Status Core Individual</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredCables.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Belum ada data kabel yang sesuai.
                </td>
              </tr>
            ) : (
              filteredCables.map((cable) => {
                const { stats, loaded } = getCoreStats(cable);
                const full = detailedCables[cable.id] ?? cable;
                const firstCores = (full.tubes ?? []).flatMap((t) => t.cores).slice(0, 12);

                return (
                  <tr key={cable.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-4 py-3.5">
                      <div className="font-mono text-sm font-bold text-blue-700">{cable.code}</div>
                      <div className="font-medium text-slate-900">{cable.name}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {cable.tubeCount} Tube • {cable.coreCount} Core
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <CableTypeBadge type={cable.cableType} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 space-y-1">
                      <div>
                        <span className="inline-block w-5 font-bold text-slate-500">A:</span>
                        <span className="font-medium">{formatEndLabel(cable, 'A')}</span>
                      </div>
                      <div>
                        <span className="inline-block w-5 font-bold text-slate-500">B:</span>
                        <span className="font-medium">{formatEndLabel(cable, 'B')}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                      {cable.lengthM != null ? `${cable.lengthM.toLocaleString('id-ID')} m` : '-'}
                    </td>
                    <td className="px-4 py-3.5 min-w-[240px]">
                      {loaded ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                              USED: {stats.USED}
                            </span>
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-700">
                              FREE: {stats.FREE}
                            </span>
                            {stats.RESERVED > 0 ? (
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-amber-800">
                                RESERVED: {stats.RESERVED}
                              </span>
                            ) : null}
                            {stats.DAMAGED > 0 ? (
                              <span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-rose-800">
                                DAMAGED: {stats.DAMAGED}
                              </span>
                            ) : null}
                          </div>
                          {/* Mini strip status per individual core (12 core pertama) */}
                          <div
                            className="flex flex-wrap gap-1"
                            title="Pratinjau status individual Core 1..12"
                          >
                            {firstCores.map((core) => (
                              <span
                                key={core.id}
                                title={`Core ${core.coreNumber}: ${core.status}`}
                                className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded px-1 text-[10px] font-bold border ${
                                  core.status === 'USED'
                                    ? 'border-emerald-400 bg-emerald-500 text-white'
                                    : core.status === 'DAMAGED'
                                      ? 'border-rose-400 bg-rose-500 text-white'
                                      : core.status === 'RESERVED'
                                        ? 'border-amber-400 bg-amber-400 text-slate-950'
                                        : 'border-slate-300 bg-white text-slate-600'
                                }`}
                              >
                                {core.coreNumber}
                              </span>
                            ))}
                            {cable.coreCount > 12 ? (
                              <span className="self-center text-[10px] text-slate-400">
                                +{cable.coreCount - 12}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Memuat rincian core...</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openCoreMatrix(cable)}
                          className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                        >
                          Detail Core
                        </button>
                        {canEdit ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(cable)}
                              className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(cable)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Hapus
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit & Update Kabel */}
      <ModalDialog
        open={cableModalOpen}
        onClose={() => setCableModalOpen(false)}
        title={editingCable ? `Edit Kabel: ${editingCable.code}` : 'Tambah Kabel Baru'}
        subtitle={
          editingCable
            ? 'Perbarui data kabel dan simpan. Perubahan akan langsung tercermin pada daftar, koneksi, dan topologi.'
            : 'Tube dan Core dengan warna standar TIA-598 akan dibuat otomatis.'
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cbl-code" className="block text-sm font-medium text-slate-700">
                Kode Kabel <span className="text-rose-600">*</span>
              </label>
              <input
                id="cbl-code"
                type="text"
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="KBL-005"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cbl-type" className="block text-sm font-medium text-slate-700">
                Tipe Kabel
              </label>
              <select
                id="cbl-type"
                value={cableType}
                onChange={(e) => setCableType(e.target.value as CableType)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="UNDERGROUND">UNDERGROUND (Tanam)</option>
                <option value="AERIAL">AERIAL (Udara)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="cbl-name" className="block text-sm font-medium text-slate-700">
              Nama Kabel <span className="text-rose-600">*</span>
            </label>
            <input
              id="cbl-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="POP Utama - Closure Jl. Merdeka"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cbl-tubes" className="block text-sm font-medium text-slate-700">
                Jumlah Tube
              </label>
              <input
                id="cbl-tubes"
                type="number"
                min={1}
                max={48}
                disabled={Boolean(editingCable)}
                value={tubeCount}
                onChange={(e) => setTubeCount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cbl-cores" className="block text-sm font-medium text-slate-700">
                Core per Tube
              </label>
              <input
                id="cbl-cores"
                type="number"
                min={1}
                max={24}
                disabled={Boolean(editingCable)}
                value={coresPerTube}
                onChange={(e) => setCoresPerTube(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
          {editingCable ? (
            <p className="text-[11px] text-slate-500 -mt-2">
              Struktur jumlah Tube &amp; Core tidak dapat diubah setelah kabel dibuat.
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cbl-length" className="block text-sm font-medium text-slate-700">
                Panjang Kabel (meter)
              </label>
              <input
                id="cbl-length"
                type="number"
                min={0}
                value={lengthM}
                onChange={(e) => setLengthM(e.target.value)}
                placeholder="1500"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cbl-date" className="block text-sm font-medium text-slate-700">
                Tanggal Pasang
              </label>
              <input
                id="cbl-date"
                type="date"
                value={installedAt}
                onChange={(e) => setInstalledAt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Pilihan Ujung A dan Ujung B */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Titik Terminasi Ujung Kabel
              </span>
              {editingLockedEnds ? (
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  Ujung terkunci (kabel memiliki splice aktif)
                </span>
              ) : null}
            </div>

            {(
              [
                { label: 'Ujung A', state: endA, setState: setEndA },
                { label: 'Ujung B', state: endB, setState: setEndB },
              ] as const
            ).map(({ label, state, setState }) => (
              <div key={label} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  aria-label={`Jenis ${label}`}
                  disabled={editingLockedEnds}
                  value={state.kind}
                  onChange={(e) => {
                    const kind = e.target.value as EndKind;
                    const firstId =
                      kind === 'SITE'
                        ? sites[0]
                          ? String(sites[0].id)
                          : ''
                        : closures[0]
                          ? String(closures[0].id)
                          : '';
                    setState({ kind, id: firstId });
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="SITE">{label}: Site</option>
                  <option value="CLOSURE">{label}: Closure</option>
                </select>

                <select
                  aria-label={`Lokasi ${label}`}
                  disabled={editingLockedEnds}
                  value={state.id}
                  onChange={(e) => setState({ ...state, id: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="">
                    -- Pilih {state.kind === 'SITE' ? 'Site' : 'Closure'} --
                  </option>
                  {state.kind === 'SITE'
                    ? sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.type})
                        </option>
                      ))
                    : closures.map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          {cl.code} — {cl.name}
                        </option>
                      ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCableModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : editingCable ? 'Perbarui Kabel' : 'Buat Kabel'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Detail Core Individual */}
      <CoreMatrixModal
        open={matrixOpen}
        cable={matrixCable}
        splices={splices}
        apiConfig={apiConfig}
        canEdit={canEdit}
        onClose={() => setMatrixOpen(false)}
        onCableUpdated={(updated) => {
          setDetailedCables((prev) => ({ ...prev, [updated.id]: updated }));
          setMatrixCable(updated);
        }}
        onRefresh={onRefresh}
        onNotify={onNotify}
        onTraceCore={onTraceCore}
      />
    </div>
  );
}
