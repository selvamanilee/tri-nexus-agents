import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from './lib/jwt';

const PUBLIC_PAGES = ['/login', '/signup'];
const PUBLIC_API = ['/api/auth/login', '/api/auth/signup', '/api/auth/logout'];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith('/api/');
  const user = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  if (isApi) {
    if (user || PUBLIC_API.includes(pathname)) return NextResponse.next();
    return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
  }

  if (PUBLIC_PAGES.includes(pathname)) {
    return user ? NextResponse.redirect(new URL('/dashboard', request.url)) : NextResponse.next();
  }
  if (user) return NextResponse.next();

  const login = new URL('/login', request.url);
  if (pathname !== '/') login.searchParams.set('next', pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
