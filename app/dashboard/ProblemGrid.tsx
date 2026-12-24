'use client';

import { ArrowRight, CircleCheck, FolderOpen, Plus, Search, ShieldCheck, Workflow } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

export type ProblemCardData = {
  id: string;
  title: string;
  brief: string;
  suiteId: string;
  suiteName: string;
  updatedAt: string;
  status: { approved: number; unapproved: number; rejected: number };
  versions: number;
  approvedAgents: number;
  totalAgents: number;
  nextAgent: string | null;
};

export type View = 'all' | 'delivery' | 'security' | 'review';

const FILTERS: { id: View; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'security', label: 'Security' },
  { id: 'review', label: 'To review' },
];

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function ProblemGrid({
  problems,
  initialQuery = '',
  initialView = 'all',
}: {
  problems: ProblemCardData[];
  initialQuery?: string;
  initialView?: View;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<View>(initialView);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return problems.filter(
      (p) =>
        (filter === 'all' || (filter === 'review' ? p.status.unapproved > 0 : p.suiteId === filter)) &&
        (!q || p.title.toLowerCase().includes(q) || p.brief.toLowerCase().includes(q))
    );
  }, [problems, query, filter]);

  if (!problems.length) {
    return (
      <section className="card emptyCard emptyHero">
        <span className="iconTile large tone-blue">
          <FolderOpen size={26} aria-hidden />
        </span>
        <h2>Create your first project</h2>
        <p>Describe a business idea or the application to validate, then run the agents on it one at a time.</p>
        <Link href="/problems/new" className="button primary">
          <Plus size={16} aria-hidden /> New project
        </Link>
      </section>
    );
  }

  return (
    <section className="problemSection" aria-label="Projects">
      <div className="toolbar">
        <label className="searchBox">
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects"
            aria-label="Search projects"
          />
        </label>
        <div className="segmented small" role="group" aria-label="Filter projects">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={filter === f.id ? 'on' : ''} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <span className="meta small toolbarCount">
          {shown.length} of {problems.length}
        </span>
      </div>

      {shown.length === 0 ? (
        <div className="card emptyCard">
          <p>No projects match your search.</p>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="problemGrid">
          {shown.map((p) => {
            const security = p.suiteId === 'security';
            const SuiteIcon = security ? ShieldCheck : Workflow;
            const percent = p.totalAgents ? Math.round((p.approvedAgents / p.totalAgents) * 100) : 0;
            const done = p.totalAgents > 0 && p.approvedAgents === p.totalAgents;
            return (
              <li key={p.id}>
                <Link href={`/problems/${p.id}`} className="card problemCard">
                  <span className="problemCardTop">
                    <span className={`iconTile ${security ? 'tone-amber' : 'tone-blue'}`}>
                      <SuiteIcon size={18} aria-hidden />
                    </span>
                    <span className="suiteName">{p.suiteName}</span>
                    <span className="meta small">{dateFormat.format(new Date(p.updatedAt))}</span>
                  </span>
                  <strong className="problemTitle">{p.title}</strong>
                  <span className="problemBrief">{p.brief}</span>

                  <span className="problemCardBottom">
                    <span className="progress">
                      <span className="progressTrack">
                        <span className="progressFill" style={{ width: `${percent}%` }} />
                      </span>
                      <span>
                        {p.approvedAgents}/{p.totalAgents} approved
                      </span>
                    </span>
                    <span className="statusChips">
                      {p.versions === 0 && <span className="miniPill">Not started</span>}
                      {p.status.unapproved > 0 && <span className="miniPill review">{p.status.unapproved} to review</span>}
                      {p.status.approved > 0 && <span className="miniPill approved">{p.status.approved} approved</span>}
                      {p.status.rejected > 0 && <span className="miniPill rejected">{p.status.rejected} rejected</span>}
                    </span>
                    <span className={`nextStep ${done ? 'done' : ''}`}>
                      {done ? (
                        <>
                          <CircleCheck size={15} aria-hidden /> All agents approved
                        </>
                      ) : (
                        <>
                          Next: <strong>{p.nextAgent}</strong>
                          <ArrowRight size={15} className="nextArrow" aria-hidden />
                        </>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
