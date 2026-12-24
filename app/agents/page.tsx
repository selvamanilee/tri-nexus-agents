import { ChevronRight, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { isAdmin, listAgentsBySuite } from '../../lib/agents';
import { requirePageUser } from '../../lib/auth';
import { getShell } from '../../lib/shell';
import { AppBar } from '../components/AppBar';
import { agentIcon, toneClass } from '../components/icons';

export const metadata: Metadata = { title: 'Agents & prompts · TriNexus AI' };

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default async function AgentsPage() {
  const user = await requirePageUser();
  const [admin, suites, shell] = await Promise.all([isAdmin(user.id), listAgentsBySuite(), getShell(user)]);

  return (
    <div className="app">
      <AppBar shell={shell} active="agents" />
      <main className="page wide">
        <header className="dashHead">
          <div>
            <h1>Agents & prompts</h1>
            <p className="meta">
              {admin
                ? 'Edit an agent to save a new prompt version, or switch back to an earlier one.'
                : 'View-only: ask an admin to change agents or prompts.'}
            </p>
          </div>
          {admin && (
            <Link href="/agents/new" className="button primary">
              <Plus size={16} aria-hidden /> New agent
            </Link>
          )}
        </header>

        {suites.map(({ suite, agents }) => (
          <section key={suite.id} className="card agentTableCard">
            <header className="agentTableHead">
              <h2>{suite.name}</h2>
              <span className="meta">
                {agents.filter((a) => a.isActive).length} active of {agents.length} agents
              </span>
            </header>
            <ul className="agentRows">
              {agents.map((a, i) => {
                const Icon = agentIcon(a.icon);
                const groupStarts = a.groupName && a.groupName !== agents[i - 1]?.groupName;
                return (
                  <li key={a.id}>
                    {groupStarts && <div className="agentGroup">{a.groupName}</div>}
                    <Link href={`/agents/${a.id}`} className={`agentRow ${a.isActive ? '' : 'inactive'}`}>
                      <span className="agentPos">{a.sortOrder}</span>
                      <span className={`iconTile ${toneClass(a.tone)}`}>
                        <Icon size={18} aria-hidden />
                      </span>
                      <span className="stepText">
                        <strong>
                          {a.title}
                          {!a.isActive && <span className="miniPill inactivePill">Inactive</span>}
                        </strong>
                        <small>{a.agentName}</small>
                      </span>
                      <span className="agentVersion">
                        <span className="miniPill running">Prompt v{a.promptVersion}</span>
                        <small>
                          {a.versions} version{a.versions === 1 ? '' : 's'} · updated {dateFormat.format(a.updatedAt)}
                        </small>
                      </span>
                      <ChevronRight size={18} className="rowChevron" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}
