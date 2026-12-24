import { marked, type Token } from 'marked';

export type Run = { text: string; bold?: boolean; italic?: boolean };

export type Block =
  | { type: 'heading'; depth: number; text: string }
  | { type: 'paragraph'; runs: Run[] }
  | { type: 'list'; items: { runs: Run[]; level: number; marker: string }[] }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'code'; text: string };

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

function decode(text: string) {
  return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);
}

function inlineRuns(tokens: Token[] | undefined, style: Omit<Run, 'text'> = {}): Run[] {
  if (!tokens) return [];
  const runs: Run[] = [];
  for (const token of tokens) {
    if (token.type === 'br') {
      runs.push({ text: '\n', ...style });
    } else if (token.type === 'html') {
      // <br> is the usual way models force line breaks in table cells.
      if (/^<br\s*\/?>$/i.test(token.raw.trim())) runs.push({ text: '\n', ...style });
    } else if (token.type === 'strong') {
      runs.push(...inlineRuns(token.tokens, { ...style, bold: true }));
    } else if (token.type === 'em') {
      runs.push(...inlineRuns(token.tokens, { ...style, italic: true }));
    } else if ('tokens' in token && token.tokens?.length) {
      runs.push(...inlineRuns(token.tokens, style));
    } else if ('text' in token && typeof token.text === 'string') {
      runs.push({ text: decode(token.text), ...style });
    }
  }
  return runs;
}

export function plain(runs: Run[]) {
  return runs.map((r) => r.text).join('').trim();
}

function listItems(token: Token, level: number, out: { runs: Run[]; level: number; marker: string }[]) {
  if (token.type !== 'list') return;
  const start = typeof token.start === 'number' ? token.start : 1;
  token.items.forEach((item: Token & { tokens: Token[]; task?: boolean; checked?: boolean }, index: number) => {
    const inline: Token[] = [];
    const nested: Token[] = [];
    for (const child of item.tokens) {
      if (child.type === 'list') nested.push(child);
      else inline.push(child);
    }
    const marker = item.task
      ? item.checked ? '☑' : '☐'
      : token.ordered ? `${start + index}.` : '•';
    out.push({ runs: inlineRuns(inline), level, marker });
    nested.forEach((n) => listItems(n, level + 1, out));
  });
}

export function parseMarkdown(markdown: string): Block[] {
  const blocks: Block[] = [];
  for (const token of marked.lexer(markdown)) {
    switch (token.type) {
      case 'heading':
        blocks.push({ type: 'heading', depth: token.depth, text: plain(inlineRuns(token.tokens)) });
        break;
      case 'paragraph':
      case 'text':
        blocks.push({ type: 'paragraph', runs: inlineRuns(token.tokens ?? [token]) });
        break;
      case 'blockquote':
        blocks.push(...parseMarkdown(token.text));
        break;
      case 'list': {
        const items: { runs: Run[]; level: number; marker: string }[] = [];
        listItems(token, 0, items);
        blocks.push({ type: 'list', items });
        break;
      }
      case 'table': {
        const header = token.header.map((c: { tokens: Token[] }) => plain(inlineRuns(c.tokens)));
        const rows = token.rows.map((row: { tokens: Token[] }[]) =>
          header.map((_: string, i: number) => (row[i] ? plain(inlineRuns(row[i].tokens)) : ''))
        );
        blocks.push({ type: 'table', header, rows });
        break;
      }
      case 'code':
        blocks.push({ type: 'code', text: token.text });
        break;
    }
  }
  return blocks;
}

/** Drops a leading "# Title" so exports can add their own section title. */
export function withoutLeadingTitle(blocks: Block[]) {
  return blocks[0]?.type === 'heading' && blocks[0].depth === 1 ? blocks.slice(1) : blocks;
}
