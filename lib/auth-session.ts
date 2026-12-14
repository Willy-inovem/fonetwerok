import { apiClient, DEFAULT_API_BASE_URL, type DataMode } from './api-client';
import type { AuthUser, PortalRole, StoredAuthSession } from './types';

export const AUTH_STORAGE_KEY = 'fo_network_auth_v1';
export const LAST_BASE_URL_KEY = 'fo_network_last_base_url_v1';
export const LAST_DATA_MODE_KEY = 'fo_network_last_mode_v1';

export interface DemoAccount {
  portalRole: PortalRole;
  email: string;
  password: string;
  user: AuthUser;
  clientId?: number;
  siteId?: number;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    portalRole: 'ADMIN',
    email: 'admin@fonetwork.local',
    password: 'password123',
    user: {
      id: 1,
      name: 'Admin Demo',
      email: 'admin@fonetwork.local',
      role: 'ADMIN',
    },
  },
  {
    portalRole: 'ADMIN',
    email: 'editor@fonetwork.local',
    password: 'password123',
    user: {
      id: 2,
      name: 'Editor Lapangan',
      email: 'editor@fonetwork.local',
      role: 'EDITOR',
    },
  },
  {
    portalRole: 'CLIENT',
    email: 'client@fonetwork.local',
    password: 'password123',
    user: {
      id: 101,
      name: 'Hotel Trio',
      email: 'client@fonetwork.local',
      role: 'CLIENT',
    },
    clientId: 1,
    siteId: 1,
  },
  {
    portalRole: 'CLIENT',
    email: 'kantorpusat@fonetwork.local',
    password: 'password123',
    user: {
      id: 102,
      name: 'Kantor Pusat',
      email: 'kantorpusat@fonetwork.local',
      role: 'CLIENT',
    },
    clientId: 2,
    siteId: 2,
  },
  {
    portalRole: 'CLIENT',
    email: 'mitrajaya@fonetwork.local',
    password: 'password123',
    user: {
      id: 103,
      name: 'PT Mitra Jaya',
      email: 'mitrajaya@fonetwork.local',
      role: 'CLIENT',
    },
    clientId: 3,
    siteId: 2,
  },
];

export function isAdminRole(role: AuthUser['role']): boolean {
  return role === 'ADMIN' || role === 'EDITOR';
}

export function resolvePortalRole(role: AuthUser['role']): PortalRole {
  return isAdminRole(role) ? 'ADMIN' : 'CLIENT';
}

export function authenticateDemoByCredentials(
  email: string,
  password: string,
): { ok: true; session: StoredAuthSession } | { ok: false; message: string } {
  const normalizedEmail = email.trim().toLowerCase();
  const found = DEMO_ACCOUNTS.find((a) => a.email.toLowerCase() === normalizedEmail);

  if (!found || found.password !== password) {
    return {
      ok: false,
      message: 'Email atau password salah.',
    };
  }

  return {
    ok: true,
    session: {
      isAuthenticated: true,
      portalRole: found.portalRole,
      mode: 'demo',
      baseUrl: readLastApiBaseUrl(),
      token: 'demo-local-token',
      user: found.user,
      clientId: found.clientId ?? null,
      clientName: found.portalRole === 'CLIENT' ? found.user.name : null,
      siteId: found.siteId ?? null,
    },
  };
}

interface LoginJsonResponse {
  success?: boolean;
  message?: string;
  data?: { user: AuthUser; access_token: string };
  user?: AuthUser;
  access_token?: string;
}

export async function authenticateByCredentials(
  email: string,
  password: string,
): Promise<{ ok: true; session: StoredAuthSession } | { ok: false; message: string }> {
  const trimmedEmail = email.trim();
  const baseUrl = readLastApiBaseUrl();
  const preferredMode = readLastDataMode();

  if (preferredMode !== 'demo') {
    const cleanBase = baseUrl.replace(/\/$/, '');
    try {
      const res = await fetch(`${cleanBase}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
        signal: AbortSignal.timeout(2500),
      });

      let json: LoginJsonResponse | null = null;
      try {
        json = (await res.json()) as LoginJsonResponse;
      } catch {
        json = null;
      }

      if (res.ok && json) {
        const authData = json.data ?? (json.user && json.access_token ? { user: json.user, access_token: json.access_token } : null);
        if (authData?.user && authData.access_token) {
          const portalRole = resolvePortalRole(authData.user.role);
          let matchedClientId: number | null = null;
          let matchedClientName: string | null = null;
          let matchedSiteId: number | null = null;

          if (portalRole === 'CLIENT') {
            try {
              const allClients = await apiClient.getClients({
                mode: 'live',
                baseUrl,
                token: authData.access_token,
              });
              const userNameLower = authData.user.name.trim().toLowerCase();
              const emailPrefix = authData.user.email.split('@')[0]?.toLowerCase() ?? '';
              const matched = allClients.find(
                (c) =>
                  c.name.trim().toLowerCase() === userNameLower ||
                  c.name.trim().toLowerCase().replace(/\s+/g, '') === emailPrefix,
              );
              if (matched) {
                matchedClientId = matched.id;
                matchedClientName = matched.name;
                matchedSiteId = matched.siteId;
              }
            } catch {
              // Abaikan jika endpoint /clients dibatasi
            }
          }

          return {
            ok: true,
            session: {
              isAuthenticated: true,
              portalRole,
              mode: 'live',
              baseUrl,
              token: authData.access_token,
              user: authData.user,
              clientId: matchedClientId,
              clientName:
                matchedClientName ?? (portalRole === 'CLIENT' ? authData.user.name : null),
              siteId: matchedSiteId,
            },
          };
        }
      }

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          message: json?.message || 'Email atau password salah.',
        };
      }
    } catch {
      // Backend live tidak aktif/tidak terjangkau: lanjutkan ke Mode Demo Lokal jika belum dipaksa live
      if (preferredMode === 'live') {
        return {
          ok: false,
          message: `Tidak dapat terhubung ke server backend (${baseUrl}).`,
        };
      }
    }
  }

  return authenticateDemoByCredentials(trimmedEmail, password);
}

export function readStoredAuth(): StoredAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (
      parsed.isAuthenticated !== true ||
      (parsed.portalRole !== 'ADMIN' && parsed.portalRole !== 'CLIENT') ||
      !parsed.user
    ) {
      return null;
    }
    return {
      isAuthenticated: true,
      portalRole: parsed.portalRole,
      mode: (parsed.mode ?? 'demo') as DataMode,
      baseUrl: parsed.baseUrl || DEFAULT_API_BASE_URL,
      token: parsed.token ?? null,
      user: parsed.user,
      clientId: parsed.clientId ?? null,
      clientName: parsed.clientName ?? null,
      siteId: parsed.siteId ?? null,
    };
  } catch {
    return null;
  }
}

export function readLastApiBaseUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_API_BASE_URL;
  try {
    const savedUrl = window.localStorage.getItem(LAST_BASE_URL_KEY);
    if (savedUrl) return savedUrl;
    const rawAuth = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (rawAuth) {
      const parsed = JSON.parse(rawAuth) as { baseUrl?: string };
      if (parsed.baseUrl) return parsed.baseUrl;
    }
  } catch {
    // Abaikan error localStorage
  }
  return DEFAULT_API_BASE_URL;
}

export function readLastDataMode(): DataMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(LAST_DATA_MODE_KEY);
    if (saved === 'live' || saved === 'demo') return saved;
  } catch {
    // Abaikan error localStorage
  }
  return null;
}

export function saveStoredAuth(session: StoredAuthSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    if (session.baseUrl) {
      window.localStorage.setItem(LAST_BASE_URL_KEY, session.baseUrl);
    }
    window.localStorage.setItem(LAST_DATA_MODE_KEY, session.mode);
  } catch {
    // Abaikan error localStorage
  }
}

export function clearStoredAuth(): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readStoredAuth();
    if (current?.baseUrl) {
      window.localStorage.setItem(LAST_BASE_URL_KEY, current.baseUrl);
    }
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.localStorage.removeItem(LAST_DATA_MODE_KEY);
  } catch {
    // Abaikan error localStorage
  }
}

export async function syncServerSessionCookie(portalRole: PortalRole): Promise<void> {
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ portalRole }),
  });
  if (!res.ok) {
    throw new Error('Gagal menyimpan sesi login.');
  }
}

export async function clearServerSessionCookie(): Promise<void> {
  try {
    await fetch('/api/auth/session', { method: 'DELETE' });
  } catch {
    // Abaikan error jaringan saat logout
  }
}

export async function logoutSession(): Promise<void> {
  clearStoredAuth();
  await clearServerSessionCookie();
}
