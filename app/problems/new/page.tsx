import type { Metadata } from 'next';
import { requirePageUser } from '../../../lib/auth';
import { listLibrary } from '../../../lib/knowledge';
import { listSuites } from '../../../lib/problems';
import { getShell } from '../../../lib/shell';
import { AppBar } from '../../components/AppBar';
import NewProblemForm from './NewProblemForm';

export const metadata: Metadata = { title: 'New problem statement · TriNexus AI' };

export default async function NewProblemPage({ searchParams }: { searchParams: Promise<{ doc?: string }> }) {
  const user = await requirePageUser();
  const [suites, library, params] = await Promise.all([listSuites(), listLibrary(user.id), searchParams]);
  // ?doc=<id> preselects a library document, e.g. from the document's own page.
  const initialDocIds = library.filter((d) => d.id === params.doc).map((d) => d.id);
  return (
    <div className="app">
      <AppBar shell={await getShell(user)} active="projects" />
      <main className="page">
        <NewProblemForm
          suites={suites.map((s) => ({
            id: s.id,
            name: s.name,
            description: s.description,
            briefLabel: s.briefLabel,
            briefPlaceholder: s.briefPlaceholder,
          }))}
          library={library.map((d) => ({ id: d.id, name: d.name, words: d.words }))}
          initialDocIds={initialDocIds}
        />
      </main>
    </div>
  );
}
