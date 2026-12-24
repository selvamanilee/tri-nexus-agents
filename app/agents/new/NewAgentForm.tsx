'use client';

import { ArrowLeft, Loader } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { fillTemplate, type PromptFields } from '../../../lib/prompt-template';
import PromptFieldsEditor from '../PromptFieldsEditor';
import SettingsFields, { type Settings } from '../SettingsFields';

type Suite = { id: string; name: string; systemTemplate: string };

const EMPTY: PromptFields = { title: '', agentName: '', role: '', summary: '', instructions: '' };

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

export default function NewAgentForm({ suites, icons }: { suites: Suite[]; icons: string[] }) {
  const router = useRouter();
  const [suiteId, setSuiteId] = useState(suites[0]?.id ?? '');
  const [key, setKey] = useState('');
  const [fields, setFields] = useState<PromptFields>(EMPTY);
  const [settings, setSettings] = useState<Settings>({
    shortName: '',
    groupName: '',
    icon: 'FileText',
    tone: 'blue',
    isActive: true,
    position: 0,
  });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const suite = suites.find((s) => s.id === suiteId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          suiteId,
          key: key || slug(fields.title),
          ...fields,
          ...settings,
          position: settings.position || undefined,
          note,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not create the agent.');
      router.push(`/agents/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the agent.');
      setBusy(false);
    }
  }

  return (
    <section className="card startCard">
      <Link href="/agents" className="linkBtn backLink">
        <ArrowLeft size={14} aria-hidden /> Agents & prompts
      </Link>
      <h1 className="hero">New agent</h1>
      <p className="lead">The agent is saved with prompt version 1 and joins the chosen suite’s run order.</p>
      <form onSubmit={submit}>
        <div className="formGrid">
          <label className="field">
            <strong>Agent suite</strong>
            <select className="input" value={suiteId} onChange={(e) => setSuiteId(e.target.value)}>
              {suites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <strong>Key</strong>
            <input
              className="input"
              value={key}
              placeholder={slug(fields.title) || 'e.g. data-migration'}
              onChange={(e) => setKey(e.target.value.toLowerCase())}
              maxLength={60}
            />
            <span className="hint">Unique ID within the suite. Leave blank to use the title.</span>
          </label>
        </div>
        <PromptFieldsEditor value={fields} onChange={setFields} disabled={busy} />
        <SettingsFields value={settings} onChange={setSettings} icons={icons} disabled={busy} positionHint="Leave 0 to add it at the end." />
        <label className="field">
          <strong>Change note</strong>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why this agent was added" />
        </label>
        {suite && fields.instructions && (
          <details className="card promptCard">
            <summary>Preview the full system prompt</summary>
            <pre>{fillTemplate(suite.systemTemplate, fields)}</pre>
          </details>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="primary startBtn" disabled={busy}>
          {busy && <Loader size={18} className="spin" aria-hidden />} Create agent
        </button>
      </form>
    </section>
  );
}
