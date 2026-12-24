import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '../../../../db';
import { normalizeEmail, startSession } from '../../../../lib/auth';

export const runtime = 'nodejs';

// Compared against when the email is unknown, so both failures take the same time.
let dummyHash: Promise<string> | undefined;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body?.email);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email || !password) {
      return Response.json({ error: 'Enter your email and password.' }, { status: 400 });
    }

    const db = await getDb();
    const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email));
    dummyHash ??= bcrypt.hash('timing-equaliser', 12);
    const ok = await bcrypt.compare(password, user?.passwordHash ?? (await dummyHash));
    if (!user || !ok) {
      return Response.json({ error: 'Incorrect email or password.' }, { status: 401 });
    }

    const sessionUser = { id: user.id, email: user.email, name: user.name };
    await startSession(sessionUser);
    return Response.json({ user: sessionUser });
  } catch (error) {
    console.error('Login error:', error);
    return Response.json({ error: 'Could not sign in. Try again.' }, { status: 500 });
  }
}
