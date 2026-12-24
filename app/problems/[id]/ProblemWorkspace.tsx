'use client';

import {
  ArrowLeft,
  Check,
  ChevronRight,
  Circle,
  CircleCheck,
  CircleDot,
  CircleX,
  History,
  Loader,
  MessageSquareText,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { RunStatus } from '../../../db/schema';
import type { ExportSection } from '../../../lib/exporters';
import type { ProblemDetail } from '../../../lib/problems';
import type { Shell } from '../../../lib/shell';
import { AppBar } from '../../components/AppBar';
import DownloadMenu from '../../components/DownloadMenu';
import { agentIcon, toneClass } from '../../components/icons';
import { DeliverableView } from '../../components/Markdown';

type Jsonify<T> = T extends Date ? string : T extends (infer U)[] ? Jsonify<U>[] : T extends object ? { [K in keyof T]: Jsonify<T[K]> } : T;
export type Detail = Jsonify<ProblemDetail>;
type Agent = Detail['agents'][number];
type Run = Detail['runs'][number];

const STATUS: Record<RunStatus, { label: string; pill: string }> = {
  running: { label: 'Running', pill: 'running' },
  unapproved: { label: 'To review', pill: 'review' },
  approved: { label: 'Approved', pill: 'approved' },
  rejected: { label: 'Rejected', pill: 'rejected' },
  failed: { label: 'Failed', pill: 'rejected' },
};

const COMMENT_MAX = 1000;
const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const when = (iso: string | null) => (iso ? dateTime.format(new Date(iso)) : '');

function StatusDot({ status }: { status?: RunStatus }) {
  if (status === 'approved') return <CircleCheck size={16} className="dot approved" aria-label="Approved" />;
  if (status === 'unapproved') return <CircleDot size={16} className="dot review" aria-label="To review" />;
  if (status === 'running') return <Loader size={16} className="dot running spin" aria-label="Running" />;
  if (status === 'rejected' || status === 'failed') return <CircleX size={16} className="dot rejected" aria-label={STATUS[status].label} />;
  return <Circle size={16} className="dot" aria-label="Not run yet" />;
}

export default function ProblemWorkspace({ initial, shell }: { initial: Detail; shell: Shell }) {
  const router = useRouter();
  const [detail, setDetail] = useState(initial);
  const [agentId, setAgentId] = useState(initial.agents[0]?.id ?? '');
  const [runId, setRunId] = useState<string | null>(null);
  const [live, setLive] = useState<{ agentId: string; text: string } | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const { problem, suite, agents, runs } = detail;
  const runsByAgent = useMemo(() => {
    const map = new Map<string, Run[]>();
    for (const run of runs) map.set(run.agentId, [...(map.get(run.agentId) ?? []), run]);
    return map;
  }, [runs]);

  const agent = agents.find((a) => a.id === agentId) ?? agents[0];
  const agentRuns = agent ? runsByAgent.get(agent.id) ?? [] : [];
  const selected = agentRuns.find((r) => r.id === runId) ?? agentRuns[0];
  const isLive = live?.agentId === agent?.id;
  const running = live !== null;
  const approvedCount = agents.filter((a) => runsByAgent.get(a.id)?.some((r) => r.status === 'approved')).length;
  const percent = agents.length ? Math.round((approvedCount / agents.length) * 100) : 0;
  const reviewable = !!selected && !isLive && selected.status !== 'running' && selected.status !== 'failed';
  const SuiteIcon = suite.id === 'security' ? ShieldCheck : Workflow;

  // Latest approved version of each agent, in run order, for the download pack.
  const approvedSections: ExportSection[] = agents.flatMap((a) => {
    const run = runsByAgent.get(a.id)?.find((r) => r.status === 'approved');
    return run ? [{ title: a.title, subtitle: `${a.agentName} · v${run.version}`, markdown: run.content }] : [];
  });

  useEffect(() => () => abortRef.current?.abort(), []);

  async function reload() {
    const response = await fetch(`/api/problems/${problem.id}`, { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not reload the project.');
    const next = (await response.json()) as Detail;
    setDetail(next);
    router.refresh(); // keeps the review count in the top bar current
    return next;
  }

  async function runAgent(target: Agent, revision?: { basedOnRunId: string; feedback: string }) {
    const controller = new AbortController();
    abortRef.current = controller;
    setError('');
    setAgentId(target.id);
    setRunId(null);
    setLive({ agentId: target.id, text: '' });
    try {
      const response = await fetch(`/api/problems/${problem.id}/runs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ agentId: target.id, ...revision }),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'The agent failed to respond.');
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        setLive({ agentId: target.id, text });
      }
      if (revision) setComment('');
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      abortRef.current = null;
      setLive(null);
      await reload().catch((err) => setError(err.message));
    }
  }

  async function review(run: Run, action: 'approve' | 'reject') {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/runs/${run.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note: comment }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Could not ${action} this version.`);
      setComment('');
      const next = await reload();
      if (action === 'approve') {
        // Move on to the next agent, and start it if it has never run.
        const index = next.agents.findIndex((a) => a.id === run.agentId);
        const following = next.agents[index + 1];
        if (following?.isActive) {
          setAgentId(following.id);
          setRunId(null);
          if (!next.runs.some((r) => r.agentId === following.id)) void runAgent(following);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  async function removeProblem() {
    if (!window.confirm(`Delete “${problem.title}” and all its versions? This cannot be undone.`)) return;
    const response = await fetch(`/api/problems/${problem.id}`, { method: 'DELETE' });
    if (response.ok) {
      router.replace('/dashboard');
      router.refresh();
    } else setError('Could not delete the project.');
  }

  function pickAgent(id: string) {
    setAgentId(id);
    setRunId(null);
    setComment('');
  }

  function agentState(a: Agent) {
    const latest = runsByAgent.get(a.id)?.[0];
    if (live?.agentId === a.id) return { label: 'Running', pill: 'running' };
    if (!a.isActive) return { label: 'Inactive', pill: '' };
    if (a.id === agent?.id) return { label: 'Active', pill: 'active' };
    if (latest) return STATUS[latest.status];
    return { label: 'Ready', pill: 'ready' };
  }

  const AgentIcon = agent ? agentIcon(agent.icon) : null;
  const readyCount = agents.filter((a) => a.isActive).length;

  // The review panel sits in the right column on wide screens and under the deliverable header on narrow ones.
  const renderPanel = (prefix: string) =>
    agent && (
      <>
        <section className="card panelCard">
          <label className="panelLabel" htmlFor={`${prefix}-version`}>
            Version
          </label>
          <div className="versionRow">
            <select
              id={`${prefix}-version`}
              className="input"
              value={selected?.id ?? ''}
              onChange={(e) => setRunId(e.target.value)}
              disabled={!agentRuns.length || isLive}
            >
              {agentRuns.length === 0 && <option value="">No versions yet</option>}
              {agentRuns.map((r, i) => (
                <option key={r.id} value={r.id}>
                  v{r.version}
                  {i === 0 ? ' (Latest)' : ''}
                </option>
              ))}
            </select>
            <a href="#history" className={`button ghostLink ${agentRuns.length ? '' : 'disabled'}`}>
              <History size={15} aria-hidden /> View History
            </a>
          </div>
          {selected && (
            <p className="meta small versionMeta">
              <span className={`miniPill ${STATUS[selected.status].pill}`}>{STATUS[selected.status].label}</span>
              Created {when(selected.createdAt)}
            </p>
          )}
        </section>

        <section className="card panelCard">
          <h3>Review & Approval</h3>
          {reviewable && selected ? (
            <>
              <div className="reviewStatus">
                Version {selected.version} is <span className={`miniPill ${STATUS[selected.status].pill}`}>{STATUS[selected.status].label}</span>
              </div>
              <label className="panelLabel" htmlFor={`${prefix}-comment`}>
                Add your review comments (optional)
              </label>
              <textarea
                id={`${prefix}-comment`}
                rows={4}
                maxLength={COMMENT_MAX}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="e.g. Looks good, proceed with approval…"
                disabled={running || busy}
              />
              <div className="counter">
                {comment.length}/{COMMENT_MAX}
              </div>
              <div className="reviewButtons">
                <button
                  type="button"
                  className="rejectOutline"
                  disabled={running || busy || selected.status === 'rejected'}
                  onClick={() => review(selected, 'reject')}
                >
                  <X size={16} aria-hidden /> Reject
                </button>
                <button
                  type="button"
                  className="approveSolid"
                  disabled={running || busy || selected.status === 'approved'}
                  onClick={() => review(selected, 'approve')}
                >
                  <Check size={16} aria-hidden /> Approve
                </button>
              </div>
              <button
                type="button"
                className="ghost requestChanges"
                disabled={running || busy || !comment.trim()}
                onClick={() => runAgent(agent, { basedOnRunId: selected.id, feedback: comment })}
                title={comment.trim() ? undefined : 'Write the changes you want in the comment box first'}
              >
                <MessageSquareText size={15} aria-hidden /> Request changes (new version)
              </button>
              <p className="hint">
                Comments are saved with Approve or Reject. “Request changes” sends them to the agent as feedback. Approved
                versions are passed to later agents.
              </p>
            </>
          ) : (
            <p className="meta">
              {isLive
                ? `${agent.agentName} is generating a new version…`
                : selected?.status === 'failed'
                  ? 'This version failed. Regenerate to create a new one.'
                  : 'Run the agent to create a version to review.'}
            </p>
          )}
        </section>

        <section className="card panelCard">
          <h3>Approved pack</h3>
          {approvedSections.length ? (
            <DownloadMenu title={problem.title} sections={approvedSections} className="compact stacked" />
          ) : (
            <p className="meta small">Approve a deliverable to download the pack as Word, Excel or PowerPoint.</p>
          )}
        </section>
      </>
    );

  return (
    <div className="app">
      <AppBar shell={shell} active="projects" />
      <div className="projectLayout">
        {/* ------------------------------ Left: project ------------------------------ */}
        <aside className="projectSide">
          <Link href="/dashboard" className="linkBtn backLink">
            <ArrowLeft size={14} aria-hidden /> Back to Projects
          </Link>

          <section className="projectSummary">
            <span className={`iconTile large ${suite.id === 'security' ? 'tone-amber' : 'tone-blue'}`}>
              <SuiteIcon size={24} aria-hidden />
            </span>
            <div>
              <h2>{problem.title}</h2>
              <p>{problem.brief}</p>
            </div>
          </section>

          <section className="overall">
            <div className="overallHead">
              <strong>Overall Progress</strong>
              <strong>{percent}%</strong>
            </div>
            <div className="progressTrack">
              <div className="progressFill" style={{ width: `${percent}%` }} />
            </div>
            <small>
              {approvedCount} of {agents.length} deliverables approved
            </small>
          </section>

          <details className="history briefBox">
            <summary>{suite.briefLabel}</summary>
            <p className="briefText">{problem.brief}</p>
            {problem.attachments.length > 0 && (
              <ul>
                {problem.attachments.map((a) => (
                  <li key={a.name}>{a.name}</li>
                ))}
              </ul>
            )}
            {detail.knowledge.length > 0 && (
              <>
                <span className="sideLabel">Knowledge (retrieved per run)</span>
                <ul>
                  {detail.knowledge.map((d) => (
                    <li key={d.id}>
                      <Link href={`/knowledge/${d.id}`}>{d.name}</Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </details>

          <label className="agentSelect">
            <span className="sideLabel">Deliverable</span>
            <select className="input" value={agent?.id ?? ''} onChange={(e) => pickAgent(e.target.value)}>
              {agents.map((a, i) => {
                const latest = runsByAgent.get(a.id)?.[0];
                return (
                  <option key={a.id} value={a.id}>
                    {i + 1}. {a.title} · {latest ? STATUS[latest.status].label : 'Not run'}
                  </option>
                );
              })}
            </select>
          </label>

          <nav className="deliverableNav" aria-label="Deliverables">
            {agents.map((a) => {
              const latest = runsByAgent.get(a.id)?.[0];
              const Icon = agentIcon(a.icon);
              return (
                <button
                  key={a.id}
                  type="button"
                  className={a.id === agent?.id ? 'on' : ''}
                  aria-current={a.id === agent?.id ? 'true' : undefined}
                  onClick={() => pickAgent(a.id)}
                >
                  <Icon size={16} aria-hidden className="navIcon" />
                  <span>{a.title}</span>
                  <StatusDot status={live?.agentId === a.id ? 'running' : latest?.status} />
                </button>
              );
            })}
          </nav>

          <div className="agentsHead">
            <strong>AI Agents ({agents.length})</strong>
            <span className="online">
              <span className="onlineDot" aria-hidden /> {readyCount}/{agents.length} ready
            </span>
          </div>
          <ul className="agentCards">
            {agents.map((a) => {
              const Icon = agentIcon(a.icon);
              const state = agentState(a);
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    className={`agentCard ${a.id === agent?.id ? 'on' : ''} ${a.isActive ? '' : 'inactive'}`}
                    onClick={() => pickAgent(a.id)}
                  >
                    <span className={`iconTile ${toneClass(a.tone)}`}>
                      <Icon size={18} aria-hidden />
                    </span>
                    <span className="stepText">
                      <strong>{a.agentName}</strong>
                      <small>{a.role}</small>
                    </span>
                    <span className={`miniPill ${state.pill}`}>{state.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <button type="button" className="ghost deleteBtn side" onClick={removeProblem} disabled={running}>
            <Trash2 size={15} aria-hidden /> Delete project
          </button>
        </aside>

        {/* ------------------------------ Centre: report ----------------------------- */}
        {agent && AgentIcon && (
          <main className="projectMain">
            <nav className="breadcrumb" aria-label="Breadcrumb">
              <Link href="/dashboard">Projects</Link>
              <ChevronRight size={14} aria-hidden />
              <span>{problem.title}</span>
              <ChevronRight size={14} aria-hidden />
              <span aria-current="page">{agent.title}</span>
            </nav>

            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}

            <section className="card deliverableHead">
              <span className={`iconTile large ${toneClass(agent.tone)}`}>
                <AgentIcon size={26} aria-hidden />
              </span>
              <div className="headerText">
                <h1>{agent.title}</h1>
                <p>{agent.summary}</p>
                <p className="meta small">
                  {agent.agentName} · {agent.role}
                  {agent.groupName ? ` · ${agent.groupName}` : ''}
                </p>
              </div>
              <div className="deliverableActions">
                {(isLive || selected) && (
                  <span className="aiBadge" title={selected?.model ? `Generated by ${selected.model}` : undefined}>
                    <Sparkles size={14} aria-hidden /> AI Generated
                  </span>
                )}
                {isLive ? (
                  <button type="button" className="ghost" onClick={() => abortRef.current?.abort()}>
                    <Square size={14} aria-hidden /> Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => runAgent(agent)}
                    disabled={running || busy || !agent.isActive}
                    title={agent.isActive ? undefined : 'This agent is inactive'}
                  >
                    {agentRuns.length ? <RefreshCw size={15} aria-hidden /> : <Play size={15} aria-hidden />}
                    {agentRuns.length ? 'Regenerate' : 'Run agent'}
                  </button>
                )}
              </div>
            </section>

            <div className="reviewPanel inline">{renderPanel('inline')}</div>

            {isLive ? (
              live.text ? (
                <DeliverableView markdown={live.text} streaming />
              ) : (
                <div className="card emptyCard">
                  <Loader size={22} className="spin" aria-hidden />
                  <p>{agent.agentName} is working…</p>
                </div>
              )
            ) : !selected ? (
              <div className="card emptyCard emptyHero">
                <span className={`iconTile large ${toneClass(agent.tone)}`}>
                  <AgentIcon size={26} aria-hidden />
                </span>
                <h2>{agent.agentName} hasn’t run yet</h2>
                <p>Run it to create version 1 of the {agent.title}. Approved deliverables from earlier agents are used as context.</p>
                {agent.isActive && (
                  <button type="button" className="primary" onClick={() => runAgent(agent)} disabled={running || busy}>
                    <Play size={15} aria-hidden /> Run agent
                  </button>
                )}
              </div>
            ) : (
              <>
                {(selected.feedback || selected.reviewNote || selected.error) && (
                  <section className="card versionNotes">
                    {selected.feedback && (
                      <p>
                        <strong>Revision of v{agentRuns.find((r) => r.id === selected.basedOnRunId)?.version ?? '?'}:</strong>{' '}
                        {selected.feedback}
                      </p>
                    )}
                    {selected.reviewNote && (
                      <p>
                        <strong>Review note:</strong> {selected.reviewNote}
                      </p>
                    )}
                    {selected.error && <div className="error small">{selected.error}</div>}
                  </section>
                )}
                {selected.content.trim() && <DeliverableView markdown={selected.content} />}
              </>
            )}

            {agentRuns.length > 0 && (
              <section className="card historyCard" id="history">
                <header className="historyHead">
                  <h3>
                    <span className="iconTile tone-purple">
                      <History size={18} aria-hidden />
                    </span>
                    Prompt & Version History
                  </h3>
                  <span className="meta small">
                    {agentRuns.length} version{agentRuns.length === 1 ? '' : 's'}
                  </span>
                </header>
                <div className="tableWrap">
                  <table className="historyTable">
                    <thead>
                      <tr>
                        <th>Version</th>
                        <th>Date & Time</th>
                        <th>Generated By</th>
                        <th>Changes</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {agentRuns.map((r) => (
                        <tr key={r.id} className={r.id === selected?.id && !isLive ? 'on' : ''}>
                          <td>
                            <button type="button" className="linkBtn" onClick={() => setRunId(r.id)} disabled={isLive}>
                              v{r.version}
                            </button>
                          </td>
                          <td>{when(r.createdAt)}</td>
                          <td>
                            {agent.agentName}
                            <small className="historySub">prompt v{r.promptVersion}{r.model ? ` · ${r.model}` : ''}</small>
                          </td>
                          <td>{r.feedback ? `Revised: ${r.feedback}` : r.version === 1 ? 'Initial version' : 'Regenerated'}</td>
                          <td>
                            <span className={`miniPill ${STATUS[r.status].pill}`}>{STATUS[r.status].label}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {selected && !isLive && (
                  <details className="promptCard plain">
                    <summary>Prompt sent for v{selected.version}</summary>
                    <h4>System prompt</h4>
                    <pre>{selected.systemPrompt}</pre>
                    <h4>User prompt</h4>
                    <pre>{selected.userPrompt}</pre>
                  </details>
                )}
                <details className="promptCard plain">
                  <summary>Current agent prompt (prompt v{agent.promptVersion})</summary>
                  <pre>{agent.instructions}</pre>
                </details>
              </section>
            )}

            <button type="button" className="ghost deleteBtn bottom" onClick={removeProblem} disabled={running}>
              <Trash2 size={15} aria-hidden /> Delete project
            </button>
          </main>
        )}

        {/* ------------------------------ Right: review ------------------------------ */}
        <aside className="reviewPanel side">{renderPanel('side')}</aside>
      </div>
    </div>
  );
}
