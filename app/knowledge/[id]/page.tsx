import { ArrowLeft, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePageUser } from '../../../lib/auth';
import { countWords, getLibraryDoc } from '../../../lib/knowledge';
import { getShell } from '../../../lib/shell';
import { AppBar } from '../../components/AppBar';
import { fileIcon } from '../fileIcon';
import DeleteDocButton from './DeleteDocButton';

export const metadata: Metadata = { title: 'Document · TriNexus AI' };

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default async function KnowledgeDocPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const [doc, shell] = await Promise.all([getLibraryDoc(user.id, (await params).id), getShell(user)]);
  if (!doc) notFound();
  const { Icon, tone } = fileIcon(doc.name);

  return (
    <div className="app">
      <AppBar shell={shell} active="knowledge" />
      <main className="page wide">
        <Link href="/knowledge" className="linkBtn backLink">
          <ArrowLeft size={14} aria-hidden /> Back to knowledge
        </Link>
        <header className="dashHead">
          <div className="docHead">
            <span className={`iconTile tone-${tone}`}>
              <Icon size={20} aria-hidden />
            </span>
            <div>
              <h1>{doc.name}</h1>
              <p className="meta">
                {countWords(doc.text).toLocaleString('en-GB')} words ·{' '}
                {doc.chunks ? `${doc.chunks} indexed passages` : 'indexed on the next search'} · updated{' '}
                {dateFormat.format(doc.updatedAt)}
              </p>
            </div>
          </div>
          <div className="docActions">
            <DeleteDocButton id={doc.id} name={doc.name} linked={doc.projects.length} />
            <Link href={`/problems/new?doc=${doc.id}`} className="button primary">
              <Plus size={16} aria-hidden /> New project with this document
            </Link>
          </div>
        </header>
        {doc.projects.length > 0 && (
          <section className="card docLinks" aria-label="Linked projects">
            <strong>Retrieved by</strong>
            <ul className="chips">
              {doc.projects.map((p) => (
                <li key={p.id} className="chip">
                  <Link href={`/problems/${p.id}`}>{p.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="card docBody" aria-label="Extracted text">
          <pre>{doc.text}</pre>
        </section>
      </main>
    </div>
  );
}
