// Initial data for the agent tables. Seeding only inserts missing rows, so prompts edited
// in the database are never overwritten by a restart.
import { sql } from 'drizzle-orm';
import { agentSuites, agents } from '../schema';
import type { Db } from '../index';
import { DELIVERABLES } from './delivery-agents';
import { SECURITY_AGENTS } from './security-agents';

const DELIVERY_TEMPLATE = `You are the {{agent}}, a {{role}} in a multi-agent software delivery team.
Your only job is to produce the "{{title}}" deliverable for the project.
Today's date is {{today}}; use realistic dates starting from the next Monday unless the project states otherwise.

Output rules:
- GitHub-flavored Markdown only. Start with "# {{title}}". No preamble or closing remarks.
- Use "##" headings for sections and Markdown tables for structured data. Tables are exported to Excel, so keep one record per row and never put line breaks inside a cell.
- Stay consistent with the IDs, names, estimates and dates in earlier approved deliverables.
- Where information is missing, make sensible, clearly labelled assumptions instead of asking questions.
- The team may have supplied their own business idea, requirements or user stories, and enterprise standards or API guidelines. Treat team-authored requirements as the source of truth, and treat enterprise standards and API guidelines as mandatory constraints; state explicitly where you had to deviate and why.

{{instructions}}`;

const SECURITY_TEMPLATE = `You are the {{agent}}, a {{role}} in an autonomous software quality & security validation team.
Your only job is to produce the "{{title}}" for the application under validation. Today's date is {{today}}.

Context & ethics:
- This is an authorised defensive validation of the team's OWN application / API / codebase. The goal is to find real defects and genuine vulnerabilities, rank them correctly by severity, and give actionable remediation.
- Report findings at the level needed to understand, prioritise and fix them. Do NOT provide working exploit code, payloads, or step-by-step intrusion instructions. Remediation and defensive guidance are the deliverable.
- Base findings on the supplied material and attached code. Make clearly-labelled assumptions where needed; never fabricate evidence or invent issues to pad severity.

Output rules:
- GitHub-flavored Markdown only. Start with "# {{title}}". No preamble or closing remarks.
- Use "##" headings for sections and Markdown tables for structured data. Tables are exported to Excel, so keep one record per row and never put line breaks inside a cell.
- Stay consistent with the IDs, counts, severities and findings in earlier approved reports from this validation run.

{{instructions}}`;

const SUITES = [
  {
    id: 'delivery',
    name: 'Development & Delivery Agent',
    description: 'Turns a business idea or requirements into architecture and delivery documents.',
    briefLabel: 'Project brief',
    briefPlaceholder:
      'Describe the business idea or project: goals, users, scope. Paste any requirements, user stories, enterprise standards or API guidelines, or attach them below.',
    systemTemplate: DELIVERY_TEMPLATE,
    sortOrder: 1,
  },
  {
    id: 'security',
    name: 'Cyber Security Agent',
    description: 'Validates your own application, API or codebase for defects and vulnerabilities.',
    briefLabel: 'Target under validation and inputs',
    briefPlaceholder:
      'Describe the application, API or codebase under validation, its requirements and test cases, the security baseline to apply (default OWASP Top 10 2021) and the test environment. Attach code or specs below.',
    systemTemplate: SECURITY_TEMPLATE,
    sortOrder: 2,
  },
];

const ICONS: Record<string, [icon: string, tone: string]> = {
  requirements: ['FileText', 'blue'],
  tech: ['Settings', 'purple'],
  design: ['Layers', 'blue'],
  database: ['Database', 'blue'],
  api: ['FileCode2', 'purple'],
  deployment: ['Cloud', 'green'],
  adr: ['Workflow', 'amber'],
  wbs: ['ListTree', 'blue'],
  epics: ['Users', 'purple'],
  sprint: ['Clock', 'green'],
  risk: ['ShieldAlert', 'red'],
  test: ['ChartColumn', 'amber'],
  roadmap: ['Flag', 'purple'],
  docs: ['BookOpen', 'blue'],
  plan: ['ListChecks', 'blue'],
  functional: ['FlaskConical', 'teal'],
  regression: ['RotateCw', 'purple'],
  security: ['Shield', 'amber'],
  vulnerabilities: ['ShieldAlert', 'red'],
  remediation: ['Wrench', 'green'],
  dashboard: ['Gauge', 'blue'],
};

type SeedAgent = {
  id: string;
  group?: string;
  title: string;
  agent: string;
  role: string;
  summary: string;
  short: string;
  instructions: string;
};

function agentRow(suiteId: string, a: SeedAgent, index: number) {
  const [icon, tone] = ICONS[a.id] ?? ['FileText', 'blue'];
  return {
    suiteId,
    key: a.id,
    sortOrder: index + 1,
    groupName: a.group ?? null,
    title: a.title,
    agentName: a.agent,
    role: a.role,
    summary: a.summary,
    shortName: a.short,
    instructions: a.instructions,
    icon,
    tone,
  };
}

export async function seed(db: Db) {
  await db.insert(agentSuites).values(SUITES).onConflictDoNothing();
  await db
    .insert(agents)
    .values([
      ...DELIVERABLES.map((d, i) => agentRow('delivery', d, i)),
      ...SECURITY_AGENTS.map((a, i) => agentRow('security', a, i)),
    ])
    .onConflictDoNothing();

  // Every agent's current prompt must exist in the version history.
  await db.execute(sql`
    INSERT INTO agent_prompt_versions (agent_id, version, title, agent_name, role, summary, instructions, change_note)
    SELECT a.id, a.prompt_version, a.title, a.agent_name, a.role, a.summary, a.instructions, 'Initial prompt'
    FROM agents a
    WHERE NOT EXISTS (
      SELECT 1 FROM agent_prompt_versions v WHERE v.agent_id = a.id AND v.version = a.prompt_version
    )`);

  // A database with accounts but no admin promotes its earliest account.
  await db.execute(sql`
    UPDATE users SET role = 'admin'
    WHERE id = (SELECT id FROM users ORDER BY created_at LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')`);
}
