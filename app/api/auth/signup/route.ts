import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '../../../../db';
import { normalizeEmail, startSession, validateCredentials } from '../../../../lib/auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const invalid = validateCredentials(email, body?.password);
    if (invalid) return Response.json({ error: invalid }, { status: 400 });
    if (!name) return Response.json({ error: 'Enter your name.' }, { status: 400 });

    const db = await getDb();
    const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
    if (existing) {
      return Response.json({ error: 'An account with this email already exists. Sign in instead.' }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    // The first account administers agents and prompts.
    const [admin] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.role, 'admin')).limit(1);
    const [user] = await db
      .insert(schema.users)
      .values({ email, name, passwordHash, role: admin ? 'user' : 'admin' })
      .returning({ id: schema.users.id, email: schema.users.email, name: schema.users.name });

    await startSession(user);
    return Response.json({ user }, { status: 201 });
  } catch (error) {
    console.error('Sign-up error:', error);
    return Response.json({ error: 'Could not create the account. Try again.' }, { status: 500 });
  }
}
