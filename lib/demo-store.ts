import { fiberColorName } from './fiber-colors';
import type {
  Cable,
  CableEndInput,
  Circuit,
  Client,
  Closure,
  ClosureCoresResponse,
  CoreStatus,
  CreateCablePayload,
  CreateCircuitPayload,
  CreateClientPayload,
  CreateClosurePayload,
  CreateSitePayload,
  CreateSplicePayload,
  EndLabel,
  Site,
  Splice,
  TopologyEdge,
  TopologyMode,
  TopologyNode,
  TopologyResponse,
  TraceCircuitResponse,
  TraceHop,
  TraceImpactResponse,
  TraceLocation,
  TraceOtherOutcome,
  TracePath,
  TraceSitesResponse,
  TraceTerminal,
  UpdateCablePayload,
  UpdateSitePayload,
} from './types';

interface RawSplice {
  id: number;
  closureId: number;
  coreAId: number;
  coreBId: number;
  spliceType: 'FUSION' | 'MECHANICAL';
  lossDb: number | null;
  trayNo: number | null;
  splicedAt: string | null;
  note: string | null;
}

interface DemoDb {
  nextId: {
    site: number;
    closure: number;
    cable: number;
    tube: number;
    core: number;
    splice: number;
    client: number;
    circuit: number;
  };
  sites: Site[];
  closures: Closure[];
  cables: Cable[];
  splices: RawSplice[];
  clients: Client[];
  circuits: Circuit[];
}

const STORAGE_KEY = 'fo_network_demo_db_v2';

function createInitialDb(): DemoDb {
  let nextTube = 1;
  let nextCore = 1;
  let nextCable = 1;

  const makeCable = (opts: {
    code: string;
    name: string;
    cableType: 'AERIAL' | 'UNDERGROUND';
    tubeCount: number;
    coresPerTube: number;
    lengthM: number;
    endA: CableEndInput;
    endB: CableEndInput;
  }): Cable => {
    const cableId = nextCable++;
    const tubes = Array.from({ length: opts.tubeCount }, (_, tIdx) => {
      const tubeId = nextTube++;
      const tubeNumber = tIdx + 1;
      return {
        id: tubeId,
        cableId,
        tubeNumber,
        color: fiberColorName(tubeNumber),
        coreCapacity: opts.coresPerTube,
        cores: Array.from({ length: opts.coresPerTube }, (_, cIdx) => {
          const coreNumber = cIdx + 1;
          return {
            id: nextCore++,
            tubeId,
            coreNumber,
            color: fiberColorName(coreNumber),
            status: 'FREE' as CoreStatus,
          };
        }),
      };
    });

    return {
      id: cableId,
      code: opts.code,
      name: opts.name,
      cableType: opts.cableType,
      tubeCount: opts.tubeCount,
      coreCount: opts.tubeCount * opts.coresPerTube,
      lengthM: opts.lengthM,
      installedAt: '2026-01-15T00:00:00.000Z',
      ends: [
        { endLabel: 'A', siteId: opts.endA.siteId ?? null, closureId: opts.endA.closureId ?? null },
        { endLabel: 'B', siteId: opts.endB.siteId ?? null, closureId: opts.endB.closureId ?? null },
      ],
      tubes,
    };
  };

  const sites: Site[] = [
    {
      id: 1,
      name: 'Hotel Trio',
      type: 'BUILDING',
      address: 'Jl. Jenderal Sudirman No. 1, Malang',
      latitude: -7.978,
      longitude: 112.633,
    },
    {
      id: 2,
      name: 'Kantor Pusat',
      type: 'BUILDING',
      address: 'Jl. Basuki Rahmat No. 24, Malang',
      latitude: -7.9666,
      longitude: 112.6326,
    },
    {
      id: 3,
      name: 'POP Utama',
      type: 'POP',
      address: 'Jl. Soekarno Hatta Kav. 3, Malang',
      latitude: -7.95,
      longitude: 112.615,
    },
    {
      id: 4,
      name: 'Closure Jl. Merdeka',
      type: 'CLOSURE',
      address: 'Tiang 12 dekat perempatan Merdeka, Malang',
      latitude: -7.974,
      longitude: 112.631,
    },
    {
      id: 5,
      name: 'Closure Jl. Sudirman',
      type: 'CLOSURE',
      address: 'Manhole depan gedung perkantoran, Malang',
      latitude: -7.97,
      longitude: 112.632,
    },
  ];

  const closures: Closure[] = [];

  const k1 = makeCable({
    code: 'KBL-001',
    name: 'Hotel Trio - Closure Jl. Merdeka',
    cableType: 'UNDERGROUND',
    tubeCount: 2,
    coresPerTube: 12,
    lengthM: 800,
    endA: { siteId: 1 },
    endB: { siteId: 4 },
  });
  const k2 = makeCable({
    code: 'KBL-002',
    name: 'Closure Jl. Merdeka - Closure Jl. Sudirman',
    cableType: 'AERIAL',
    tubeCount: 2,
    coresPerTube: 12,
    lengthM: 2500,
    endA: { siteId: 4 },
    endB: { siteId: 5 },
  });
  const k3 = makeCable({
    code: 'KBL-003',
    name: 'Closure Jl. Sudirman - Kantor Pusat',
    cableType: 'UNDERGROUND',
    tubeCount: 2,
    coresPerTube: 12,
    lengthM: 1200,
    endA: { siteId: 5 },
    endB: { siteId: 2 },
  });
  const k4 = makeCable({
    code: 'KBL-004',
    name: 'POP Utama - Closure Jl. Merdeka',
    cableType: 'UNDERGROUND',
    tubeCount: 4,
    coresPerTube: 12,
    lengthM: 3000,
    endA: { siteId: 3 },
    endB: { siteId: 4 },
  });

  const cables = [k1, k2, k3, k4];

  const findCore = (cable: Cable, tubeNo: number, coreNo: number) => {
    const core = cable.tubes
      ?.find((t) => t.tubeNumber === tubeNo)
      ?.cores.find((c) => c.coreNumber === coreNo);
    if (!core) throw new Error('Seed core tidak ditemukan');
    return core;
  };

  const k1t1c1 = findCore(k1, 1, 1);
  const k2t1c1 = findCore(k2, 1, 1);
  const k3t1c1 = findCore(k3, 1, 1);
  const k1t1c2 = findCore(k1, 1, 2);
  const k4t1c1 = findCore(k4, 1, 1);
  const k3t2c12 = findCore(k3, 2, 12);

  [k1t1c1, k2t1c1, k3t1c1, k1t1c2, k4t1c1].forEach((c) => {
    c.status = 'USED';
  });
  k3t2c12.status = 'DAMAGED';

  const splices: RawSplice[] = [
    {
      id: 1,
      closureId: 4,
      coreAId: k1t1c1.id,
      coreBId: k2t1c1.id,
      spliceType: 'FUSION',
      lossDb: 0.05,
      trayNo: 1,
      splicedAt: '2026-01-20T00:00:00.000Z',
      note: 'Jalur Hotel Trio ke Closure Jl. Sudirman',
    },
    {
      id: 2,
      closureId: 5,
      coreAId: k2t1c1.id,
      coreBId: k3t1c1.id,
      spliceType: 'FUSION',
      lossDb: 0.06,
      trayNo: 1,
      splicedAt: '2026-01-20T00:00:00.000Z',
      note: 'Lanjutan menuju Kantor Pusat',
    },
    {
      id: 3,
      closureId: 4,
      coreAId: k1t1c2.id,
      coreBId: k4t1c1.id,
      spliceType: 'FUSION',
      lossDb: 0.04,
      trayNo: 1,
      splicedAt: '2026-01-20T00:00:00.000Z',
      note: 'Jalur Hotel Trio ke POP Utama',
    },
  ];

  const clients: Client[] = [
    { id: 1, siteId: 1, name: 'Hotel Trio', status: 'ACTIVE' },
    { id: 2, siteId: 2, name: 'Kantor Pusat', status: 'ACTIVE' },
    { id: 3, siteId: 2, name: 'PT Mitra Jaya', status: 'ACTIVE' },
  ];

  const circuits: Circuit[] = [
    {
      id: 1,
      clientId: 1,
      siteAId: 1,
      siteBId: 2,
      name: 'Hotel Trio - Kantor Pusat',
      status: 'ACTIVE',
      note: 'Link utama korporat',
    },
    {
      id: 2,
      clientId: 1,
      siteAId: 1,
      siteBId: 3,
      name: 'Hotel Trio - POP Utama',
      status: 'ACTIVE',
      note: 'Backhaul internet POP',
    },
  ];

  return {
    nextId: {
      site: 6,
      closure: 1,
      cable: nextCable,
      tube: nextTube,
      core: nextCore,
      splice: 4,
      client: 4,
      circuit: 3,
    },
    sites,
    closures,
    cables,
    splices,
    clients,
    circuits,
  };
}

function loadDb(): DemoDb {
  if (typeof window === 'undefined') {
    return createInitialDb();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoDb;
    }
  } catch {
    // Abaikan error localStorage dan pakai data awal
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: DemoDb) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Abaikan jika storage penuh
  }
}

export function resetDemoDb() {
  const fresh = createInitialDb();
  saveDb(fresh);
  return fresh;
}

function enrichCable(db: DemoDb, cable: Cable, withTubes: boolean): Cable {
  const ends = cable.ends.map((e) => ({
    ...e,
    site: e.siteId
      ? (() => {
          const s = db.sites.find((x) => x.id === e.siteId);
          return s ? { id: s.id, name: s.name, type: s.type } : null;
        })()
      : null,
    closure: e.closureId
      ? (() => {
          const c = db.closures.find((x) => x.id === e.closureId);
          return c ? { id: c.id, code: c.code, name: c.name } : null;
        })()
      : null,
  }));

  if (!withTubes) {
    const copy = { ...cable, ends };
    delete copy.tubes;
    return copy;
  }

  return { ...cable, ends };
}

function findCoreLocation(db: DemoDb, coreId: number) {
  for (const cable of db.cables) {
    for (const tube of cable.tubes ?? []) {
      const core = tube.cores.find((c) => c.id === coreId);
      if (core) return { cable, tube, core };
    }
  }
  return null;
}

function toSpliceView(db: DemoDb, s: RawSplice): Splice {
  const site = db.sites.find((st) => st.id === s.closureId);
  const legacyClosure = site ? null : db.closures.find((c) => c.id === s.closureId);
  const closureView = site
    ? { id: site.id, code: site.type, name: site.name }
    : legacyClosure
      ? { id: legacyClosure.id, code: legacyClosure.code, name: legacyClosure.name }
      : null;
  const a = findCoreLocation(db, s.coreAId);
  const b = findCoreLocation(db, s.coreBId);
  if (!closureView || !a || !b) {
    throw new Error('Data relasi splice tidak lengkap');
  }
  return {
    id: s.id,
    closure: closureView,
    coreA: {
      id: a.core.id,
      cable: { id: a.cable.id, code: a.cable.code, name: a.cable.name },
      tubeNumber: a.tube.tubeNumber,
      tubeColor: a.tube.color,
      coreNumber: a.core.coreNumber,
      coreColor: a.core.color,
      status: a.core.status,
    },
    coreB: {
      id: b.core.id,
      cable: { id: b.cable.id, code: b.cable.code, name: b.cable.name },
      tubeNumber: b.tube.tubeNumber,
      tubeColor: b.tube.color,
      coreNumber: b.core.coreNumber,
      coreColor: b.core.color,
      status: b.core.status,
    },
    spliceType: s.spliceType,
    lossDb: s.lossDb,
    trayNo: s.trayNo,
    splicedAt: s.splicedAt,
    note: s.note,
  };
}

export const demoStore = {
  // ---- SITES ----
  getSites(search?: string, type?: string): Site[] {
    const db = loadDb();
    return db.sites
      .filter((s) => {
        if (type && s.type !== type) return false;
        if (search && !s.name.toLowerCase().includes(search.toLowerCase()) && !(s.address ?? '').toLowerCase().includes(search.toLowerCase())) {
          return false;
        }
        return true;
      })
      .map((s) => ({
        ...s,
        _count: {
          clients: db.clients.filter((c) => c.siteId === s.id).length,
          closures: db.closures.filter((cl) => cl.siteId === s.id).length,
          cableEnds: db.cables.reduce(
            (acc, k) => acc + k.ends.filter((e) => e.siteId === s.id).length,
            0,
          ),
        },
      }));
  },

  createSite(payload: CreateSitePayload): Site {
    const db = loadDb();
    const site: Site = {
      id: db.nextId.site++,
      name: payload.name.trim(),
      type: payload.type ?? 'BUILDING',
      address: payload.address?.trim() || null,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.sites.push(site);
    saveDb(db);
    return site;
  },

  updateSite(id: number, payload: UpdateSitePayload): Site {
    const db = loadDb();
    const idx = db.sites.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error(`Site ID ${id} tidak ditemukan`);
    const current = db.sites[idx];
    const updated: Site = {
      ...current,
      name: payload.name !== undefined ? payload.name.trim() : current.name,
      type: payload.type ?? current.type,
      address: payload.address !== undefined ? payload.address.trim() || null : current.address,
      latitude: payload.latitude !== undefined ? payload.latitude : current.latitude,
      longitude: payload.longitude !== undefined ? payload.longitude : current.longitude,
      updatedAt: new Date().toISOString(),
    };
    db.sites[idx] = updated;
    saveDb(db);
    return updated;
  },

  deleteSite(id: number) {
    const db = loadDb();
    const usedByCable = db.cables.some((c) => c.ends.some((e) => e.siteId === id));
    const usedByCircuit = db.circuits.some((c) => c.siteAId === id || c.siteBId === id);
    const usedBySplice = db.splices.some((s) => s.closureId === id);
    if (usedByCable || usedByCircuit || usedBySplice) {
      throw new Error('Site masih terhubung dengan kabel, sambungan (splice), atau circuit aktif.');
    }
    db.sites = db.sites.filter((s) => s.id !== id);
    saveDb(db);
    return { id };
  },

  // ---- CLOSURES ----
  getClosures(search?: string): Closure[] {
    const db = loadDb();
    return db.closures
      .filter((cl) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return cl.code.toLowerCase().includes(q) || cl.name.toLowerCase().includes(q);
      })
      .map((cl) => {
        const site = cl.siteId ? db.sites.find((s) => s.id === cl.siteId) : null;
        return {
          ...cl,
          site: site ? { id: site.id, name: site.name, type: site.type } : null,
          _count: {
            splices: db.splices.filter((sp) => sp.closureId === cl.id).length,
            cableEnds: db.cables.reduce(
              (acc, k) => acc + k.ends.filter((e) => e.closureId === cl.id).length,
              0,
            ),
          },
        };
      });
  },

  createClosure(payload: CreateClosurePayload): Closure {
    const db = loadDb();
    if (db.closures.some((c) => c.code.toLowerCase() === payload.code.trim().toLowerCase())) {
      throw new Error(`Kode closure ${payload.code} sudah terdaftar.`);
    }
    const cl: Closure = {
      id: db.nextId.closure++,
      code: payload.code.trim(),
      name: payload.name.trim(),
      siteId: payload.siteId ?? null,
      closureType: payload.closureType?.trim() || null,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      locationNote: payload.locationNote?.trim() || null,
    };
    db.closures.push(cl);
    saveDb(db);
    return cl;
  },

  updateClosure(id: number, payload: Partial<CreateClosurePayload>): Closure {
    const db = loadDb();
    const idx = db.closures.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error(`Closure ID ${id} tidak ditemukan`);
    const cur = db.closures[idx];
    db.closures[idx] = {
      ...cur,
      code: payload.code !== undefined ? payload.code.trim() : cur.code,
      name: payload.name !== undefined ? payload.name.trim() : cur.name,
      siteId: payload.siteId !== undefined ? payload.siteId : cur.siteId,
      closureType: payload.closureType !== undefined ? payload.closureType : cur.closureType,
      latitude: payload.latitude !== undefined ? payload.latitude : cur.latitude,
      longitude: payload.longitude !== undefined ? payload.longitude : cur.longitude,
      locationNote: payload.locationNote !== undefined ? payload.locationNote : cur.locationNote,
    };
    saveDb(db);
    return db.closures[idx];
  },

  deleteClosure(id: number) {
    const db = loadDb();
    if (db.splices.some((s) => s.closureId === id) || db.cables.some((c) => c.ends.some((e) => e.closureId === id))) {
      throw new Error('Closure masih memiliki kabel atau sambungan (splice).');
    }
    db.closures = db.closures.filter((c) => c.id !== id);
    saveDb(db);
    return { id };
  },

  // ---- CABLES & CORES ----
  getCables(search?: string): Cable[] {
    const db = loadDb();
    return db.cables
      .filter((c) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
      })
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((c) => enrichCable(db, c, true));
  },

  getCable(id: number): Cable {
    const db = loadDb();
    const found = db.cables.find((c) => c.id === id);
    if (!found) throw new Error(`Kabel ID ${id} tidak ditemukan`);
    return enrichCable(db, found, true);
  },

  createCable(payload: CreateCablePayload): Cable {
    const db = loadDb();
    const trimmedCode = payload.code.trim();
    const trimmedName = payload.name.trim();
    if (db.cables.some((c) => c.code.toLowerCase() === trimmedCode.toLowerCase())) {
      throw new Error(`Kode kabel "${trimmedCode}" sudah terdaftar.`);
    }
    if (db.cables.some((c) => c.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new Error(`Nama kabel "${trimmedName}" sudah terdaftar.`);
    }
    const validateEnd = (label: EndLabel, end: CableEndInput) => {
      const hasSite = end.siteId !== undefined;
      const hasClosure = end.closureId !== undefined;
      if (hasSite === hasClosure) {
        throw new Error(`Ujung ${label} harus diisi tepat satu lokasi Site.`);
      }
    };
    validateEnd('A', payload.endA);
    validateEnd('B', payload.endB);

    const cableId = db.nextId.cable++;
    const tubes = Array.from({ length: payload.tubeCount }, (_, tIdx) => {
      const tubeId = db.nextId.tube++;
      const tubeNumber = tIdx + 1;
      return {
        id: tubeId,
        cableId,
        tubeNumber,
        color: fiberColorName(tubeNumber),
        coreCapacity: payload.coresPerTube,
        cores: Array.from({ length: payload.coresPerTube }, (_, cIdx) => {
          const coreNumber = cIdx + 1;
          return {
            id: db.nextId.core++,
            tubeId,
            coreNumber,
            color: fiberColorName(coreNumber),
            status: 'FREE' as CoreStatus,
          };
        }),
      };
    });

    const newCable: Cable = {
      id: cableId,
      code: payload.code.trim(),
      name: payload.name.trim(),
      cableType: payload.cableType ?? 'UNDERGROUND',
      tubeCount: payload.tubeCount,
      coreCount: payload.tubeCount * payload.coresPerTube,
      lengthM: payload.lengthM ?? null,
      installedAt: payload.installedAt ?? null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ends: [
        { endLabel: 'A', siteId: payload.endA.siteId ?? null, closureId: payload.endA.closureId ?? null },
        { endLabel: 'B', siteId: payload.endB.siteId ?? null, closureId: payload.endB.closureId ?? null },
      ],
      tubes,
    };

    db.cables.push(newCable);
    saveDb(db);
    return enrichCable(db, newCable, true);
  },

  updateCable(id: number, payload: UpdateCablePayload): Cable {
    const db = loadDb();
    const idx = db.cables.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error(`Kabel dengan ID ${id} tidak ditemukan`);
    const current = db.cables[idx];

    if (
      payload.code &&
      db.cables.some((c) => c.id !== id && c.code.toLowerCase() === payload.code!.trim().toLowerCase())
    ) {
      throw new Error(`Kode kabel "${payload.code.trim()}" sudah digunakan kabel lain.`);
    }
    if (
      payload.name &&
      db.cables.some((c) => c.id !== id && c.name.toLowerCase() === payload.name!.trim().toLowerCase())
    ) {
      throw new Error(`Nama kabel "${payload.name.trim()}" sudah digunakan kabel lain.`);
    }

    const cableCores = (current.tubes ?? []).flatMap((t) => t.cores);
    const cableCoreIds = new Set(cableCores.map((c) => c.id));
    const hasSplices = db.splices.some(
      (s) => cableCoreIds.has(s.coreAId) || cableCoreIds.has(s.coreBId),
    );
    const hasUsedOrReservedCores = cableCores.some(
      (c) => c.status === 'USED' || c.status === 'RESERVED',
    );
    const tubeCoreLocked = hasSplices || hasUsedOrReservedCores;

    const curTubeCount = current.tubeCount;
    const curCoresPerTube = Math.round(current.coreCount / Math.max(current.tubeCount, 1));
    const nextTubeCount = payload.tubeCount ?? curTubeCount;
    const nextCoresPerTube = payload.coresPerTube ?? curCoresPerTube;

    let nextTubes = current.tubes;
    let nextCoreCount = current.coreCount;

    if (nextTubeCount !== curTubeCount || nextCoresPerTube !== curCoresPerTube) {
      if (tubeCoreLocked) {
        throw new Error(
          'Jumlah Tube dan Core tidak dapat diubah karena sudah ada core yang digunakan atau tersambung.',
        );
      }
      if (!Number.isInteger(nextTubeCount) || nextTubeCount < 1 || nextTubeCount > 48) {
        throw new Error('Jumlah tube harus antara 1 sampai 48.');
      }
      if (!Number.isInteger(nextCoresPerTube) || nextCoresPerTube < 1 || nextCoresPerTube > 24) {
        throw new Error('Jumlah core per tube harus antara 1 sampai 24.');
      }

      const preservedStatuses = new Map<string, CoreStatus>();
      for (const t of current.tubes ?? []) {
        for (const c of t.cores) {
          if (c.status === 'DAMAGED') {
            preservedStatuses.set(`${t.tubeNumber}:${c.coreNumber}`, c.status);
          }
        }
      }

      nextTubes = Array.from({ length: nextTubeCount }, (_, tIdx) => {
        const tubeId = db.nextId.tube++;
        const tubeNumber = tIdx + 1;
        return {
          id: tubeId,
          cableId: current.id,
          tubeNumber,
          color: fiberColorName(tubeNumber),
          coreCapacity: nextCoresPerTube,
          cores: Array.from({ length: nextCoresPerTube }, (_, cIdx) => {
            const coreNumber = cIdx + 1;
            return {
              id: db.nextId.core++,
              tubeId,
              coreNumber,
              color: fiberColorName(coreNumber),
              status: preservedStatuses.get(`${tubeNumber}:${coreNumber}`) ?? ('FREE' as CoreStatus),
            };
          }),
        };
      });
      nextCoreCount = nextTubeCount * nextCoresPerTube;
    }

    const endsChanged = Boolean(payload.endA || payload.endB);
    if (endsChanged && hasSplices) {
      const prevA = current.ends.find((e) => e.endLabel === 'A');
      const prevB = current.ends.find((e) => e.endLabel === 'B');
      const sameA =
        !payload.endA ||
        ((payload.endA.siteId ?? null) === (prevA?.siteId ?? null) &&
          (payload.endA.closureId ?? null) === (prevA?.closureId ?? null));
      const sameB =
        !payload.endB ||
        ((payload.endB.siteId ?? null) === (prevB?.siteId ?? null) &&
          (payload.endB.closureId ?? null) === (prevB?.closureId ?? null));
      if (!sameA || !sameB) {
        throw new Error('Ujung kabel tidak bisa diubah karena core-nya sudah memiliki sambungan (splice).');
      }
    }

    const updatedEnds = current.ends.map((end) => {
      if (end.endLabel === 'A' && payload.endA) {
        return {
          ...end,
          siteId: payload.endA.siteId ?? null,
          closureId: payload.endA.closureId ?? null,
        };
      }
      if (end.endLabel === 'B' && payload.endB) {
        return {
          ...end,
          siteId: payload.endB.siteId ?? null,
          closureId: payload.endB.closureId ?? null,
        };
      }
      return end;
    });

    db.cables[idx] = {
      ...current,
      code: payload.code !== undefined ? payload.code.trim() : current.code,
      name: payload.name !== undefined ? payload.name.trim() : current.name,
      cableType: payload.cableType ?? current.cableType,
      tubeCount: nextTubeCount,
      coreCount: nextCoreCount,
      tubes: nextTubes,
      lengthM: payload.lengthM !== undefined ? payload.lengthM : current.lengthM,
      installedAt: payload.installedAt !== undefined ? payload.installedAt : current.installedAt,
      ends: updatedEnds,
      updatedAt: new Date().toISOString(),
    };

    saveDb(db);
    return enrichCable(db, db.cables[idx], true);
  },

  deleteCable(id: number) {
    const db = loadDb();
    const cable = db.cables.find((c) => c.id === id);
    if (!cable) throw new Error(`Kabel ID ${id} tidak ditemukan`);
    const coreIds = new Set((cable.tubes ?? []).flatMap((t) => t.cores.map((c) => c.id)));
    if (db.splices.some((s) => coreIds.has(s.coreAId) || coreIds.has(s.coreBId))) {
      throw new Error('Kabel masih memiliki core yang tersambung (splice). Hapus splice terlebih dahulu.');
    }
    db.cables = db.cables.filter((c) => c.id !== id);
    saveDb(db);
    return { id };
  },

  updateCoreStatus(coreId: number, status: CoreStatus) {
    const db = loadDb();
    const loc = findCoreLocation(db, coreId);
    if (!loc) throw new Error(`Core ID ${coreId} tidak ditemukan`);
    loc.core.status = status;
    saveDb(db);
    return { ...loc.core };
  },

  // ---- SPLICES (CONNECTIONS) ----
  getSplices(closureId?: number): Splice[] {
    const db = loadDb();
    return db.splices
      .filter((s) => (closureId !== undefined ? s.closureId === closureId : true))
      .map((s) => toSpliceView(db, s));
  },

  getClosureCores(closureId: number): ClosureCoresResponse {
    const db = loadDb();
    const site = db.sites.find((s) => s.id === closureId);
    const legacyClosure = site ? null : db.closures.find((c) => c.id === closureId);
    const location = site
      ? { id: site.id, code: site.type, name: site.name }
      : legacyClosure
        ? { id: legacyClosure.id, code: legacyClosure.code, name: legacyClosure.name }
        : null;
    if (!location) throw new Error(`Lokasi Site/Closure ID ${closureId} tidak ditemukan`);

    const spliceByCore = new Map<number, number>();
    for (const s of db.splices) {
      if (s.closureId !== closureId) continue;
      spliceByCore.set(s.coreAId, s.id);
      spliceByCore.set(s.coreBId, s.id);
    }

    const cablesAtClosure: ClosureCoresResponse['cables'] = [];
    for (const cable of db.cables) {
      for (const end of cable.ends) {
        if (end.siteId === closureId || end.closureId === closureId) {
          cablesAtClosure.push({
            endLabel: end.endLabel,
            cable: { id: cable.id, code: cable.code, name: cable.name },
            tubes: (cable.tubes ?? []).map((t) => ({
              tubeNumber: t.tubeNumber,
              color: t.color,
              cores: t.cores.map((c) => ({
                id: c.id,
                coreNumber: c.coreNumber,
                color: c.color,
                status: c.status,
                spliceId: spliceByCore.get(c.id) ?? null,
              })),
            })),
          });
        }
      }
    }

    return {
      closure: location,
      cables: cablesAtClosure,
    };
  },

  createSplice(payload: CreateSplicePayload): Splice {
    const db = loadDb();
    if (payload.coreAId === payload.coreBId) {
      throw new Error('Core A dan Core B tidak boleh sama');
    }
    const site = db.sites.find((s) => s.id === payload.closureId);
    const legacyClosure = site ? null : db.closures.find((c) => c.id === payload.closureId);
    const location = site
      ? { id: site.id, code: site.type, name: site.name }
      : legacyClosure
        ? { id: legacyClosure.id, code: legacyClosure.code, name: legacyClosure.name }
        : null;
    if (!location) throw new Error(`Site/Closure ID ${payload.closureId} tidak ditemukan`);

    const locA = findCoreLocation(db, payload.coreAId);
    const locB = findCoreLocation(db, payload.coreBId);
    if (!locA || !locB) throw new Error('Core A atau Core B tidak ditemukan');

    for (const [lbl, loc] of [
      ['A', locA],
      ['B', locB],
    ] as const) {
      if (!loc.cable.ends.some((e) => e.siteId === location.id || e.closureId === location.id)) {
        throw new Error(
          `Core ${lbl}: kabel ${loc.cable.code} tidak berujung di ${location.name}`,
        );
      }
      if (loc.core.status === 'DAMAGED') {
        throw new Error(`Core ${lbl} (${loc.cable.code} #${loc.core.coreNumber}) berstatus DAMAGED`);
      }
    }

    const existing = db.splices.find(
      (s) =>
        s.closureId === location.id &&
        (s.coreAId === payload.coreAId ||
          s.coreBId === payload.coreAId ||
          s.coreAId === payload.coreBId ||
          s.coreBId === payload.coreBId),
    );
    if (existing) {
      throw new Error(`Salah satu core sudah tersambung di ${location.name} (Splice #${existing.id})`);
    }

    if (locA.core.status === 'FREE' || locA.core.status === 'RESERVED') locA.core.status = 'USED';
    if (locB.core.status === 'FREE' || locB.core.status === 'RESERVED') locB.core.status = 'USED';

    const newSplice: RawSplice = {
      id: db.nextId.splice++,
      closureId: payload.closureId,
      coreAId: payload.coreAId,
      coreBId: payload.coreBId,
      spliceType: payload.spliceType ?? 'FUSION',
      lossDb: payload.lossDb ?? null,
      trayNo: payload.trayNo ?? null,
      splicedAt: payload.splicedAt ?? new Date().toISOString(),
      note: payload.note?.trim() || null,
    };
    db.splices.push(newSplice);
    saveDb(db);
    return toSpliceView(db, newSplice);
  },

  deleteSplice(id: number) {
    const db = loadDb();
    const splice = db.splices.find((s) => s.id === id);
    if (!splice) throw new Error(`Splice ID ${id} tidak ditemukan`);
    db.splices = db.splices.filter((s) => s.id !== id);

    for (const coreId of [splice.coreAId, splice.coreBId]) {
      const stillUsed = db.splices.some((s) => s.coreAId === coreId || s.coreBId === coreId);
      if (!stillUsed) {
        const loc = findCoreLocation(db, coreId);
        if (loc && loc.core.status === 'USED') {
          loc.core.status = 'FREE';
        }
      }
    }
    saveDb(db);
    return { id };
  },

  // ---- CLIENTS & CIRCUITS ----
  getClients(): Client[] {
    const db = loadDb();
    return db.clients.map((cl) => {
      const site = db.sites.find((s) => s.id === cl.siteId);
      return { ...cl, site: site ? { id: site.id, name: site.name, type: site.type } : undefined };
    });
  },

  createClient(payload: CreateClientPayload): Client {
    const db = loadDb();
    const client: Client = {
      id: db.nextId.client++,
      siteId: payload.siteId,
      name: payload.name.trim(),
      status: payload.status ?? 'ACTIVE',
    };
    db.clients.push(client);
    saveDb(db);
    return client;
  },

  getCircuits(): Circuit[] {
    const db = loadDb();
    return db.circuits.map((c) => {
      const client = c.clientId ? db.clients.find((x) => x.id === c.clientId) : null;
      const siteA = db.sites.find((s) => s.id === c.siteAId);
      const siteB = db.sites.find((s) => s.id === c.siteBId);
      return {
        ...c,
        client: client ? { id: client.id, name: client.name } : null,
        siteA: siteA ? { id: siteA.id, name: siteA.name, type: siteA.type } : undefined,
        siteB: siteB ? { id: siteB.id, name: siteB.name, type: siteB.type } : undefined,
      };
    });
  },

  createCircuit(payload: CreateCircuitPayload): Circuit {
    const db = loadDb();
    if (payload.siteAId === payload.siteBId) {
      throw new Error('Site A dan Site B tidak boleh sama');
    }
    const circuit: Circuit = {
      id: db.nextId.circuit++,
      name: payload.name.trim(),
      siteAId: payload.siteAId,
      siteBId: payload.siteBId,
      clientId: payload.clientId ?? null,
      status: payload.status ?? 'ACTIVE',
      note: payload.note?.trim() || null,
    };
    db.circuits.push(circuit);
    saveDb(db);
    return circuit;
  },

  deleteCircuit(id: number) {
    const db = loadDb();
    db.circuits = db.circuits.filter((c) => c.id !== id);
    saveDb(db);
    return { id };
  },

  // ---- NETWORK TOPOLOGY (mirror src/topology/topology-builder.ts) ----
  getTopology(mode: TopologyMode = 'NETWORK', includeClients = true): TopologyResponse {
    const db = loadDb();
    const nodes: TopologyNode[] = [];
    const edges: TopologyEdge[] = [];
    const warnings: string[] = [];
    const nodeIds = new Set<string>();

    const addNode = (node: TopologyNode) => {
      nodes.push(node);
      nodeIds.add(node.id);
    };

    const pos = (lat: number | null, lng: number | null) =>
      lat != null && lng != null ? { lat, lng } : null;

    for (const s of db.sites) {
      const spliceCount = db.splices.filter((sp) => sp.closureId === s.id).length;
      addNode({
        id: `site-${s.id}`,
        type: 'SITE',
        label: s.name,
        position: pos(s.latitude, s.longitude),
        data: {
          id: s.id,
          name: s.name,
          siteType: s.type,
          address: s.address,
          ...(s.type === 'CLOSURE' || spliceCount > 0 ? { spliceCount } : {}),
        },
      });
    }

    for (const c of db.closures) {
      addNode({
        id: `closure-${c.id}`,
        type: 'CLOSURE',
        label: c.code,
        position: pos(c.latitude, c.longitude),
        data: {
          id: c.id,
          code: c.code,
          name: c.name,
          siteId: c.siteId,
          spliceCount: db.splices.filter((sp) => sp.closureId === c.id).length,
        },
      });
    }

    const clients = includeClients ? db.clients : [];
    for (const cl of clients) {
      addNode({
        id: `client-${cl.id}`,
        type: 'CLIENT',
        label: cl.name,
        position: null,
        data: { id: cl.id, name: cl.name, status: cl.status, siteId: cl.siteId },
      });
    }

    const statsForCable = (cable: Cable) => {
      const stats: Record<CoreStatus, number> = { FREE: 0, USED: 0, RESERVED: 0, DAMAGED: 0 };
      for (const t of cable.tubes ?? []) {
        for (const core of t.cores) {
          stats[core.status]++;
        }
      }
      return {
        id: cable.id,
        code: cable.code,
        name: cable.name,
        cableType: cable.cableType,
        lengthM: cable.lengthM,
        coreCount: cable.coreCount,
        usedCores: stats.USED,
        freeCores: stats.FREE,
        reservedCores: stats.RESERVED,
        damagedCores: stats.DAMAGED,
      };
    };

    const endNodeId = (end?: { siteId: number | null; closureId: number | null }) => {
      if (!end) return null;
      if (end.siteId != null) return `site-${end.siteId}`;
      if (end.closureId != null) return `closure-${end.closureId}`;
      return null;
    };

    if (mode === 'OBJECT') {
      for (const c of db.cables) {
        addNode({
          id: `cable-${c.id}`,
          type: 'CABLE',
          label: c.code,
          position: null,
          data: statsForCable(c),
        });
      }
    }

    for (const c of db.cables) {
      const endA = c.ends.find((e) => e.endLabel === 'A');
      const endB = c.ends.find((e) => e.endLabel === 'B');
      const a = endNodeId(endA);
      const b = endNodeId(endB);

      if (mode === 'NETWORK') {
        if (!a || !b || !nodeIds.has(a) || !nodeIds.has(b)) {
          warnings.push(`Kabel ${c.code} dilewati: salah satu ujungnya tidak ditemukan`);
          continue;
        }
        edges.push({
          id: `cable-${c.id}`,
          type: 'CABLE',
          source: a,
          target: b,
          label: c.code,
          data: { ...statsForCable(c), endA: a, endB: b },
        });
      } else {
        for (const [label, target] of [
          ['A', a],
          ['B', b],
        ] as const) {
          if (!target || !nodeIds.has(target)) {
            warnings.push(`Kabel ${c.code} ujung ${label} dilewati: site/closure tidak ditemukan`);
            continue;
          }
          edges.push({
            id: `cable-end-${c.id}-${label}`,
            type: 'CABLE_END',
            source: `cable-${c.id}`,
            target,
            label,
            data: { cableId: c.id, endLabel: label },
          });
        }
      }
    }

    for (const cl of clients) {
      const target = `site-${cl.siteId}`;
      if (!nodeIds.has(target)) continue;
      edges.push({
        id: `client-link-${cl.id}`,
        type: 'CLIENT_LINK',
        source: `client-${cl.id}`,
        target,
        data: { clientId: cl.id },
      });
    }

    for (const cl of db.closures) {
      if (cl.siteId == null) continue;
      const target = `site-${cl.siteId}`;
      if (!nodeIds.has(target)) continue;
      edges.push({
        id: `closure-site-${cl.id}`,
        type: 'LOCATED_IN',
        source: `closure-${cl.id}`,
        target,
        data: { closureId: cl.id },
      });
    }

    return {
      mode,
      nodes,
      edges,
      stats: { nodes: nodes.length, edges: edges.length },
      warnings,
    };
  },

  // ---- NET TRACING (mirror src/trace/network-graph.ts) ----
  traceCore(coreId: number): TracePath {
    const db = loadDb();
    const graph = buildLocalGraph(db);
    const path = graph.tracePath(coreId);
    if (!path) throw new Error(`Core ID ${coreId} tidak ditemukan`);
    return path;
  },

  traceBetweenSites(fromSiteId: number, toSiteId: number, onlyInUse = false): TraceSitesResponse {
    if (fromSiteId === toSiteId) {
      throw new Error('Site asal dan tujuan tidak boleh sama');
    }
    const db = loadDb();
    const graph = buildLocalGraph(db);
    const from = graph.getSite(fromSiteId);
    const to = graph.getSite(toSiteId);
    if (!from) throw new Error(`Site asal ID ${fromSiteId} tidak ditemukan`);
    if (!to) throw new Error(`Site tujuan ID ${toSiteId} tidak ditemukan`);

    const { paths, others } = graph.traceBetweenSites(fromSiteId, toSiteId);
    const filtered = onlyInUse ? paths.filter((p) => p.summary.inUse) : paths;
    filtered.sort(
      (a, b) =>
        Number(b.summary.inUse) - Number(a.summary.inUse) ||
        a.summary.hopCount - b.summary.hopCount ||
        (a.summary.coreIds[0] ?? 0) - (b.summary.coreIds[0] ?? 0),
    );

    return {
      from,
      to,
      totalPaths: filtered.length,
      returnedPaths: filtered.length,
      paths: filtered,
      otherOutcomes: others,
    };
  },

  traceCircuit(circuitId: number, onlyInUse = false): TraceCircuitResponse {
    const db = loadDb();
    const circuit = db.circuits.find((c) => c.id === circuitId);
    if (!circuit) throw new Error(`Circuit ID ${circuitId} tidak ditemukan`);
    const res = this.traceBetweenSites(circuit.siteAId, circuit.siteBId, onlyInUse);
    return { circuit: { id: circuit.id, name: circuit.name }, ...res };
  },

  traceImpact(type: 'CABLE' | 'CLOSURE' | 'SITE', id: number): TraceImpactResponse {
    const db = loadDb();
    const graph = buildLocalGraph(db);

    let target: { type: 'CABLE' | 'CLOSURE' | 'SITE'; id: number; code?: string; name: string };
    let paths: TracePath[];

    if (type === 'CABLE') {
      const cable = db.cables.find((c) => c.id === id);
      if (!cable) throw new Error(`Kabel ID ${id} tidak ditemukan`);
      target = { type: 'CABLE', id: cable.id, code: cable.code, name: cable.name };
      paths = graph.impactOfCable(id);
    } else if (type === 'CLOSURE') {
      const closure = db.closures.find((c) => c.id === id);
      if (!closure) throw new Error(`Closure ID ${id} tidak ditemukan`);
      target = { type: 'CLOSURE', id: closure.id, code: closure.code, name: closure.name };
      paths = graph.impactOfClosure(id);
    } else {
      const site = db.sites.find((s) => s.id === id);
      if (!site) throw new Error(`Site ID ${id} tidak ditemukan`);
      target = { type: 'SITE', id: site.id, name: site.name };
      paths = graph.impactOfSite(id);
    }

    const siteCounts = new Map<number, number>();
    const pairKeys = new Set<string>();
    for (const p of paths) {
      const a = p.start.type === 'SITE' ? p.start.location : null;
      const b = p.end.type === 'SITE' ? p.end.location : null;
      for (const s of [a, b]) {
        if (s) siteCounts.set(s.id, (siteCounts.get(s.id) ?? 0) + 1);
      }
      if (a && b) pairKeys.add([a.id, b.id].sort((x, y) => x - y).join('-'));
    }

    const siteIds = [...siteCounts.keys()];
    const clients = db.clients.filter((c) => siteIds.includes(c.siteId));
    const circuits = db.circuits
      .filter((c) => siteIds.includes(c.siteAId) && siteIds.includes(c.siteBId))
      .filter((c) => pairKeys.has([c.siteAId, c.siteBId].sort((x, y) => x - y).join('-')))
      .map((c) => ({
        id: c.id,
        name: c.name,
        siteAId: c.siteAId,
        siteBId: c.siteBId,
        status: c.status,
        client: c.clientId
          ? (() => {
              const cl = db.clients.find((x) => x.id === c.clientId);
              return cl ? { id: cl.id, name: cl.name } : null;
            })()
          : null,
      }));

    const sites = db.sites
      .filter((s) => siteIds.includes(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        type: s.type,
        pathCount: siteCounts.get(s.id) ?? 0,
        clients: clients
          .filter((c) => c.siteId === s.id)
          .map(({ id: cid, name, status }) => ({ id: cid, name, status })),
      }));

    return {
      target,
      summary: {
        affectedPaths: paths.length,
        affectedSites: sites.length,
        affectedClients: clients.length,
        affectedCircuits: circuits.length,
      },
      sites,
      circuits,
      paths: paths.map((p) => ({
        start: p.start,
        end: p.end,
        summary: p.summary,
        hops: p.hops,
      })),
    };
  },
};

function buildLocalGraph(db: DemoDb) {
  const opposite = (l: EndLabel): EndLabel => (l === 'A' ? 'B' : 'A');
  const siteById = new Map(db.sites.map((s) => [s.id, s]));
  const closureById = new Map(db.closures.map((c) => [c.id, c]));
  const cableById = new Map(db.cables.map((c) => [c.id, c]));

  interface CoreRef {
    id: number;
    coreNumber: number;
    color: string;
    status: CoreStatus;
    cableId: number;
    tubeNumber: number;
    tubeColor: string;
  }

  const coreById = new Map<number, CoreRef>();
  const coresByCable = new Map<number, CoreRef[]>();
  const endsBySite = new Map<number, { cableId: number; label: EndLabel }[]>();
  const spliceByClosureCore = new Map<string, RawSplice>();
  const splicesByCore = new Map<number, RawSplice[]>();
  const splicesByClosure = new Map<number, RawSplice[]>();

  for (const cable of db.cables) {
    for (const e of cable.ends) {
      if (e.siteId != null) {
        const l = endsBySite.get(e.siteId) ?? [];
        l.push({ cableId: cable.id, label: e.endLabel });
        endsBySite.set(e.siteId, l);
      }
    }
    const cableCores: CoreRef[] = [];
    for (const tube of cable.tubes ?? []) {
      for (const c of tube.cores) {
        const ref: CoreRef = {
          id: c.id,
          coreNumber: c.coreNumber,
          color: c.color,
          status: c.status,
          cableId: cable.id,
          tubeNumber: tube.tubeNumber,
          tubeColor: tube.color,
        };
        coreById.set(c.id, ref);
        cableCores.push(ref);
      }
    }
    coresByCable.set(cable.id, cableCores);
  }

  for (const s of db.splices) {
    spliceByClosureCore.set(`${s.closureId}:${s.coreAId}`, s);
    spliceByClosureCore.set(`${s.closureId}:${s.coreBId}`, s);
    for (const cid of [s.coreAId, s.coreBId]) {
      const l = splicesByCore.get(cid) ?? [];
      l.push(s);
      splicesByCore.set(cid, l);
    }
    const byCl = splicesByClosure.get(s.closureId) ?? [];
    byCl.push(s);
    splicesByClosure.set(s.closureId, byCl);
  }

  const getSite = (id: number): TraceLocation | null => {
    const s = siteById.get(id);
    return s ? { type: 'SITE', id: s.id, name: s.name, siteType: s.type } : null;
  };
  const getClosure = (id: number): TraceLocation | null => {
    const c = closureById.get(id);
    return c ? { type: 'CLOSURE', id: c.id, code: c.code, name: c.name } : null;
  };
  const locationOf = (end?: { siteId: number | null; closureId: number | null }): TraceLocation | null => {
    if (!end) return null;
    if (end.siteId != null) return getSite(end.siteId);
    if (end.closureId != null) return getClosure(end.closureId);
    return null;
  };

  const walk = (startCoreId: number, toward: EndLabel): { hops: TraceHop[]; terminal: TraceTerminal } => {
    const hops: TraceHop[] = [];
    const visited = new Set<number>();
    let coreId = startCoreId;
    let direction = toward;
    let viaSplice: TraceHop['viaSplice'] = null;

    for (let step = 0; step < 100; step++) {
      const core = coreById.get(coreId);
      const cable = core ? cableById.get(core.cableId) : undefined;
      if (!core || !cable) {
        return { hops, terminal: { type: 'INCONSISTENT', location: null, message: `Core ID ${coreId} tidak ditemukan` } };
      }
      const endFrom = cable.ends.find((e) => e.endLabel === opposite(direction));
      const endTo = cable.ends.find((e) => e.endLabel === direction);
      const from = locationOf(endFrom);
      const to = locationOf(endTo);
      visited.add(coreId);
      hops.push({
        cable: { id: cable.id, code: cable.code, name: cable.name, lengthM: cable.lengthM },
        tube: { number: core.tubeNumber, color: core.tubeColor },
        core: { id: core.id, number: core.coreNumber, color: core.color, status: core.status },
        from,
        to,
        viaSplice,
      });

      if (!to) {
        return {
          hops,
          terminal: {
            type: 'INCONSISTENT',
            location: null,
            message: `Ujung ${direction} kabel ${cable.code} belum terhubung`,
          },
        };
      }

      const splice = spliceByClosureCore.get(`${to.id}:${coreId}`);
      if (!splice) {
        if (to.type === 'CLOSURE' || to.siteType === 'CLOSURE') {
          return {
            hops,
            terminal: {
              type: 'OPEN_END',
              location: to,
              message: `Core belum disambung di closure ${to.code ?? to.name}`,
            },
          };
        }
        return { hops, terminal: { type: 'SITE', location: to } };
      }

      const partnerId = splice.coreAId === coreId ? splice.coreBId : splice.coreAId;
      if (visited.has(partnerId)) {
        return { hops, terminal: { type: 'LOOP', location: to, message: 'Jalur berulang (loop)' } };
      }
      const partner = coreById.get(partnerId);
      const partnerCable = partner ? cableById.get(partner.cableId) : undefined;
      if (!partner || !partnerCable) {
        return { hops, terminal: { type: 'INCONSISTENT', location: to, message: 'Core pasangan tidak ditemukan' } };
      }
      const atClosure = partnerCable.ends.find(
        (e) => e.siteId === to.id || e.closureId === to.id,
      );
      if (!atClosure) {
        return {
          hops,
          terminal: { type: 'INCONSISTENT', location: to, message: `Kabel ${partnerCable.code} tidak berujung di titik sambung` },
        };
      }

      viaSplice = {
        id: splice.id,
        closure: to,
        spliceType: splice.spliceType,
        lossDb: splice.lossDb,
        trayNo: splice.trayNo,
      };
      coreId = partnerId;
      direction = opposite(atClosure.endLabel);
    }

    return { hops, terminal: { type: 'MAX_HOPS', location: null, message: 'Melebihi batas 100 hop' } };
  };

  const reverseHops = (hops: TraceHop[]): TraceHop[] =>
    hops.map((_, j) => {
      const h = hops[hops.length - 1 - j];
      return {
        ...h,
        from: h.to,
        to: h.from,
        viaSplice: j === 0 ? null : hops[hops.length - j].viaSplice,
      };
    });

  const buildPath = (hops: TraceHop[], start: TraceTerminal, end: TraceTerminal): TracePath => {
    const cables: string[] = [];
    const closures: string[] = [];
    let spliceCount = 0;
    let totalLoss = 0;
    let lossComplete = true;
    let totalLength = 0;
    let lengthComplete = true;
    let hasDamagedCore = false;

    for (const h of hops) {
      if (!cables.includes(h.cable.code)) cables.push(h.cable.code);
      if (h.cable.lengthM == null) lengthComplete = false;
      else totalLength += h.cable.lengthM;
      if (h.core.status === 'DAMAGED') hasDamagedCore = true;
      if (h.viaSplice) {
        spliceCount++;
        closures.push(h.viaSplice.closure.code ?? h.viaSplice.closure.name);
        if (h.viaSplice.lossDb == null) lossComplete = false;
        else totalLoss += h.viaSplice.lossDb;
      }
    }

    return {
      start,
      end,
      hops,
      summary: {
        hopCount: hops.length,
        cables,
        closures,
        spliceCount,
        totalLossDb: Math.round(totalLoss * 1000) / 1000,
        lossComplete,
        totalLengthM: totalLength,
        lengthComplete,
        inUse: hops.length > 0 && hops.every((h) => h.core.status === 'USED'),
        hasDamagedCore,
        coreIds: hops.map((h) => h.core.id),
      },
    };
  };

  const tracePath = (coreId: number): TracePath | null => {
    if (!coreById.has(coreId)) return null;
    const a = walk(coreId, 'A');
    const b = walk(coreId, 'B');
    const hops = [...reverseHops(a.hops), ...b.hops.slice(1)];
    return buildPath(hops, a.terminal, b.terminal);
  };

  const traceBetweenSites = (fromSiteId: number, toSiteId: number) => {
    const start = getSite(fromSiteId);
    const startTerminal: TraceTerminal = { type: 'SITE', location: start };
    const paths: TracePath[] = [];
    const others = new Map<string, TraceOtherOutcome>();

    for (const { cableId, label } of endsBySite.get(fromSiteId) ?? []) {
      const direction = opposite(label);
      for (const core of coresByCable.get(cableId) ?? []) {
        const r = walk(core.id, direction);
        if (r.terminal.type === 'SITE' && r.terminal.location?.id === toSiteId) {
          paths.push(buildPath(r.hops, startTerminal, r.terminal));
        } else {
          const key = `${r.terminal.type}:${r.terminal.location?.type ?? '-'}:${r.terminal.location?.id ?? '-'}:${r.terminal.message ?? ''}`;
          const entry = others.get(key);
          if (entry) entry.coreCount++;
          else others.set(key, { terminal: r.terminal, coreCount: 1 });
        }
      }
    }
    return { paths, others: [...others.values()] };
  };

  const isCarrying = (coreId: number) => {
    const c = coreById.get(coreId);
    return Boolean(c && (c.status === 'USED' || (splicesByCore.get(coreId)?.length ?? 0) > 0));
  };

  const uniquePaths = (coreIds: number[]) => {
    const covered = new Set<number>();
    const paths: TracePath[] = [];
    for (const id of coreIds) {
      if (covered.has(id)) continue;
      const p = tracePath(id);
      if (!p) continue;
      p.summary.coreIds.forEach((cid) => covered.add(cid));
      paths.push(p);
    }
    return paths;
  };

  return {
    getSite,
    tracePath,
    traceBetweenSites,
    impactOfCable: (cableId: number) =>
      uniquePaths((coresByCable.get(cableId) ?? []).filter((c) => isCarrying(c.id)).map((c) => c.id)),
    impactOfClosure: (closureId: number) =>
      uniquePaths((splicesByClosure.get(closureId) ?? []).map((s) => s.coreAId)),
    impactOfSite: (siteId: number) => {
      const ids: number[] = [];
      for (const { cableId } of endsBySite.get(siteId) ?? []) {
        for (const c of coresByCable.get(cableId) ?? []) {
          if (isCarrying(c.id)) ids.push(c.id);
        }
      }
      for (const s of splicesByClosure.get(siteId) ?? []) {
        ids.push(s.coreAId);
      }
      return uniquePaths(ids);
    },
  };
}
