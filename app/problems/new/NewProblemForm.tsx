'use client';

import { ArrowLeft, Loader, ShieldCheck, Workflow } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import type { Attachment } from '../../../lib/context';
import Attachments from '../../components/Attachments';

type Suite = { id: string; name: string; description: string; briefLabel: string; briefPlaceholder: string };
type LibraryDoc = { id: string; name: string; words: number };

export default function NewProblemForm({
  suites,
  library,
  initialDocIds = [],
}: {
  suites: Suite[];
  library: LibraryDoc[];
  initialDocIds?: string[];
}) {
  const router = useRouter();
  const [suiteId, setSuiteId] = useState(suites[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [knowledgeIds, setKnowledgeIds] = useState<string[]>(initialDocIds);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const suite = suites.find((s) => s.id === suiteId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/problems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suiteId, title, brief, attachments, knowledgeIds }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not save the problem statement.');
      router.push(`/problems/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the problem statement.');
      setBusy(false);
    }
  }

  return (
    <section className="card startCard">
      <Link href="/dashboard" className="linkBtn backLink">
        <ArrowLeft size={14} aria-hidden /> Back to dashboard
      </Link>
      <h1 className="hero">New problem statement</h1>
      <p className="lead">Pick an agent suite and describe the problem. You run the agents one at a time on the next page.</p>
      <form onSubmit={submit}>
        <div className="field">
          <strong>Agent suite</strong>
          <div className="suitePicker">
            {suites.map((s) => {
              const Icon = s.id === 'security' ? ShieldCheck : Workflow;
              return (
                <label key={s.id} className={`pickCard ${suiteId === s.id ? 'on' : ''}`}>
                  <input type="radio" name="suite" checked={suiteId === s.id} onChange={() => setSuiteId(s.id)} />
                  <Icon size={20} aria-hidden />
                  <span className="pickText">
                    <strong>{s.name}</strong>
                    <small>{s.description}</small>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
        <label className="field">
          <strong>Title</strong>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
        </label>
        <label className="field">
          <strong>{suite?.briefLabel ?? 'Description'}</strong>
          <textarea
            rows={9}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder={suite?.briefPlaceholder}
            required
          />
        </label>
        {library.length > 0 && (
          <fieldset className="field knowledgePick">
            <legend>
              <strong>Knowledge to retrieve from</strong>
              <span className="hint">Each agent run searches these documents and receives only the most relevant passages.</span>
            </legend>
            <ul>
              {library.map((d) => (
                <li key={d.id}>
                  <label className="checkField">
                    <input
                      type="checkbox"
                      checked={knowledgeIds.includes(d.id)}
                      onChange={(e) =>
                        setKnowledgeIds((ids) => (e.target.checked ? [...ids, d.id] : ids.filter((id) => id !== d.id)))
                      }
                      disabled={busy}
                    />
                    <span>
                      <strong>{d.name}</strong>
                      <small>{d.words.toLocaleString('en-GB')} words</small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        <Attachments attachments={attachments} onChange={setAttachments} disabled={busy} />
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="primary startBtn" disabled={busy || !title.trim() || !brief.trim()}>
          {busy && <Loader size={18} className="spin" aria-hidden />} Create problem statement
        </button>
      </form>
    </section>
  );
}
