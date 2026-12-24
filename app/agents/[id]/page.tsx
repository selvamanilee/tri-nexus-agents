import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getAgentDetail, isAdmin } from '../../../lib/agents';
import { requirePageUser } from '../../../lib/auth';
import { getShell } from '../../../lib/shell';
import { AppBar } from '../../components/AppBar';
import { AGENT_ICON_NAMES } from '../../components/icons';
import AgentEditor, { type AgentDetailJson } from './AgentEditor';

export const metadata: Metadata = { title: 'Agent · TriNexus AI' };

export default async function AgentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const [detail, admin] = await Promise.all([getAgentDetail((await params).id), isAdmin(user.id)]);
  if (!detail) notFound();
  const data = JSON.parse(JSON.stringify(detail)) as AgentDetailJson;
  return (
    <div className="app">
      <AppBar shell={await getShell(user)} active="agents" />
      <AgentEditor detail={data} admin={admin} icons={AGENT_ICON_NAMES} />
    </div>
  );
}
