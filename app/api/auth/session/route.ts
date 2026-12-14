import { NextRequest, NextResponse } from 'next/server';
import {
  createPortalCookieValue,
  PORTAL_COOKIE_NAME,
} from '@/lib/session-cookie';
import type { PortalRole } from '@/lib/types';

export async function POST(request: NextRequest) {
  let body: { portalRole?: PortalRole } = {};
  try {
    body = (await request.json()) as { portalRole?: PortalRole };
  } catch {
    return NextResponse.json({ message: 'Payload tidak valid.' }, { status: 400 });
  }

  if (body.portalRole !== 'ADMIN' && body.portalRole !== 'CLIENT') {
    return NextResponse.json({ message: 'Role portal tidak valid.' }, { status: 400 });
  }

  const cookieValue = createPortalCookieValue(body.portalRole);
  const isHttps =
    request.nextUrl.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https';

  const response = NextResponse.json({ ok: true, portalRole: body.portalRole });
  response.cookies.set(PORTAL_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(PORTAL_COOKIE_NAME);
  return response;
}
