'use client';

import { useEffect, useRef, useState } from 'react';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import { getFiberColorMeta } from '@/lib/fiber-colors';
import type {
  Cable,
  Circuit,
  Client,
  ClosureCoresResponse,
  CreateBranchPayload,
  EndpointKind,
  Site,
  Splice,
  SpliceCoreView,
  SpliceTargetSite,
  SpliceType,
} from '@/lib/types';
import { ModalDialog } from '../ui/ModalDialog';
import { CoreStatusBadge, SiteTypeBadge } from '../ui/StatusBadge';

function formatEndpointBText(sp: Splice): string {
  if (sp.coreB) {
    return `${sp.coreB.cable.code} (T${sp.coreB.tubeNumber}/C${sp.coreB.coreNumber})`;
  }
  if (sp.targetSiteB) {
    return `Site ${sp.targetSiteB.name} (${sp.targetSiteB.type})`;
  }
  return 'Endpoint Site';
}

function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function CoreEndpointCard({ core }: { core: SpliceCoreView }) {
  const meta = getFiberColorMeta(core.coreColor);
  return (
    <div>
      <div className="font-mono text-xs font-bold text-blue-700">
        {core.cable.code}{' '}
        <span className="font-normal text-slate-500">({core.cable.name})</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
        <span
          className="h-3 w-3 shrink-0 rounded-full border border-black/15"
          style={{ backgroundColor: meta.hex }}
        />
        <span>
          Tube {core.tubeNumber} / Core {core.coreNumber} ({meta.labelId})
        </span>
        <CoreStatusBadge status={core.status} />
      </div>
    </div>
  );
}

function SiteEndpointCard({ site }: { site: SpliceTargetSite }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs">
      <span className="font-semibold text-emerald-950">{site.name}</span>
      <SiteTypeBadge type={site.type} />
    </div>
  );
}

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

  // Modal Tambah / Edit Sambungan (Connection / Splice)
  const [spliceModalOpen, setSpliceModalOpen] = useState(false);
  const [editingSplice, setEditingSplice] = useState<Splice | null>(null);
  const pendingEditInitRef = useRef<Splice | null>(null);
  const [selectedClosureId, setSelectedClosureId] = useState<string>('');
  const [closureCoresData, setClosureCoresData] = useState<ClosureCoresResponse | null>(null);
  const [loadingClosureCores, setLoadingClosureCores] = useState(false);

  // Endpoint A (Kabel & Core) & Endpoint B (Kabel & Core ATAU langsung ke Site)
  const [cableAId, setCableAId] = useState<string>('');
  const [coreAId, setCoreAId] = useState<string>('');
  const [endpointBKind, setEndpointBKind] = useState<EndpointKind>('CABLE');
  const [cableBId, setCableBId] = useState<string>('');
  const [coreBId, setCoreBId] = useState<string>('');
  const [targetSiteBId, setTargetSiteBId] = useState<string>('');
  const [spliceType, setSpliceType] = useState<SpliceType>('FUSION');
  const [lossDb, setLossDb] = useState('0.05');
  const [trayNo, setTrayNo] = useState('1');
  const [note, setNote] = useState('');
  const [savingSplice, setSavingSplice] = useState(false);
  const [spliceError, setSpliceError] = useState<string | null>(null);

  // Percabangan awal opsional saat Create Connection
  const [draftBranches, setDraftBranches] = useState<CreateBranchPayload[]>([]);
  const [showDraftBranchForm, setShowDraftBranchForm] = useState(false);
  const [draftBrKind, setDraftBrKind] = useState<EndpointKind>('SITE');
  const [draftBrSiteId, setDraftBrSiteId] = useState('');
  const [draftBrCableId, setDraftBrCableId] = useState('');
  const [draftBrCoreId, setDraftBrCoreId] = useState('');
  const [draftBrCableName, setDraftBrCableName] = useState('');
  const [draftBrLossDb, setDraftBrLossDb] = useState('');
  const [draftBrNote, setDraftBrNote] = useState('');

  // Modal Detail Connection (Read + kelola Branching)
  const [detailSpliceId, setDetailSpliceId] = useState<number | null>(null);
  const [removingBranchId, setRemovingBranchId] = useState<number | null>(null);

  // Modal Tambah Branching langsung dari Connection
  const [branchModalSpliceId, setBranchModalSpliceId] = useState<number | null>(null);
  const [branchClosureCores, setBranchClosureCores] = useState<ClosureCoresResponse | null>(null);
  const [loadingBranchCores, setLoadingBranchCores] = useState(false);
  const [branchTargetKind, setBranchTargetKind] = useState<EndpointKind>('SITE');
  const [branchSiteId, setBranchSiteId] = useState('');
  const [branchCableId, setBranchCableId] = useState('');
  const [branchCoreId, setBranchCoreId] = useState('');
  const [branchCableName, setBranchCableName] = useState('');
  const [branchLossDb, setBranchLossDb] = useState('');
  const [branchNote, setBranchNote] = useState('');
  const [savingBranch, setSavingBranch] = useState(false);
  const [branchError, setBranchError] = useState<string | null>(null);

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

  const detailSplice =
    detailSpliceId !== null ? (splices.find((s) => s.id === detailSpliceId) ?? null) : null;
  const branchModalSplice =
    branchModalSpliceId !== null
      ? (splices.find((s) => s.id === branchModalSpliceId) ?? null)
      : null;

  // Muat daftar kabel & core yang berujung di titik sambung terpilih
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

        const pendingEdit = pendingEditInitRef.current;
        if (pendingEdit && String(pendingEdit.closure.id) === selectedClosureId) {
          pendingEditInitRef.current = null;
          setCableAId(String(pendingEdit.coreA.cable.id));
          setCoreAId(String(pendingEdit.coreA.id));
          const bKind: EndpointKind =
            pendingEdit.endpointBKind ?? (pendingEdit.coreB ? 'CABLE' : 'SITE');
          setEndpointBKind(bKind);
          if (bKind === 'CABLE' && pendingEdit.coreB) {
            setCableBId(String(pendingEdit.coreB.cable.id));
            setCoreBId(String(pendingEdit.coreB.id));
            setTargetSiteBId('');
          } else {
            setCableBId('');
            setCoreBId('');
            setTargetSiteBId(pendingEdit.targetSiteB ? String(pendingEdit.targetSiteB.id) : '');
          }
          return;
        }

        const availableCables = res.cables;
        const firstCable = availableCables[0]?.cable.id ? String(availableCables[0].cable.id) : '';
        const secondCable = availableCables[1]?.cable.id
          ? String(availableCables[1].cable.id)
          : firstCable;
        setCableAId(firstCable);
        setCableBId(secondCable);
        setCoreAId('');
        setCoreBId('');
        setDraftBrCableId(secondCable || firstCable);
        setDraftBrCoreId('');
      })
      .catch((err) => {
        if (!active) return;
        onNotify(
          'error',
          err instanceof Error ? err.message : 'Gagal memuat daftar kabel pada titik sambung.',
        );
      })
      .finally(() => {
        if (active) setLoadingClosureCores(false);
      });

    return () => {
      active = false;
    };
  }, [spliceModalOpen, selectedClosureId, apiConfig, onNotify]);

  // Muat daftar kabel & core saat membuka modal Tambah Branching
  useEffect(() => {
    if (!branchModalSplice) return;
    let active = true;
    apiClient
      .getClosureCores(apiConfig, branchModalSplice.closure.id)
      .then((res) => {
        if (!active) return;
        setBranchClosureCores(res);
        const first = res.cables[0]?.cable.id ? String(res.cables[0].cable.id) : '';
        setBranchCableId(first);
        setBranchCoreId('');
      })
      .catch((err) => {
        if (!active) return;
        onNotify(
          'error',
          err instanceof Error ? err.message : 'Gagal memuat daftar kabel untuk branching.',
        );
      })
      .finally(() => {
        if (active) setLoadingBranchCores(false);
      });
    return () => {
      active = false;
    };
  }, [branchModalSplice, apiConfig, onNotify]);

  const resetDraftBranchForm = () => {
    setDraftBrKind('SITE');
    const firstTargetSite = sites.find((s) => String(s.id) !== selectedClosureId);
    setDraftBrSiteId(firstTargetSite ? String(firstTargetSite.id) : '');
    setDraftBrCableId('');
    setDraftBrCoreId('');
    setDraftBrCableName('');
    setDraftBrLossDb('');
    setDraftBrNote('');
  };

  const openCreateSplice = () => {
    const defaultSite = closureSites[0] ?? sites[0];
    const defaultClosure = defaultSite ? String(defaultSite.id) : '';
    const firstTargetB = sites.find((s) => String(s.id) !== defaultClosure);
    pendingEditInitRef.current = null;
    setEditingSplice(null);
    setSpliceError(null);
    setClosureCoresData(null);
    setLoadingClosureCores(Boolean(defaultClosure));
    setSelectedClosureId(defaultClosure);
    setCableAId('');
    setCoreAId('');
    setEndpointBKind('CABLE');
    setCableBId('');
    setCoreBId('');
    setTargetSiteBId(firstTargetB ? String(firstTargetB.id) : '');
    setSpliceType('FUSION');
    setLossDb('0.05');
    setTrayNo('1');
    setNote('');
    setDraftBranches([]);
    setShowDraftBranchForm(false);
    resetDraftBranchForm();
    setSpliceModalOpen(true);
  };

  const openEditSplice = (sp: Splice) => {
    const closureIdStr = String(sp.closure.id);
    const bKind: EndpointKind = sp.endpointBKind ?? (sp.coreB ? 'CABLE' : 'SITE');
    pendingEditInitRef.current = sp;
    setEditingSplice(sp);
    setSpliceError(null);
    setClosureCoresData(null);
    setLoadingClosureCores(true);
    setSelectedClosureId(closureIdStr);
    setCableAId(String(sp.coreA.cable.id));
    setCoreAId(String(sp.coreA.id));
    setEndpointBKind(bKind);
    setCableBId(sp.coreB ? String(sp.coreB.cable.id) : '');
    setCoreBId(sp.coreB ? String(sp.coreB.id) : '');
    setTargetSiteBId(sp.targetSiteB ? String(sp.targetSiteB.id) : '');
    setSpliceType(sp.spliceType);
    setLossDb(sp.lossDb !== null && sp.lossDb !== undefined ? String(sp.lossDb) : '');
    setTrayNo(sp.trayNo !== null && sp.trayNo !== undefined ? String(sp.trayNo) : '');
    setNote(sp.note ?? '');
    setDraftBranches([]);
    setShowDraftBranchForm(false);
    setSpliceModalOpen(true);
  };

  const openAddBranchModal = (sp: Splice) => {
    const firstSite = sites.find((s) => s.id !== sp.closure.id);
    setBranchError(null);
    setBranchClosureCores(null);
    setLoadingBranchCores(true);
    setBranchTargetKind('SITE');
    setBranchSiteId(firstSite ? String(firstSite.id) : '');
    setBranchCableId('');
    setBranchCoreId('');
    setBranchCableName('');
    setBranchLossDb('');
    setBranchNote('');
    setBranchModalSpliceId(sp.id);
  };

  const flattenCableCores = (data: ClosureCoresResponse | null, selectedCableId: string) => {
    const entry = (data?.cables ?? []).find((c) => String(c.cable.id) === selectedCableId);
    if (!entry) return [];
    return entry.tubes.flatMap((t) =>
      t.cores.map((core) => ({
        ...core,
        tubeNumber: t.tubeNumber,
        tubeColor: t.color,
        cableCode: entry.cable.code,
      })),
    );
  };

  const cableOptionsAtClosure =
    spliceModalOpen && selectedClosureId ? (closureCoresData?.cables ?? []) : [];
  const coresA = flattenCableCores(closureCoresData, cableAId);
  const coresB = flattenCableCores(closureCoresData, cableBId);
  const draftBranchCores = flattenCableCores(closureCoresData, draftBrCableId);
  const siteEndpointOptions = sites.filter((s) => String(s.id) !== selectedClosureId);

  const branchCableOptions = branchModalSplice ? (branchClosureCores?.cables ?? []) : [];
  const branchCores = flattenCableCores(branchClosureCores, branchCableId);
  const branchSiteOptions = branchModalSplice
    ? sites.filter((s) => s.id !== branchModalSplice.closure.id)
    : [];

  const handleAddDraftBranch = () => {
    setSpliceError(null);
    if (draftBrKind === 'SITE') {
      if (!draftBrSiteId) {
        const msg = 'Pilih Site tujuan branching terlebih dahulu.';
        setSpliceError(msg);
        onNotify('error', msg);
        return;
      }
      if (draftBrSiteId === selectedClosureId) {
        const msg = 'Site tujuan branching tidak boleh sama dengan lokasi sambung.';
        setSpliceError(msg);
        onNotify('error', msg);
        return;
      }
      setDraftBranches((prev) => [
        ...prev,
        {
          targetKind: 'SITE',
          targetSiteId: Number(draftBrSiteId),
          cableName: draftBrCableName.trim() || undefined,
          lossDb: draftBrLossDb.trim() === '' ? undefined : Number(draftBrLossDb),
          note: draftBrNote.trim() || undefined,
        },
      ]);
    } else {
      if (!draftBrCableId || !draftBrCoreId) {
        const msg = 'Pilih Kabel & Core tujuan branching terlebih dahulu.';
        setSpliceError(msg);
        onNotify('error', msg);
        return;
      }
      if (
        draftBrCoreId === coreAId ||
        (endpointBKind === 'CABLE' && draftBrCoreId === coreBId) ||
        draftBranches.some((b) => String(b.targetCoreId ?? '') === draftBrCoreId)
      ) {
        const msg = 'Core tujuan branching sudah dipakai pada sambungan utama atau cabang lain.';
        setSpliceError(msg);
        onNotify('error', msg);
        return;
      }
      setDraftBranches((prev) => [
        ...prev,
        {
          targetKind: 'CABLE',
          targetCoreId: Number(draftBrCoreId),
          cableName: draftBrCableName.trim() || undefined,
          lossDb: draftBrLossDb.trim() === '' ? undefined : Number(draftBrLossDb),
          note: draftBrNote.trim() || undefined,
        },
      ]);
    }
    resetDraftBranchForm();
    setShowDraftBranchForm(false);
  };

  const handleSaveSplice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpliceError(null);
    if (!selectedClosureId) {
      const msg = 'Pilih lokasi titik sambung terlebih dahulu.';
      setSpliceError(msg);
      onNotify('error', msg);
      return;
    }
    if (!cableAId || !coreAId) {
      const msg = 'Pilih Kabel A dan Core A terlebih dahulu.';
      setSpliceError(msg);
      onNotify('error', msg);
      return;
    }
    if (endpointBKind === 'CABLE') {
      if (!cableBId || !coreBId) {
        const msg = 'Pilih Kabel B dan Core B yang akan disambungkan.';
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
    } else {
      if (!targetSiteBId) {
        const msg = 'Pilih Site tujuan untuk Endpoint B.';
        setSpliceError(msg);
        onNotify('error', msg);
        return;
      }
      if (targetSiteBId === selectedClosureId) {
        const msg = 'Site tujuan Endpoint B tidak boleh sama dengan lokasi sambung.';
        setSpliceError(msg);
        onNotify('error', msg);
        return;
      }
    }

    setSavingSplice(true);
    try {
      const parsedLoss = lossDb.trim() === '' ? undefined : Number(lossDb);
      const parsedTray = trayNo.trim() === '' ? undefined : Number(trayNo);

      if (editingSplice) {
        await apiClient.updateSplice(apiConfig, editingSplice.id, {
          closureId: Number(selectedClosureId),
          coreAId: Number(coreAId),
          endpointBKind,
          coreBId: endpointBKind === 'CABLE' ? Number(coreBId) : undefined,
          targetSiteBId: endpointBKind === 'SITE' ? Number(targetSiteBId) : undefined,
          spliceType,
          lossDb: parsedLoss,
          trayNo: parsedTray,
          note: note.trim(),
        });
        onNotify('success', 'Perubahan sambungan (Connection) berhasil disimpan.');
      } else {
        await apiClient.createSplice(apiConfig, {
          closureId: Number(selectedClosureId),
          coreAId: Number(coreAId),
          endpointBKind,
          coreBId: endpointBKind === 'CABLE' ? Number(coreBId) : undefined,
          targetSiteBId: endpointBKind === 'SITE' ? Number(targetSiteBId) : undefined,
          spliceType,
          lossDb: parsedLoss,
          trayNo: parsedTray,
          note: note.trim() || undefined,
          branches: draftBranches.length > 0 ? draftBranches : undefined,
        });
        onNotify(
          'success',
          endpointBKind === 'SITE'
            ? 'Sambungan ke Site berhasil disimpan. Status Core A otomatis menjadi USED.'
            : 'Sambungan (Connection) berhasil disimpan. Status kedua Core otomatis menjadi USED.',
        );
      }
      setSpliceModalOpen(false);
      setEditingSplice(null);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan sambungan.';
      setSpliceError(msg);
      onNotify('error', msg);
    } finally {
      setSavingSplice(false);
    }
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchModalSplice) return;
    setBranchError(null);

    if (branchTargetKind === 'SITE') {
      if (!branchSiteId) {
        const msg = 'Pilih Site tujuan branching terlebih dahulu.';
        setBranchError(msg);
        onNotify('error', msg);
        return;
      }
      if (Number(branchSiteId) === branchModalSplice.closure.id) {
        const msg = 'Site tujuan branching tidak boleh sama dengan titik sambung.';
        setBranchError(msg);
        onNotify('error', msg);
        return;
      }
    } else {
      if (!branchCableId || !branchCoreId) {
        const msg = 'Pilih Kabel dan Core tujuan branching.';
        setBranchError(msg);
        onNotify('error', msg);
        return;
      }
    }

    setSavingBranch(true);
    try {
      await apiClient.addSpliceBranch(apiConfig, branchModalSplice.id, {
        targetKind: branchTargetKind,
        targetSiteId: branchTargetKind === 'SITE' ? Number(branchSiteId) : undefined,
        targetCoreId: branchTargetKind === 'CABLE' ? Number(branchCoreId) : undefined,
        cableName: branchCableName.trim() || undefined,
        lossDb: branchLossDb.trim() === '' ? undefined : Number(branchLossDb),
        note: branchNote.trim() || undefined,
      });
      onNotify('success', 'Percabangan kabel (Branching) berhasil ditambahkan ke Connection.');
      setBranchModalSpliceId(null);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menambahkan branching.';
      setBranchError(msg);
      onNotify('error', msg);
    } finally {
      setSavingBranch(false);
    }
  };

  const handleRemoveBranch = async (spliceId: number, branchId: number, label: string) => {
    if (!window.confirm(`Hapus percabangan ke ${label} dari connection ini?`)) {
      return;
    }
    setRemovingBranchId(branchId);
    try {
      await apiClient.removeSpliceBranch(apiConfig, spliceId, branchId);
      onNotify('success', 'Percabangan (Branching) berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus branching.');
    } finally {
      setRemovingBranchId(null);
    }
  };

  const handleDeleteSplice = async (sp: Splice) => {
    if (
      !window.confirm(
        `Putus sambungan ${sp.coreA.cable.code} (T${sp.coreA.tubeNumber}/C${sp.coreA.coreNumber}) ↔ ${formatEndpointBText(sp)} di ${sp.closure.code}?`,
      )
    ) {
      return;
    }
    try {
      await apiClient.deleteSplice(apiConfig, sp.id);
      if (detailSpliceId === sp.id) {
        setDetailSpliceId(null);
      }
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
      (s.coreB?.cable.code ?? '').toLowerCase().includes(q) ||
      (s.targetSiteB?.name ?? '').toLowerCase().includes(q) ||
      (s.note ?? '').toLowerCase().includes(q) ||
      (s.branches ?? []).some(
        (b) =>
          (b.targetSite?.name ?? '').toLowerCase().includes(q) ||
          (b.targetCore?.cable.code ?? '').toLowerCase().includes(q) ||
          (b.cableName ?? '').toLowerCase().includes(q) ||
          (b.note ?? '').toLowerCase().includes(q),
      )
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
            Hubungkan <span className="font-semibold">Kabel &amp; Core</span> ke kabel lain atau langsung ke <span className="font-semibold">Site</span>, lihat detail C.R.U.D., dan tambahkan percabangan (Branching).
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
                  <th className="px-4 py-3">Titik Sambung &amp; Catatan</th>
                  <th className="px-4 py-3">Endpoint A (Kabel &amp; Core)</th>
                  <th className="px-4 py-3">Endpoint B &amp; Branching</th>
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
                    const branchCount = sp.branches?.length ?? 0;
                    return (
                      <tr key={sp.id} className="hover:bg-slate-50/70 align-top">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {sp.closure.name}
                          </div>
                          <div className="font-mono text-[11px] font-semibold text-amber-700">
                            {sp.closure.code}
                          </div>
                          {sp.note ? (
                            <div
                              className="mt-1 max-w-[220px] truncate rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
                              title={sp.note}
                            >
                              {sp.note}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <CoreEndpointCard core={sp.coreA} />
                        </td>
                        <td className="px-4 py-3 space-y-1.5">
                          {sp.coreB ? (
                            <CoreEndpointCard core={sp.coreB} />
                          ) : sp.targetSiteB ? (
                            <div>
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 mb-1">
                                Langsung ke Site
                              </div>
                              <SiteEndpointCard site={sp.targetSiteB} />
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}

                          {branchCount > 0 && sp.branches ? (
                            <div className="rounded-lg border border-violet-200 bg-violet-50/70 px-2 py-1 text-[11px] text-violet-900">
                              <span className="font-semibold">
                                +{branchCount} Branching:
                              </span>{' '}
                              {sp.branches
                                .slice(0, 2)
                                .map((b) =>
                                  b.targetKind === 'SITE'
                                    ? (b.targetSite?.name ?? 'Site')
                                    : (b.targetCore?.cable.code ?? 'Kabel'),
                                )
                                .join(', ')}
                              {branchCount > 2 ? ` (+${branchCount - 2} lainnya)` : ''}
                            </div>
                          ) : null}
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
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailSpliceId(sp.id)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Detail
                            </button>
                            {canEdit ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openAddBranchModal(sp)}
                                  className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800 hover:bg-violet-100"
                                >
                                  + Branch
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditSplice(sp)}
                                  className="rounded-lg border border-blue-200 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSplice(sp)}
                                  className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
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

      {/* Modal Tambah / Edit Sambungan */}
      <ModalDialog
        open={spliceModalOpen}
        onClose={() => {
          setSpliceModalOpen(false);
          setEditingSplice(null);
        }}
        title={
          editingSplice
            ? `Edit Connection #${editingSplice.id}`
            : 'Buat Sambungan Kabel (Connection / Splice)'
        }
        subtitle="Isi catatan di atas, pilih titik sambung, lalu pilih Endpoint A (Kabel) dan Endpoint B (Kabel atau Site)."
        maxWidthClass="w-[min(95vw,52rem)]"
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

          {/* Catatan dipindahkan ke atas sesuai revisi */}
          <div>
            <label htmlFor="sp-note" className="block text-sm font-medium text-slate-700">
              Catatan Connection
            </label>
            <input
              id="sp-note"
              type="text"
              autoFocus
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Jalur trunk backbone utara / disambung tim lapangan A"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sp-closure" className="block text-sm font-medium text-slate-700">
              1. Lokasi Titik Sambung (Site / Closure) <span className="text-rose-600">*</span>
            </label>
            <select
              id="sp-closure"
              required
              value={selectedClosureId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedClosureId(val);
                setClosureCoresData(null);
                setLoadingClosureCores(Boolean(val));
                if (targetSiteBId === val) {
                  const alt = sites.find((s) => String(s.id) !== val);
                  setTargetSiteBId(alt ? String(alt.id) : '');
                }
                setDraftBranches([]);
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
              Memuat daftar Kabel yang berujung di titik sambung ini...
            </div>
          ) : selectedClosureId && cableOptionsAtClosure.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <div className="font-semibold">Belum ada Kabel yang terhubung ke titik ini.</div>
              <p className="mt-1 text-xs text-amber-800">
                Pastikan di menu <strong>Kabel</strong> terdapat minimal satu kabel yang Ujung A atau Ujung B-nya diarahkan ke lokasi ini. (Total kabel terdaftar: {cables.length} kabel).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Endpoint A (Kabel & Core) */}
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
                      const isOwnedByEditing =
                        editingSplice !== null &&
                        (editingSplice.coreA.id === core.id ||
                          editingSplice.coreB?.id === core.id);
                      const disabled =
                        core.status === 'DAMAGED' ||
                        (core.spliceId !== null && !isOwnedByEditing);
                      return (
                        <option key={core.id} value={core.id} disabled={disabled}>
                          T{core.tubeNumber} / Core {core.coreNumber} ({getFiberColorMeta(core.color).labelId}) — {core.status}
                          {core.spliceId !== null && !isOwnedByEditing ? ' [Sudah Disambung]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Endpoint B (Kabel & Core ATAU langsung Site) */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    2B. Endpoint B
                  </span>
                  <div className="inline-flex rounded-lg border border-emerald-200 bg-white p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setEndpointBKind('CABLE');
                        setSpliceError(null);
                      }}
                      className={`rounded-md px-2 py-0.5 transition-colors ${
                        endpointBKind === 'CABLE'
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Kabel &amp; Core
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEndpointBKind('SITE');
                        if (!targetSiteBId && siteEndpointOptions[0]) {
                          setTargetSiteBId(String(siteEndpointOptions[0].id));
                        }
                        setSpliceError(null);
                      }}
                      className={`rounded-md px-2 py-0.5 transition-colors ${
                        endpointBKind === 'SITE'
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Langsung ke Site
                    </button>
                  </div>
                </div>

                {endpointBKind === 'CABLE' ? (
                  <>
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
                          const isOwnedByEditing =
                            editingSplice !== null &&
                            (editingSplice.coreA.id === core.id ||
                              editingSplice.coreB?.id === core.id);
                          const disabled =
                            core.status === 'DAMAGED' ||
                            (core.spliceId !== null && !isOwnedByEditing) ||
                            String(core.id) === coreAId;
                          return (
                            <option key={core.id} value={core.id} disabled={disabled}>
                              T{core.tubeNumber} / Core {core.coreNumber} ({getFiberColorMeta(core.color).labelId}) — {core.status}
                              {core.spliceId !== null && !isOwnedByEditing ? ' [Sudah Disambung]' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </>
                ) : (
                  <div>
                    <label htmlFor="sp-site-b" className="block text-xs font-semibold text-slate-700">
                      Site Tujuan B (Tidak harus Kabel KBL)
                    </label>
                    <select
                      id="sp-site-b"
                      required
                      value={targetSiteBId}
                      onChange={(e) => setTargetSiteBId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">-- Pilih Site Tujuan --</option>
                      {siteEndpointOptions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.type})
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-[11px] text-emerald-900/80">
                      Core A akan terhubung langsung menuju Site terpilih dan tetap terlihat di topologi serta pelacakan jalur.
                    </p>
                  </div>
                )}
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

          {/* Percabangan Awal Opsional saat Create */}
          {!editingSplice ? (
            <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-violet-900">
                    3. Percabangan Kabel / Branching (Opsional)
                  </div>
                  <p className="text-[11px] text-violet-800/80">
                    Tambahkan tujuan cabang dari titik sambung ini jika ada kabel baru yang bercabang ke Site lain.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!showDraftBranchForm) {
                      resetDraftBranchForm();
                    }
                    setShowDraftBranchForm((v) => !v);
                  }}
                  className="rounded-lg border border-violet-300 bg-white px-2.5 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                >
                  {showDraftBranchForm ? 'Tutup Form Cabang' : '+ Tambah Cabang'}
                </button>
              </div>

              {draftBranches.length > 0 ? (
                <ul className="space-y-1.5">
                  {draftBranches.map((br, idx) => {
                    const siteTarget =
                      br.targetKind === 'SITE'
                        ? sites.find((s) => s.id === br.targetSiteId)
                        : null;
                    const coreTarget =
                      br.targetKind === 'CABLE'
                        ? (closureCoresData?.cables ?? [])
                            .flatMap((c) =>
                              c.tubes.flatMap((t) =>
                                t.cores.map((co) => ({
                                  id: co.id,
                                  label: `${c.cable.code} T${t.tubeNumber}/C${co.coreNumber}`,
                                })),
                              ),
                            )
                            .find((x) => x.id === br.targetCoreId)
                        : null;
                    return (
                      <li
                        key={`${br.targetKind}-${br.targetSiteId ?? br.targetCoreId}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-violet-900">
                            {br.targetKind === 'SITE'
                              ? `Site: ${siteTarget?.name ?? `#${br.targetSiteId}`}`
                              : `Kabel: ${coreTarget?.label ?? `Core #${br.targetCoreId}`}`}
                          </span>
                          {br.cableName ? (
                            <span className="ml-2 font-mono text-[11px] text-slate-600">
                              [{br.cableName}]
                            </span>
                          ) : null}
                          {br.note ? (
                            <span className="ml-2 text-[11px] text-slate-500">— {br.note}</span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBranches((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-600 hover:underline font-medium"
                        >
                          Hapus
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {showDraftBranchForm ? (
                <div className="rounded-xl border border-violet-200 bg-white p-3 space-y-3">
                  <div>
                    <label htmlFor="dbr-note" className="block text-xs font-medium text-slate-700">
                      Catatan Branching
                    </label>
                    <input
                      id="dbr-note"
                      type="text"
                      value={draftBrNote}
                      onChange={(e) => setDraftBrNote(e.target.value)}
                      placeholder="Cabang distribusi ke cluster barat"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="dbr-kind" className="block text-xs font-medium text-slate-700">
                        Tipe Tujuan
                      </label>
                      <select
                        id="dbr-kind"
                        value={draftBrKind}
                        onChange={(e) => setDraftBrKind(e.target.value as EndpointKind)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="SITE">Langsung ke Site</option>
                        <option value="CABLE">Kabel &amp; Core</option>
                      </select>
                    </div>
                    {draftBrKind === 'SITE' ? (
                      <div>
                        <label htmlFor="dbr-site" className="block text-xs font-medium text-slate-700">
                          Site Tujuan
                        </label>
                        <select
                          id="dbr-site"
                          value={draftBrSiteId}
                          onChange={(e) => setDraftBrSiteId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">-- Pilih Site --</option>
                          {siteEndpointOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.type})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="dbr-cable" className="block text-xs font-medium text-slate-700">
                          Kabel &amp; Core Tujuan
                        </label>
                        <div className="mt-1 grid grid-cols-2 gap-1.5">
                          <select
                            id="dbr-cable"
                            value={draftBrCableId}
                            onChange={(e) => {
                              setDraftBrCableId(e.target.value);
                              setDraftBrCoreId('');
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="">-- Kabel --</option>
                            {cableOptionsAtClosure.map((entry) => (
                              <option key={`${entry.cable.id}-${entry.endLabel}`} value={entry.cable.id}>
                                {entry.cable.code}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Core cabang"
                            value={draftBrCoreId}
                            onChange={(e) => setDraftBrCoreId(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="">-- Core --</option>
                            {draftBranchCores.map((core) => {
                              const disabled =
                                core.status === 'DAMAGED' ||
                                core.spliceId !== null ||
                                String(core.id) === coreAId ||
                                String(core.id) === coreBId;
                              return (
                                <option key={core.id} value={core.id} disabled={disabled}>
                                  T{core.tubeNumber}/C{core.coreNumber} ({core.status})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="dbr-cname" className="block text-xs font-medium text-slate-700">
                        Kode / Label Kabel Cabang (Opsional)
                      </label>
                      <input
                        id="dbr-cname"
                        type="text"
                        value={draftBrCableName}
                        onChange={(e) => setDraftBrCableName(e.target.value)}
                        placeholder="KBL-BR-01"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="dbr-loss" className="block text-xs font-medium text-slate-700">
                        Loss (dB)
                      </label>
                      <input
                        id="dbr-loss"
                        type="number"
                        step="0.01"
                        min={0}
                        value={draftBrLossDb}
                        onChange={(e) => setDraftBrLossDb(e.target.value)}
                        placeholder="0.10"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddDraftBranch}
                      className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
                    >
                      Masukkan ke Daftar Cabang
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setSpliceModalOpen(false);
                setEditingSplice(null);
              }}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingSplice || cableOptionsAtClosure.length === 0}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingSplice
                ? 'Menyimpan...'
                : editingSplice
                  ? 'Simpan Perubahan'
                  : 'Simpan Sambungan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Detail Connection (Read / Kelola Branching / C.R.U.D.) */}
      <ModalDialog
        open={Boolean(detailSplice) && !spliceModalOpen && !branchModalSplice}
        onClose={() => setDetailSpliceId(null)}
        title={
          detailSplice
            ? `Detail Connection #${detailSplice.id} — ${detailSplice.closure.name}`
            : 'Detail Connection'
        }
        subtitle={
          detailSplice
            ? `${detailSplice.closure.code} · ${detailSplice.spliceType} · Tray ${detailSplice.trayNo ?? '-'}`
            : undefined
        }
        maxWidthClass="w-[min(95vw,52rem)]"
      >
        {detailSplice ? (
          <div className="space-y-4">
            {/* Catatan di bagian paling atas detail */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Catatan Connection
              </div>
              <div className="mt-1 text-sm text-slate-900">
                {detailSplice.note?.trim() ? detailSplice.note : 'Tidak ada catatan.'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">Titik Sambung</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {detailSplice.closure.name}
                </div>
                <div className="font-mono text-[11px] font-semibold text-amber-700">
                  {detailSplice.closure.code}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">Tipe / Tray</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {detailSplice.spliceType}
                </div>
                <div className="text-xs text-slate-600">
                  Tray: {detailSplice.trayNo ?? '-'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">Loss (dB)</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                  {detailSplice.lossDb != null ? `${detailSplice.lossDb} dB` : '-'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[11px] text-slate-500">Waktu Sambung</div>
                <div className="mt-0.5 text-xs font-semibold text-slate-900">
                  {formatDateId(detailSplice.splicedAt)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-800">
                  Endpoint A (Kabel &amp; Core)
                </div>
                <CoreEndpointCard core={detailSplice.coreA} />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                  Endpoint B ({detailSplice.coreB ? 'Kabel & Core' : 'Langsung ke Site'})
                </div>
                {detailSplice.coreB ? (
                  <CoreEndpointCard core={detailSplice.coreB} />
                ) : detailSplice.targetSiteB ? (
                  <SiteEndpointCard site={detailSplice.targetSiteB} />
                ) : (
                  <span className="text-xs text-slate-500">Tidak tersedia</span>
                )}
              </div>
            </div>

            {/* Daftar Percabangan (Branching) */}
            <div className="rounded-xl border border-violet-200 bg-violet-50/30 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-violet-900">
                    Percabangan Kabel / Branching ({detailSplice.branches?.length ?? 0})
                  </div>
                  <p className="text-[11px] text-violet-800/80">
                    Kabel atau tujuan site lain yang bercabang dari titik connection ini.
                  </p>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => openAddBranchModal(detailSplice)}
                    className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
                  >
                    + Tambah Branching
                  </button>
                ) : null}
              </div>

              {(detailSplice.branches?.length ?? 0) === 0 ? (
                <div className="rounded-lg border border-dashed border-violet-200 bg-white/80 px-3 py-4 text-center text-xs text-slate-500">
                  Belum ada percabangan pada connection ini. Klik <strong>+ Tambah Branching</strong> untuk menambahkan tujuan cabang baru.
                </div>
              ) : (
                <ul className="space-y-2">
                  {(detailSplice.branches ?? []).map((br) => {
                    const labelText =
                      br.targetKind === 'SITE'
                        ? (br.targetSite?.name ?? 'Site')
                        : (br.targetCore?.cable.code ?? 'Kabel');
                    return (
                      <li
                        key={br.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-violet-200 bg-white p-3"
                      >
                        <div className="space-y-1.5">
                          {br.note ? (
                            <div className="text-xs text-slate-700">
                              <span className="font-semibold">Catatan:</span> {br.note}
                            </div>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-2">
                            {br.targetKind === 'SITE' && br.targetSite ? (
                              <SiteEndpointCard site={br.targetSite} />
                            ) : br.targetCore ? (
                              <CoreEndpointCard core={br.targetCore} />
                            ) : (
                              <span className="text-xs text-slate-500">Target cabang</span>
                            )}
                            {br.cableName ? (
                              <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                Kabel: {br.cableName}
                              </span>
                            ) : null}
                            {br.lossDb != null ? (
                              <span className="font-mono text-[11px] text-slate-600">
                                Loss: {br.lossDb} dB
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {canEdit ? (
                          <button
                            type="button"
                            disabled={removingBranchId === br.id}
                            onClick={() =>
                              handleRemoveBranch(detailSplice.id, br.id, labelText)
                            }
                            className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            {removingBranchId === br.id ? 'Menghapus...' : 'Hapus'}
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {canEdit ? (
                <button
                  type="button"
                  onClick={() => handleDeleteSplice(detailSplice)}
                  className="rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  Putus / Hapus Connection
                </button>
              ) : (
                <span />
              )}
              <div className="flex flex-wrap gap-2">
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => openEditSplice(detailSplice)}
                    className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    Edit Connection
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDetailSpliceId(null)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </ModalDialog>

      {/* Modal Tambah Branching langsung dari Connection */}
      <ModalDialog
        open={Boolean(branchModalSplice)}
        onClose={() => setBranchModalSpliceId(null)}
        title={
          branchModalSplice
            ? `Tambah Branching — Connection #${branchModalSplice.id}`
            : 'Tambah Branching'
        }
        subtitle={
          branchModalSplice
            ? `Titik sambung: ${branchModalSplice.closure.name} (${branchModalSplice.closure.code}) · Trunk ${branchModalSplice.coreA.cable.code}`
            : undefined
        }
        maxWidthClass="w-[min(95vw,42rem)]"
      >
        <form onSubmit={handleSaveBranch} className="space-y-4">
          {branchError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {branchError}
            </div>
          ) : null}

          {/* Catatan branching di atas */}
          <div>
            <label htmlFor="br-note" className="block text-sm font-medium text-slate-700">
              Catatan Branching
            </label>
            <input
              id="br-note"
              type="text"
              autoFocus
              value={branchNote}
              onChange={(e) => setBranchNote(e.target.value)}
              placeholder="Contoh: Percabangan kabel baru ke Site Client Timur"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-1.5">
              Tujuan Percabangan
            </span>
            <div className="inline-flex rounded-xl border border-violet-200 bg-violet-50 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setBranchTargetKind('SITE');
                  setBranchError(null);
                }}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  branchTargetKind === 'SITE'
                    ? 'bg-violet-700 text-white'
                    : 'text-slate-700 hover:bg-white/60'
                }`}
              >
                Langsung ke Site Tujuan
              </button>
              <button
                type="button"
                onClick={() => {
                  setBranchTargetKind('CABLE');
                  setBranchError(null);
                }}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  branchTargetKind === 'CABLE'
                    ? 'bg-violet-700 text-white'
                    : 'text-slate-700 hover:bg-white/60'
                }`}
              >
                Kabel &amp; Core di Titik Ini
              </button>
            </div>
          </div>

          {branchTargetKind === 'SITE' ? (
            <div>
              <label htmlFor="br-site" className="block text-sm font-medium text-slate-700">
                Pilih Site Tujuan Branching <span className="text-rose-600">*</span>
              </label>
              <select
                id="br-site"
                required
                value={branchSiteId}
                onChange={(e) => setBranchSiteId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-violet-500 focus:outline-none"
              >
                <option value="">-- Pilih Site Tujuan --</option>
                {branchSiteOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type})
                  </option>
                ))}
              </select>
            </div>
          ) : loadingBranchCores ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-500">
              Memuat daftar kabel pada titik sambung...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="br-cable" className="block text-sm font-medium text-slate-700">
                  Kabel Cabang <span className="text-rose-600">*</span>
                </label>
                <select
                  id="br-cable"
                  required
                  value={branchCableId}
                  onChange={(e) => {
                    setBranchCableId(e.target.value);
                    setBranchCoreId('');
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Kabel --</option>
                  {branchCableOptions.map((entry) => (
                    <option key={`${entry.cable.id}-${entry.endLabel}`} value={entry.cable.id}>
                      {entry.cable.code} — {entry.cable.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="br-core" className="block text-sm font-medium text-slate-700">
                  Core Cabang <span className="text-rose-600">*</span>
                </label>
                <select
                  id="br-core"
                  required
                  disabled={!branchCableId}
                  value={branchCoreId}
                  onChange={(e) => setBranchCoreId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="">-- Pilih Core --</option>
                  {branchCores.map((core) => {
                    const usedInParent =
                      branchModalSplice?.coreA.id === core.id ||
                      branchModalSplice?.coreB?.id === core.id ||
                      (branchModalSplice?.branches ?? []).some(
                        (b) => b.targetCore?.id === core.id,
                      );
                    const disabled =
                      core.status === 'DAMAGED' || core.spliceId !== null || usedInParent;
                    return (
                      <option key={core.id} value={core.id} disabled={disabled}>
                        T{core.tubeNumber} / Core {core.coreNumber} ({getFiberColorMeta(core.color).labelId}) — {core.status}
                        {core.spliceId !== null || usedInParent ? ' [Terpakai]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="br-cname" className="block text-xs font-medium text-slate-700">
                Kode / Label Kabel Cabang (Opsional)
              </label>
              <input
                id="br-cname"
                type="text"
                value={branchCableName}
                onChange={(e) => setBranchCableName(e.target.value)}
                placeholder="Misal: KBL-DROP-01"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="br-loss" className="block text-xs font-medium text-slate-700">
                Estimasi Loss Cabang (dB)
              </label>
              <input
                id="br-loss"
                type="number"
                step="0.01"
                min={0}
                value={branchLossDb}
                onChange={(e) => setBranchLossDb(e.target.value)}
                placeholder="0.10"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBranchModalSpliceId(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingBranch}
              className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
            >
              {savingBranch ? 'Menyimpan...' : 'Simpan Branching'}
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
