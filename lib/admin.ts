import { isAdmin } from './agents';
import { currentUser, unauthorized } from './auth';

/** For admin-only API routes: the signed-in admin, or the error response to return. */
export async function requireAdmin() {
  const user = await currentUser();
  if (!user) return { response: unauthorized() } as const;
  if (!(await isAdmin(user.id))) {
    return { response: Response.json({ error: 'Only admins can change agents and prompts.' }, { status: 403 }) } as const;
  }
  return { user } as const;
}
