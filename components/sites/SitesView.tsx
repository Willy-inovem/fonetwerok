'use client';

import { useState } from 'react';
import { apiClient, type ApiClientConfig } from '@/lib/api-client';
import type { Closure, Site, SiteType } from '@/lib/types';
import { ModalDialog } from '../ui/ModalDialog';
import { SiteTypeBadge } from '../ui/StatusBadge';

const SITE_TYPES: { value: SiteType; label: string }[] = [
  { value: 'POP', label: 'POP (Point of Presence)' },
  { value: 'ODC', label: 'ODC (Optical Distribution Cabinet)' },
  { value: 'ODP', label: 'ODP (Optical Distribution Point)' },
  { value: 'BUILDING', label: 'BUILDING (Gedung)' },
  { value: 'CUSTOMER', label: 'CUSTOMER (Pelanggan)' },
  { value: 'CLOSURE', label: 'CLOSURE (Titik Sambung)' },
];

interface SitesViewProps {
  apiConfig: ApiClientConfig;
  sites: Site[];
  closures: Closure[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function SitesView({
  apiConfig,
  sites,
  closures,
  canEdit,
  onRefresh,
  onNotify,
}: SitesViewProps) {
  const [subTab, setSubTab] = useState<'sites' | 'closures'>('sites');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');

  // Modal Site
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<Site | null>(null);
  const [siteName, setSiteName] = useState('');
  const [siteType, setSiteType] = useState<SiteType>('BUILDING');
  const [siteAddress, setSiteAddress] = useState('');
  const [siteLat, setSiteLat] = useState('');
  const [siteLng, setSiteLng] = useState('');
  const [savingSite, setSavingSite] = useState(false);

  // Modal Closure
  const [closureModalOpen, setClosureModalOpen] = useState(false);
  const [editingClosure, setEditingClosure] = useState<Closure | null>(null);
  const [clCode, setClCode] = useState('');
  const [clName, setClName] = useState('');
  const [clType, setClType] = useState('DOME');
  const [clSiteId, setClSiteId] = useState('');
  const [clLat, setClLat] = useState('');
  const [clLng, setClLng] = useState('');
  const [clNote, setClNote] = useState('');
  const [savingClosure, setSavingClosure] = useState(false);

  const openCreateSite = () => {
    setEditingSite(null);
    setSiteName('');
    setSiteType('BUILDING');
    setSiteAddress('');
    setSiteLat('');
    setSiteLng('');
    setSiteModalOpen(true);
  };

  const openEditSite = (site: Site) => {
    setEditingSite(site);
    setSiteName(site.name);
    setSiteType(site.type);
    setSiteAddress(site.address ?? '');
    setSiteLat(site.latitude !== null && site.latitude !== undefined ? String(site.latitude) : '');
    setSiteLng(site.longitude !== null && site.longitude !== undefined ? String(site.longitude) : '');
    setSiteModalOpen(true);
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) {
      onNotify('error', 'Nama site wajib diisi.');
      return;
    }

    const latVal = siteLat.trim() === '' ? undefined : Number(siteLat);
    const lngVal = siteLng.trim() === '' ? undefined : Number(siteLng);

    if (latVal !== undefined && (Number.isNaN(latVal) || latVal < -90 || latVal > 90)) {
      onNotify('error', 'Latitude harus berupa angka antara -90 hingga 90.');
      return;
    }
    if (lngVal !== undefined && (Number.isNaN(lngVal) || lngVal < -180 || lngVal > 180)) {
      onNotify('error', 'Longitude harus berupa angka antara -180 hingga 180.');
      return;
    }

    setSavingSite(true);
    try {
      const payload = {
        name: siteName.trim(),
        type: siteType,
        address: siteAddress.trim() || undefined,
        latitude: latVal,
        longitude: lngVal,
      };
      if (editingSite) {
        await apiClient.updateSite(apiConfig, editingSite.id, payload);
        onNotify('success', `Site "${payload.name}" berhasil diperbarui.`);
      } else {
        await apiClient.createSite(apiConfig, payload);
        onNotify('success', `Site "${payload.name}" (${payload.type}) berhasil ditambahkan.`);
      }
      setSiteModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data site.');
    } finally {
      setSavingSite(false);
    }
  };

  const handleDeleteSite = async (site: Site) => {
    if (!window.confirm(`Hapus site "${site.name}"?`)) return;
    try {
      await apiClient.deleteSite(apiConfig, site.id);
      onNotify('success', `Site "${site.name}" berhasil dihapus.`);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus site.');
    }
  };

  const openCreateClosure = () => {
    setEditingClosure(null);
    setClCode('');
    setClName('');
    setClType('DOME');
    setClSiteId('');
    setClLat('');
    setClLng('');
    setClNote('');
    setClosureModalOpen(true);
  };

  const openEditClosure = (cl: Closure) => {
    setEditingClosure(cl);
    setClCode(cl.code);
    setClName(cl.name);
    setClType(cl.closureType ?? 'DOME');
    setClSiteId(cl.siteId ? String(cl.siteId) : '');
    setClLat(cl.latitude != null ? String(cl.latitude) : '');
    setClLng(cl.longitude != null ? String(cl.longitude) : '');
    setClNote(cl.locationNote ?? '');
    setClosureModalOpen(true);
  };

  const handleSaveClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clCode.trim() || !clName.trim()) {
      onNotify('error', 'Kode dan nama closure wajib diisi.');
      return;
    }
    const latVal = clLat.trim() === '' ? undefined : Number(clLat);
    const lngVal = clLng.trim() === '' ? undefined : Number(clLng);
    if (latVal !== undefined && (Number.isNaN(latVal) || latVal < -90 || latVal > 90)) {
      onNotify('error', 'Latitude closure harus antara -90 hingga 90.');
      return;
    }
    if (lngVal !== undefined && (Number.isNaN(lngVal) || lngVal < -180 || lngVal > 180)) {
      onNotify('error', 'Longitude closure harus antara -180 hingga 180.');
      return;
    }

    setSavingClosure(true);
    try {
      const payload = {
        code: clCode.trim(),
        name: clName.trim(),
        closureType: clType.trim() || undefined,
        siteId: clSiteId ? Number(clSiteId) : undefined,
        latitude: latVal,
        longitude: lngVal,
        locationNote: clNote.trim() || undefined,
      };
      if (editingClosure) {
        await apiClient.updateClosure(apiConfig, editingClosure.id, payload);
        onNotify('success', `Closure "${payload.code}" berhasil diperbarui.`);
      } else {
        await apiClient.createClosure(apiConfig, payload);
        onNotify('success', `Closure "${payload.code}" berhasil ditambahkan.`);
      }
      setClosureModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data closure.');
    } finally {
      setSavingClosure(false);
    }
  };

  const handleDeleteClosure = async (cl: Closure) => {
    if (!window.confirm(`Hapus closure "${cl.code} - ${cl.name}"?`)) return;
    try {
      await apiClient.deleteClosure(apiConfig, cl.id);
      onNotify('success', `Closure "${cl.code}" berhasil dihapus.`);
      await onRefresh();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus closure.');
    }
  };

  const filteredSites = sites.filter((s) => {
    if (typeFilter && s.type !== typeFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.type.toLowerCase().includes(q) ||
      (s.address ?? '').toLowerCase().includes(q)
    );
  });

  const filteredClosures = closures.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      (c.locationNote ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Manajemen Site &amp; Closure</h2>
          <p className="text-sm text-slate-600">
            Kelola titik lokasi (termasuk opsi tipe <span className="font-semibold">CLOSURE</span>), alamat lengkap, serta koordinat Latitude &amp; Longitude.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setSubTab('sites')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                subTab === 'sites'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Site ({sites.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('closures')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                subTab === 'closures'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Titik Closure ({closures.length})
            </button>
          </div>

          {canEdit ? (
            <button
              type="button"
              onClick={subTab === 'sites' ? openCreateSite : openCreateClosure}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors"
            >
              + {subTab === 'sites' ? 'Tambah Site' : 'Tambah Closure'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            subTab === 'sites'
              ? 'Cari nama site, tipe, atau alamat...'
              : 'Cari kode closure, nama, atau catatan lokasi...'
          }
          className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
        />
        {subTab === 'sites' ? (
          <select
            aria-label="Filter tipe site"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="">Semua Tipe Site</option>
            {SITE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.value}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {subTab === 'sites' ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Tabel daftar site"
          className="table-scroll-region rounded-2xl border border-slate-200 bg-white shadow-xs"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-3">Nama Site</th>
                <th className="px-4 py-3">Tipe Site</th>
                <th className="px-4 py-3">Alamat</th>
                <th className="px-4 py-3">Latitude</th>
                <th className="px-4 py-3">Longitude</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSites.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada data site yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredSites.map((site) => (
                  <tr key={site.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <div>{site.name}</div>
                      <div className="text-xs font-normal text-slate-400">ID #{site.id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <SiteTypeBadge type={site.type} />
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-xs">
                      {site.address ? (
                        <span>{site.address}</span>
                      ) : (
                        <span className="italic text-slate-400">Belum diisi</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {site.latitude !== null && site.latitude !== undefined ? (
                        site.latitude
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {site.longitude !== null && site.longitude !== undefined ? (
                        site.longitude
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditSite(site)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSite(site)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Hapus
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">Hanya Lihat</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Tabel daftar closure"
          className="table-scroll-region rounded-2xl border border-slate-200 bg-white shadow-xs"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Closure</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Site Induk</th>
                <th className="px-4 py-3">Koordinat (Lat, Lng)</th>
                <th className="px-4 py-3">Catatan Lokasi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredClosures.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Belum ada data closure.
                  </td>
                </tr>
              ) : (
                filteredClosures.map((cl) => (
                  <tr key={cl.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-amber-700">{cl.code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{cl.name}</td>
                    <td className="px-4 py-3 text-slate-600">{cl.closureType || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {cl.site ? cl.site.name : <span className="text-slate-400">Mandiri</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {cl.latitude != null && cl.longitude != null
                        ? `${cl.latitude}, ${cl.longitude}`
                        : '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{cl.locationNote || '-'}</td>
                    <td className="px-4 py-3 text-right">
                      {canEdit ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditClosure(cl)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClosure(cl)}
                            className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Hapus
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Hanya Lihat</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tambah / Edit Site */}
      <ModalDialog
        open={siteModalOpen}
        onClose={() => setSiteModalOpen(false)}
        title={editingSite ? `Edit Site: ${editingSite.name}` : 'Tambah Site Baru'}
        subtitle="Pilih Tipe Site (termasuk Closure) serta lengkapi informasi alamat dan koordinat lokasi."
      >
        <form onSubmit={handleSaveSite} className="space-y-4">
          <div>
            <label htmlFor="site-name" className="block text-sm font-medium text-slate-700">
              Nama Site <span className="text-rose-600">*</span>
            </label>
            <input
              id="site-name"
              type="text"
              required
              autoFocus
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="Contoh: POP Utama / Closure Simpang Lima"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="site-type" className="block text-sm font-medium text-slate-700">
              Tipe Site (Site Type) <span className="text-rose-600">*</span>
            </label>
            <select
              id="site-type"
              value={siteType}
              onChange={(e) => setSiteType(e.target.value as SiteType)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {SITE_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Field Informasi Lokasi tepat di bawah Site Type */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Informasi Lokasi Site
            </div>

            <div>
              <label htmlFor="site-address" className="block text-sm font-medium text-slate-700">
                Alamat (Address)
              </label>
              <textarea
                id="site-address"
                rows={2}
                value={siteAddress}
                onChange={(e) => setSiteAddress(e.target.value)}
                placeholder="Jl. Merdeka No. 10, Kec. Klojen, Kota Malang"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="site-lat" className="block text-sm font-medium text-slate-700">
                  Latitude
                </label>
                <input
                  id="site-lat"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={siteLat}
                  onChange={(e) => setSiteLat(e.target.value)}
                  placeholder="-7.9797"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
                <p className="mt-0.5 text-[11px] text-slate-500">Rentang valid: -90 s.d. 90</p>
              </div>

              <div>
                <label htmlFor="site-lng" className="block text-sm font-medium text-slate-700">
                  Longitude
                </label>
                <input
                  id="site-lng"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={siteLng}
                  onChange={(e) => setSiteLng(e.target.value)}
                  placeholder="112.6304"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
                />
                <p className="mt-0.5 text-[11px] text-slate-500">Rentang valid: -180 s.d. 180</p>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSiteModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingSite}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingSite ? 'Menyimpan...' : editingSite ? 'Simpan Perubahan' : 'Simpan Site'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Tambah / Edit Closure */}
      <ModalDialog
        open={closureModalOpen}
        onClose={() => setClosureModalOpen(false)}
        title={editingClosure ? `Edit Closure: ${editingClosure.code}` : 'Tambah Closure Baru'}
        subtitle="Closure digunakan sebagai titik sambungan kabel (splice) di lapangan."
      >
        <form onSubmit={handleSaveClosure} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cl-code" className="block text-sm font-medium text-slate-700">
                Kode Closure <span className="text-rose-600">*</span>
              </label>
              <input
                id="cl-code"
                type="text"
                required
                autoFocus
                value={clCode}
                onChange={(e) => setClCode(e.target.value)}
                placeholder="CL-003"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cl-type" className="block text-sm font-medium text-slate-700">
                Tipe Closure
              </label>
              <input
                id="cl-type"
                type="text"
                value={clType}
                onChange={(e) => setClType(e.target.value)}
                placeholder="DOME / INLINE"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cl-name" className="block text-sm font-medium text-slate-700">
              Nama Closure <span className="text-rose-600">*</span>
            </label>
            <input
              id="cl-name"
              type="text"
              required
              value={clName}
              onChange={(e) => setClName(e.target.value)}
              placeholder="Closure Jl. Ahmad Yani"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cl-site" className="block text-sm font-medium text-slate-700">
              Berada di dalam Site (Opsional)
            </label>
            <select
              id="cl-site"
              value={clSiteId}
              onChange={(e) => setClSiteId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">-- Tidak terikat Site (Closure Lapangan) --</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.type})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cl-lat" className="block text-sm font-medium text-slate-700">
                Latitude
              </label>
              <input
                id="cl-lat"
                type="number"
                step="any"
                min={-90}
                max={90}
                value={clLat}
                onChange={(e) => setClLat(e.target.value)}
                placeholder="-7.974"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cl-lng" className="block text-sm font-medium text-slate-700">
                Longitude
              </label>
              <input
                id="cl-lng"
                type="number"
                step="any"
                min={-180}
                max={180}
                value={clLng}
                onChange={(e) => setClLng(e.target.value)}
                placeholder="112.631"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cl-note" className="block text-sm font-medium text-slate-700">
              Catatan Lokasi
            </label>
            <input
              id="cl-note"
              type="text"
              value={clNote}
              onChange={(e) => setClNote(e.target.value)}
              placeholder="Dekat tiang listrik depan gedung"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClosureModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingClosure}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingClosure ? 'Menyimpan...' : 'Simpan Closure'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
