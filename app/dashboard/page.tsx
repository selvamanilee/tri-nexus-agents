import { CircleCheck, CircleX, Clock3, FolderKanban, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePageUser } from '../../lib/auth';
import { listProblems } from '../../lib/problems';
import { getShell } from '../../lib/shell';
import { AppBar } from '../components/AppBar';
import ProblemGrid, { type ProblemCardData, type View } from './ProblemGrid';

export const metadata: Metadata = { title: 'Projects · TriNexus AI' };

const VIEWS: View[] = ['all', 'delivery', 'security', 'review'];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string }> }) {
  const user = await requirePageUser();
  const [problems, shell, params] = await Promise.all([listProblems(user.id), getShell(user), searchParams]);
  const query = typeof params.q === 'string' ? params.q.slice(0, 200) : '';
  const view = VIEWS.includes(params.view as View) ? (params.view as View) : 'all';
  const totals = problems.reduce(
    (t, p) => ({
      approved: t.approved + p.status.approved,
      unapproved: t.unapproved + p.status.unapproved,
      rejected: t.rejected + p.status.rejected,
    }),
    { approved: 0, unapproved: 0, rejected: 0 }
  );
  const firstName = (user.name || '').split(' ')[0];

  const stats = [
    { label: 'Projects', value: problems.length, Icon: FolderKanban, tone: 'blue' },
    { label: 'Approved versions', value: totals.approved, Icon: CircleCheck, tone: 'green' },
    { label: 'Awaiting review', value: totals.unapproved, Icon: Clock3, tone: 'amber' },
    { label: 'Rejected versions', value: totals.rejected, Icon: CircleX, tone: 'red' },
  ];

  return (
    <div className="app">
      <AppBar shell={shell} active="projects" query={query} />
      <main className="page wide">
        <header className="dashHead">
          <div>
            <p className="eyebrow">{firstName ? `Welcome back, ${firstName}` : 'Welcome back'}</p>
            <h1>Projects</h1>
            <p className="meta">Each project is a problem statement the agents work on. Open one to run agents and review versions.</p>
          </div>
          <Link href="/problems/new" className="button primary">
            <Plus size={16} aria-hidden /> New project
          </Link>
        </header>

        <section className="statRow" aria-label="Totals">
          {stats.map(({ label, value, Icon, tone }) => (
            <div key={label} className="card statTile">
              <span className={`iconTile tone-${tone}`}>
                <Icon size={20} aria-hidden />
              </span>
              <span className="statText">
                <span className="statValue">{value}</span>
                <span className="meta">{label}</span>
              </span>
            </div>
          ))}
        </section>

        <ProblemGrid
          key={`${query}|${view}`}
          initialQuery={query}
          initialView={view}
          problems={problems.map(
            (p): ProblemCardData => ({
              id: p.id,
              title: p.title,
              brief: p.brief,
              suiteId: p.suiteId,
              suiteName: p.suiteName,
              updatedAt: p.updatedAt.toISOString(),
              status: { approved: p.status.approved, unapproved: p.status.unapproved, rejected: p.status.rejected },
              versions: p.versions,
              approvedAgents: p.approvedAgents,
              totalAgents: p.totalAgents,
              nextAgent: p.nextAgent,
            })
          )}
        />
      </main>
    </div>
  );
}
