import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isAdmin } from '../../../lib/agents';
import { requirePageUser } from '../../../lib/auth';
import { listSuites } from '../../../lib/problems';
import { getShell } from '../../../lib/shell';
import { AppBar } from '../../components/AppBar';
import { AGENT_ICON_NAMES } from '../../components/icons';
import NewAgentForm from './NewAgentForm';

export const metadata: Metadata = { title: 'New agent · TriNexus AI' };

export default async function NewAgentPage() {
  const user = await requirePageUser();
  if (!(await isAdmin(user.id))) redirect('/agents');
  const suites = await listSuites();
  return (
    <div className="app">
      <AppBar shell={await getShell(user)} active="agents" />
      <main className="page">
        <NewAgentForm
          suites={suites.map((s) => ({ id: s.id, name: s.name, systemTemplate: s.systemTemplate }))}
          icons={AGENT_ICON_NAMES}
        />
      </main>
    </div>
  );
}
