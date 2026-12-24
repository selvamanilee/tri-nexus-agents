// RS256 session tokens. Kept free of Node-only imports so proxy.ts can use it too.
import { importPKCS8, importSPKI, jwtVerify, SignJWT, type CryptoKey } from 'jose';

export const SESSION_COOKIE = 'tn_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

const ALG = 'RS256';
const ISSUER = 'tri-nexus-ai';
const AUDIENCE = 'tri-nexus-ai-app';

export type SessionUser = { id: string; email: string; name: string };

// .env files store PEM keys on one line with literal "\n" sequences.
function pem(name: 'JWT_PRIVATE_KEY' | 'JWT_PUBLIC_KEY') {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Run "npm run keys:generate".`);
  return value.replace(/\\n/g, '\n');
}

let privateKey: Promise<CryptoKey> | undefined;
let publicKey: Promise<CryptoKey> | undefined;

export async function signSession(user: SessionUser) {
  privateKey ??= importPKCS8(pem('JWT_PRIVATE_KEY'), ALG);
  return new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: ALG, typ: 'JWT' })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(await privateKey);
}

/** Returns the user in a valid token, or null if the token is missing, expired or forged. */
export async function verifySession(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  publicKey ??= importSPKI(pem('JWT_PUBLIC_KEY'), ALG);
  try {
    const { payload } = await jwtVerify(token, await publicKey, {
      algorithms: [ALG],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') return null;
    return { id: payload.sub, email: payload.email, name: typeof payload.name === 'string' ? payload.name : '' };
  } catch {
    return null;
  }
}
