'use client';

import { useEffect, useState } from 'react';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import { getFiberColorMeta } from '@/lib/fiber-colors';
import type {
  Cable,
  Circuit,
  Client,
  ClosureCoresResponse,
  Site,
  Splice,
  SpliceType,
} from '@/lib/types';
import { ModalDialog } from '../ui/ModalDialog';
import { CoreStatusBadge } from '../ui/StatusBadge';

interface ConnectionsViewProps {
  apiConfig: ApiClientConfig;
  splices: Splice[];
  cables: Cable[];
  sites: Site[];
  clients: Client[];
  circuits: Circuit[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ConnectionsView({
  apiConfig,
  splices,
  cables,
  sites,
  clients,
  circuits,
  canEdit,
  onRefresh,
  onNotify,
}: ConnectionsViewProps) {
  const [subTab, setSubTab] = useState<'splices' | 'circuits'>('splices');
  const [closureFilter, setClosureFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  // Modal Tambah Sambungan (Connection / Splice)
  const [spliceModalOpen, setSpliceModalOpen] = useState(false);
  const [selectedClosureId, setSelectedClosureId] = useState<string>('');
  const [closureCoresData, setClosureCoresData] = useState<ClosureCoresResponse | null>(null);
  const [loadingClosureCores, setLoadingClosureCores] = useState(false);

  // Pilihan Kabel A & Kabel B (harus berisi DATA KABEL, bukan Closure)
  const [cableAId, setCableAId] = useState<string>('');
  const [coreAId, setCoreAId] = useState<string>('');
  const [cableBId, setCableBId] = useState<string>('');
  const [coreBId, setCoreBId] = useState<string>('');
  const [spliceType, setSpliceType] = useState<SpliceType>('FUSION');
  const [lossDb, setLossDb] = useState('0.05');
  const [trayNo, setTrayNo] = useState('1');
  const [note, setNote] = useState('');
  const [savingSplice, setSavingSplice] = useState(false);
  const [spliceError, setSpliceError] = useState<string | null>(null);

  // Modal Tambah Circuit / Client
  const [circuitModalOpen, setCircuitModalOpen] = useState(false);
  const [circName, setCircName] = useState('');
  const [circSiteA, setCircSiteA] = useState('');
  const [circSiteB, setCircSiteB] = useState('');
  const [circClientId, setCircClientId] = useState('');
  const [circNote, setCircNote] = useState('');
  const [savingCircuit, setSavingCircuit] = useState(false);
  const [circuitError, setCircuitError] = useState<string | null>(null);

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientSiteId, setClientSiteId] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  const closureSites = sites.filter((s) => s.type === 'CLOSURE');
  const spliceLocationOptions =
    closureSites.length > 0
      ? [...closureSites, ...sites.filter((s) => s.type !== 'CLOSURE')]
      : sites;

  // Muat daftar kabel & core yang berujung di Closure terpilih setiap kali Closure berubah
  useEffect(() => {
    if (!spliceModalOpen || !selectedClosureId) {
      return;
    }

    let active = true;
    apiClient
      .getClosureCores(apiConfig, Number(selectedClosureId))
      .then((res) => {
        if (!active) return;
        setClosureCoresData(res);

        // Otomatis pilih kabel pertama & kedua yang tersedia di closure ini (jika ada)
        const availableCables = res.cables;
        const firstCable = availableCables[0]?.cable.id ? String(availableCables[0].cable.id) : '';
        const secondCable =
          availableCables[1]?.cable.id
            ? String(availableCables[1].cable.id)
            : firstCable;
        setCableAId(firstCable);
        setCableBId(secondCable);
        setCoreAId('');
        setCoreBId('');
      })
      .catch((err) => {
        if (!active) return;
        onNotify(
          'error',
          err instanceof Error ? err.message : 'Gagal memuat daftar kabel pada closure.',
        );
      })
      .finally(() => {
        if (active) setLoadingClosureCores(false);
      });

    return () => {
      active = false;
    };
  }, [spliceModalOpen, selectedClosureId, apiConfig, onNotify]);

  const openCreateSplice = () => {
    const defaultSite = closureSites[0] ?? sites[0];
    const defaultClosure = defaultSite ? String(defaultSite.id) : '';
    setSpliceError(null);
    setClosureCoresData(null);
    setLoadingClosureCores(Boolean(defaultClosure));
    setSelectedClosureId(defaultClosure);
    setCableAId('');
    setCoreAId('');
    setCableBId('');
    setCoreBId('');
    setSpliceType('FUSION');
    setLossDb('0.05');
    setTrayNo('1');
    setNote('');
    setSpliceModalOpen(true);
  };

  const cableOptionsAtClosure =
    spliceModalOpen && selectedClosureId ? (closureCoresData?.cables ?? []) : [];

  const getCoresForSelectedCable = (selectedCableId: string) => {
    const entry = cableOptionsAtClosure.find((c) => String(c.cable.id) === selectedCableId);
    if (!entry) return [];
    return entry.tubes.flatMap((t) =>
      t.cores.map((core) => ({
        ...core,
        tubeNumber: t.tubeNumber,
        tubeColor: t.color,
      })),
    );
  };

  const coresA = getCoresForSelectedCable(cableAId);
  const coresB = getCoresForSelectedCable(cableBId);

  const handleSaveSplice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpliceError(null);
    if (!selectedClosureId) {
      const msg = 'Pilih lokasi Site Closure terlebih dahulu.';
      setSpliceError(msg);
      onNotify('error', msg);
      return;
    }
    if (!cableAId || !cableBId) {
      const msg = 'Pilih Kabel A dan Kabel B terlebih dahulu.';
      setSpliceError(msg);
      onNotify('error', msg);
      return;
    }
    if (!coreAId || !coreBId) {
      const msg = 'Pilih Core A dan Core B yang akan disambungkan.';
      setSpliceError(msg);
      onNotify('error', msg);
      return;
    }
    if (coreAId === coreBId) {
      const msg = 'Core A dan Core B tidak boleh sama.';
      setSpliceError(msg);
      onNotify('error', msg);
      return;
    }

    setSavingSplice(true);
    try {
      await apiClient.createSplice(apiConfig, {
        closureId: Number(selectedClosureId),
        coreAId: Number(coreAId),
        coreBId: Number(coreBId),
        spliceType,
        lossDb: lossDb.trim() === '' ? undefined : Number(lossDb),
        trayNo: trayNo.trim() === '' ? undefined : Number(trayNo),
        note: note.trim() || undefined,
      });
      onNotify('success', 'Sambungan (Connection) berhasil disimpan. Status kedua Core otomatis menjadi USED.');
      setSpliceModalOpen(false);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan sambungan.';
      setSpliceError(msg);
      onNotify('error', msg);
    } finally {
      setSavingSplice(false);
    }
  };

  const handleDeleteSplice = async (sp: Splice) => {
    if (
      !window.confirm(
        `Putus sambungan ${sp.coreA.cable.code} (T${sp.coreA.tubeNumber}/C${sp.coreA.coreNumber}) ↔ ${sp.coreB.cable.code} (T${sp.coreB.tubeNumber}/C${sp.coreB.coreNumber}) di ${sp.closure.code}?`,
      )
    ) {
      return;
    }
    try {
      await apiClient.deleteSplice(apiConfig, sp.id);
      onNotify('success', 'Sambungan berhasil dihapus. Core yang tidak terpakai kembali menjadi FREE.');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus sambungan.');
    }
  };

  const handleSaveCircuit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCircuitError(null);
    if (!circName.trim() || !circSiteA || !circSiteB) {
      const msg = 'Nama circuit, Site A, dan Site B wajib diisi.';
      setCircuitError(msg);
      onNotify('error', msg);
      return;
    }
    if (circSiteA === circSiteB) {
      const msg = 'Site A dan Site B tidak boleh sama.';
      setCircuitError(msg);
      onNotify('error', msg);
      return;
    }
    setSavingCircuit(true);
    try {
      await apiClient.createCircuit(apiConfig, {
        name: circName.trim(),
        siteAId: Number(circSiteA),
        siteBId: Number(circSiteB),
        clientId: circClientId ? Number(circClientId) : undefined,
        note: circNote.trim() || undefined,
      });
      onNotify('success', `Circuit "${circName.trim()}" berhasil ditambahkan.`);
      setCircuitModalOpen(false);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat circuit.';
      setCircuitError(msg);
      onNotify('error', msg);
    } finally {
      setSavingCircuit(false);
    }
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setClientError(null);
    if (!clientName.trim() || !clientSiteId) {
      const msg = 'Nama client dan Site wajib diisi.';
      setClientError(msg);
      onNotify('error', msg);
      return;
    }
    setSavingClient(true);
    try {
      await apiClient.createClient(apiConfig, {
        name: clientName.trim(),
        siteId: Number(clientSiteId),
      });
      onNotify('success', `Client "${clientName.trim()}" berhasil ditambahkan.`);
      setClientModalOpen(false);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat client.';
      setClientError(msg);
      onNotify('error', msg);
    } finally {
      setSavingClient(false);
    }
  };

  const filteredSplices = splices.filter((s) => {
    if (closureFilter && String(s.closure.id) !== closureFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.closure.code.toLowerCase().includes(q) ||
      s.closure.name.toLowerCase().includes(q) ||
      s.coreA.cable.code.toLowerCase().includes(q) ||
      s.coreB.cable.code.toLowerCase().includes(q) ||
      (s.note ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Connection — Sambungan Kabel (Splice) &amp; Circuit
          </h2>
          <p className="text-sm text-slate-600">
            Hubungkan antar <span className="font-semibold">Kabel &amp; Core</span> pada titik Closure, atau kelola layanan Circuit pelanggan antar Site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setSubTab('splices')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                subTab === 'splices'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sambungan Kabel ({splices.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('circuits')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                subTab === 'circuits'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Circuit &amp; Client ({circuits.length})
            </button>
          </div>

          {canEdit && subTab === 'splices' ? (
            <button
              type="button"
              onClick={openCreateSplice}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              + Buat Sambungan Kabel
            </button>
          ) : null}

          {canEdit && subTab === 'circuits' ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setClientError(null);
                  setClientName('');
                  setClientSiteId(sites[0] ? String(sites[0].id) : '');
                  setClientModalOpen(true);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                + Client
              </button>
              <button
                type="button"
                onClick={() => {
                  setCircuitError(null);
                  setCircName('');
                  setCircSiteA(sites[0] ? String(sites[0].id) : '');
                  setCircSiteB(sites[1] ? String(sites[1].id) : '');
                  setCircClientId('');
                  setCircNote('');
                  setCircuitModalOpen(true);
                }}
                className="rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                + Circuit
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {subTab === 'splices' ? (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode kabel (KBL-001), kode closure (CL-001), atau catatan..."
              className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <select
              aria-label="Filter site atau closure"
              value={closureFilter}
              onChange={(e) => setClosureFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="">Semua Lokasi (Site / Closure)</option>
              {spliceLocationOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.type})
                </option>
              ))}
            </select>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="Tabel sambungan kabel"
            className="table-scroll-region rounded-2xl border border-slate-200 bg-white shadow-xs"
          >
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Closure</th>
                  <th className="px-4 py-3">Kabel &amp; Core A</th>
                  <th className="px-4 py-3">Kabel &amp; Core B</th>
                  <th className="px-4 py-3">Tipe &amp; Tray</th>
                  <th className="px-4 py-3">Loss (dB)</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSplices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Belum ada sambungan kabel yang tercatat.
                    </td>
                  </tr>
                ) : (
                  filteredSplices.map((sp) => {
                    const colorA = getFiberColorMeta(sp.coreA.coreColor);
                    const colorB = getFiberColorMeta(sp.coreB.coreColor);
                    return (
                      <tr key={sp.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {sp.closure.name}
                          </div>
                          <div className="font-mono text-[11px] font-semibold text-amber-700">
                            {sp.closure.code}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-bold text-blue-700">
                            {sp.coreA.cable.code}{' '}
                            <span className="font-normal text-slate-500">
                              ({sp.coreA.cable.name})
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-xs">
                            <span
                              className="h-3 w-3 rounded-full border border-black/15"
                              style={{ backgroundColor: colorA.hex }}
                            />
                            <span>
                              Tube {sp.coreA.tubeNumber} / Core {sp.coreA.coreNumber} (
                              {colorA.labelId})
                            </span>
                            <CoreStatusBadge status={sp.coreA.status} />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-bold text-blue-700">
                            {sp.coreB.cable.code}{' '}
                            <span className="font-normal text-slate-500">
                              ({sp.coreB.cable.name})
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-xs">
                            <span
                              className="h-3 w-3 rounded-full border border-black/15"
                              style={{ backgroundColor: colorB.hex }}
                            />
                            <span>
                              Tube {sp.coreB.tubeNumber} / Core {sp.coreB.coreNumber} (
                              {colorB.labelId})
                            </span>
                            <CoreStatusBadge status={sp.coreB.status} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <div className="font-semibold">{sp.spliceType}</div>
                          <div className="text-slate-500">
                            Tray: {sp.trayNo ?? '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {sp.lossDb != null ? `${sp.lossDb} dB` : '-'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteSplice(sp)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Putus / Hapus
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Hanya Lihat</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 font-semibold text-slate-900">
              Daftar Circuit Layanan
            </div>
            <div className="table-scroll-region">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50/60 text-xs font-semibold uppercase text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5">Nama Circuit</th>
                    <th className="px-4 py-2.5">Site A ↔ Site B</th>
                    <th className="px-4 py-2.5">Client</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {circuits.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                        Belum ada data circuit.
                      </td>
                    </tr>
                  ) : (
                    circuits.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          <div>{c.name}</div>
                          {c.note ? <div className="text-xs font-normal text-slate-500">{c.note}</div> : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {c.siteA?.name ?? `Site #${c.siteAId}`} ↔{' '}
                          {c.siteB?.name ?? `Site #${c.siteBId}`}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {c.client?.name ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Hapus circuit "${c.name}"?`)) return;
                                await apiClient.deleteCircuit(apiConfig, c.id);
                                onNotify('success', `Circuit "${c.name}" dihapus.`);
                                await onRefresh();
                              }}
                              className="rounded-lg border border-rose-200 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
                            >
                              Hapus
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 font-semibold text-slate-900">
              Daftar Client ({clients.length})
            </div>
            <ul className="divide-y divide-slate-100 text-sm">
              {clients.map((cl) => (
                <li key={cl.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="font-semibold text-slate-900">{cl.name}</div>
                    <div className="text-xs text-slate-500">
                      Site: {cl.site?.name ?? `Site #${cl.siteId}`}
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    {cl.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Modal Tambah Sambungan — Dropdown Kabel terisi data CABLES (bukan Closure) */}
      <ModalDialog
        open={spliceModalOpen}
        onClose={() => setSpliceModalOpen(false)}
        title="Buat Sambungan Kabel (Connection / Splice)"
        subtitle="Pilih Closure lokasi sambung, lalu pilih Kabel A & Kabel B beserta Core masing-masing."
        maxWidthClass="w-[min(95vw,48rem)]"
      >
        <form onSubmit={handleSaveSplice} className="space-y-4">
          {spliceError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {spliceError}
            </div>
          ) : null}
          <div>
            <label htmlFor="sp-closure" className="block text-sm font-medium text-slate-700">
              1. Lokasi Titik Sambung (Site Closure) <span className="text-rose-600">*</span>
            </label>
            <select
              id="sp-closure"
              required
              autoFocus
              value={selectedClosureId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedClosureId(val);
                setClosureCoresData(null);
                setLoadingClosureCores(Boolean(val));
                setSpliceError(null);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">-- Pilih Lokasi Site / Closure --</option>
              {spliceLocationOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.type})
                </option>
              ))}
            </select>
          </div>

          {loadingClosureCores ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-500">
              Memuat daftar Kabel yang berujung di Closure ini...
            </div>
          ) : selectedClosureId && cableOptionsAtClosure.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <div className="font-semibold">Belum ada Kabel yang terhubung ke Closure ini.</div>
              <p className="mt-1 text-xs text-amber-800">
                Pastikan di menu <strong>Kabel</strong> terdapat kabel yang Ujung A atau Ujung B-nya diarahkan ke Closure ini. (Total kabel terdaftar di sistem: {cables.length} kabel).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Sisi Kabel A */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-blue-800">
                  2A. Pilih Kabel A &amp; Core A
                </div>
                <div>
                  <label htmlFor="sp-cable-a" className="block text-xs font-semibold text-slate-700">
                    Kabel A (Sumber Data: Cables)
                  </label>
                  <select
                    id="sp-cable-a"
                    required
                    value={cableAId}
                    onChange={(e) => {
                      setCableAId(e.target.value);
                      setCoreAId('');
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- Pilih Kabel A --</option>
                    {cableOptionsAtClosure.map((entry) => {
                      const freeCount = entry.tubes
                        .flatMap((t) => t.cores)
                        .filter((c) => c.status === 'FREE').length;
                      return (
                        <option key={`${entry.cable.id}-${entry.endLabel}`} value={entry.cable.id}>
                          {entry.cable.code} — {entry.cable.name} (Ujung {entry.endLabel}, {freeCount} FREE)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label htmlFor="sp-core-a" className="block text-xs font-semibold text-slate-700">
                    Core A
                  </label>
                  <select
                    id="sp-core-a"
                    required
                    disabled={!cableAId}
                    value={coreAId}
                    onChange={(e) => setCoreAId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- Pilih Core A --</option>
                    {coresA.map((core) => {
                      const disabled = core.status === 'DAMAGED' || core.spliceId !== null;
                      return (
                        <option key={core.id} value={core.id} disabled={disabled}>
                          T{core.tubeNumber} / Core {core.coreNumber} ({getFiberColorMeta(core.color).labelId}) — {core.status}
                          {core.spliceId !== null ? ' [Sudah Disambung]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Sisi Kabel B */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  2B. Pilih Kabel B &amp; Core B
                </div>
                <div>
                  <label htmlFor="sp-cable-b" className="block text-xs font-semibold text-slate-700">
                    Kabel B (Sumber Data: Cables)
                  </label>
                  <select
                    id="sp-cable-b"
                    required
                    value={cableBId}
                    onChange={(e) => {
                      setCableBId(e.target.value);
                      setCoreBId('');
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- Pilih Kabel B --</option>
                    {cableOptionsAtClosure.map((entry) => {
                      const freeCount = entry.tubes
                        .flatMap((t) => t.cores)
                        .filter((c) => c.status === 'FREE').length;
                      return (
                        <option key={`${entry.cable.id}-${entry.endLabel}`} value={entry.cable.id}>
                          {entry.cable.code} — {entry.cable.name} (Ujung {entry.endLabel}, {freeCount} FREE)
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label htmlFor="sp-core-b" className="block text-xs font-semibold text-slate-700">
                    Core B
                  </label>
                  <select
                    id="sp-core-b"
                    required
                    disabled={!cableBId}
                    value={coreBId}
                    onChange={(e) => setCoreBId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- Pilih Core B --</option>
                    {coresB.map((core) => {
                      const disabled =
                        core.status === 'DAMAGED' ||
                        core.spliceId !== null ||
                        String(core.id) === coreAId;
                      return (
                        <option key={core.id} value={core.id} disabled={disabled}>
                          T{core.tubeNumber} / Core {core.coreNumber} ({getFiberColorMeta(core.color).labelId}) — {core.status}
                          {core.spliceId !== null ? ' [Sudah Disambung]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="sp-type" className="block text-xs font-medium text-slate-700">
                Tipe Sambungan
              </label>
              <select
                id="sp-type"
                value={spliceType}
                onChange={(e) => setSpliceType(e.target.value as SpliceType)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="FUSION">FUSION</option>
                <option value="MECHANICAL">MECHANICAL</option>
              </select>
            </div>
            <div>
              <label htmlFor="sp-loss" className="block text-xs font-medium text-slate-700">
                Redaman / Loss (dB)
              </label>
              <input
                id="sp-loss"
                type="number"
                step="0.01"
                min={0}
                value={lossDb}
                onChange={(e) => setLossDb(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="sp-tray" className="block text-xs font-medium text-slate-700">
                Nomor Tray
              </label>
              <input
                id="sp-tray"
                type="number"
                min={1}
                value={trayNo}
                onChange={(e) => setTrayNo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sp-note" className="block text-xs font-medium text-slate-700">
              Catatan
            </label>
            <input
              id="sp-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Disambung oleh tim lapangan A"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSpliceModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingSplice || cableOptionsAtClosure.length === 0}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingSplice ? 'Menyimpan...' : 'Simpan Sambungan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Tambah Circuit */}
      <ModalDialog
        open={circuitModalOpen}
        onClose={() => setCircuitModalOpen(false)}
        title="Tambah Circuit Layanan"
      >
        <form onSubmit={handleSaveCircuit} className="space-y-4">
          {circuitError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {circuitError}
            </div>
          ) : null}
          <div>
            <label htmlFor="circ-name" className="block text-sm font-medium text-slate-700">
              Nama Circuit
            </label>
            <input
              id="circ-name"
              required
              autoFocus
              value={circName}
              onChange={(e) => setCircName(e.target.value)}
              placeholder="Hotel Trio - Kantor Pusat"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="circ-site-a" className="block text-sm font-medium text-slate-700">
                Site A
              </label>
              <select
                id="circ-site-a"
                value={circSiteA}
                onChange={(e) => setCircSiteA(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="circ-site-b" className="block text-sm font-medium text-slate-700">
                Site B
              </label>
              <select
                id="circ-site-b"
                value={circSiteB}
                onChange={(e) => setCircSiteB(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="circ-client" className="block text-sm font-medium text-slate-700">
              Client (Opsional)
            </label>
            <select
              id="circ-client"
              value={circClientId}
              onChange={(e) => setCircClientId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">-- Tanpa Client --</option>
              {clients.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="circ-note" className="block text-sm font-medium text-slate-700">
              Catatan
            </label>
            <input
              id="circ-note"
              value={circNote}
              onChange={(e) => setCircNote(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCircuitModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingCircuit}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {savingCircuit ? 'Menyimpan...' : 'Simpan Circuit'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Tambah Client */}
      <ModalDialog
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        title="Tambah Client Baru"
      >
        <form onSubmit={handleSaveClient} className="space-y-4">
          {clientError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {clientError}
            </div>
          ) : null}
          <div>
            <label htmlFor="cln-name" className="block text-sm font-medium text-slate-700">
              Nama Client
            </label>
            <input
              id="cln-name"
              required
              autoFocus
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="PT Mitra Jaya"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cln-site" className="block text-sm font-medium text-slate-700">
              Lokasi Site
            </label>
            <select
              id="cln-site"
              value={clientSiteId}
              onChange={(e) => setClientSiteId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.type})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClientModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingClient}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {savingClient ? 'Menyimpan...' : 'Simpan Client'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
