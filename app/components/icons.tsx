import {
  BookOpen,
  Calendar,
  ChartColumn,
  CircleDollarSign,
  Clock,
  Cloud,
  Code,
  Database,
  FileCode2,
  FileText,
  Flag,
  FlaskConical,
  Gauge,
  Layers,
  Lightbulb,
  ListChecks,
  ListTree,
  Network,
  RotateCw,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  Target,
  TriangleAlert,
  Users,
  Workflow,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
export type Tone = 'blue' | 'purple' | 'green' | 'amber' | 'red' | 'teal';

// Agents name their icon in the agents table (column "icon"); unknown names fall back to FileText.
const AGENT_ICONS: Record<string, LucideIcon> = {
  BookOpen,
  ChartColumn,
  Clock,
  Cloud,
  Database,
  FileCode2,
  FileText,
  Flag,
  FlaskConical,
  Gauge,
  Layers,
  ListChecks,
  ListTree,
  RotateCw,
  Settings,
  Shield,
  ShieldAlert,
  Users,
  Workflow,
  Wrench,
};

export const AGENT_ICON_NAMES = Object.keys(AGENT_ICONS);

export function agentIcon(name: string): LucideIcon {
  return AGENT_ICONS[name] ?? FileText;
}

export function toneClass(tone: string) {
  return ['blue', 'purple', 'green', 'amber', 'red', 'teal'].includes(tone) ? `tone-${tone}` : 'tone-blue';
}

// First matching keyword in a section heading picks its icon.
const SECTION_ICONS: [RegExp, LucideIcon, Tone][] = [
  [/risk|threat/i, TriangleAlert, 'amber'],
  [/cost|licens|budget|pricing/i, CircleDollarSign, 'blue'],
  [/non-functional|nfr|performance|capacity|scal|observab|trade-off/i, ChartColumn, 'blue'],
  [/secur|compliance|privacy|guideline|standard|constraint/i, Shield, 'blue'],
  [/test|traceab|quality/i, FlaskConical, 'blue'],
  [/sprint|timeline|milestone|roadmap|release|schedule|date/i, Calendar, 'blue'],
  [/api|endpoint|openapi|contract|error/i, Code, 'blue'],
  [/database|schema|entit|table|ddl|index|data/i, Database, 'blue'],
  [/deploy|environment|infrastructure|pipeline|ci\/cd|topolog/i, Server, 'blue'],
  [/architecture|design|component|integration|sequence|flow|module|decision|adr/i, Network, 'blue'],
  [/stack|technolog|option|recommend/i, Settings, 'blue'],
  [/stakeholder|persona|raci|team|communication/i, Users, 'blue'],
  [/objective|goal|success|context|summary|scope/i, Target, 'blue'],
  [/assumption|question|gap|next step|open/i, Lightbulb, 'blue'],
  [/checklist|epic|stor|wbs|work/i, ListChecks, 'blue'],
];

export function sectionIcon(heading: string): LucideIcon {
  return SECTION_ICONS.find(([pattern]) => pattern.test(heading))?.[1] ?? FileText;
}
