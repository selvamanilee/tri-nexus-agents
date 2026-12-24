// Shared by the server (agent runs) and the browser (prompt preview), so it has no imports.

export type PromptFields = { title: string; agentName: string; role: string; summary: string; instructions: string };

/** Fills a suite's system prompt template with an agent's prompt fields and today's date. */
export function fillTemplate(template: string, fields: PromptFields) {
  const values: Record<string, string> = {
    agent: fields.agentName,
    role: fields.role,
    title: fields.title,
    today: new Date().toISOString().slice(0, 10),
    instructions: fields.instructions,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
}
