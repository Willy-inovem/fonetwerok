import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PortalRole } from './types';

export const PORTAL_COOKIE_NAME = 'fo_network_portal';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || 'fo-network-dev-session-secret-key';
}

function signPayload(payloadB64: string): string {
  return createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createPortalCookieValue(portalRole: PortalRole): string {
  const payload = {
    portalRole,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyPortalCookieValue(
  raw: string | undefined,
): { portalRole: PortalRole } | null {
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signPayload(payloadB64);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      portalRole?: PortalRole;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    if (parsed.portalRole !== 'ADMIN' && parsed.portalRole !== 'CLIENT') {
      return null;
    }
    return { portalRole: parsed.portalRole };
  } catch {
    return null;
  }
}
