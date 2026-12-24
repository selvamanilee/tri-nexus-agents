'use client';

import { ArrowLeft, Check, Eye, History, Loader, PencilLine, RotateCcw, Save, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { getAgentDetail } from '../../../lib/agents';
import { diffLines } from '../../../lib/line-diff';
import { fillTemplate, type PromptFields } from '../../../lib/prompt-template';
import { agentIcon, toneClass } from '../../components/icons';
import PromptFieldsEditor from '../PromptFieldsEditor';
import SettingsFields, { type Settings } from '../SettingsFields';

type Jsonify<T> = T extends Date ? string : T extends (infer U)[] ? Jsonify<U>[] : T extends object ? { [K in keyof T]: Jsonify<T[K]> } : T;
export type AgentDetailJson = Jsonify<NonNullable<Awaited<ReturnType<typeof getAgentDetail>>>>;
type Version = AgentDetailJson['versions'][number];

const FIELDS: (keyof PromptFields)[] = ['title', 'agentName', 'role', 'summary', 'instructions'];
const LABELS: Record<keyof PromptFields, string> = {
  title: 'Report title',
  agentName: 'Agent name',
  role: 'Role',
  summary: 'Summary',
  instructions: 'Prompt instructions',
};

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const fieldsOf = (src: PromptFields): PromptFields => ({
  title: src.title,
  agentName: src.agentName,
  role: src.role,
  summary: src.summary,
  instructions: src.instructions,
});

export default function AgentEditor({ detail, admin, icons }: { detail: AgentDetailJson; admin: boolean; icons: string[] }) {
  const router = useRouter();
  const { agent, suite, siblings, versions } = detail;
  const position = siblings.findIndex((s) => s.id === agent.id) + 1;
  const initialSettings = (): Settings => ({
    shortName: agent.shortName,
    groupName: agent.groupName ?? '',
    icon: agent.icon,
    tone: agent.tone,
    isActive: agent.isActive,
    position,
  });

  const [fields, setFields] = useState<PromptFields>(fieldsOf(agent));
  const [note, setNote] = useState('');
  const [settings, setSettings] = useState<Settings>(initialSettings);
  const [viewing, setViewing] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Server data changes after every save or switch; reload the editor from it.
  useEffect(() => {
    setFields(fieldsOf(agent));
    setSettings(initialSettings());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent.updatedAt, agent.promptVersion, agent.sortOrder]);

  const dirty = FIELDS.some((k) => fields[k] !== agent[k]);
  const settingsDirty = JSON.stringify(settings) !== JSON.stringify(initialSettings());
  const viewed = versions.find((v) => v.version === viewing) ?? null;
  const Icon = agentIcon(agent.icon);

  async function call(label: string, url: string, method: string, body: unknown, done: string) {
    setBusy(label);
    setError('');
    setMessage('');
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Something went wrong.');
      setMessage(done.replace('{version}', String(data.version ?? '')));
      router.refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function saveVersion() {
    const ok = await call('save', `/api/agents/${agent.id}/versions`, 'POST', { ...fields, note }, 'Saved as prompt version {version}. New runs use it now.');
    if (ok) setNote('');
  }

  async function switchTo(version: number) {
    const ok = await call(
      'switch',
      `/api/agents/${agent.id}/versions/${version}`,
      'POST',
      {},
      'Switched to prompt version {version}. New runs use it now.'
    );
    if (ok) setViewing(null);
  }

  function saveSettings() {
    void call(
      'settings',
      `/api/agents/${agent.id}`,
      'PATCH',
      { ...settings, groupName: settings.groupName, position: settings.position || position },
      'Settings saved.'
    );
  }

  function loadIntoEditor(v: Version) {
    setFields(fieldsOf(v));
    setNote(`Based on v${v.version}`);
    setViewing(null);
    setMessage(`Loaded v${v.version} into the editor. Save it to create a new version.`);
  }

  return (
    <div className="agentLayout">
      <main className="main">
        <Link href="/agents" className="linkBtn backLink">
          <ArrowLeft size={14} aria-hidden /> Agents & prompts
        </Link>

        <section className="card headerCard">
          <span className={`iconTile large ${toneClass(agent.tone)}`}>
            <Icon size={26} aria-hidden />
          </span>
          <div className="headerText">
            <div className="eyebrow">
              {suite.name} · position {position} of {siblings.length}
              {agent.groupName ? ` · ${agent.groupName}` : ''}
            </div>
            <h1>{agent.title}</h1>
            <p>
              {agent.agentName} · {agent.role}
            </p>
          </div>
          <div className="headerStatus">
            <span className="statusPill running">Current prompt v{agent.promptVersion}</span>
            <span className={`miniPill ${agent.isActive ? 'approved' : ''}`}>{agent.isActive ? 'Active' : 'Inactive'}</span>
          </div>
        </section>

        {message && (
          <div className="banner" role="status">
            <span className="bannerIcon">
              <Check size={16} aria-hidden />
            </span>
            <p>{message}</p>
          </div>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        {viewed && (
          <section className="card versionView">
            <header className="versionViewHead">
              <div>
                <h2>
                  Prompt version {viewed.version}
                  {viewed.version === agent.promptVersion && <span className="miniPill approved">Current</span>}
                </h2>
                <p className="meta small">
                  {dateTime.format(new Date(viewed.createdAt))}
                  {viewed.author ? ` · ${viewed.author}` : ''}
                  {viewed.changeNote ? ` · “${viewed.changeNote}”` : ''}
                </p>
              </div>
              <button type="button" className="iconBtn" onClick={() => setViewing(null)} aria-label="Close version">
                <X size={18} aria-hidden />
              </button>
            </header>
            {viewed.version === agent.promptVersion ? (
              <p className="meta">This is the current prompt.</p>
            ) : (
              <>
                <p className="meta">Changes from v{viewed.version} to the current prompt (v{agent.promptVersion}):</p>
                {FIELDS.filter((k) => k !== 'instructions' && viewed[k] !== agent[k]).map((k) => (
                  <p key={k} className="fieldChange">
                    <strong>{LABELS[k]}:</strong> <del>{viewed[k]}</del> → <ins>{agent[k]}</ins>
                  </p>
                ))}
                <DiffView before={viewed.instructions} after={agent.instructions} />
              </>
            )}
            <details className="promptCard plain">
              <summary>Full prompt instructions of v{viewed.version}</summary>
              <pre>{viewed.instructions}</pre>
            </details>
            {admin && (
              <div className="feedbackActions">
                <button type="button" className="ghost" onClick={() => loadIntoEditor(viewed)} disabled={busy !== null}>
                  <PencilLine size={15} aria-hidden /> Load into editor
                </button>
                {viewed.version !== agent.promptVersion && (
                  <button type="button" className="primary" onClick={() => switchTo(viewed.version)} disabled={busy !== null}>
                    {busy === 'switch' ? <Loader size={15} className="spin" aria-hidden /> : <RotateCcw size={15} aria-hidden />}
                    Switch to v{viewed.version}
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        <section className="card editorCard">
          <header className="versionViewHead">
            <div>
              <h2>{admin ? 'Edit prompt' : 'Current prompt'}</h2>
              <p className="meta small">
                {admin
                  ? dirty
                    ? 'Unsaved changes. Saving creates a new version and makes it current.'
                    : `Editing starts from the current prompt, v${agent.promptVersion}.`
                  : 'View-only. Ask an admin to change this prompt.'}
              </p>
            </div>
          </header>
          <PromptFieldsEditor value={fields} onChange={setFields} disabled={!admin || busy !== null} />
          {admin && (
            <>
              <label className="field">
                <strong>Change note</strong>
                <input
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What changed and why, e.g. added a cost column to the risk table"
                  maxLength={1000}
                  disabled={busy !== null}
                />
              </label>
              <div className="feedbackActions">
                <button type="button" className="ghost" onClick={() => setFields(fieldsOf(agent))} disabled={!dirty || busy !== null}>
                  <RotateCcw size={15} aria-hidden /> Discard changes
                </button>
                <button type="button" className="approve" onClick={saveVersion} disabled={!dirty || busy !== null}>
                  {busy === 'save' ? <Loader size={15} className="spin" aria-hidden /> : <Save size={15} aria-hidden />}
                  Save as v{(versions[0]?.version ?? 0) + 1}
                </button>
              </div>
            </>
          )}
          <details className="promptCard plain">
            <summary>Preview the full system prompt{dirty ? ' (with your changes)' : ''}</summary>
            <pre>{fillTemplate(suite.systemTemplate, fields)}</pre>
          </details>
        </section>
      </main>

      <aside className="agentSide">
        <section className="card sideCard">
          <h2>
            <History size={18} aria-hidden /> Version history
          </h2>
          <ol className="versionList">
            {versions.map((v) => (
              <li key={v.id} className={v.version === viewing ? 'on' : ''}>
                <div className="versionLine">
                  <strong>v{v.version}</strong>
                  {v.version === agent.promptVersion && <span className="miniPill approved">Current</span>}
                  <span className="meta small">{dateTime.format(new Date(v.createdAt))}</span>
                </div>
                <div className="meta small">
                  {v.author ?? 'System'}
                  {v.changeNote ? ` · ${v.changeNote}` : ''}
                </div>
                <div className="versionActions">
                  <button type="button" className="linkBtn" onClick={() => setViewing(v.version)}>
                    <Eye size={13} aria-hidden /> {v.version === agent.promptVersion ? 'View' : 'View changes'}
                  </button>
                  {admin && v.version !== agent.promptVersion && (
                    <button type="button" className="linkBtn" onClick={() => switchTo(v.version)} disabled={busy !== null}>
                      <RotateCcw size={13} aria-hidden /> Switch to this version
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="card sideCard">
          <h2>Settings</h2>
          <p className="meta small">These don’t change the prompt, so they don’t create a version.</p>
          <SettingsFields value={settings} onChange={setSettings} icons={icons} disabled={!admin || busy !== null} />
          {admin && (
            <button type="button" className="primary" onClick={saveSettings} disabled={!settingsDirty || busy !== null}>
              {busy === 'settings' ? <Loader size={15} className="spin" aria-hidden /> : <Save size={15} aria-hidden />} Save settings
            </button>
          )}
          <p className="meta small">Key: {agent.key}</p>
        </section>
      </aside>
    </div>
  );
}

function DiffView({ before, after }: { before: string; after: string }) {
  const lines = diffLines(before, after);
  if (!lines.some((l) => l.type !== 'same')) return <p className="meta">The prompt instructions are identical.</p>;
  return (
    <pre className="diff">
      {lines.map((l, i) => (
        <span key={i} className={`diffLine ${l.type}`}>
          {l.type === 'added' ? '+ ' : l.type === 'removed' ? '- ' : '  '}
          {l.text}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}
