'use client';

import { Loader, Paperclip, Search, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChangeEvent, useRef, useState } from 'react';
import { ACCEPT, extractFiles } from '../components/Attachments';
import { fileIcon } from './fileIcon';
import KnowledgeSearch from './KnowledgeSearch';

type LibraryDoc = {
  id: string;
  name: string;
  words: number;
  excerpt: string;
  updatedAt: string;
  chunks: number;
  projects: number;
};
type ProjectDoc = {
  name: string;
  words: number;
  excerpt: string;
  projectId: string;
  projectTitle: string;
  suiteName: string;
  updatedAt: string;
};
type Source = 'all' | 'library' | 'projects';

const FILTERS: { id: Source; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'library', label: 'Library' },
  { id: 'projects', label: 'In projects' },
];

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function KnowledgeLibrary({ library, projectDocs }: { library: LibraryDoc[]; projectDocs: ProjectDoc[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<Source>('all');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const q = query.trim().toLowerCase();
  const matches = (...fields: string[]) => !q || fields.join(' ').toLowerCase().includes(q);
  const shownLibrary = source === 'projects' ? [] : library.filter((d) => matches(d.name, d.excerpt));
  const shownProject =
    source === 'library' ? [] : projectDocs.filter((d) => matches(d.name, d.excerpt, d.projectTitle));
  const total = library.length + projectDocs.length;
  const shown = shownLibrary.length + shownProject.length;

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    setUploading(true);
    setError('');
    try {
      const { added, failed } = await extractFiles(files);
      if (added.length) {
        const response = await fetch('/api/knowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documents: added }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Could not save the documents.');
        router.refresh();
      }
      if (failed.length) setError(failed.join(' · '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  const uploadButton = (
    <button type="button" className="primary" onClick={() => inputRef.current?.click()} disabled={uploading}>
      {uploading ? <Loader size={16} className="spin" aria-hidden /> : <Upload size={16} aria-hidden />}
      {uploading ? 'Reading and indexing…' : 'Upload documents'}
    </button>
  );

  return (
    <>
      <header className="dashHead">
        <div>
          <h1>Knowledge</h1>
          <p className="meta">
            Your retrieval knowledge base. Uploaded documents are split into passages and embedded in pgvector; link
            them to a project and each agent run retrieves the passages most relevant to its task.
          </p>
        </div>
        {uploadButton}
        <input ref={inputRef} type="file" multiple accept={ACCEPT} hidden onChange={upload} />
      </header>

      {error && (
        <div className="error small" role="alert">
          {error}
        </div>
      )}

      {total === 0 ? (
        <section className="card emptyCard emptyHero">
          <span className="iconTile large tone-blue">
            <Paperclip size={26} aria-hidden />
          </span>
          <h2>No documents yet</h2>
          <p>Upload PDF, Word, Excel, text, Markdown or CSV files once, then link them to any new project.</p>
          {uploadButton}
        </section>
      ) : (
        <section className="problemSection" aria-label="Documents">
          {library.length > 0 && <KnowledgeSearch />}
          <div className="toolbar">
            <label className="searchBox">
              <Search size={16} aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by name or text"
                aria-label="Filter documents"
              />
            </label>
            <div className="segmented small" role="group" aria-label="Filter documents">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={source === f.id ? 'on' : ''}
                  aria-pressed={source === f.id}
                  onClick={() => setSource(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="meta small toolbarCount">
              {shown} of {total}
            </span>
          </div>

          {shown === 0 && (
            <div className="card emptyCard">
              <p>
                {source === 'library' && !library.length
                  ? 'Your library is empty. Upload documents to reuse them across projects.'
                  : source === 'projects' && !projectDocs.length
                    ? 'No project has attached documents yet.'
                    : 'No documents match your search.'}
              </p>
              {query && (
                <button type="button" className="ghost" onClick={() => setQuery('')}>
                  Clear search
                </button>
              )}
            </div>
          )}

          {shownLibrary.length > 0 && (
            <section className="card agentTableCard">
              <header className="agentTableHead">
                <h2>Library</h2>
                <span className="meta">Indexed for retrieval</span>
              </header>
              <ul className="agentRows">
                {shownLibrary.map((d) => {
                  const { Icon, tone } = fileIcon(d.name);
                  return (
                    <li key={d.id}>
                      <Link href={`/knowledge/${d.id}`} className="agentRow docRow">
                        <span className={`iconTile tone-${tone}`}>
                          <Icon size={18} aria-hidden />
                        </span>
                        <span className="stepText">
                          <strong>{d.name}</strong>
                          <small className="docExcerpt">{d.excerpt}</small>
                        </span>
                        <span className="agentVersion">
                          <span className={`miniPill ${d.chunks ? 'active' : 'review'}`}>
                            {d.chunks ? `${d.chunks} passage${d.chunks === 1 ? '' : 's'}` : 'Indexed on next search'}
                          </span>
                          <small>
                            {d.words.toLocaleString('en-GB')} words ·{' '}
                            {d.projects ? `${d.projects} project${d.projects === 1 ? '' : 's'}` : 'not linked'} ·{' '}
                            {dateFormat.format(new Date(d.updatedAt))}
                          </small>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {shownProject.length > 0 && (
            <section className="card agentTableCard">
              <header className="agentTableHead">
                <h2>Attached to projects</h2>
                <span className="meta">Uploaded to one project; its agents read them in full</span>
              </header>
              <ul className="agentRows">
                {shownProject.map((d, i) => {
                  const { Icon, tone } = fileIcon(d.name);
                  return (
                    <li key={`${d.projectId}-${d.name}-${i}`}>
                      <Link href={`/problems/${d.projectId}`} className="agentRow docRow">
                        <span className={`iconTile tone-${tone}`}>
                          <Icon size={18} aria-hidden />
                        </span>
                        <span className="stepText">
                          <strong>{d.name}</strong>
                          <small className="docExcerpt">{d.excerpt}</small>
                        </span>
                        <span className="agentVersion">
                          <span className="miniPill running">{d.projectTitle}</span>
                          <small>
                            {d.words.toLocaleString('en-GB')} words · {d.suiteName}
                          </small>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </section>
      )}
    </>
  );
}
