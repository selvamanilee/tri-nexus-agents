import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession, type SessionUser } from './jwt';

export type { SessionUser };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validateCredentials(email: string, password: unknown) {
  if (!EMAIL.test(email) || email.length > 320) return 'Enter a valid email address.';
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  return null;
}

export async function startSession(user: SessionUser) {
  const token = await signSession(user);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function currentUser() {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For server pages: the signed-in user, or a redirect to the login page. */
export async function requirePageUser() {
  const user = await currentUser();
  if (!user) redirect('/login');
  return user;
}

export function unauthorized() {
  return Response.json({ error: 'Please sign in again.' }, { status: 401 });
}
