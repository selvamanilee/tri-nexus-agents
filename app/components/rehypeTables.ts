import type { Element, ElementContent, Root } from 'hast';

const PILLS: [RegExp, string][] = [
  [/^(must( have)?|critical|high)$/i, 'pill-red'],
  [/^(should( have)?|medium)$/i, 'pill-amber'],
  [/^(could( have)?|low)$/i, 'pill-blue'],
  [/^(won'?t( have)?)$/i, 'pill-grey'],
  [/^(approved|accepted|done|closed|pass(ed)?|yes)$/i, 'pill-green'],
];

function text(node: ElementContent | Root): string {
  if (node.type === 'text') return node.value;
  if ('children' in node) return (node.children as ElementContent[]).map(text).join('');
  return '';
}

function elements(node: Element | Root, tag: string): Element[] {
  const found: Element[] = [];
  for (const child of node.children) {
    if (child.type !== 'element') continue;
    if (child.tagName === tag) found.push(child);
    else found.push(...elements(child, tag));
  }
  return found;
}

function addClass(node: Element, name: string) {
  const current = node.properties.className;
  node.properties.className = [...(Array.isArray(current) ? current : current ? [String(current)] : []), name];
}

/**
 * Styles deliverable tables: priority / rating values become pills, and a
 * column whose header says "Recommended" is highlighted.
 */
export default function rehypeTables() {
  return (tree: Root) => {
    for (const table of elements(tree, 'table')) {
      const headers = elements(table, 'th');
      const recommended = headers.findIndex((th) => /recommended/i.test(text(th)));
      if (recommended >= 0) addClass(headers[recommended], 'rec');

      for (const row of elements(table, 'tr')) {
        const cells = row.children.filter((c): c is Element => c.type === 'element' && c.tagName === 'td');
        cells.forEach((cell, index) => {
          if (index === recommended) addClass(cell, 'rec');
          const value = text(cell).trim();
          const pill = PILLS.find(([pattern]) => pattern.test(value));
          if (pill) {
            cell.children = [
              { type: 'element', tagName: 'span', properties: { className: ['pill', pill[1]] }, children: cell.children },
            ];
          }
        });
      }
    }
  };
}
