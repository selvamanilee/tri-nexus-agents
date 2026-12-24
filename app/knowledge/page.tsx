import type { Metadata } from 'next';
import { requirePageUser } from '../../lib/auth';
import { listLibrary, listProjectDocs } from '../../lib/knowledge';
import { getShell } from '../../lib/shell';
import { AppBar } from '../components/AppBar';
import KnowledgeLibrary from './KnowledgeLibrary';

export const metadata: Metadata = { title: 'Knowledge · TriNexus AI' };

export default async function KnowledgePage() {
  const user = await requirePageUser();
  const [library, projectDocs, shell] = await Promise.all([
    listLibrary(user.id),
    listProjectDocs(user.id),
    getShell(user),
  ]);

  return (
    <div className="app">
      <AppBar shell={shell} active="knowledge" />
      <main className="page wide">
        <KnowledgeLibrary
          library={library.map((d) => ({ ...d, updatedAt: d.updatedAt.toISOString() }))}
          projectDocs={projectDocs.map((d) => ({ ...d, updatedAt: d.updatedAt.toISOString() }))}
        />
      </main>
    </div>
  );
}
