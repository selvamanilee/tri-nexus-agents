'use client';

import { Loader, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

type Passage = { docId: string; name: string; position: number; content: string; score: number };

/** Semantic search over the library: shows the passages an agent would retrieve for a question. */
export default function KnowledgeSearch() {
  const [query, setQuery] = useState('');
  const [passages, setPassages] = useState<Passage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/knowledge/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Search failed.');
      setPassages(data.passages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card ragSearch" aria-label="Semantic search">
      <form onSubmit={search} className="ragSearchForm">
        <label className="field">
          <strong>Semantic search</strong>
          <span className="hint">Ask in plain words to see the passages agents retrieve for it.</span>
          <input
            className="input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. How must API endpoints authenticate?"
            maxLength={2000}
          />
        </label>
        <button type="submit" className="primary" disabled={busy || !query.trim()}>
          {busy ? <Loader size={16} className="spin" aria-hidden /> : <Sparkles size={16} aria-hidden />} Search
        </button>
      </form>
      {error && (
        <div className="error small" role="alert">
          {error}
        </div>
      )}
      {passages &&
        (passages.length === 0 ? (
          <p className="meta">No passages found. Upload documents to build the knowledge library.</p>
        ) : (
          <ol className="passages">
            {passages.map((p) => (
              <li key={`${p.docId}-${p.position}`}>
                <div className="passageHead">
                  <Link href={`/knowledge/${p.docId}`}>{p.name}</Link>
                  <span className="meta small">
                    part {p.position + 1} · {Math.round(p.score * 100)}% match
                  </span>
                </div>
                <p>{p.content}</p>
              </li>
            ))}
          </ol>
        ))}
    </section>
  );
}
