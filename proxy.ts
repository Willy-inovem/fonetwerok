import { NextRequest, NextResponse } from 'next/server';
import { PORTAL_COOKIE_NAME, verifyPortalCookieValue } from '@/lib/session-cookie';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const rawCookie = request.cookies.get(PORTAL_COOKIE_NAME)?.value;
  const session = verifyPortalCookieValue(rawCookie);

  // Halaman utama (/) khusus untuk Admin
  if (pathname === '/') {
    if (!session) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    if (session.portalRole === 'CLIENT') {
      return NextResponse.redirect(new URL('/client', request.url));
    }
  }

  // Halaman /client khusus untuk Client
  if (pathname.startsWith('/client')) {
    if (!session) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    if (session.portalRole === 'ADMIN') {
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
