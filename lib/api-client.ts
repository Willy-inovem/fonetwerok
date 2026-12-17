import { demoStore, resetDemoDb } from './demo-store';
import type {
  AuthUser,
  Cable,
  Circuit,
  Client,
  Closure,
  ClosureCoresResponse,
  CoreStatus,
  CreateBranchPayload,
  CreateCablePayload,
  CreateCircuitPayload,
  CreateClientPayload,
  CreateClosurePayload,
  CreateSitePayload,
  CreateSplicePayload,
  Site,
  Splice,
  TopologyMode,
  TopologyResponse,
  TraceCircuitResponse,
  TraceImpactResponse,
  TracePath,
  TraceSitesResponse,
  UpdateBranchPayload,
  UpdateCablePayload,
  UpdateSitePayload,
  UpdateSplicePayload,
} from './types';

export type DataMode = 'live' | 'demo';

export interface ApiEnvelope<T> {
  statusCode: number;
  success: boolean;
  message: string;
  data: T;
  errors?: unknown;
}

export interface ApiClientConfig {
  mode: DataMode;
  baseUrl: string;
  token: string | null;
}

export const DEFAULT_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export class ApiRequestError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

async function requestJson<T>(
  cfg: ApiClientConfig,
  path: string,
  init: RequestInit = {},
): Promise<{ data: T; message: string }> {
  const url = `${cfg.baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (cfg.token) {
    headers.set('Authorization', `Bearer ${cfg.token}`);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiRequestError(
      `Tidak dapat terhubung ke server backend (${cfg.baseUrl}). Pastikan server fo-network aktif atau beralih ke Mode Demo Lokal.`,
      0,
    );
  }

  let json: ApiEnvelope<T> | null = null;
  try {
    json = (await res.json()) as ApiEnvelope<T>;
  } catch {
    // Non-JSON response
  }

  if (!res.ok || (json && json.success === false)) {
    const errMsg =
      json?.message ||
      (res.status === 401
        ? 'Sesi login tidak valid atau kedaluwarsa. Silakan login kembali.'
        : res.status === 403
          ? 'Anda tidak memiliki izin (role) untuk aksi ini.'
          : `Permintaan gagal (${res.status})`);
    throw new ApiRequestError(errMsg, res.status, json?.errors);
  }

  if (json && 'data' in json) {
    return { data: json.data, message: json.message ?? 'Berhasil' };
  }

  return { data: json as unknown as T, message: 'Berhasil' };
}

export const apiClient = {
  // ---- AUTH ----
  async login(
    cfg: ApiClientConfig,
    email: string,
    password: string,
  ): Promise<{ user: AuthUser; access_token: string }> {
    if (cfg.mode === 'demo') {
      return {
        user: { id: 1, name: 'Admin Demo', email, role: 'ADMIN' },
        access_token: 'demo-local-token',
      };
    }
    const res = await requestJson<{ user: AuthUser; access_token: string }>(cfg, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    return res.data;
  },

  async me(cfg: ApiClientConfig): Promise<AuthUser> {
    if (cfg.mode === 'demo') {
      return { id: 1, name: 'Admin Demo', email: 'admin@fonetwork.local', role: 'ADMIN' };
    }
    const res = await requestJson<AuthUser>(cfg, '/auth/me');
    return res.data;
  },

  // ---- SITES ----
  async getSites(cfg: ApiClientConfig, search?: string, type?: string): Promise<Site[]> {
    if (cfg.mode === 'demo') return demoStore.getSites(search, type);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (type) params.set('type', type);
    const q = params.toString();
    const res = await requestJson<Site[]>(cfg, `/sites${q ? `?${q}` : ''}`);
    return res.data;
  },

  async createSite(cfg: ApiClientConfig, payload: CreateSitePayload): Promise<Site> {
    if (cfg.mode === 'demo') return demoStore.createSite(payload);
    const res = await requestJson<Site>(cfg, '/sites', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateSite(cfg: ApiClientConfig, id: number, payload: UpdateSitePayload): Promise<Site> {
    if (cfg.mode === 'demo') return demoStore.updateSite(id, payload);
    const res = await requestJson<Site>(cfg, `/sites/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteSite(cfg: ApiClientConfig, id: number): Promise<{ id: number }> {
    if (cfg.mode === 'demo') return demoStore.deleteSite(id);
    const res = await requestJson<{ id: number }>(cfg, `/sites/${id}`, { method: 'DELETE' });
    return res.data;
  },

  // ---- CLOSURES ----
  async getClosures(cfg: ApiClientConfig, search?: string): Promise<Closure[]> {
    if (cfg.mode === 'demo') return demoStore.getClosures(search);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    const q = params.toString();
    const res = await requestJson<Closure[]>(cfg, `/closures${q ? `?${q}` : ''}`);
    return res.data;
  },

  async createClosure(cfg: ApiClientConfig, payload: CreateClosurePayload): Promise<Closure> {
    if (cfg.mode === 'demo') return demoStore.createClosure(payload);
    const res = await requestJson<Closure>(cfg, '/closures', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateClosure(
    cfg: ApiClientConfig,
    id: number,
    payload: Partial<CreateClosurePayload>,
  ): Promise<Closure> {
    if (cfg.mode === 'demo') return demoStore.updateClosure(id, payload);
    const res = await requestJson<Closure>(cfg, `/closures/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteClosure(cfg: ApiClientConfig, id: number): Promise<{ id: number }> {
    if (cfg.mode === 'demo') return demoStore.deleteClosure(id);
    const res = await requestJson<{ id: number }>(cfg, `/closures/${id}`, { method: 'DELETE' });
    return res.data;
  },

  // ---- CABLES & CORES ----
  async getCables(cfg: ApiClientConfig, search?: string): Promise<Cable[]> {
    if (cfg.mode === 'demo') return demoStore.getCables(search);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    const q = params.toString();
    const res = await requestJson<Cable[]>(cfg, `/cables${q ? `?${q}` : ''}`);
    return res.data;
  },

  async getCable(cfg: ApiClientConfig, id: number): Promise<Cable> {
    if (cfg.mode === 'demo') return demoStore.getCable(id);
    const res = await requestJson<Cable>(cfg, `/cables/${id}`);
    return res.data;
  },

  async createCable(cfg: ApiClientConfig, payload: CreateCablePayload): Promise<Cable> {
    if (cfg.mode === 'demo') return demoStore.createCable(payload);
    const res = await requestJson<Cable>(cfg, '/cables', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateCable(cfg: ApiClientConfig, id: number, payload: UpdateCablePayload): Promise<Cable> {
    if (cfg.mode === 'demo') return demoStore.updateCable(id, payload);
    const res = await requestJson<Cable>(cfg, `/cables/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteCable(cfg: ApiClientConfig, id: number): Promise<{ id: number }> {
    if (cfg.mode === 'demo') return demoStore.deleteCable(id);
    const res = await requestJson<{ id: number }>(cfg, `/cables/${id}`, { method: 'DELETE' });
    return res.data;
  },

  async updateCoreStatus(
    cfg: ApiClientConfig,
    coreId: number,
    status: CoreStatus,
  ): Promise<{ id: number; status: CoreStatus }> {
    if (cfg.mode === 'demo') return demoStore.updateCoreStatus(coreId, status);
    const res = await requestJson<{ id: number; status: CoreStatus }>(
      cfg,
      `/cables/cores/${coreId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    );
    return res.data;
  },

  // ---- SPLICES (CONNECTIONS) ----
  async getSplices(cfg: ApiClientConfig, closureId?: number): Promise<Splice[]> {
    if (cfg.mode === 'demo') return demoStore.getSplices(closureId);
    const params = new URLSearchParams();
    if (closureId !== undefined) params.set('closureId', String(closureId));
    const q = params.toString();
    const res = await requestJson<Splice[]>(cfg, `/splices${q ? `?${q}` : ''}`);
    return res.data;
  },

  async getClosureCores(cfg: ApiClientConfig, closureId: number): Promise<ClosureCoresResponse> {
    if (cfg.mode === 'demo') return demoStore.getClosureCores(closureId);
    const res = await requestJson<ClosureCoresResponse>(
      cfg,
      `/splices/closure/${closureId}/cores`,
    );
    return res.data;
  },

  async createSplice(cfg: ApiClientConfig, payload: CreateSplicePayload): Promise<Splice> {
    if (cfg.mode === 'demo') return demoStore.createSplice(payload);
    const res = await requestJson<Splice>(cfg, '/splices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateSplice(
    cfg: ApiClientConfig,
    id: number,
    payload: UpdateSplicePayload,
  ): Promise<Splice> {
    if (cfg.mode === 'demo') return demoStore.updateSplice(id, payload);
    const res = await requestJson<Splice>(cfg, `/splices/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async addSpliceBranch(
    cfg: ApiClientConfig,
    spliceId: number,
    payload: CreateBranchPayload,
  ): Promise<Splice> {
    if (cfg.mode === 'demo') return demoStore.addSpliceBranch(spliceId, payload);
    const res = await requestJson<Splice>(cfg, `/splices/${spliceId}/branches`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateSpliceBranch(
    cfg: ApiClientConfig,
    spliceId: number,
    branchId: number,
    payload: UpdateBranchPayload,
  ): Promise<Splice> {
    if (cfg.mode === 'demo') return demoStore.updateSpliceBranch(spliceId, branchId, payload);
    const res = await requestJson<Splice>(cfg, `/splices/${spliceId}/branches/${branchId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async removeSpliceBranch(
    cfg: ApiClientConfig,
    spliceId: number,
    branchId: number,
  ): Promise<Splice> {
    if (cfg.mode === 'demo') return demoStore.removeSpliceBranch(spliceId, branchId);
    const res = await requestJson<Splice>(cfg, `/splices/${spliceId}/branches/${branchId}`, {
      method: 'DELETE',
    });
    return res.data;
  },

  async deleteSplice(cfg: ApiClientConfig, id: number): Promise<{ id: number }> {
    if (cfg.mode === 'demo') return demoStore.deleteSplice(id);
    const res = await requestJson<{ id: number }>(cfg, `/splices/${id}`, { method: 'DELETE' });
    return res.data;
  },

  async importSplicesCsv(cfg: ApiClientConfig, file: File, dryRun = false): Promise<unknown> {
    if (cfg.mode === 'demo') {
      throw new ApiRequestError(
        'Import CSV massal hanya tersedia saat terhubung ke server backend fo-network.',
        400,
      );
    }
    const form = new FormData();
    form.append('file', file);
    const res = await requestJson<unknown>(
      cfg,
      `/splices/import${dryRun ? '?dryRun=true' : ''}`,
      { method: 'POST', body: form },
    );
    return res.data;
  },

  // ---- CLIENTS & CIRCUITS ----
  async getClients(cfg: ApiClientConfig): Promise<Client[]> {
    if (cfg.mode === 'demo') return demoStore.getClients();
    const res = await requestJson<Client[]>(cfg, '/clients');
    return res.data;
  },

  async createClient(cfg: ApiClientConfig, payload: CreateClientPayload): Promise<Client> {
    if (cfg.mode === 'demo') return demoStore.createClient(payload);
    const res = await requestJson<Client>(cfg, '/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getCircuits(cfg: ApiClientConfig): Promise<Circuit[]> {
    if (cfg.mode === 'demo') return demoStore.getCircuits();
    const res = await requestJson<Circuit[]>(cfg, '/circuits');
    return res.data;
  },

  async createCircuit(cfg: ApiClientConfig, payload: CreateCircuitPayload): Promise<Circuit> {
    if (cfg.mode === 'demo') return demoStore.createCircuit(payload);
    const res = await requestJson<Circuit>(cfg, '/circuits', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteCircuit(cfg: ApiClientConfig, id: number): Promise<{ id: number }> {
    if (cfg.mode === 'demo') return demoStore.deleteCircuit(id);
    const res = await requestJson<{ id: number }>(cfg, `/circuits/${id}`, { method: 'DELETE' });
    return res.data;
  },

  // ---- TOPOLOGY API ----
  async getTopology(
    cfg: ApiClientConfig,
    mode: TopologyMode = 'NETWORK',
    includeClients = true,
  ): Promise<TopologyResponse> {
    if (cfg.mode === 'demo') return demoStore.getTopology(mode, includeClients);
    const params = new URLSearchParams({
      mode,
      includeClients: String(includeClients),
    });
    const res = await requestJson<TopologyResponse>(cfg, `/topology?${params.toString()}`);
    return res.data;
  },

  // ---- NET TRACING API ----
  async traceBetweenSites(
    cfg: ApiClientConfig,
    fromSiteId: number,
    toSiteId: number,
    onlyInUse = false,
  ): Promise<TraceSitesResponse> {
    if (cfg.mode === 'demo') return demoStore.traceBetweenSites(fromSiteId, toSiteId, onlyInUse);
    const params = new URLSearchParams({
      fromSiteId: String(fromSiteId),
      toSiteId: String(toSiteId),
      onlyInUse: String(onlyInUse),
    });
    const res = await requestJson<TraceSitesResponse>(cfg, `/trace/sites?${params.toString()}`);
    return res.data;
  },

  async traceCore(cfg: ApiClientConfig, coreId: number): Promise<TracePath> {
    if (cfg.mode === 'demo') return demoStore.traceCore(coreId);
    const res = await requestJson<TracePath>(cfg, `/trace/core/${coreId}`);
    return res.data;
  },

  async traceCircuit(
    cfg: ApiClientConfig,
    circuitId: number,
    onlyInUse = false,
  ): Promise<TraceCircuitResponse> {
    if (cfg.mode === 'demo') return demoStore.traceCircuit(circuitId, onlyInUse);
    const params = new URLSearchParams({ onlyInUse: String(onlyInUse) });
    const res = await requestJson<TraceCircuitResponse>(
      cfg,
      `/trace/circuit/${circuitId}?${params.toString()}`,
    );
    return res.data;
  },

  async traceImpact(
    cfg: ApiClientConfig,
    type: 'CABLE' | 'CLOSURE' | 'SITE',
    id: number,
    detail = true,
  ): Promise<TraceImpactResponse> {
    if (cfg.mode === 'demo') return demoStore.traceImpact(type, id);
    const params = new URLSearchParams({
      type,
      id: String(id),
      detail: String(detail),
    });
    const res = await requestJson<TraceImpactResponse>(cfg, `/trace/impact?${params.toString()}`);
    return res.data;
  },

  resetDemo() {
    resetDemoDb();
  },
};
