import { eq } from 'drizzle-orm';
import { Cpu, Database, KeyRound, UserRound } from 'lucide-react';
import type { Metadata } from 'next';
import { getDb, schema } from '../../db';
import { requirePageUser } from '../../lib/auth';
import { modelList } from '../../lib/llm';
import { getShell } from '../../lib/shell';
import { AppBar, initials } from '../components/AppBar';
import SignOutButton from '../components/SignOutButton';

export const metadata: Metadata = { title: 'Settings · TriNexus AI' };

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' });

export default async function SettingsPage() {
  const user = await requirePageUser();
  const db = await getDb();
  const [[account], shell] = await Promise.all([
    db
      .select({ name: schema.users.name, email: schema.users.email, role: schema.users.role, createdAt: schema.users.createdAt })
      .from(schema.users)
      .where(eq(schema.users.id, user.id)),
    getShell(user),
  ]);

  const [primary, ...fallbacks] = modelList();

  const rows = [
    {
      title: 'Account',
      Icon: UserRound,
      tone: 'blue',
      items: [
        ['Name', account?.name ?? user.name],
        ['Email', account?.email ?? user.email],
        ['Role', account?.role === 'admin' ? 'Admin: can create agents and edit prompts' : 'Member: can view agents and prompts'],
        ['Member since', account ? dateFormat.format(account.createdAt) : ''],
      ],
    },
    {
      title: 'Session',
      Icon: KeyRound,
      tone: 'purple',
      items: [
        ['Sign-in token', 'RS256-signed JWT in an HttpOnly cookie'],
        ['Session length', '8 hours, then sign in again'],
      ],
    },
    {
      title: 'AI model',
      Icon: Cpu,
      tone: 'green',
      items: [
        ['Primary model', primary],
        ['Fallbacks', fallbacks.length ? `${fallbacks.join(', ')} (used when the primary is busy)` : 'None'],
      ],
    },
    {
      title: 'Data',
      Icon: Database,
      tone: 'amber',
      items: [
        ['Database', process.env.DATABASE_URL ? 'PostgreSQL server (DATABASE_URL)' : 'Embedded PostgreSQL (PGlite) on this machine'],
        ['Versions', 'Every agent run, review and prompt change is kept'],
      ],
    },
  ] as const;

  return (
    <div className="app">
      <AppBar shell={shell} active="settings" />
      <main className="page">
        <header className="dashHead">
          <div>
            <h1>Settings</h1>
            <p className="meta">Your account and how this workspace is configured.</p>
          </div>
        </header>

        <section className="card profileCard">
          <span className="avatar large" aria-hidden>
            {initials(shell.name)}
          </span>
          <div>
            <h2>{shell.name}</h2>
            <p className="meta">{account?.email}</p>
          </div>
          <SignOutButton />
        </section>

        <div className="settingsGrid">
          {rows.map(({ title, Icon, tone, items }) => (
            <section key={title} className="card settingsCard">
              <h2>
                <span className={`iconTile tone-${tone}`}>
                  <Icon size={18} aria-hidden />
                </span>
                {title}
              </h2>
              <dl>
                {items.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="meta small">
          To change your name or password, or to make another account an admin, ask whoever runs this deployment; there’s
          no self-service screen for it yet.
        </p>
      </main>
    </div>
  );
}
